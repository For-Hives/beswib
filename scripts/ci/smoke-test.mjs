// Smoke test of the production build, run by the CI after `pnpm build`: it starts the build as
// production does (`next start`), asks for the main pages and checks that each one answers with its
// own content, and that the server logged no error meanwhile. A dependency update that builds but
// breaks a page at run time stops here instead of reaching production.
//
//   node scripts/ci/smoke-test.mjs            (after `pnpm build`, with the environment of the build)
//
// The base is the throwaway one of e2e/pocketbase.mjs, and it must be: see e2e/local-base.mjs. The pages
// are opened in a browser afterwards (e2e/public-pages.spec.ts), /en/marketplace included.
//
// SMOKE_PORT picks the port (a free one by default). The process exits with 1 at the first failure.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { resolve } from 'node:path'

import { requireLocalBase } from '../../e2e/local-base.mjs'
import { ARTICLES, VISIBLE_BIB } from '../../e2e/seed-data.mjs'

requireLocalBase()

const STARTUP_TIMEOUT_MS = 60_000
const REQUEST_TIMEOUT_MS = 30_000

// A page that lost its content shows the 404 page instead, which carries this tag (and answers 200)
const NOINDEX = /<meta name="robots" content="noindex/

// What each page must show: its title (metadata, sent even when the page itself fails) and its main
// heading (the page itself: an error in it shows the error page instead, still with a 200 status, the
// loading screen of [locale] having started the answer). Both come from the texts of the site: update
// them here when those texts change. A page that cannot read the base still answers 200 with its
// heading: the events page and the sitemap must also show an event of the base.
const h1 = text => new RegExp(String.raw`<h1[^>]*>(?:<[^>]+>|\s)*` + text)
const pages = [
	{ path: '/api/health', type: 'application/json', body: [/^\{"status":"ok"\}$/] },
	{ path: '/', status: 307, location: /^\/en$/ },
	{
		path: '/en',
		html: 'en',
		body: [/<title>[^<]*Race Bibs[^<]*\| Beswib<\/title>/, h1("Can(?:&#x27;|')t Attend Your Race")],
	},
	{ path: '/fr', html: 'fr', body: [/<title>[^<]*Dossards[^<]*\| Beswib<\/title>/, h1('Un imprévu')] },
	...['es', 'it', 'de', 'ro', 'pt', 'nl', 'ko'].map(locale => ({
		path: `/${locale}`,
		html: locale,
		body: [/<title>[^<]{10,}<\/title>/, h1(String.raw`[^<\s]`)],
	})),
	{
		path: '/en/events',
		html: 'en',
		body: [
			/<title>Running Events[^<]*<\/title>/,
			h1('Browse Running Events'),
			new RegExp(`<h3[^>]*>${VISIBLE_BIB.eventName}</h3>`),
		],
	},
	{ path: '/en/blog', html: 'en', body: [/<title>Blog[^<]*<\/title>/, h1('Blog')] },
	{ path: '/en/faq', html: 'en', body: [/<title>FAQ[^<]*<\/title>/, h1('Everything you need to know about Beswib')] },
	{ path: '/en/contact', html: 'en', body: [/<title>Contact[^<]*<\/title>/, h1("Let(?:&#x27;|')s talk together")] },
	{ path: '/en/legals/terms', html: 'en', body: [/<title>Terms of Service[^<]*<\/title>/, h1('Terms of Service')] },
	{ path: '/robots.txt', type: 'text/plain', body: [/User-agent: \*/] },
	{
		path: '/sitemap.xml',
		type: 'xml',
		body: [/<urlset[\s>]/, /<loc>[^<]+\/en<\/loc>/, new RegExp(`<loc>[^<]+/en/events/${VISIBLE_BIB.eventId}</loc>`)],
	},
	// The images of the shared links
	{ path: '/en/opengraph-image', type: 'image/png' },
	{ path: `/en/events/${VISIBLE_BIB.eventId}/opengraph-image`, type: 'image/png' },
	{ path: `/en/blog/${ARTICLES.en.slug}/opengraph-image`, type: 'image/png' },
]

async function freePort() {
	const server = createServer()
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	const { port } = server.address()
	server.close()
	await once(server, 'close')
	return port
}

const port = Number(process.env.SMOKE_PORT ?? (await freePort()))
const base = `http://127.0.0.1:${port}`

// `next start` in its own process group, so that it goes away with everything it started. Node and
// the Next CLI are named by their path, nothing is looked up in PATH. No --hostname: production does
// not set one either (with 127.0.0.1 the pages hang).
const nextCli = resolve('node_modules/next/dist/bin/next')
const server = spawn(process.execPath, [nextCli, 'start', '--port', String(port)], {
	env: { ...process.env, NODE_ENV: 'production', PORT: String(port) },
	stdio: ['ignore', 'pipe', 'pipe'],
	detached: true,
})
let serverLog = ''
for (const stream of [server.stdout, server.stderr]) {
	stream.setEncoding('utf8')
	stream.on('data', chunk => {
		serverLog += chunk
		process.stdout.write(chunk.replace(/^(?=.)/gm, '  [next] '))
	})
}
let serverExited = false
server.on('exit', () => {
	serverExited = true
})

// SIGTERM lets Next finish the requests in flight; one that hangs would keep it alive, hence SIGKILL
async function stopServer() {
	const signal = name => {
		try {
			process.kill(-server.pid, name)
		} catch {
			// already gone
		}
	}
	if (serverExited) return
	signal('SIGTERM')
	const exited = once(server, 'exit')
	const timeout = new Promise(resolve => setTimeout(resolve, 5_000, 'timeout'))
	if ((await Promise.race([exited, timeout])) === 'timeout') signal('SIGKILL')
}

const failures = []
const fail = (path, message) => {
	failures.push(`${path}: ${message}`)
	console.error(`FAIL ${path}: ${message}`)
}

async function get(path) {
	return fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
}

async function waitUntilUp() {
	const deadline = Date.now() + STARTUP_TIMEOUT_MS
	while (Date.now() < deadline) {
		if (serverExited) throw new Error('next start exited before answering')
		try {
			const response = await get('/api/health')
			if (response.ok) return
		} catch {
			// not listening yet
		}
		await new Promise(resolve => setTimeout(resolve, 500))
	}
	throw new Error(`no answer from ${base}/api/health after ${STARTUP_TIMEOUT_MS / 1000} s`)
}

function checkRedirect(page, response) {
	const location = response.headers.get('location') ?? ''
	const path = location.startsWith('http') ? new URL(location).pathname : location
	if (!page.location.test(path)) fail(page.path, `redirects to "${location}"`)
}

function checkHtml(page, type, body) {
	const lang = `<html lang="${page.html}"`
	if (!type.includes('text/html')) fail(page.path, `content-type "${type}", expected HTML`)
	if (!body.includes(lang)) fail(page.path, `no ${lang}>`)
	if (NOINDEX.test(body)) fail(page.path, 'answered with the 404 page (noindex)')
}

async function check(page) {
	const failedBefore = failures.length
	const response = await get(page.path)
	const expected = page.status ?? 200
	const body = await response.text()
	if (response.status === expected) {
		const type = response.headers.get('content-type') ?? ''
		if (page.location) checkRedirect(page, response)
		if (page.type && !type.includes(page.type)) fail(page.path, `content-type "${type}"`)
		if (page.html) checkHtml(page, type, body)
		for (const pattern of page.body ?? []) {
			if (!pattern.test(body)) fail(page.path, `content does not match ${pattern}`)
		}
	} else {
		fail(page.path, `status ${response.status}, expected ${expected}`)
	}
	const mark = failures.length === failedBefore ? 'ok  ' : '    '
	console.log(`${mark} ${response.status} ${page.path}`)
}

let exitCode = 0
try {
	await waitUntilUp()
	for (const page of pages) await check(page)
	// Next marks the errors it logs (render, route handler, uncaught) with ⨯. A share image that cannot be
	// drawn is replaced by the generic one, still a PNG: only the log tells (src/lib/og/dynamic-image.tsx)
	const errors = serverLog.split('\n').filter(line => /⨯|falling back to the generic one/.test(line))
	if (errors.length > 0) fail('server log', `${errors.length} error(s), first: ${errors[0].trim()}`)
	if (failures.length > 0) {
		console.error(`\nSmoke test failed (${failures.length}):\n- ${failures.join('\n- ')}`)
		exitCode = 1
	} else {
		console.log(`\nSmoke test passed: ${pages.length} addresses`)
	}
} catch (error) {
	console.error(`Smoke test failed: ${error instanceof Error ? error.message : String(error)}`)
	exitCode = 1
} finally {
	await stopServer()
}
process.exit(exitCode)
