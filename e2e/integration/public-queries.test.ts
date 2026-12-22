import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pb } from '@/lib/services/pocketbase'
import {
	fetchAvailableBibsForMarketplace,
	fetchPubliclyListedBibsForEvent,
	unlockExpiredBibs,
	updateExpiredBibsToWithdrawn,
} from '@/services/bib.services'
import { fetchApprovedPublicEventsWithBibs } from '@/services/event.services'
import { LOCKED_BIB, LOGO_ORGANIZER_ID, PAST_BIB, PRIVATE_BIB, VISIBLE_BIB } from '../seed-data.mjs'

// The filters, the sorts and the nested relations behind the public pages, run by a real PocketBase: every
// other test of these services answers in its place. The records of the seed are only read; what a test
// changes, it creates.

const HOUR_MS = 3600 * 1000
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR_MS).toISOString().replace('T', ' ')

const SELLER = 'e2eseller000001'
const NO_DEADLINE_FUTURE_EVENT = 'e2eeventfuture1'
const NO_DEADLINE_PAST_EVENT = 'e2eeventgone001'

const created: { collection: string; id: string }[] = []

async function create(collection: string, record: { id: string } & Record<string, unknown>) {
	await pb.collection(collection).create(record)
	created.push({ collection, id: record.id })
}

const createBib = (id: string, eventId: string, extra: Record<string, unknown> = {}) =>
	create('bibs', { sellerUserId: SELLER, price: 10, status: 'available', listed: 'public', id, eventId, ...extra })

const bib = (id: string) => pb.collection('bibs').getOne(id)

beforeAll(async () => {
	await create('users', { id: SELLER, firstName: 'Seller', lastName: 'Integration' })
	// An event without a transfer deadline is on sale until its own date
	await create('events', { id: NO_DEADLINE_FUTURE_EVENT, name: 'No deadline, to come', eventDate: inHours(24) })
	await create('events', { id: NO_DEADLINE_PAST_EVENT, name: 'No deadline, over', eventDate: inHours(-24) })
	// The lock of the seed is as old as the base
	await pb.collection('bibs').update(LOCKED_BIB.id, { lockedAt: inHours(0) })
})

afterAll(async () => {
	for (const { collection, id } of created.reverse()) await pb.collection(collection).delete(id)
})

describe('the bibs of the marketplace', () => {
	it('come with their event, its organizer and the seller', async () => {
		const found = (await fetchAvailableBibsForMarketplace()).find(({ id }) => id === VISIBLE_BIB.id)

		expect(found?.expand?.eventId.name).toBe(VISIBLE_BIB.eventName)
		expect(found?.expand?.eventId.expand?.organizer.id).toBe(LOGO_ORGANIZER_ID)
		expect(found?.expand?.eventId.expand?.organizer.logo).toMatch(/\.png$/)
		expect(found?.expand?.sellerUserId.firstName).toBeTruthy()
	})

	it('are the ones on sale: public, not locked, before the deadline or the date of the event', async () => {
		await createBib('e2ebibfuture001', NO_DEADLINE_FUTURE_EVENT)
		await createBib('e2ebibgone00001', NO_DEADLINE_PAST_EVENT)

		const bibs = await fetchAvailableBibsForMarketplace()
		const ids = bibs.map(({ id }) => id)

		expect(ids).toEqual(expect.arrayContaining([VISIBLE_BIB.id, 'e2ebibfuture001']))
		for (const id of [PAST_BIB.id, LOCKED_BIB.id, PRIVATE_BIB.id, 'e2ebibgone00001']) expect(ids).not.toContain(id)
		expect(new Set(bibs.map(({ status }) => status))).toEqual(new Set(['available']))
		// The latest listing first
		expect(ids[0]).toBe('e2ebibfuture001')
	})
})

describe('the bibs of one event', () => {
	it('are the ones on sale for that event', async () => {
		const bibs = await fetchPubliclyListedBibsForEvent(VISIBLE_BIB.eventId)

		expect(bibs.map(({ id }) => id).sort()).toEqual(['demobib00000004', 'demobib00000005', 'demobib00000006'])
		expect(bibs[0]?.expand?.eventId.name).toBe(VISIBLE_BIB.eventName)
	})

	it.each([
		['over', PAST_BIB],
		['whose bib is locked', LOCKED_BIB],
		['whose bib is private', PRIVATE_BIB],
	])('are none for an event %s', async (_case, { eventId }) => {
		expect(await fetchPubliclyListedBibsForEvent(eventId)).toEqual([])
	})
})

describe('the events page', () => {
	it('lists the events to come by date, each with its bibs on sale only', async () => {
		const events = await fetchApprovedPublicEventsWithBibs(true)
		const bibsOf = (eventId: string) => {
			const event = events.find(({ id }) => id === eventId)
			return event?.expand?.bibs_via_eventId?.map(({ id }) => id).sort()
		}

		expect(bibsOf(VISIBLE_BIB.eventId)).toEqual(['demobib00000004', 'demobib00000005', 'demobib00000006'])
		// The third bib of the first event is sold
		expect(bibsOf('demoevent000001')).toEqual(['demobib00000001', 'demobib00000002'])
		expect(bibsOf(LOCKED_BIB.eventId)).toEqual([])
		expect(bibsOf(PRIVATE_BIB.eventId)).toEqual([])

		const ids = events.map(({ id }) => id)
		expect(ids).toContain(NO_DEADLINE_FUTURE_EVENT)
		expect(ids).not.toContain(PAST_BIB.eventId)
		expect(ids).not.toContain(NO_DEADLINE_PAST_EVENT)

		const dates = events.map(({ eventDate }) => String(eventDate))
		expect(dates).toEqual([...dates].sort())
		const shown = events.find(({ id }) => id === VISIBLE_BIB.eventId)
		expect(shown?.expand?.organizer?.id).toBe(LOGO_ORGANIZER_ID)
		expect(shown?.expand?.bibs_via_eventId?.[0]?.expand?.sellerUserId.firstName).toBeTruthy()
	})
})

describe('the clean-up of each marketplace visit', () => {
	it('withdraws the bibs of the events that are over, and those only', async () => {
		await createBib('e2ebibover00001', PAST_BIB.eventId, { lockedAt: inHours(0) })
		await createBib('e2ebibover00002', NO_DEADLINE_PAST_EVENT)
		await createBib('e2ebibsold00001', PAST_BIB.eventId, { status: 'sold' })
		await createBib('e2ebibopen00001', VISIBLE_BIB.eventId)

		// Limited to one seller: the past bib of the seed belongs to another one
		await updateExpiredBibsToWithdrawn(SELLER)

		expect(await bib('e2ebibover00001')).toMatchObject({ status: 'withdrawn', lockedAt: '' })
		expect((await bib('e2ebibover00002')).status).toBe('withdrawn')
		expect((await bib('e2ebibsold00001')).status).toBe('sold')
		expect((await bib('e2ebibopen00001')).status).toBe('available')
	})

	it('unlocks a bib locked for more than five minutes, and leaves a recent lock', async () => {
		await createBib('e2ebiblock00001', VISIBLE_BIB.eventId, { lockedAt: inHours(-0.1) })
		await createBib('e2ebiblock00002', VISIBLE_BIB.eventId, { lockedAt: inHours(-0.05) })

		expect(await unlockExpiredBibs()).toBeGreaterThanOrEqual(1)

		expect((await bib('e2ebiblock00001')).lockedAt).toBe('')
		expect((await bib('e2ebiblock00002')).lockedAt).not.toBe('')
	})
})
