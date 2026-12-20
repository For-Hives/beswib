// @vitest-environment node
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The error pages and the empty marketplace load the Rive runtime from /rive/rive_fallback.wasm
// (RuntimeLoader.setWasmUrl). The runtime only accepts the wasm built with its own version: a copy
// left behind by an update of @rive-app/react-canvas fails in the browser (console errors, no
// animation) while the build and the other tests stay green. This test fails instead.
//
// After an update of @rive-app/react-canvas, copy the file shipped with its runtime:
//   cp "$(dirname "$(node -p "require.resolve('@rive-app/canvas/package.json', { paths: [require('node:path').dirname(require.resolve('@rive-app/react-canvas/package.json'))] })")")/rive_fallback.wasm" public/rive/

const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')

function shippedWasm() {
	const require = createRequire(import.meta.url)
	const reactCanvas = dirname(require.resolve('@rive-app/react-canvas/package.json'))
	const canvas = dirname(require.resolve('@rive-app/canvas/package.json', { paths: [reactCanvas] }))
	const { version } = require(join(canvas, 'package.json')) as { version: string }
	return { version, path: join(canvas, 'rive_fallback.wasm') }
}

describe('self-hosted Rive wasm', () => {
	it('is the one shipped with the installed Rive runtime', () => {
		const shipped = shippedWasm()
		const served = join(process.cwd(), 'public', 'rive', 'rive_fallback.wasm')

		expect(
			sha256(served),
			`public/rive/rive_fallback.wasm is not the wasm of @rive-app/canvas ${shipped.version}`
		).toBe(sha256(shipped.path))
	})
})
