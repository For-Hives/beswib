// Health check for the deployment (Coolify runs it inside the container, on the port the app listens
// on): it answers as soon as the server serves requests. It reads neither the base nor a secret, and
// says nothing about the server. The middleware does not run here (config.matcher in src/middleware.ts):
// the answer depends on nothing but the server.
export const dynamic = 'force-dynamic'

export function GET() {
	return Response.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } })
}
