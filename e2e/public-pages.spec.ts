import type { Page } from '@playwright/test'

import { PAGES } from './pages'
import { expect, test, waitForHydration } from './test'

/** Goes down the page one screen at a time, as a visitor does: what loads or appears on the way does so. */
async function scrollThrough(page: Page) {
	await page.evaluate(async () => {
		const pause = () => new Promise(done => setTimeout(done, 100))
		for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight) {
			window.scrollTo({ top: y, behavior: 'instant' })
			await pause()
		}
	})
}

/** The images that have failed, or that are still on their way although the visitor has gone past them. */
function unfinishedImages(page: Page) {
	return page.evaluate(() =>
		[...document.images]
			.filter(image => {
				const { width, left, right } = image.getBoundingClientRect()
				const onScreen = width > 0 && right > 0 && left < window.innerWidth
				return image.complete ? image.currentSrc !== '' && image.naturalWidth === 0 : onScreen
			})
			.map(image => image.currentSrc || image.src)
	)
}

for (const { path, title, h1, text = [], waitsForClerk, noindex, desktopOnly } of PAGES) {
	test(path, async ({ page, isMobile }) => {
		test.skip(isMobile && desktopOnly === true, 'the English page is the one checked on a phone')

		const response = await page.goto(path)
		// The not-found page too: loading.tsx has started the answer by the time notFound() is called
		expect(response?.status()).toBe(200)

		if (title != null) await expect(page).toHaveTitle(title)
		if (h1 != null) await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(h1)
		for (const part of text) await expect(page.getByText(part).filter({ visible: true }).first()).toBeVisible()
		if (waitsForClerk) await expect(page.locator('.animate-spin').first()).toBeVisible()
		const noindexTags = page.locator('meta[name="robots"][content*="noindex"]')
		if (noindex) await expect(noindexTags.first()).toBeAttached()
		else await expect(noindexTags).toHaveCount(0)

		await waitForHydration(page)
		await scrollThrough(page)
		await expect.poll(() => unfinishedImages(page)).toEqual([])
		if (isMobile) {
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
			expect(overflow, 'pixels the page overflows by, sideways').toBeLessThanOrEqual(0)
		}
	})
}
