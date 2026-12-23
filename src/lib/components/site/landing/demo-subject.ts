import { snapshotOf } from '$lib/shared/changes';
import { finishItem } from '$lib/shared/dashboard';
import { githubItemUrl } from '$lib/shared/item-page';
import type { SnoozeChoice } from '$lib/shared/item-snooze';
import { NO_STACK } from '$lib/shared/stack-merge';
import { dashFactsOf, type SubjectFacts } from '$lib/shared/subject';
import type {
	Change,
	CheckState,
	CiState,
	DashItem,
	DashKind,
	DashLabel,
	PeekDTO,
	PeekEntry,
	PeekPerson
} from '$lib/shared/types';
import { DEMO_ME, DEMO_PROJECT, DEMO_REPO, DEMO_VIEWS, MY_TEAM, foundBy } from './demo-data';

export type DemoVerdict = 'APPROVED' | 'CHANGES_REQUESTED';

export interface DemoEntry {
	who: PeekPerson;
	at: string;
	text: string;
	state?: DemoVerdict;
}

export type DemoRequest = { at: string } & ({ who: PeekPerson } | { team: string });

export interface DemoPull {
	base: string;
	head: string;
	files: number;
	additions: number;
	deletions: number;
	committedAt: string;
	requests: DemoRequest[];
	checks: { name: string; state: CheckState }[];
	openThreads: number;
}

export interface DemoSubject {
	kind: DashKind;
	number: number;
	title: string;
	author: PeekPerson;
	createdAt: string;
	updatedAt: string;
	body: string;
	labels: DashLabel[];
	assignees: PeekPerson[];
	olderComments: number;
	entries: DemoEntry[];
	pr?: DemoPull;
	closed?: { as: 'merged' | 'closed'; at: string };
	unread?: boolean;
	seenAt?: number;
	changes?: Change[];
	aside?: { muted: true } | { snooze: SnoozeChoice };
	effort: 'low-effort' | 'medium-effort' | 'high-effort';
	board?: 'todo' | 'doing' | 'review';
}

const STALE_DAYS = 3;
const FAILED_RUN_ID = 1;
const MY_TEAMS = new Set([MY_TEAM]);

export const idOf = (s: Pick<DemoSubject, 'number'>) => `${DEMO_REPO}#${s.number}`;

const urlOf = (s: DemoSubject) => githubItemUrl(DEMO_REPO, s.number, s.kind);

const stateOf = (s: DemoSubject) => s.closed?.as ?? 'open';

function ciOf(checks: DemoPull['checks']): CiState {
	if (checks.some((c) => c.state === 'failure')) return 'FAILURE';
	return checks.some((c) => c.state === 'pending') ? 'PENDING' : 'SUCCESS';
}

const verdictsOf = (s: DemoSubject) => [
	...new Map(
		s.entries.flatMap(({ who, at, state }) => (state ? [[who.login, { who, at, state }]] : []))
	).values()
];

const nameOf = (request: DemoRequest) =>
	'team' in request ? { team: true, name: request.team } : { team: false, name: request.who.login };

function factsOf(s: DemoSubject): SubjectFacts {
	const { pr } = s;
	const verdicts = verdictsOf(s).map(({ who, at, state }) => ({ by: who.login, at, state }));
	const comments = s.entries.filter((entry) => !entry.state);
	const newest = comments.at(-1);
	const mine = verdicts.find(({ by }) => by === DEMO_ME.login);
	const latest = verdicts.at(-1);
	return {
		id: idOf(s),
		kind: s.kind,
		repo: DEMO_REPO,
		number: s.number,
		title: s.title,
		url: urlOf(s),
		author: s.author.login,
		authorAvatar: s.author.avatar,
		authorIsBot: s.author.bot,
		createdAt: s.createdAt,
		updatedAt: s.updatedAt,
		state: stateOf(s),
		closedAt: s.closed?.at,
		draft: false,
		labels: s.labels,
		assignees: s.assignees.map((a) => a.login),
		comments: s.olderComments + comments.length,
		lastComment: newest
			? {
					author: newest.who.login,
					authorIsBot: newest.who.bot,
					body: newest.text,
					url: urlOf(s),
					createdAt: newest.at
				}
			: null,
		body: s.body,
		ci: pr ? ciOf(pr.checks) : null,
		reviewDecision: null,
		mergeable: pr ? 'MERGEABLE' : null,
		additions: pr?.additions ?? 0,
		deletions: pr?.deletions ?? 0,
		lastCommitAt: pr?.committedAt ?? null,
		reviewRequests: pr?.requests.map(nameOf) ?? [],
		requestEvents: pr?.requests.map((r) => ({ at: r.at, ...nameOf(r) })) ?? [],
		myReview: mine ?? null,
		latestReview: latest ? { author: latest.by, at: latest.at, state: latest.state } : null,
		verdicts,
		openThreads: pr?.openThreads ?? 0
	};
}

export function itemOf(s: DemoSubject): DashItem {
	const me = DEMO_ME.login;
	const facts = factsOf(s);
	const views = DEMO_VIEWS.filter((view) => foundBy(view, s)).map((view) => view.id);
	return {
		...finishItem(dashFactsOf(facts, me, MY_TEAMS), me, STALE_DAYS),
		itemId: facts.id,
		revision: 1,
		baseline: snapshotOf(facts, me),
		analysisStale: false,
		retained: !!s.closed,
		views: s.closed ? [] : views,
		retainedIn: s.closed ? views : [],
		dismissed: !!s.aside,
		muted: !!s.aside && 'muted' in s.aside,
		snooze: s.aside && 'snooze' in s.aside ? s.aside.snooze : undefined,
		unread: s.unread,
		seenAt: s.seenAt,
		changes: s.changes,
		categories: [s.effort],
		projectStatus: s.board && { [DEMO_PROJECT.key]: s.board }
	};
}

type PeekPull = NonNullable<PeekDTO['pr']>;

function pullOf(s: DemoSubject, pr: DemoPull): PeekPull {
	const { requests, checks, ...rest } = pr;
	const people = requests.map((r) =>
		'team' in r
			? { name: r.team.split('/')[1], team: true, slug: r.team, avatar: null }
			: { name: r.who.login, team: false, slug: null, avatar: r.who.avatar }
	);
	return {
		...rest,
		headRepo: DEMO_REPO,
		reviewDecision: null,
		mergeable: 'MERGEABLE',
		reviews: verdictsOf(s),
		requested: people,
		ci: ciOf(checks),
		checks: checks.map((c) => ({ ...c, url: `${urlOf(s)}/checks` })),
		checksTotal: checks.length,
		lastReview: null
	};
}

function pullCanOf({ reviews, ci }: PeekPull): NonNullable<PeekDTO['can']['pr']> {
	const states = reviews.map((review) => review.state);
	const approved = states.includes('APPROVED') && !states.includes('CHANGES_REQUESTED');
	return {
		headOid: '',
		mergeState: approved && ci === 'SUCCESS' ? 'CLEAN' : 'BLOCKED',
		methods: ['SQUASH', 'MERGE', 'REBASE'],
		mergeAsAdmin: false,
		updateBranch: false,
		headBranchDeletable: true,
		autoMerge: { on: false, method: null, canEnable: false, canDisable: false },
		failedRuns: ci === 'FAILURE' ? [FAILED_RUN_ID] : [],
		runsAwaitingApproval: 0,
		stack: NO_STACK
	};
}

const entryOf = (s: DemoSubject, { who, at, text, state }: DemoEntry): PeekEntry => ({
	type: state ? 'review' : 'comment',
	id: `${s.number}-${who.login}-${at}`,
	author: who,
	at,
	url: urlOf(s),
	html: text,
	state
});

export function peekOf(s: DemoSubject): PeekDTO {
	const pr = s.pr && pullOf(s, s.pr);
	return {
		kind: s.kind,
		fingerprint: factsOf(s),
		number: s.number,
		title: s.title,
		url: urlOf(s),
		repo: DEMO_REPO,
		state: stateOf(s),
		draft: false,
		author: s.author,
		createdAt: s.createdAt,
		body: s.body,
		html: s.body,
		labels: s.labels,
		assignees: s.assignees,
		linked: [],
		pr,
		timeline: {
			items: s.entries.map((entry) => entryOf(s, entry)),
			total: s.olderComments + s.entries.length,
			before: null
		},
		can: {
			id: idOf(s),
			author: s.author.login === DEMO_ME.login,
			close: true,
			reopen: true,
			comment: true,
			permission: 'WRITE',
			pr: pr && pullCanOf(pr)
		}
	};
}
