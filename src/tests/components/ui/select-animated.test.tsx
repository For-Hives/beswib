import { type ReactNode, Suspense, useLayoutEffect } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SelectAnimated } from '@/components/ui/select-animated'

const OPTIONS = [
	{ value: 'female', label: 'Female' },
	{ value: 'other', label: 'Other' },
]

const findButton = (label: string) =>
	[...document.querySelectorAll('button')].find(({ textContent }) => textContent === label)

/** Runs once React answers the clicks, before the effects of the components, which come later. */
function OnceClickable({ run }: Readonly<{ run: () => void }>) {
	useLayoutEffect(() => queueMicrotask(run), [run])
	return null
}

describe('SelectAnimated', () => {
	let root: Root

	// As the pages do: written by the server, then taken over by React inside a Suspense boundary, which it does at its
	// lowest priority. No act(): it would run the effects at once, and their delay is what the second test is about.
	const show = (onceClickable: () => void) => {
		const page: ReactNode = (
			<Suspense>
				<SelectAnimated onValueChange={() => {}} options={OPTIONS} value="female" />
				<OnceClickable run={onceClickable} />
			</Suspense>
		)
		const container = document.createElement('div')
		container.innerHTML = renderToString(page)
		document.body.append(container)
		root = hydrateRoot(container, page)
	}

	// Without its place, the list lies at the end of the page, under the layer that closes it: no choice can be clicked
	const expectListInPlace = async () => {
		await vi.waitFor(() => expect(findButton('Other')).toBeDefined())
		const list = findButton('Other')?.parentElement
		expect(list?.style.position).toBe('fixed')
		expect(list?.style.zIndex).toBe('9999')
	}

	afterEach(() => {
		root.unmount()
		document.body.replaceChildren()
	})

	it('places its list over the page', async () => {
		show(() => setTimeout(() => findButton('Female')?.click(), 100))
		await expectListInPlace()
	})

	it('places its list when the click comes before the effects of the first render', async () => {
		show(() => findButton('Female')?.click())
		await expectListInPlace()
	})
})
