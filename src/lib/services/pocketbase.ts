// src/lib/pocketbaseClient.ts 🧱
import PocketBase from 'pocketbase'

const { POCKETBASE_TOKEN, NEXT_PUBLIC_POCKETBASE_URL } = process.env

// Use the provided URL or fallback to api.beswib.com for server-side operations 🌐
const pocketbaseUrl = NEXT_PUBLIC_POCKETBASE_URL ?? 'https://api.staging.beswib.com'

if (!pocketbaseUrl) {
	throw new Error('PocketBase URL is required')
}

// Initialize PocketBase client ✨
export const pb = new PocketBase(pocketbaseUrl)

pb.autoCancellation(false)
// pocketbase 0.29 clears the auth store on any 401 response by default. This client is shared by every request of
// the server and holds the static admin token: a single 401 would leave all the following requests without it
// until the next restart. Kept as before 0.29: the token stays.
pb.autoClearAuthStore(false)
// pocketbase 0.30 also replaces the token by itself before it expires. Kept as before: this one is static, and it is
// changed by hand.
pb.autoAuthRefresh(false)

// For server-side operations, authenticate with admin token 👑
if (POCKETBASE_TOKEN != null && POCKETBASE_TOKEN !== '') {
	pb.authStore.save(POCKETBASE_TOKEN, null)
} else {
	console.warn('POCKETBASE_TOKEN not found - some operations may not work')
}

/**
 * Helper function to handle PocketBase errors consistently
 */
export function handlePocketBaseError(error: unknown, operation: string): void {
	console.error(`Error ${operation}:`, error)
	const errorObj = error as { response?: unknown }
	console.error(errorObj.response ?? error)

	// Provide helpful error message for missing collection
	if (error instanceof Error && error.message.includes('404')) {
		console.error('❌ The "verifiedEmails" collection does not exist in PocketBase.')
		console.error('📋 Please run: node scripts/setup-verified-emails-collection.js')
		console.error('📖 Or see: docs/pocketbase-verifiedemails-setup.md for manual setup')
	}
}
