import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAddressAutocomplete } from '@/hooks/useAddressAutocomplete'
import type { NominatimResult } from '@/lib/utils/nominatim'

const FOUND = { place_id: 1, display_name: 'Rue de la Dune' } as NominatimResult

let hook: ReturnType<typeof useAddressAutocomplete>
function Field() {
	hook = useAddressAutocomplete()
	return null
}

describe('useAddressAutocomplete', () => {
	let root: Root
	let answer: (results: NominatimResult[]) => void
	const fetchMock = vi.fn()

	const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

	beforeEach(() => {
		vi.useFakeTimers()
		vi.stubGlobal('fetch', fetchMock)
		fetchMock.mockReset().mockImplementation(
			() =>
				new Promise(resolve => {
					answer = results => resolve({ ok: true, json: async () => results })
				})
		)
		root = createRoot(document.createElement('div'))
		act(() => root.render(<Field />))
	})

	afterEach(() => {
		act(() => root.unmount())
		vi.unstubAllGlobals()
		vi.useRealTimers()
	})

	it('asks once, one second after the last key', async () => {
		act(() => hook.search('12 rue de'))
		await wait(900)
		act(() => hook.search('12 rue de la'))
		await wait(900)
		expect(fetchMock).not.toHaveBeenCalled()

		await wait(100)
		expect(fetchMock).toHaveBeenCalledOnce()
		expect(fetchMock.mock.calls[0][0]).toContain('q=12%20rue%20de%20la&')
	})

	it('drops the search still to come once a suggestion is chosen', async () => {
		act(() => hook.search('12 rue de la'))
		act(() => hook.selectSuggestion(FOUND))
		await wait(5000)
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it('ignores an answer that arrives after the choice, and stops waiting for it', async () => {
		act(() => hook.search('12 rue de la'))
		await wait(1000)
		expect(hook.isLoading).toBe(true)

		act(() => hook.selectSuggestion(FOUND))
		answer([FOUND])
		await wait(0)
		expect(hook).toMatchObject({ isLoading: false, showSuggestions: false, suggestions: [] })
	})
})
