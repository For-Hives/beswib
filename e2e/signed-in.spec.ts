import type { Locator, Page } from '@playwright/test'

import { createClient } from '../scripts/archive/pocketbase-admin.mjs'
import { offerSignIn, PASSWORD, signIn } from './clerk'
import { requireLocalBase } from './local-base.mjs'
import { SIGNED_IN_PAGES } from './pages'
import { ADMIN, ADMIN_ID, BUYER, SELLER } from './seed-data.mjs'
import { expect, refuseCookies, test, waitForHydration } from './test'

const base = createClient({ url: requireLocalBase(), token: process.env.POCKETBASE_TOKEN ?? '' })

/** Playwright calls an element visible even when an animation left it, or a parent, transparent. */
async function expectShown(locator: Locator) {
	await expect(locator).toBeVisible()
	await expect
		.poll(() =>
			locator.evaluate(element => {
				let opacity = 1
				for (let node: Element | null = element; node != null; node = node.parentElement) {
					opacity *= Number(getComputedStyle(node).opacity)
				}
				return opacity
			})
		)
		.toBeGreaterThan(0.99)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

for (const { path, account, h1, text } of SIGNED_IN_PAGES) {
	test(path, async ({ page, context, baseURL }) => {
		await signIn(context, account, baseURL)
		const response = await page.goto(path)
		expect(response?.status()).toBe(200)
		await expect(page).toHaveURL(new RegExp(`${path}$`))

		if (h1 != null) await expectShown(page.getByRole('heading', { level: 1, name: h1, exact: true }))
		for (const part of text) await expectShown(page.getByText(part).filter({ visible: true }).first())
		await waitForHydration(page)
	})
}

test('the back-office stays closed to an account that is not an administrator', async ({ page, context, baseURL }) => {
	await signIn(context, SELLER, baseURL)
	await page.goto('/en/admin')
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Page not found')
})

test('the sign-in form refuses a wrong password, then goes back to the page asked for', async ({ page, context }) => {
	await offerSignIn(context, BUYER)
	await page.goto('/en/profile')
	await expect(page).toHaveURL(/\/en\/auth\/sign-in\?redirect_url=/)

	await page.getByLabel('Email address').fill(BUYER.email)
	await page.getByLabel('Password', { exact: true }).fill('wrong-password-1')
	await button(page, 'Sign in').click()
	await expectShown(page.getByText('Incorrect password').first())

	await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
	await button(page, 'Sign in').click()
	await expect(page).toHaveURL(/\/en\/profile$/)
	await expectShown(page.getByRole('heading', { level: 1, name: 'My Profile' }))
})

test('the account menu opens, closes, leads to a page and signs out', async ({ page, context, baseURL }) => {
	await signIn(context, ADMIN, baseURL)
	await page.goto('/en/faq')
	await waitForHydration(page)
	const menu = page.getByRole('navigation').getByRole('button', { name: 'Dashboard', exact: true })
	await menu.click()
	for (const name of ['Profile', 'Buy a Bib', 'Sell a Bib', 'Sign Out', 'Admin']) await expectShown(button(page, name))

	await page.getByRole('heading', { level: 1 }).click()
	await expect(button(page, 'Profile')).toHaveCount(0)

	await menu.click()
	await button(page, 'Admin').click()
	await expect(page).toHaveURL(/\/en\/admin$/)
	await expectShown(page.getByRole('heading', { level: 1, name: 'Admin Dashboard' }))
	await expect(button(page, 'Profile')).toHaveCount(0)

	await menu.click()
	await button(page, 'Sign Out').click()
	await expectShown(page.getByRole('navigation').getByRole('link', { name: 'Sign In', exact: true }))
	await page.goto('/en/admin')
	await expect(page).toHaveURL(/\/en\/auth\/sign-in/)
})

test.describe('animated lists', () => {
	test('a list opens over the page, takes the choice and gives the page back', async ({ page, context, baseURL }) => {
		await signIn(context, ADMIN, baseURL)
		await page.goto('/en/admin/event')
		await waitForHydration(page)
		await refuseCookies(page)
		// The last event of the seed, by date: not among the first ten
		const lastEvent = page.getByText('Triathlon de la Baie Fantôme')
		await expectShown(page.getByText('Course Déjà Courue'))
		await expect(lastEvent).toHaveCount(0)

		await button(page, '10').click()
		for (const size of ['5', '25', '50']) await expectShown(button(page, size))
		await button(page, '25').click()
		await expectShown(lastEvent)
		await expect(button(page, '50')).toHaveCount(0)

		// What the list covers the page with is gone too: it would take this click
		await button(page, '25').click()
		await expectShown(button(page, '50'))
	})

	test('a list opens on the side of its button where all its choices fit', async ({ page, context, baseURL }) => {
		await signIn(context, ADMIN, baseURL)
		await page.goto('/en/admin/event')
		await waitForHydration(page)
		await refuseCookies(page)
		// The rows arrive after the page and push the button down: wait for them before placing it.
		await expectShown(page.getByText('Course Déjà Courue'))
		const trigger = button(page, '10')

		for (const [block, side] of [
			['center', 'below'],
			['end', 'above'],
		] as const) {
			await trigger.evaluate((element, to) => element.scrollIntoView({ block: to, behavior: 'instant' }), block)
			const { y } = (await trigger.boundingBox()) ?? { y: Number.NaN }
			await trigger.click()
			for (const size of ['5', '25', '50']) {
				await expectShown(button(page, size))
				await expect(button(page, size)).toBeInViewport({ ratio: 1 })
				const choice = (await button(page, size).boundingBox()) ?? { y: Number.NaN }
				expect(choice.y > y ? 'below' : 'above').toBe(side)
			}
			// The list repeats the current choice: the last button of that name is in it
			await button(page, '10').last().click()
			await expect(button(page, '50')).toHaveCount(0)
		}
	})

	test('the profile form keeps what is chosen in a list', async ({ page, context, baseURL }) => {
		await base.patch(`/api/collections/users/records/${ADMIN_ID}`, { gender: 'female' })
		await signIn(context, ADMIN, baseURL)
		await page.goto('/en/profile')
		await waitForHydration(page)
		await refuseCookies(page)

		await button(page, 'Female').click()
		await button(page, 'Other').click()
		await expect(button(page, 'Female')).toHaveCount(0)
		await button(page, 'Save Profile').click()
		await expectShown(page.getByText('Profile Saved'))

		await page.reload()
		await expectShown(button(page, 'Other'))
	})
})

test('the saved address stays here, only what is typed in the field is looked up', async ({
	page,
	context,
	baseURL,
}) => {
	const lookedUp: (string | null)[] = []
	await context.route('https://nominatim.openstreetmap.org/**', route => {
		lookedUp.push(new URL(route.request().url()).searchParams.get('q'))
		return route.fulfill({
			headers: { 'access-control-allow-origin': '*' },
			json: [
				{
					place_id: 1,
					display_name: '12, Rue de la Dune, Nullepart-sur-Mer, 99999, France',
					address: {
						house_number: '12',
						road: 'Rue de la Dune',
						city: 'Nullepart-sur-Mer',
						postcode: '99999',
						country: 'France',
					},
				},
			],
		})
	})
	// The field waits one second after the last key before it asks
	const waitPastTheDelay = () => page.waitForTimeout(2500)

	await signIn(context, BUYER, baseURL)
	await page.goto('/en/profile')
	await waitForHydration(page)
	await refuseCookies(page)
	const address = page.getByLabel('Street Address')
	await expect(address).toHaveValue(/^\d+ rue de l'Exemple$/)
	await waitPastTheDelay()
	expect(lookedUp).toEqual([])

	// The suggestions only show while one of these is missing
	for (const label of ['Postal Code', 'City', 'Country']) await page.getByLabel(label, { exact: true }).fill('')
	await address.fill('')
	await address.pressSequentially('12 rue de la Dune', { delay: 30 })
	await button(page, '12, Rue de la Dune, Nullepart-sur-Mer, 99999, France France').click()
	await expect(address).toHaveValue('12 Rue de la Dune')
	await expect(page.getByLabel('Postal Code', { exact: true })).toHaveValue('99999')
	await expect(page.getByLabel('City', { exact: true })).toHaveValue('Nullepart-sur-Mer')
	await expect(page.getByLabel('Country', { exact: true })).toHaveValue('France')
	await waitPastTheDelay()
	expect(lookedUp).toEqual(['12 rue de la Dune'])
})

test('an article is created with the picture chosen last', async ({ page, context, baseURL }) => {
	const title = `Course fictive ${Date.now()}`
	await signIn(context, ADMIN, baseURL)
	await page.goto('/en/admin/article/create')
	await waitForHydration(page)
	await refuseCookies(page)
	await page.getByLabel('Article Title').fill(title)
	await page.locator('#description').fill('Une course.')
	await page.locator('#extract').fill('Une course inventée.')
	await page.locator('.ProseMirror').fill('Elle ne part jamais.')

	const chooser = page.waitForEvent('filechooser')
	await page.getByText('Upload file', { exact: true }).click()
	await (await chooser).setFiles('public/favicon-96x96.png')
	await expectShown(page.getByText('favicon-96x96.png'))
	await button(page, 'x').click()
	await expect(page.getByText('favicon-96x96.png')).toHaveCount(0)
	await page.locator('#file-upload-handle').setInputFiles('public/beswib.png')
	for (const text of ['beswib.png', 'image/png', /^modified /]) await expectShown(page.getByText(text, { exact: true }))

	await button(page, 'Create Article').click()
	await expectShown(page.getByRole('heading', { level: 1, name: 'Article Created Successfully!' }))
	await button(page, 'Back to Articles').click()
	await expectShown(page.getByText(title, { exact: true }))

	const filter = encodeURIComponent(`title = "${title}"`)
	const { items } = await base.get(`/api/collections/articles/records?expand=image&filter=${filter}`)
	expect(items).toHaveLength(1)
	expect(items[0]).toMatchObject({ isDraft: true, expand: { image: { image: expect.stringMatching(/^beswib/) } } })
})
