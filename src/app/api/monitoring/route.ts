export const dynamic = 'force-dynamic'

// What the browser SDK sends here (errors and traces, no replays) weighs a few kilobytes, rarely more
// than a hundred. The route is open to anyone: a larger body is refused before it is held in memory.
const MAX_ENVELOPE_BYTES = 1024 * 1024

const tooLarge = () => new Response(null, { status: 413 })

// The body as text, or null once it goes past the limit (whatever Content-Length announced)
async function readBoundedText(request: Request, limit: number): Promise<string | null> {
	if (request.body === null) return ''
	const reader = request.body.getReader()
	const chunks: Uint8Array[] = []
	let size = 0
	for (;;) {
		const { done, value } = await reader.read()
		if (done) break
		size += value.byteLength
		if (size > limit) {
			await reader.cancel()
			return null
		}
		chunks.push(value)
	}
	return Buffer.concat(chunks).toString('utf8')
}

function parseSentryDsn(dsn: string) {
	const url = new URL(dsn)
	const projectId = url.pathname.replace('/', '')
	const host = url.host
	const publicKey = url.username
	return { publicKey, projectId, host }
}

export async function POST(request: Request) {
	const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN ?? process.env.SENTRY_DSN
	if (typeof dsn !== 'string' || dsn.length === 0) {
		// 204 carries no body: a text here made the constructor throw, and the route answer 500
		return new Response(null, { status: 204 })
	}

	const { publicKey, projectId, host } = parseSentryDsn(dsn)
	const upstream = `https://${host}/api/${projectId}/envelope/?sentry_key=${publicKey}&sentry_version=7`

	const announced = Number(request.headers.get('content-length') ?? 0)
	if (announced > MAX_ENVELOPE_BYTES) return tooLarge()
	const bodyText = await readBoundedText(request, MAX_ENVELOPE_BYTES)
	if (bodyText === null) return tooLarge()
	const contentType = request.headers.get('content-type') ?? 'application/x-sentry-envelope'

	try {
		const res = await fetch(upstream, {
			method: 'POST',
			headers: {
				'content-type': contentType,
			},
			body: bodyText,
		})

		return new Response(null, { status: res.status })
	} catch {
		return new Response(null, { status: 204 })
	}
}
