// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { GET } from '@/app/api/health/route'

// What Coolify asks before it sends traffic to a new container: a small fixed answer, nothing else
describe('GET /api/health', () => {
	it('answers 200 with a fixed body, never cached', async () => {
		const response = GET()

		expect(response.status).toBe(200)
		expect(response.headers.get('cache-control')).toBe('no-store')
		expect(await response.text()).toBe('{"status":"ok"}')
	})
})
