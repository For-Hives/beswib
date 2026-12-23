import { defineConfig, devices } from '@playwright/test'

import { CLERK_API_URL, requireLocalBase } from './e2e/local-base.mjs'

// Opens the production build (`next start`) in Chromium, against the throwaway base of e2e/pocketbase.mjs.
// Needs both, with the environment of the build: see .github/workflows/build-test.yml for the order.
requireLocalBase()

const PORT = Number(process.env.E2E_PORT ?? 3100)

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.spec.ts',
	globalTeardown: './e2e/server-log.ts',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: 'list',
	use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
	projects: [
		{ name: 'desktop', use: devices['Desktop Chrome'] },
		{ name: 'mobile', use: devices['Pixel 7'], testMatch: 'public-pages.spec.ts' },
	],
	webServer: [
		{ command: 'node e2e/clerk-api.mjs', url: `${CLERK_API_URL}/v1/jwks`, reuseExistingServer: false },
		{
			// The log goes to a file: e2e/server-log.ts reads it at the end
			command: `node node_modules/next/dist/bin/next start --port ${PORT} > .next/e2e-server.log 2>&1`,
			url: `http://localhost:${PORT}/api/health`,
			// The sessions of the signed-in tests: without it the server would ask the real Clerk
			env: { CLERK_API_URL },
			reuseExistingServer: false,
		},
	],
})
