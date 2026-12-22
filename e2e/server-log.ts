import { readFileSync } from 'node:fs'

/** Fails the run when the server logged an error: Next marks them (render, route handler, uncaught) with ⨯. */
export default function checkServerLog() {
	const errors = readFileSync('.next/e2e-server.log', 'utf8')
		.split('\n')
		.filter(line => line.includes('⨯'))
	if (errors.length > 0) throw new Error(`The server logged ${errors.length} error(s):\n${errors.join('\n')}`)
}
