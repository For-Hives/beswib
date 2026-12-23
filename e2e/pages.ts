import {
	type Account,
	ADMIN,
	ARTICLES,
	BUYER,
	LOGO_ORGANIZER_ID,
	LOGO_ORGANIZER_NAME,
	PAST_BIB,
	SELLER,
	SOLD_EVENT_NAME,
	VISIBLE_BIB,
} from './seed-data.mjs'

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

export interface SignedInPage {
	route: string
	path: string
	account: Account
	/** Its main heading, for the pages that have one */
	h1?: string
	/** What it shows once the base has answered: a page that could not read it still shows its heading */
	text: (string | RegExp)[]
}

/** The pages that ask for an account (e2e/signed-in.spec.ts). */
export const SIGNED_IN_PAGES: SignedInPage[] = [
	// The counts of the events, the bibs and the users: 0 when the base does not answer
	{ route: '/admin', path: '/en/admin', account: ADMIN, h1: 'Admin Dashboard', text: [/^[1-9]\d$/] },
	{
		route: '/admin/article',
		path: '/en/admin/article',
		account: ADMIN,
		h1: 'Article Management',
		text: [ARTICLES.fr.title],
	},
	{
		route: '/admin/article/create',
		path: '/en/admin/article/create',
		account: ADMIN,
		h1: 'Create New Article',
		text: ['Upload file'],
	},
	{
		route: '/admin/article/edit/[id]',
		path: '/en/admin/article/edit/e2earticleen001',
		account: ADMIN,
		h1: 'Edit Article',
		text: [ARTICLES.en.heading],
	},
	{
		route: '/admin/event',
		path: '/en/admin/event',
		account: ADMIN,
		h1: 'Event Management',
		text: [PAST_BIB.eventName],
	},
	{
		route: '/admin/event/create',
		path: '/en/admin/event/create',
		account: ADMIN,
		h1: 'Create New Event',
		text: ['Configure your racing event for the Beswib platform'],
	},
	{
		route: '/admin/event/edit/[id]',
		path: `/en/admin/event/edit/${VISIBLE_BIB.eventId}`,
		account: ADMIN,
		h1: 'Edit Event',
		text: [VISIBLE_BIB.eventName],
	},
	{
		route: '/admin/organizer',
		path: '/en/admin/organizer',
		account: ADMIN,
		h1: 'Organizers Management',
		text: [LOGO_ORGANIZER_NAME],
	},
	{
		route: '/admin/organizer/create',
		path: '/en/admin/organizer/create',
		account: ADMIN,
		h1: 'Add New Organizer',
		text: ['Upload file'],
	},
	{
		route: '/admin/organizer/edit/[id]',
		path: `/en/admin/organizer/edit/${LOGO_ORGANIZER_ID}`,
		account: ADMIN,
		h1: 'Edit Organizer',
		text: [LOGO_ORGANIZER_NAME],
	},
	{
		route: '/admin/organizer/validate',
		path: '/en/admin/organizer/validate',
		account: ADMIN,
		h1: 'Validate Organizers',
		// The organizers of the seed, all approved
		text: [/^4$/, 'No pending organizers'],
	},
	{ route: '/dashboard', path: '/en/dashboard', account: BUYER, h1: 'Dashboard', text: [BUYER.firstName] },
	{
		route: '/dashboard/buyer',
		path: '/en/dashboard/buyer',
		account: BUYER,
		text: ['Buyer Dashboard', BUYER.email, SOLD_EVENT_NAME],
	},
	{
		route: '/dashboard/seller',
		path: '/en/dashboard/seller',
		account: SELLER,
		h1: 'Seller Dashboard',
		text: [SOLD_EVENT_NAME, VISIBLE_BIB.eventName],
	},
	{
		route: '/dashboard/seller/edit-bib/[bibId]',
		path: `/en/dashboard/seller/edit-bib/${VISIBLE_BIB.id}`,
		account: SELLER,
		h1: 'Edit Bib Listing',
		text: [VISIBLE_BIB.eventName],
	},
	{
		route: '/dashboard/seller/request-event',
		path: '/en/dashboard/seller/request-event',
		account: SELLER,
		text: ['Beswib is archived: no new event can be requested.'],
	},
	{ route: '/profile', path: '/en/profile', account: BUYER, h1: 'My Profile', text: ['Profile Complete'] },
]
