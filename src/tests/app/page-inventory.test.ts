// @vitest-environment node
import { globSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'

import { describe, expect, it } from 'vitest'

import { PAGES, SIGNED_IN_PAGES } from '../../../e2e/pages'

// A page nobody opens before a merge can break without a red check: every page.tsx is opened by
// e2e/public-pages.spec.ts or, when it asks for an account, by e2e/signed-in.spec.ts.

const LOCALIZED = resolve(process.cwd(), 'src/app/[locale]')

const routes = globSync('**/page.tsx', { cwd: resolve(process.cwd(), 'src/app') })
	.map(file => relative(LOCALIZED, resolve(process.cwd(), 'src/app', dirname(file))))
	.map(route => `/${route.split(sep).join('/')}`)
	.sort()

const opened = [...new Set(PAGES.map(({ route }) => route)), ...SIGNED_IN_PAGES.map(({ route }) => route)]

describe('the pages of the app', () => {
	it('are all opened in a browser', () => {
		expect(routes.length).toBeGreaterThan(30)
		expect(routes.filter(route => !opened.includes(route))).toEqual([])
	})

	it('are what the two lists name, each in one of them', () => {
		expect(opened.filter(route => !routes.includes(route))).toEqual([])
		expect(opened).toHaveLength(new Set(opened).size)
	})
})
