// @vitest-environment node
import PocketBase from 'pocketbase'
import { describe, expect, it, vi } from 'vitest'

// The server shares one PocketBase client (src/lib/services/pocketbase.ts) that holds the static admin token.
// Since pocketbase 0.29 the SDK clears its auth store on any 401 response unless told otherwise: a single
// refused request would leave every following request of the server without the admin token until the next
// restart. The requests below never reach the network: each one is answered by the fetch it is given.

const unauthorized = () =>
	Promise.resolve(
		new Response(JSON.stringify({ status: 401, message: 'Unauthorized.', data: {} }), {
			status: 401,
			headers: { 'content-type': 'application/json' },
		})
	)

describe('PocketBase admin client', () => {
	it('keeps the admin token after a 401 response', async () => {
		vi.resetModules()
		vi.stubEnv('POCKETBASE_TOKEN', 'admin-token')
		const { pb } = await import('@/lib/services/pocketbase')
		expect(pb.authStore.token).toBe('admin-token')

		await expect(pb.collection('events').getList(1, 1, { fetch: unauthorized })).rejects.toMatchObject({ status: 401 })

		expect(pb.authStore.token).toBe('admin-token')
	})

	it('never schedules a refresh of the static token', async () => {
		const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
		const exp = Math.floor(Date.now() / 1000) + 3600
		const token = `${encode({ alg: 'HS256' })}.${encode({ exp, type: 'auth', collectionId: 'admins' })}.fake`
		vi.useFakeTimers()
		try {
			vi.resetModules()
			vi.stubEnv('POCKETBASE_TOKEN', token)
			const { pb } = await import('@/lib/services/pocketbase')
			expect(pb.authStore.isValid).toBe(true)
			expect(vi.getTimerCount()).toBe(0)

			// What the default of the SDK does, so that the check above cannot pass for nothing
			new PocketBase('http://pocketbase.test').authStore.save(token, null)
			expect(vi.getTimerCount()).toBe(1)
		} finally {
			vi.useRealTimers()
		}
	})

	it('would lose it with the default of the SDK', async () => {
		const client = new PocketBase('http://pocketbase.test')
		client.authStore.save('admin-token', null)

		await expect(client.collection('events').getList(1, 1, { fetch: unauthorized })).rejects.toMatchObject({
			status: 401,
		})

		expect(client.authStore.token).toBe('')
	})
})
