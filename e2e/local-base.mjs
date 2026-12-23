// The end-to-end checks write to the base they are given (the marketplace withdraws and unlocks bibs on
// each visit, the journeys set records), and without NEXT_PUBLIC_POCKETBASE_URL the app falls back to
// https://api.staging.beswib.com. Everything that starts the app or the base for a test asks here first.

const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost'])

/** The address of the throwaway PocketBase, without a trailing slash. Throws unless it is on this machine. */
export function requireLocalBase(env = process.env) {
	const value = env.NEXT_PUBLIC_POCKETBASE_URL ?? ''
	const url = URL.canParse(value) ? new URL(value) : null
	if (url?.protocol !== 'http:' || !LOCAL_HOSTNAMES.has(url.hostname)) {
		throw new Error(
			'NEXT_PUBLIC_POCKETBASE_URL must name a throwaway PocketBase on this machine (http://127.0.0.1:<port>): these checks write to it.'
		)
	}
	return url.origin
}

/** Where e2e/clerk-api.mjs stands in for the server API of Clerk: on this machine, whatever the environment says. */
export const CLERK_API_URL = 'http://127.0.0.1:8091'
