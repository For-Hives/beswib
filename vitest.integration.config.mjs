import { defineConfig } from 'vitest/config'

import { requireLocalBase } from './e2e/local-base.mjs'
import unit from './vitest.config.mjs'

// The queries of the public pages against the throwaway PocketBase of e2e/pocketbase.mjs, which must be
// running. Apart from the unit tests, whose setup keeps every connection simulated.
requireLocalBase()

export default defineConfig({
	test: { include: ['e2e/integration/**/*.test.ts'], environment: 'node' },
	resolve: unit.resolve,
})
