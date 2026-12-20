// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST } from '@/app/api/monitoring/route'

// The browser SDK relays its envelopes through /api/monitoring, a route open to anyone. A body past
// 1 MiB is refused before it is read in full, and never reaches Sentry.

const ENDPOINT = 'https://beswib.test/api/monitoring'
const LIMIT = 1024 * 1024

const envelope = (size: number) => `{"event_id":"0"}\n{"type":"event"}\n${'x'.repeat(size)}`

// A body that arrives in pieces, without Content-Length, as a chunked upload does
function chunkedBody(totalBytes: number, chunkBytes = 64 * 1024) {
	let sent = 0
	return new ReadableStream<Uint8Array>({
		pull(controller) {
			if (sent >= totalBytes) {
				controller.close()
				return
			}
			const size = Math.min(chunkBytes, totalBytes - sent)
			sent += size
			controller.enqueue(new Uint8Array(size).fill(120))
		},
	})
}

const upstream = vi.fn<typeof fetch>()

beforeEach(() => {
	vi.stubEnv('SENTRY_DSN', 'https://publickey@o0.ingest.sentry.test/42')
	vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', undefined)
	upstream.mockReset().mockResolvedValue(new Response(null, { status: 200 }))
	vi.stubGlobal('fetch', upstream)
})

afterEach(() => {
	vi.unstubAllEnvs()
	vi.unstubAllGlobals()
})

describe('POST /api/monitoring', () => {
	it('relays an ordinary envelope to Sentry', async () => {
		const body = envelope(2_000)
		const response = await POST(
			new Request(ENDPOINT, { method: 'POST', headers: { 'content-type': 'text/plain' }, body })
		)

		expect(response.status).toBe(200)
		expect(upstream).toHaveBeenCalledTimes(1)
		const [url, init] = upstream.mock.calls[0]
		expect(String(url)).toBe('https://o0.ingest.sentry.test/api/42/envelope/?sentry_key=publickey&sentry_version=7')
		expect(init?.body).toBe(body)
	})

	it('refuses a body announced past the limit, without reaching Sentry', async () => {
		const body = envelope(LIMIT + 1)
		const response = await POST(
			new Request(ENDPOINT, {
				method: 'POST',
				headers: { 'content-length': String(Buffer.byteLength(body)) },
				body,
			})
		)

		expect(response.status).toBe(413)
		expect(upstream).not.toHaveBeenCalled()
	})

	it('refuses a body that goes past the limit without announcing its size', async () => {
		const response = await POST(
			new Request(ENDPOINT, { method: 'POST', body: chunkedBody(LIMIT * 3), duplex: 'half' } as RequestInit)
		)

		expect(response.status).toBe(413)
		expect(upstream).not.toHaveBeenCalled()
	})

	it('still relays a body just under the limit', async () => {
		const response = await POST(
			new Request(ENDPOINT, { method: 'POST', body: chunkedBody(LIMIT), duplex: 'half' } as RequestInit)
		)

		expect(response.status).toBe(200)
		expect(upstream).toHaveBeenCalledTimes(1)
	})
})

describe('POST /api/monitoring without a DSN', () => {
	it('answers 204 and relays nothing', async () => {
		vi.stubEnv('SENTRY_DSN', undefined)
		const response = await POST(new Request(ENDPOINT, { method: 'POST', body: envelope(10) }))

		expect(response.status).toBe(204)
		expect(upstream).not.toHaveBeenCalled()
	})
})
