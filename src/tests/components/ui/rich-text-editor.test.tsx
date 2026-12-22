import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RichTextEditor } from '@/components/ui/rich-text-editor'

// The editor of the blog articles, with the real tiptap: the admin pages need a session, so nothing else runs
// it before an update of tiptap is merged. What it hands to onChange is what the site publishes.

const ARTICLE = [
	'<h2>Before the race</h2>',
	'<p style="text-align: center">Eat <strong>early</strong>, <em>drink</em>, <u>rest</u> and <a href="https://example.com/plan">plan</a>.</p>',
	'<ul><li><p>Shoes</p></li><li><p>Bib</p></li></ul>',
	'<img src="https://example.com/start.png" alt="Start">',
].join('')

// jsdom has no layout: the editor measures the selection to scroll to it
Range.prototype.getClientRects = () => [] as unknown as DOMRectList
Range.prototype.getBoundingClientRect = () => new DOMRect()

let container: HTMLElement
let root: Root

beforeEach(() => {
	vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
	container = document.body.appendChild(document.createElement('div'))
	root = createRoot(container)
})

afterEach(async () => {
	await act(async () => root.unmount())
	container.remove()
	vi.unstubAllGlobals()
})

/** Keeps the content, as the article forms do. */
function Form({ initial, onChange }: Readonly<{ initial: string; onChange: (html: string) => void }>) {
	const [content, setContent] = useState(initial)
	return (
		<RichTextEditor
			content={content}
			onChange={html => {
				onChange(html)
				setContent(html)
			}}
		/>
	)
}

async function mount(content: string) {
	const onChange = vi.fn<(html: string) => void>()
	await act(async () => root.render(<Form initial={content} onChange={onChange} />))
	return onChange
}

const click = (title: string) =>
	act(async () => container.querySelector<HTMLButtonElement>(`button[title="${title}"]`)?.click())

describe('RichTextEditor', () => {
	it('shows an existing article with everything the toolbar can write', async () => {
		await mount(ARTICLE)

		const editor = container.querySelector('.ProseMirror')
		expect(editor?.getAttribute('contenteditable')).toBe('true')
		expect(editor?.querySelector('h2')?.textContent).toBe('Before the race')
		expect(editor?.querySelector('p')?.style.textAlign).toBe('center')
		for (const [tag, text] of [
			['strong', 'early'],
			['em', 'drink'],
			['u', 'rest'],
			['a[href="https://example.com/plan"]', 'plan'],
		]) {
			expect(editor?.querySelector(tag)?.textContent).toBe(text)
		}
		expect([...(editor?.querySelectorAll('ul li') ?? [])].map(item => item.textContent)).toEqual(['Shoes', 'Bib'])
		expect(editor?.querySelector('img')?.getAttribute('src')).toBe('https://example.com/start.png')
	})

	it('hands over the HTML of what the toolbar changes, the rest untouched', async () => {
		const onChange = await mount(ARTICLE)

		await click('Heading 3')
		await click('Align Right')

		const html = document.createElement('div')
		html.innerHTML = onChange.mock.lastCall?.[0] ?? ''
		expect(html.querySelector('h3')?.textContent).toBe('Before the race')
		expect(html.querySelector('h3')?.style.textAlign).toBe('right')
		expect(html.querySelector('p')?.textContent).toBe('Eat early, drink, rest and plan.')
		expect(html.querySelector('p')?.style.textAlign).toBe('center')
		expect(html.querySelectorAll('ul li')).toHaveLength(2)
		expect(html.querySelector('a')?.getAttribute('href')).toBe('https://example.com/plan')
		expect(html.querySelector('img')?.getAttribute('alt')).toBe('Start')
	})

	it('undoes and redoes', async () => {
		const onChange = await mount('<p>One line</p>')
		// The editor may keep an empty paragraph after the last block
		const html = (block: string) => expect.stringMatching(new RegExp(`^${block}(<p></p>)?$`))

		await click('Heading 1')
		expect(onChange).toHaveBeenLastCalledWith(html('<h1>One line</h1>'))
		await click('Undo (Ctrl+Z)')
		expect(onChange).toHaveBeenLastCalledWith(html('<p>One line</p>'))
		await click('Redo (Ctrl+Y)')
		expect(onChange).toHaveBeenLastCalledWith(html('<h1>One line</h1>'))
	})
})
