#!/usr/bin/env node
// Stands in for the server API of Clerk (CLERK_API_URL of the app, see playwright.config.ts): the key that
// checks the session tokens, and the accounts, which are the users of the seed. The key pair is drawn at each
// start and never leaves this process: a token signed here opens nothing but the app started by these tests.
import { createSign, generateKeyPairSync } from 'node:crypto'
import { createServer } from 'node:http'

import { CLERK_API_URL } from './local-base.mjs'
import { buildSeed } from './seed-data.mjs'

const KEY_ID = 'e2e-key'
const SESSION_SECONDS = 3600
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const { users } = buildSeed(new Date())

const base64url = value => Buffer.from(JSON.stringify(value)).toString('base64url')

function sessionToken(userId) {
	const now = Math.floor(Date.now() / 1000)
	const content = [
		// cat: what marks a session token, for @clerk/backend
		{ alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA', kid: KEY_ID },
		{
			// The host the made-up publishable key names
			iss: 'https://clerk.example.test',
			azp: `http://localhost:${process.env.E2E_PORT ?? 3100}`,
			sub: userId,
			sid: `sess_${userId}`,
			sts: 'active',
			v: 2,
			iat: now,
			nbf: now - 10,
			exp: now + SESSION_SECONDS,
		},
	]
		.map(base64url)
		.join('.')
	return {
		token: `${content}.${createSign('RSA-SHA256').update(content).sign(privateKey, 'base64url')}`,
		issuedAt: now,
	}
}

const clerkUser = ({ clerkId, email, firstName, lastName }) => ({
	object: 'user',
	id: clerkId,
	first_name: firstName,
	last_name: lastName,
	username: null,
	image_url: '/beswib.png',
	has_image: true,
	primary_email_address_id: 'email_e2e',
	email_addresses: [{ object: 'email_address', id: 'email_e2e', email_address: email, linked_to: [] }],
	created_at: 0,
	updated_at: 0,
})

function answer(path) {
	if (path === '/v1/jwks')
		return { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: KEY_ID, use: 'sig', alg: 'RS256' }] }
	const [, route, id] = /^\/(v1\/users|session)\/([^/]+)$/.exec(path) ?? []
	const user = users.find(({ clerkId }) => clerkId === id)
	if (user == null) return null
	return route === 'session' ? sessionToken(id) : clerkUser(user)
}

const { hostname, port } = new URL(CLERK_API_URL)
createServer((request, response) => {
	const body = answer(new URL(request.url, CLERK_API_URL).pathname)
	response.writeHead(body == null ? 404 : 200, { 'Content-Type': 'application/json' })
	response.end(JSON.stringify(body ?? { errors: [{ code: 'resource_not_found', message: 'not found' }] }))
}).listen(Number(port), hostname)
