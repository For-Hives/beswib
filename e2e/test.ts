import { test as base, expect, type Page, type Route } from '@playwright/test'

import { requireLocalBase } from './local-base.mjs'

const BASE_ORIGIN = requireLocalBase()

// The services the pages call, answered here: the checks send nothing outside and depend on nobody. Blocking
// them would show errors no visitor sees. Any other host fails the test: add it here once it is expected.
const json = (body: unknown) => ({ json: body, headers: { 'access-control-allow-origin': '*' } })
const script = (body: string) => ({ contentType: 'text/javascript', body })
const THIRD_PARTIES: Record<string, Parameters<Route['fulfill']>[0]> = {
	// The host the made-up Clerk key names. The library never loads: the account forms stay on their spinner
	'clerk.example.test': script(''),
	'umami.wadefade.fr': script(''),
	// A Turnstile that hands out a token at once, as the real one does for most visitors
	'challenges.cloudflare.com': script(`window.turnstile = {
		render: (element, options) => { setTimeout(() => options.callback('e2e-token')); return 'e2e' },
		reset: () => {},
		remove: () => {},
	}`),
	// The profile form: the flag of the phone number. The address suggestions (nominatim.openstreetmap.org) are left
	// out on purpose: opening a page must not ask for them, only the test that types an address answers them
	'cdnjs.cloudflare.com': { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' },
	'latest.currency-api.pages.dev': json({ date: '2026-01-01', eur: { eur: 1, usd: 1.1, ron: 5, krw: 1600 } }),
}

async function answer(route: Route, siteOrigin: string, problems: string[]) {
	const url = new URL(route.request().url())
	if (url.origin === siteOrigin) {
		// next.config.ts lists the hosts next/image reads, and this base is not one of them: its files come
		// straight from it. The site's own images go through the real optimizer.
		const source = url.pathname === '/_next/image' ? (url.searchParams.get('url') ?? '') : ''
		if (source.startsWith(`${BASE_ORIGIN}/`)) return route.fulfill({ response: await route.fetch({ url: source }) })
		return route.continue()
	}
	if (url.origin === BASE_ORIGIN) return route.continue()

	const known = THIRD_PARTIES[url.hostname]
	if (known != null) return route.fulfill(known)
	problems.push(`request to an unexpected host: ${url.href}`)
	return route.abort()
}

interface Fixtures {
	/** The console error a test provokes on purpose, by the start of its text */
	expectedError: string
	problems: string[]
}

/**
 * The browser every test starts from: the third parties are answered, and at the end the test fails if the page
 * logged an error, threw one, got a 4xx or a 5xx, or asked an unknown host for something.
 */
export const test = base.extend<Fixtures>({
	expectedError: ['', { option: true }],
	problems: [
		async ({ context, baseURL, expectedError }, use) => {
			const problems: string[] = []
			const siteOrigin = new URL(baseURL ?? '').origin
			await context.route('**/*', route => answer(route, siteOrigin, problems))
			// The dialog about Minemories opens on its own after a few seconds, over the page
			await context.addInitScript(() => {
				// The blank page a tab starts from has no storage
				if (window.location.protocol !== 'http:') return
				window.localStorage.setItem('beswib.minemories-promo', JSON.stringify({ until: Date.now() + 86_400_000 }))
			})
			// The account pages draw mountains with a WebGL shader at every frame. Without a graphics card the processor
			// does it, and the whole browser stops drawing for seconds, the pages of the next tests included. The first
			// picture is enough to see that the shader compiles.
			await context.addInitScript(() => {
				const draw = WebGL2RenderingContext.prototype.drawElements
				let drawn = false
				WebGL2RenderingContext.prototype.drawElements = function (...args) {
					if (!drawn) draw.apply(this, args)
					drawn = true
				}
			})
			context.on('console', message => {
				if (message.type() !== 'error') return
				if (expectedError !== '' && message.text().startsWith(expectedError)) return
				problems.push(`console: ${message.text()}`)
			})
			context.on('weberror', error => problems.push(`exception: ${error.error().message}`))
			context.on('response', response => {
				if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`)
			})

			await use(problems)
			expect(problems).toEqual([])
		},
		{ auto: true },
	],
})

/** The card that says the project is archived only shows once React runs in the page. */
export async function waitForHydration(page: Page) {
	await expect(page.getByRole('complementary', { name: /^(Archived project|Projet archivé)$/ })).toBeVisible()
}

/** Closes the cookie banner, which lies over the bottom of the page and takes the clicks meant for it. */
export async function refuseCookies(page: Page) {
	const refuse = page.getByRole('button', { name: 'Reject All' })
	await refuse.click()
	await expect(refuse).toBeHidden()
}

export { expect }
