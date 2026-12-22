import { withSentryConfig } from '@sentry/nextjs/config'
import type { NextConfig } from 'next'

// Sent with every answer. No Content-Security-Policy yet: Clerk, Sentry, Umami, Google Analytics and
// Turnstile each load scripts or frames from their own hosts, and a policy that misses one breaks the page.
const securityHeaders = [
	{ value: 'nosniff', key: 'X-Content-Type-Options' },
	{ value: 'strict-origin-when-cross-origin', key: 'Referrer-Policy' },
	// HTTPS only for a year once the site has been seen over HTTPS. The subdomains are left out: each one
	// (api, staging...) is its own deployment, this one does not answer for them.
	{ value: 'max-age=31536000', key: 'Strict-Transport-Security' },
	// No page of the site is meant to be shown inside a frame of another site
	{ value: 'DENY', key: 'X-Frame-Options' },
	// The site uses neither the camera, the microphone nor the location: neither may a script it loads
	{ value: 'camera=(), microphone=(), geolocation=()', key: 'Permissions-Policy' },
]

const nextConfig: NextConfig = {
	trailingSlash: false,
	images: {
		remotePatterns: [
			{ protocol: 'https', hostname: 'images.unsplash.com' },
			{ protocol: 'https', hostname: 'loremflickr.com' },
			{ protocol: 'https', hostname: 'picsum.photos' },
			{ protocol: 'https', hostname: '*.andy-cinquin.fr' },
			{ protocol: 'https', hostname: '*.beswib.com' },
			{ protocol: 'https', hostname: 'cdnjs.cloudflare.com' },
		],
		qualities: [75, 90, 100], // Add quality configurations
	},

	// No "X-Powered-By: Next.js" on the answers
	poweredByHeader: false,

	async headers() {
		await Promise.resolve() // Satisfy async requirement
		return [
			{
				source: '/(.*)',
				headers: securityHeaders,
			},
		]
	},
	experimental: {
		serverActions: {
			bodySizeLimit: '10mb',
		},
	},
}

// Since Sentry 11 the source maps are uploaded by the `sentry` CLI package, which reports its own usage and errors
// to Sentry: a channel @sentry/cli did not have, and one the `telemetry` option of withSentryConfig does not reach.
// It stays off, as before the upgrade, unless the build environment sets the variable to something else.
process.env.SENTRY_CLI_NO_TELEMETRY ??= '1'

export default withSentryConfig(nextConfig, {
	// For all available options, see:
	// https://www.npmjs.com/package/@sentry/webpack-plugin#options

	// Upload a larger set of source maps for prettier stack traces (increases build time)
	widenClientFileUpload: true,
	// No `tunnelRoute`: the browser SDK sends its envelopes through the app's own handler, set as `tunnel` in
	// instrumentation-client.ts (src/app/api/monitoring/route.ts, which caps the body size). Since Sentry 11.13 that
	// `tunnel` wins over `tunnelRoute` in the browser, and a `tunnelRoute` would still make the Node server answer a
	// second, unused relay on its path.

	// Only print logs for uploading source maps in CI
	silent: !process.env.CI,

	// For all available options, see:
	// https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

	project: 'beswib',

	org: 'neova-s5',

	// Tree-shake the Sentry SDK debug statements to reduce bundle size. Since Sentry 11 this also applies to
	// Turbopack builds: while it is on, `debug: true` in the Sentry config files prints nothing.
	bundleSizeOptimizations: { excludeDebugStatements: true },
})
