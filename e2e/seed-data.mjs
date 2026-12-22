// What the throwaway base holds: the fictional content of the archive (scripts/archive/fictional-data.mjs,
// untouched), plus what the public pages need to show every case: two articles with a picture, an organizer
// with a logo, and three bibs the marketplace must not show. Pure: the only input is the date of the run.
import { buildFictionalData } from '../scripts/archive/fictional-data.mjs'

const DAY_MS = 24 * 3600 * 1000

const pbDate = date => date.toISOString().replace('T', ' ')
const daysFrom = (now, days) => pbDate(new Date(now.getTime() + days * DAY_MS))

/** On an event of the organizer that has a logo: its card and its page show that picture. */
export const VISIBLE_BIB = {
	id: 'demobib00000004',
	eventId: 'demoevent000002',
	eventName: 'Semi-marathon de Nullepart',
	location: 'Nullepart-sur-Mer, France',
	price: 27,
}

// Each on an event of its own: the name of the event is what tells them apart on a page
export const PAST_BIB = { id: 'e2ebib000000001', eventId: 'e2eevent0000001', eventName: 'Course Déjà Courue' }
export const LOCKED_BIB = {
	id: 'e2ebib000000002',
	eventId: 'e2eevent0000002',
	eventName: 'Course Au Dossard Verrouillé',
}
export const PRIVATE_BIB = { id: 'e2ebib000000003', eventId: 'e2eevent0000003', eventName: 'Course Au Dossard Privé' }

export const LOGO_ORGANIZER_ID = 'demoorg00000001'

export const ARTICLES = {
	en: { slug: 'fictional-race-guide', title: 'A Guide to Races That Do Not Exist', heading: 'Before the start line' },
	fr: {
		slug: 'guide-course-fictive',
		title: "Guide des courses qui n'existent pas",
		heading: 'Avant la ligne de départ',
	},
}

/** Every record to create, by collection, in an order that respects the relations. */
export function buildSeed(now) {
	const { organizer, events, users, bibs } = buildFictionalData(now)
	const [eventModel] = events
	const [bibModel] = bibs

	const extra = [
		{ ...PAST_BIB, days: -30 },
		{ ...LOCKED_BIB, days: 200, bib: { lockedAt: pbDate(now) } },
		{ ...PRIVATE_BIB, days: 210, bib: { listed: 'private', privateListingToken: 'e2e-private-listing' } },
	]

	return {
		organizer,
		users,
		events: [
			...events,
			...extra.map(({ eventId, eventName, days }) => ({
				...eventModel,
				id: eventId,
				name: eventName,
				eventDate: daysFrom(now, days),
				transferDeadline: daysFrom(now, days - 10),
				bibPickupWindowBeginDate: daysFrom(now, days - 2),
				bibPickupWindowEndDate: daysFrom(now, days - 1),
			})),
		],
		bibs: [
			...bibs,
			...extra.map(({ id, eventId, bib }, index) => ({
				...bibModel,
				id,
				eventId,
				registrationNumber: `E2E-${index + 1}`,
				...bib,
			})),
		],
		image_with_alt: Object.keys(ARTICLES).map(locale => ({
			id: `e2eimage${locale}00001`,
			alt: `Mountain (${locale})`,
		})),
		seo: Object.entries(ARTICLES).map(([locale, { title }]) => ({
			id: `e2eseo${locale}0000001`,
			title,
			description: `${title}.`,
		})),
		articles: Object.entries(ARTICLES).map(([locale, { slug, title, heading }]) => ({
			id: `e2earticle${locale}001`,
			slug,
			title,
			locale,
			description: `${title}.`,
			extract: `${title}.`,
			content: `<h2>${heading}</h2><p>Nothing here ever happened.</p>`,
			image: `e2eimage${locale}00001`,
			seo: `e2eseo${locale}0000001`,
			translationGroup: 'e2e-article',
			isDraft: false,
		})),
	}
}
