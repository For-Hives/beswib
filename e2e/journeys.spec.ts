import { createClient } from '../scripts/archive/pocketbase-admin.mjs'
import { requireLocalBase } from './local-base.mjs'
import { LOCKED_BIB, PAST_BIB, PRIVATE_BIB, VISIBLE_BIB } from './seed-data.mjs'
import { expect, test, waitForHydration } from './test'

const base = createClient({ url: requireLocalBase(), token: process.env.POCKETBASE_TOKEN ?? '' })
const bibPath = (id: string) => `/api/collections/bibs/records/${id}`

test('from the marketplace to a bib: the ones on sale are there, the others are not', async ({ page }) => {
	// Every visit of the marketplace withdraws the first and unlocks the second five minutes later: another
	// test, or the time since the seed, may have done it already
	await base.patch(bibPath(PAST_BIB.id), { status: 'available' })
	await base.patch(bibPath(LOCKED_BIB.id), { lockedAt: new Date().toISOString() })

	await page.goto('/en/marketplace')
	await waitForHydration(page)
	const link = page.locator(`a[href="/en/marketplace/${VISIBLE_BIB.id}"]`)
	await expect(link).toBeVisible()
	for (const { id, eventName } of [PAST_BIB, LOCKED_BIB, PRIVATE_BIB]) {
		await expect(page.locator(`a[href="/en/marketplace/${id}"]`)).toHaveCount(0)
		await expect(page.getByText(eventName)).toHaveCount(0)
	}
	expect(await base.get(bibPath(PAST_BIB.id))).toMatchObject({ status: 'withdrawn' })

	await link.click()
	await expect(page).toHaveURL(new RegExp(`/en/marketplace/${VISIBLE_BIB.id}$`))
	await expect(page.getByRole('heading', { level: 1 })).toContainText(VISIBLE_BIB.eventName)
	await expect(page.getByText(VISIBLE_BIB.location).filter({ visible: true }).first()).toBeVisible()
})

test.describe('contact form', () => {
	// The page logs the refusal the test is after
	test.use({ expectedError: 'Contact submit failed: Captcha verification failed' })

	test('reaches the server, which asks for the anti-robot check', async ({ page }) => {
		await page.goto('/en/contact')
		await waitForHydration(page)
		const consent = page.getByRole('button', { name: 'Reject All' })
		await consent.click()
		await expect(consent).toBeHidden()

		await page.getByLabel('Your name').fill('Camille Fictive')
		await page.getByLabel('Your email').fill('camille@example.com')
		await page.getByLabel('Your message').fill('Is this race real?')
		await page.getByRole('button', { name: 'Send Message' }).click()

		// Without TURNSTILE_SECRET_KEY the server refuses every message, and calls nobody
		await expect(page.getByText('The anti-robot check failed.')).toBeVisible()
	})
})

for (const path of ['/en/admin', '/en/dashboard']) {
	test(`${path} sends a signed-out visitor to the sign-in page, with the way back`, async ({ page, baseURL }) => {
		await page.goto(path)

		const url = new URL(page.url())
		expect(url.pathname).toBe('/en/auth/sign-in')
		expect(url.searchParams.get('redirect_url')).toBe(`${baseURL}${path}`)
		await waitForHydration(page)
	})
}
