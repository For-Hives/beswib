// @vitest-environment node
import { globSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'

import { describe, expect, it } from 'vitest'

import { NOT_OPENED, PAGES } from '../../../e2e/pages'

// A page nobody opens before a merge can break without a red check: every page.tsx is opened by
// e2e/public-pages.spec.ts, or listed with the reason why it is not.

const LOCALIZED = resolve(process.cwd(), 'src/app/[locale]')

const routes = globSync('**/page.tsx', { cwd: resolve(process.cwd(), 'src/app') })
	.map(file => relative(LOCALIZED, resolve(process.cwd(), 'src/app', dirname(file))))
	.map(route => `/${route.split(sep).join('/')}`)
	.sort()

const opened = new Set(PAGES.map(({ route }) => route))

describe('the pages of the app', () => {
	it('are all opened in a browser, or left out for a reason', () => {
		expect(routes.length).toBeGreaterThan(30)
		expect(routes.filter(route => !opened.has(route) && NOT_OPENED[route] == null)).toEqual([])
	})

	it('are what the two lists name, each in one of them', () => {
		const listed = [...opened, ...Object.keys(NOT_OPENED)]

		expect(listed.filter(route => !routes.includes(route))).toEqual([])
		expect(listed).toHaveLength(new Set(listed).size)
	})
})
