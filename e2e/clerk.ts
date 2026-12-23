import type { BrowserContext } from '@playwright/test'

import { CLERK_API_URL } from './local-base.mjs'
import type { Account } from './seed-data.mjs'

interface StandIn {
	clerkId: string
	email: string
	password: string
	cookies: Record<string, string>
}

/** The only password the sign-in form accepts here. Invented, and known to no real account. */
export const PASSWORD = 'Not-A-Real-Password-1'

/**
 * Runs in the page in place of the library Clerk serves: what @clerk/nextjs and the app ask of it, for one account.
 * Like the real one, it tells who is signed in from the __session cookie the server also reads.
 */
function installClerk({ clerkId, email, password, cookies }: StandIn) {
	const user = { id: clerkId, createdAt: new Date(0), organizationMemberships: [] }
	const session = {
		id: `sess_${clerkId}`,
		status: 'active',
		user,
		lastActiveToken: { jwt: { claims: { sub: clerkId } } },
	}
	const client = {
		signIn: {
			create: async (attempt: { identifier: string; password: string }) => {
				if (attempt.identifier !== email || attempt.password !== password) {
					throw { errors: [{ code: 'form_password_incorrect', message: 'Password is incorrect.' }] }
				}
				return { status: 'complete', createdSessionId: session.id }
			},
		},
	}
	const listeners = new Set<(resources: unknown) => void>()
	const read = () => {
		const signedIn = document.cookie.includes('__session=')
		return { client, session: signedIn ? session : null, user: signedIn ? user : null, organization: null }
	}
	const clerk = {
		loaded: false,
		__internal_lastEmittedResources: read(),
		load: async () => {
			clerk.loaded = true
			emit()
		},
		addListener: (listener: (resources: unknown) => void, options?: { skipInitialEmit?: boolean }) => {
			listeners.add(listener)
			if (options?.skipInitialEmit !== true) listener(clerk.__internal_lastEmittedResources)
			return () => listeners.delete(listener)
		},
		setActive: async () => {
			for (const [name, value] of Object.entries(cookies)) await cookieStore.set(name, value)
			emit()
		},
		signOut: async ({ redirectUrl }: { redirectUrl: string }) => {
			for (const name of Object.keys(cookies)) await cookieStore.delete(name)
			emit()
			window.location.href = redirectUrl
		},
	}
	function emit() {
		clerk.__internal_lastEmittedResources = read()
		for (const listener of listeners) listener(clerk.__internal_lastEmittedResources)
	}
	Object.assign(window, { Clerk: clerk, __internal_ClerkUICtor: class {} })
}

/**
 * Lets the pages of this browser load Clerk, with one account that can sign in. Clerk itself is not tested: the
 * session is signed by e2e/clerk-api.mjs and checked by the real middleware, the library in the page is the one above.
 */
export async function offerSignIn(context: BrowserContext, { clerkId, email }: Account) {
	const response = await fetch(`${CLERK_API_URL}/session/${clerkId}`)
	const { token, issuedAt } = (await response.json()) as { token: string; issuedAt: number }
	const cookies = { __session: token, __client_uat: String(issuedAt) }

	const standIn: StandIn = { clerkId, email, password: PASSWORD, cookies }
	// Asked for after the answers of e2e/test.ts, so this one comes first
	await context.route('https://clerk.example.test/**', route =>
		route.fulfill({ contentType: 'text/javascript', body: `(${installClerk})(${JSON.stringify(standIn)})` })
	)
	return cookies
}

export async function signIn(context: BrowserContext, account: Account, url = '') {
	const cookies = await offerSignIn(context, account)
	await context.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, url })))
}
