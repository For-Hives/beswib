import { ARTICLES, VISIBLE_BIB } from './seed-data.mjs'

// The pages opened in a browser on the production build, and what each must show. The texts are the ones of the
// site: update them here when they change. A page.tsx of src/app in neither list below fails the unit tests
// (src/tests/app/page-inventory.test.ts).

export interface PublicPage {
	/** Its directory under src/app/[locale]: the key of the inventory */
	route: string
	path: string
	/** Left out for the account pages and the not-found page, which have none today */
	title?: RegExp
	/** Its main heading, for the pages that have one */
	h1?: string
	/** Other texts it must show. Where the page reads the base, one that only the seed can have put there */
	text?: string[]
	/** It waits for Clerk, which never loads here: its spinner is all there is to see */
	waitsForClerk?: true
	/** The not-found page, and it alone, asks search engines to stay away */
	noindex?: true
	/** Checked on the desktop only: the same page is checked on a phone in English */
	desktopOnly?: true
}

export const PAGES: PublicPage[] = [
	{
		route: '/',
		path: '/en',
		title: /^Transfer Race Bibs Safely \|/,
		h1: "Can't Attend Your Race? Transfer Your Bib Safely!",
	},
	{
		route: '/',
		path: '/fr',
		title: /^Transfert Dossards Sécurisé \|/,
		h1: 'Un imprévu ? Transfère ton dossard !',
		desktopOnly: true,
	},
	{
		route: '/events',
		path: '/en/events',
		title: /^Running Events \|/,
		h1: 'Browse Running Events',
		text: [VISIBLE_BIB.eventName],
	},
	{
		route: '/events/[id]',
		path: `/en/events/${VISIBLE_BIB.eventId}`,
		title: /^Semi-marathon de Nullepart in Nullepart-sur-Mer \|/,
		h1: VISIBLE_BIB.eventName,
		text: [VISIBLE_BIB.location],
	},
	{
		route: '/events/[id]',
		path: `/fr/events/${VISIBLE_BIB.eventId}`,
		title: /^Semi-marathon de Nullepart à Nullepart-sur-Mer \|/,
		h1: VISIBLE_BIB.eventName,
		text: [VISIBLE_BIB.location],
		desktopOnly: true,
	},
	{
		route: '/marketplace',
		path: '/en/marketplace',
		title: /^Buy & Sell Race Bibs \|/,
		h1: 'Marketplace Beswib',
		text: [VISIBLE_BIB.eventName],
	},
	{
		route: '/marketplace/[id]',
		path: `/en/marketplace/${VISIBLE_BIB.id}`,
		title: /^Semi-marathon de Nullepart Race Bib \| €27 \|/,
		h1: VISIBLE_BIB.eventName,
		text: [VISIBLE_BIB.location],
	},
	{ route: '/blog', path: '/en/blog', title: /^Blog \|/, h1: 'Blog', text: [ARTICLES.en.title] },
	{
		route: '/blog/[slug]',
		path: `/en/blog/${ARTICLES.en.slug}`,
		title: /^A Guide to Races That Do Not Exist \|/,
		h1: ARTICLES.en.title,
		text: [ARTICLES.en.heading],
	},
	{
		route: '/blog/[slug]',
		path: `/fr/blog/${ARTICLES.fr.slug}`,
		title: /^Guide des courses qui n'existent pas \|/,
		h1: ARTICLES.fr.title,
		text: [ARTICLES.fr.heading],
		desktopOnly: true,
	},
	{ route: '/faq', path: '/en/faq', title: /^FAQ \|/, h1: 'Everything you need to know about Beswib' },
	{ route: '/contact', path: '/en/contact', title: /^Contact \|/, h1: "Let's talk together!" },
	{ route: '/legals/terms', path: '/en/legals/terms', title: /^Terms of Service \|/, h1: 'Terms of Service' },
	{
		route: '/legals/privacy-policy',
		path: '/en/legals/privacy-policy',
		title: /^Privacy Policy \|/,
		h1: 'Privacy Policy',
	},
	{ route: '/legals/legal-notice', path: '/en/legals/legal-notice', title: /^Legal Notice \|/, h1: 'Legal Notice' },
	{ route: '/legals/aup', path: '/en/legals/aup', title: /^Acceptable Use Policy \|/, h1: 'Acceptable Use Policy' },
	{ route: '/legals/data-deletion', path: '/en/legals/data-deletion', title: /^Data Deletion \|/, h1: 'Data Deletion' },
	{ route: '/auth/sign-in/[[...sign-in]]', path: '/en/auth/sign-in', waitsForClerk: true },
	{
		route: '/auth/sign-up/[[...sign-up]]',
		path: '/en/auth/sign-up',
		text: ['Beswib is archived: no new account can be created.'],
	},
	{ route: '/auth/forgot-password', path: '/en/auth/forgot-password', h1: 'Forgot password' },
	{ route: '/auth/unauthorized', path: '/en/auth/unauthorized', h1: 'Access Denied' },
	{ route: '/auth/sso-callback', path: '/en/auth/sso-callback', waitsForClerk: true },
	{
		route: '/dashboard/seller/sell-bib',
		path: '/en/dashboard/seller/sell-bib',
		title: /^Sell Bib \| Beswib/,
		text: ['Beswib is archived: no new bib can be listed. You can still look around.'],
	},
	{ route: '/[...slug]', path: '/en/no-such-page', h1: 'Page not found', noindex: true },
]

const SIGN_IN_REQUIRED = 'sign-in required: only the redirect of a signed-out visitor is checked (e2e/journeys.spec.ts)'

/** The pages no browser opens here, and why. */
export const NOT_OPENED: Record<string, string> = Object.fromEntries(
	[
		'/admin',
		'/admin/article',
		'/admin/article/create',
		'/admin/article/edit/[id]',
		'/admin/event',
		'/admin/event/create',
		'/admin/event/edit/[id]',
		'/admin/organizer',
		'/admin/organizer/create',
		'/admin/organizer/edit/[id]',
		'/admin/organizer/validate',
		'/dashboard',
		'/dashboard/buyer',
		'/dashboard/seller',
		'/dashboard/seller/edit-bib/[bibId]',
		'/dashboard/seller/request-event',
		'/profile',
	].map(route => [route, SIGN_IN_REQUIRED])
)
