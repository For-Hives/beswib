#!/usr/bin/env node
/** biome-ignore-all lint/suspicious/noConsole: command-line output */
// A throwaway PocketBase for the build and the end-to-end checks: the version that runs in production, on
// 127.0.0.1, with invented records. Needs Docker. Running it again starts from an empty base.
//
//   export NEXT_PUBLIC_POCKETBASE_URL=http://127.0.0.1:8090
//   export "$(node e2e/pocketbase.mjs)"        the only thing on stdout: POCKETBASE_TOKEN=…
//   docker rm -f beswib-e2e-pocketbase         when done
//
// The token opens this base only, and the base goes away with the container.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, openAsBlob } from 'node:fs'
import { resolve } from 'node:path'

import { createClient } from '../scripts/archive/pocketbase-admin.mjs'
import { requireLocalBase } from './local-base.mjs'
import { buildSeed, LOGO_ORGANIZER_ID } from './seed-data.mjs'

// The image Coolify runs for api.beswib.com. Change it here when production changes.
const IMAGE =
	'ghcr.io/coollabsio/pocketbase:0.43.3@sha256:9435016f21b0b88f6819b00530fb5670f64a793d9b373afbec907b48a7435652'
const CONTAINER = 'beswib-e2e-pocketbase'
const STARTUP_TIMEOUT_MS = 60_000

const text = (name, options) => ({ name, type: 'text', max: 100_000, ...options })
const number = name => ({ name, type: 'number' })
const bool = name => ({ name, type: 'bool' })
const date = name => ({ name, type: 'date' })
const json = name => ({ name, type: 'json' })
const select = (name, ...values) => ({ name, type: 'select', values, maxSelect: 1 })
const image = name => ({ name, type: 'file', maxSelect: 1, maxSize: 5 * 1024 * 1024 })
const relation = (name, collection, options) => ({ name, type: 'relation', collection, maxSelect: 1, ...options })

// The collections the pages read, written from src/models: production has its own schema, which is not
// in the repository. No rule is set, so only the superuser reads them, as in production.
const COLLECTIONS = {
	organizer: [text('name', { required: true }), text('email'), text('website'), bool('isPartnered'), image('logo')],
	events: [
		text('name', { required: true }),
		text('description'),
		text('location'),
		select('typeCourse', 'road', 'trail', 'triathlon', 'cycle', 'other'),
		...['eventDate', 'transferDeadline', 'bibPickupWindowBeginDate', 'bibPickupWindowEndDate'].map(date),
		...['distanceKm', 'elevationGainM', 'participants', 'officialStandardPrice'].map(number),
		...['parcoursUrl', 'registrationUrl', 'bibPickupLocation'].map(name => text(name)),
		json('options'),
		relation('organizer', 'organizer'),
	],
	users: [
		...['clerkId', 'email', 'contactEmail', 'firstName', 'lastName', 'locale', 'phoneNumber'].map(name => text(name)),
		...['emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelationship'].map(name => text(name)),
		...['address', 'postalCode', 'city', 'country', 'clubAffiliation'].map(name => text(name)),
		...['medicalCertificateUrl', 'licenseNumber', 'paypalMerchantId'].map(name => text(name)),
		...['consentMarket', 'paypal_kyc'].map(bool),
		select('role', 'admin', 'user'),
		select('gender', 'female', 'male', 'other'),
		date('birthDate'),
	],
	verifiedEmails: [
		relation('userId', 'users', { required: true }),
		...['email', 'verificationCode'].map(name => text(name)),
		bool('isVerified'),
		...['verifiedAt', 'expiresAt'].map(date),
	],
	eventCreationRequests: [
		...['name', 'location', 'message'].map(name => text(name)),
		date('eventDate'),
		select('status', 'waiting', 'accepted', 'rejected'),
		relation('userId', 'users'),
	],
	bibs: [
		relation('eventId', 'events', { required: true }),
		relation('sellerUserId', 'users', { required: true }),
		relation('buyerUserId', 'users'),
		...['registrationNumber', 'privateListingToken', 'linkedEmailId'].map(name => text(name)),
		...['price', 'originalPrice'].map(number),
		select('status', 'available', 'expired', 'sold', 'validation_failed', 'withdrawn'),
		select('listed', 'private', 'public'),
		bool('validated'),
		json('optionValues'),
		date('lockedAt'),
	],
	transactions: [
		relation('bib_id', 'bibs', { required: true }),
		...['buyer_user_id', 'seller_user_id'].map(name => relation(name, 'users')),
		...['amount', 'platform_fee'].map(number),
		select('status', 'claimed', 'failed', 'pending', 'refunded', 'succeeded'),
		...['transactionDate', 'capture_time'].map(date),
		...['paypal_order_id', 'paypal_capture_id', 'payer_email', 'payer_id', 'currency', 'payment_status'].map(name =>
			text(name)
		),
		json('raw_webhook_payload'),
	],
	waitlists: [
		relation('event_id', 'events', { required: true }),
		relation('user_id', 'users'),
		text('email'),
		bool('mail_notification'),
		json('optionPreferences'),
		date('added_at'),
	],
	image_with_alt: [text('alt'), image('image')],
	seo: [text('title'), text('description')],
	articles: [
		...['title', 'description', 'slug', 'locale', 'extract', 'content', 'translationGroup'].map(name => text(name)),
		relation('image', 'image_with_alt'),
		relation('seo', 'seo'),
		bool('isDraft'),
	],
}

// The files of the records, sent once the records exist. The pictures are the site's own.
const FILES = [
	{ collection: 'organizer', id: LOGO_ORGANIZER_ID, field: 'logo', file: 'public/beswib.png' },
	{ collection: 'image_with_alt', id: 'e2eimageen00001', field: 'image', file: 'public/mountain.png' },
	{ collection: 'image_with_alt', id: 'e2eimagefr00001', field: 'image', file: 'public/mountain.png' },
]

// Where Docker installs itself, rather than the first `docker` of the PATH
const DOCKER = ['/usr/bin/docker', '/usr/local/bin/docker', '/opt/homebrew/bin/docker'].find(existsSync)
const docker = (...args) => execFileSync(DOCKER, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

async function waitUntilUp(url) {
	const deadline = Date.now() + STARTUP_TIMEOUT_MS
	while (Date.now() < deadline) {
		try {
			if ((await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(5_000) })).ok) return
		} catch {
			// not listening yet
		}
		await new Promise(done => setTimeout(done, 250))
	}
	throw new Error(`PocketBase does not answer on ${url} after ${STARTUP_TIMEOUT_MS / 1000} s`)
}

async function superuserToken(url) {
	const identity = 'e2e@example.com'
	const password = randomBytes(24).toString('hex')
	docker('exec', CONTAINER, '/app/pocketbase', 'superuser', 'upsert', identity, password)
	const session = await createClient({ url, token: '' }).post('/api/collections/_superusers/auth-with-password', {
		identity,
		password,
	})
	// The CI appends the token to the environment of its next steps, where a second line would set another variable
	return session.token.replaceAll(/[\r\n]/g, '')
}

async function createCollections(client) {
	// PocketBase comes with a users collection of its own, whose fields are not the ones of the app
	await client.delete('/api/collections/users')
	const ids = {}
	for (const [name, fields] of Object.entries(COLLECTIONS)) {
		const created = await client.post('/api/collections', {
			name,
			type: 'base',
			fields: [
				...fields.map(({ collection, ...field }) => (collection ? { ...field, collectionId: ids[collection] } : field)),
				{ name: 'created', type: 'autodate', onCreate: true },
				{ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
			],
		})
		ids[name] = created.id
	}
}

async function sendFile(url, token, { collection, id, field, file }) {
	const body = new FormData()
	body.append(field, await openAsBlob(resolve(import.meta.dirname, '..', file), { type: 'image/png' }), `${field}.png`)
	const path = `/api/collections/${collection}/records/${id}`
	const response = await fetch(`${url}${path}`, { method: 'PATCH', headers: { Authorization: token }, body })
	if (!response.ok) throw new Error(`PATCH ${path} answered ${response.status}: ${await response.text()}`)
}

const url = requireLocalBase()
if (DOCKER == null) throw new Error('Docker is not installed on this machine')
docker('rm', '--force', CONTAINER)
docker('run', '--detach', '--rm', '--name', CONTAINER, '--publish', `127.0.0.1:${new URL(url).port}:8080`, IMAGE)
await waitUntilUp(url)

const token = await superuserToken(url)
const client = createClient({ url, token })
await createCollections(client)
for (const [collection, records] of Object.entries(buildSeed(new Date()))) {
	for (const record of records) await client.post(`/api/collections/${collection}/records`, record)
	console.error(`${collection}: ${records.length} records`)
}
for (const file of FILES) await sendFile(url, token, file)

console.log(`POCKETBASE_TOKEN=${token}`)
