import { DEFAULT_CATEGORY_GROUPS } from '$lib/shared/categories';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '$lib/shared/durations';
import type {
	CategoryGroup,
	CheckState,
	DashLabel,
	DashProject,
	ItemCategory,
	ItemView,
	PeekPerson
} from '$lib/shared/types';
import type { DemoSubject } from './demo-subject';

export const DEMO_REPO = 'PostHog/posthog.com';
export const MY_TEAM = 'PostHog/team-website';

export const LOADED_AT = Date.now();
const timeAgo = (ms: number) => new Date(LOADED_AT - ms).toISOString();
const minutesAgo = (n: number) => timeAgo(n * MINUTE_MS);
const hoursAgo = (n: number) => timeAgo(n * HOUR_MS);
const daysAgo = (n: number) => timeAgo(n * DAY_MS);

const person = (login: string, avatarFile: string): PeekPerson => ({
	login,
	avatar: `/demo-avatars/${avatarFile}`,
	bot: login.endsWith('[bot]')
});

export const DEMO_ME = person('ianmatson', 'ianmatson.jpg');

export const DEMO_GH = {
	nataliaAmorim: person('natalia-amorim', 'natalia-amorim.jpg'),
	cleoPleurodon: person('cleo-pleurodon', 'cleo-pleurodon.jpg'),
	rafaeelaudibert: person('rafaeelaudibert', 'rafaeelaudibert.png'),
	ivanagas: person('ivanagas', 'ivanagas.jpg'),
	charlescook: person('charlescook-ph', 'charlescook-ph.png'),
	joethreepwood: person('joethreepwood', 'joethreepwood.png'),
	rubychilds: person('rubychilds', 'rubychilds.png'),
	sarahxsanders: person('sarahxsanders', 'sarahxsanders.png'),
	brittanyjoiner: person('brittanyjoiner15', 'brittanyjoiner15.jpg'),
	lizzieepton: person('Lizzieepton', 'lizzieepton.jpg'),
	posthogBot: person('posthog[bot]', 'posthog-bot.png'),
	dependabot: person('dependabot[bot]', 'dependabot-bot.png')
} satisfies Record<string, PeekPerson>;

const WEBSITE: DashLabel = { name: 'website', color: '3F0331' };
const BLOG: DashLabel = { name: 'blog', color: '7892DC' };

export const DEMO_SECTIONS = [
	{ name: 'Failing CI', rule: 'status:failure' },
	{ name: 'Small', rule: 'size:<100' }
];

export const DEMO_CATEGORY_GROUPS: CategoryGroup[] = DEFAULT_CATEGORY_GROUPS.filter(
	({ id }) => id === 'effort'
);

export const DEMO_AREAS: ItemCategory[] = [
	{
		id: 'deps',
		name: 'Dependencies',
		color: 'teal',
		icon: 'lucide:package',
		rule: 'author:dependabot*',
		description: ''
	},
	{
		id: 'docs',
		name: 'Docs',
		color: 'blue',
		icon: 'lucide:book-open',
		rule: '',
		description: 'Changes to the docs or the website'
	}
];

export const DEMO_PROJECT: DashProject = {
	key: 'PostHog/1',
	title: 'Roadmap',
	url: 'https://github.com/orgs/PostHog/projects',
	statuses: [
		{ id: 'todo', name: 'Todo', color: 'GRAY' },
		{ id: 'doing', name: 'In progress', color: 'YELLOW' },
		{ id: 'review', name: 'In review', color: 'PURPLE' }
	]
};

export const DEMO_VIEWS: ItemView[] = [
	{
		id: 'mine',
		name: 'Mine',
		searches: ['is:open involves:@me'],
		groupBy: 'role',
		sections: DEMO_SECTIONS
	},
	{
		id: 'website',
		name: 'Website',
		searches: [`is:open label:${WEBSITE.name}`],
		groupBy: 'status',
		sections: DEMO_SECTIONS
	}
];

export const foundBy = (view: ItemView, subject: DemoSubject) =>
	view.id !== 'website' || subject.labels.includes(WEBSITE);

const checks = (state: CheckState, ...names: string[]) => names.map((name) => ({ name, state }));
const PREVIEW_PASSED = checks(
	'success',
	'Build & deploy preview',
	'Lint Markdown Files',
	'Spelling'
);

export const ALERT_NUMBER = 20387;

export const DEMO_SUBJECTS: DemoSubject[] = [
	{
		kind: 'pr',
		number: ALERT_NUMBER,
		title: 'Add Juno customer case study and cross-links',
		effort: 'medium-effort',
		board: 'review',
		author: DEMO_GH.joethreepwood,
		createdAt: hoursAgo(4),
		updatedAt: minutesAgo(3),
		body: 'Adds a customer case study for Juno, an AI health assistant for people who live with chronic illness, with cross-links from the customer pages.',
		labels: [],
		assignees: [],
		olderComments: 6,
		entries: [],
		unread: true,
		pr: {
			base: 'master',
			head: 'posthog/juno-case-study',
			files: 14,
			additions: 123,
			deletions: 1,
			committedAt: hoursAgo(3),
			requests: [{ at: minutesAgo(3), who: DEMO_ME }],
			checks: PREVIEW_PASSED,
			openThreads: 0
		}
	},
	{
		kind: 'pr',
		number: 20508,
		title: 'Add the Forum app at /forum',
		effort: 'high-effort',
		board: 'doing',
		author: DEMO_ME,
		createdAt: hoursAgo(5),
		updatedAt: minutesAgo(12),
		body: 'Adds a Forum app at /forum. The forum replaces /questions with channels, in the style of Slack or Discourse, and keeps the posts in Squeak questions.',
		labels: [],
		assignees: [],
		olderComments: 3,
		entries: [],
		pr: {
			base: 'master',
			head: 'forum-frontend',
			files: 43,
			additions: 4110,
			deletions: 268,
			committedAt: minutesAgo(12),
			requests: [{ at: hoursAgo(5), who: DEMO_GH.brittanyjoiner }],
			checks: [
				...checks('failure', 'Build & deploy preview', 'Lint prose with Vale'),
				...checks('success', 'Spelling', 'CodeQL')
			],
			openThreads: 0
		}
	},
	{
		kind: 'pr',
		number: 20510,
		title: 'Add an embeddable pricing calculator for blog posts',
		effort: 'low-effort',
		board: 'review',
		author: DEMO_ME,
		createdAt: daysAgo(1),
		updatedAt: minutesAgo(25),
		body: 'Makes the pricing calculator available in blog posts as PricingCalculator. Authors choose the first products, and readers can change usage and share an estimate.',
		labels: [WEBSITE],
		assignees: [],
		olderComments: 0,
		entries: [{ who: DEMO_GH.nataliaAmorim, at: minutesAgo(25), state: 'APPROVED', text: '' }],
		pr: {
			base: 'master',
			head: 'blog-pricing-calculator',
			files: 4,
			additions: 51,
			deletions: 10,
			committedAt: hoursAgo(20),
			requests: [],
			checks: PREVIEW_PASSED,
			openThreads: 0
		}
	},
	{
		kind: 'pr',
		number: 20524,
		title: 'Keep community profile actions in the window bottom bar',
		effort: 'low-effort',
		board: 'doing',
		author: DEMO_ME,
		createdAt: daysAgo(2),
		updatedAt: hoursAgo(1),
		body: 'Keeps Edit profile, Cancel, and Save on the left side of the community profile window’s bottom bar, outside the scrolling form.',
		labels: [WEBSITE],
		assignees: [],
		olderComments: 2,
		entries: [{ who: DEMO_GH.charlescook, at: hoursAgo(1), state: 'CHANGES_REQUESTED', text: '' }],
		pr: {
			base: 'master',
			head: 'fix/20365-community-profile-save',
			files: 1,
			additions: 32,
			deletions: 35,
			committedAt: daysAgo(1),
			requests: [],
			checks: PREVIEW_PASSED,
			openThreads: 2
		}
	},
	{
		kind: 'pr',
		number: 20454,
		title: '[blog] How one runtime manages cloud agents for four PostHog products',
		effort: 'medium-effort',
		board: 'review',
		author: DEMO_GH.cleoPleurodon,
		createdAt: hoursAgo(6),
		updatedAt: hoursAgo(2),
		body: 'A new blog post about how one runtime manages cloud agents for four PostHog products.',
		labels: [BLOG],
		assignees: [],
		olderComments: 3,
		entries: [],
		unread: true,
		changes: [{ kind: 'commits', text: '+2 commits', tone: null }],
		pr: {
			base: 'master',
			head: 'blog/one-runtime',
			files: 5,
			additions: 148,
			deletions: 0,
			committedAt: hoursAgo(2),
			requests: [{ at: hoursAgo(2), team: MY_TEAM }],
			checks: [
				...checks('pending', 'Build & deploy preview'),
				...checks('success', 'Lint Markdown Files', 'Spelling')
			],
			openThreads: 0
		}
	},
	{
		kind: 'pr',
		number: 20571,
		title: 'Replace avatar fallback with DrakeHog',
		effort: 'low-effort',
		author: DEMO_ME,
		createdAt: daysAgo(5),
		updatedAt: daysAgo(5),
		body: 'Replaces the default avatar fallback, Max the hedgehog, with DrakeHog.',
		labels: [WEBSITE],
		assignees: [],
		olderComments: 0,
		entries: [],
		pr: {
			base: 'master',
			head: 'drakehog-fallback',
			files: 1,
			additions: 2,
			deletions: 2,
			committedAt: daysAgo(5),
			requests: [],
			checks: PREVIEW_PASSED,
			openThreads: 0
		}
	},
	{
		kind: 'pr',
		number: 20438,
		title: 'chore(pages): move components out of src/pages',
		effort: 'low-effort',
		board: 'review',
		author: DEMO_GH.sarahxsanders,
		createdAt: daysAgo(3),
		updatedAt: daysAgo(1),
		body: 'Four files in src/pages are components, not pages. Gatsby made a public route for each one.',
		labels: [WEBSITE],
		assignees: [],
		olderComments: 1,
		entries: [{ who: DEMO_ME, at: daysAgo(1), state: 'APPROVED', text: '' }],
		pr: {
			base: 'master',
			head: 'chore/pages-components',
			files: 8,
			additions: 8,
			deletions: 115,
			committedAt: daysAgo(2),
			requests: [],
			checks: PREVIEW_PASSED,
			openThreads: 0
		}
	},
	{
		kind: 'issue',
		number: 20700,
		title:
			'Website request - Add industry, region, company size, and use case filters to customer stories',
		effort: 'medium-effort',
		board: 'todo',
		author: DEMO_GH.ivanagas,
		createdAt: daysAgo(1),
		updatedAt: minutesAgo(40),
		body: 'Add more filters to the customer stories table on /customers, and add the data for them to the existing customer stories.',
		labels: [WEBSITE],
		assignees: [DEMO_ME],
		olderComments: 0,
		entries: [
			{
				who: DEMO_GH.ivanagas,
				at: minutesAgo(40),
				text: 'Today the table has two filters. Can we add industry, region, company size, and use case?'
			}
		],
		unread: true
	},
	{
		kind: 'issue',
		number: 19783,
		title: 'fix /docs layout shift from searchbar and searchbar not showing before hydration',
		effort: 'medium-effort',
		board: 'todo',
		author: DEMO_ME,
		createdAt: daysAgo(9),
		updatedAt: daysAgo(2),
		body: 'The search bar on /docs moves the layout, and it does not show before hydration.',
		labels: [],
		assignees: [],
		olderComments: 1,
		entries: []
	},
	{
		kind: 'issue',
		number: 20423,
		title: 'Website request - Add support product to pricing page',
		effort: 'high-effort',
		board: 'todo',
		author: DEMO_GH.ivanagas,
		createdAt: daysAgo(6),
		updatedAt: daysAgo(3),
		body: 'Add the support product to the pricing page.',
		labels: [WEBSITE],
		assignees: [],
		olderComments: 2,
		entries: []
	}
];

export const demoSubject = (number: number) => DEMO_SUBJECTS.find((s) => s.number === number)!;

const asksForReview = (
	number: number,
	author: PeekPerson,
	title: string,
	size: { files: number; additions: number; deletions: number },
	hours: number
): DemoSubject => ({
	kind: 'pr',
	number,
	title,
	effort: 'low-effort',
	author,
	createdAt: hoursAgo(hours),
	updatedAt: hoursAgo(hours),
	body: '',
	labels: [],
	assignees: [],
	olderComments: 0,
	entries: [],
	pr: {
		...size,
		base: 'master',
		head: '',
		committedAt: hoursAgo(hours),
		requests: [{ at: hoursAgo(hours), who: DEMO_ME }],
		checks: PREVIEW_PASSED,
		openThreads: 0
	}
});

export const DEMO_BUMPS: DemoSubject[] = [
	asksForReview(
		20631,
		DEMO_GH.dependabot,
		'chore(deps): bump urllib3 from 2.5.0 to 2.8.0 in /scripts/hogfm',
		{ files: 1, additions: 3, deletions: 3 },
		1
	),
	asksForReview(
		20307,
		DEMO_GH.dependabot,
		'chore(deps): bump anyio from 4.11.0 to 4.14.2 in /scripts/hogfm',
		{ files: 1, additions: 3, deletions: 13 },
		7
	)
];

export const DEMO_REVIEWS: DemoSubject[] = [
	DEMO_BUMPS[0],
	asksForReview(
		23964,
		DEMO_GH.ivanagas,
		'Point dead job links to live roles or /careers',
		{ files: 13, additions: 25, deletions: 25 },
		2
	),
	asksForReview(
		23975,
		DEMO_GH.nataliaAmorim,
		'Blog Post - PostHog Horror Movie',
		{ files: 1, additions: 246, deletions: 0 },
		3
	),
	asksForReview(
		23380,
		DEMO_GH.sarahxsanders,
		'Fix five internal links that return 404',
		{ files: 4, additions: 11, deletions: 7 },
		5
	),
	asksForReview(
		23174,
		DEMO_GH.joethreepwood,
		'docs: fix SmallTeam tags that print retired team slugs',
		{ files: 25, additions: 31, deletions: 31 },
		8
	),
	asksForReview(
		23427,
		DEMO_GH.nataliaAmorim,
		'Redirect two legacy /apps URLs that return 404',
		{ files: 1, additions: 8, deletions: 0 },
		20
	)
];
