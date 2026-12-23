import { describe, expect, it } from 'vitest';
import {
	computeTurn,
	DEFAULT_DASH,
	expandTeams,
	keepItem,
	sortItems,
	validateDash,
	type DashFacts
} from './dashboard';

const base = (over: Partial<DashFacts> = {}): DashFacts => ({
	id: 'n1',
	kind: 'pr',
	number: 1,
	title: 'Add thing',
	body: '',
	url: 'https://github.com/o/r/pull/1',
	repo: 'o/r',
	author: 'alice',
	authorAvatar: null,
	authorIsBot: false,
	createdAt: '2026-09-01T00:00:00Z',
	updatedAt: '2026-09-20T00:00:00Z',
	state: 'open',
	draft: false,
	labels: [],
	comments: 0,
	lastHumanCommentBy: null,
	lastHumanCommentAt: null,
	activity: null,
	assignees: [],
	reviewRequests: [],
	ci: 'SUCCESS',
	reviewDecision: 'REVIEW_REQUIRED',
	mergeable: 'MERGEABLE',
	additions: 10,
	deletions: 2,
	requestedMe: false,
	requestedTeams: [],
	openThreads: 0,
	requestedAt: null,
	reviewRequestCount: 0,
	reviewed: false,
	myLastReviewAt: null,
	myLastReviewState: null,
	lastCommitAt: '2026-09-02T00:00:00Z',
	...over
});

const turn = (f: Partial<DashFacts>) => computeTurn(base(f), 'ian');

describe('computeTurn: pull requests', () => {
	it("a bot's PR is FYI, unless it asks for your review by name", () => {
		const bot = { author: 'dependabot[bot]', authorIsBot: true };
		expect(computeTurn(base(bot), 'ian').turnReason).toBe('Bot PR');
		expect(computeTurn(base({ ...bot, requestedMe: true }), 'ian')).toMatchObject({
			turn: 'you',
			turnReason: 'Review requested'
		});
	});

	it('a direct review request is your turn and links to the diff', () => {
		expect(turn({ requestedMe: true })).toMatchObject({
			turn: 'you',
			turnReason: 'Review requested',
			actionUrl: 'https://github.com/o/r/pull/1/files'
		});
	});

	it('a team review request is the team turn', () => {
		expect(turn({ requestedTeams: ['o/web'] })).toMatchObject({
			turn: 'team',
			turnReason: 'Review for o/web'
		});
	});

	it('a direct request wins over a team request', () => {
		expect(turn({ requestedMe: true, requestedTeams: ['o/web'] }).turn).toBe('you');
	});

	it('new commits after my review make it my turn again', () => {
		const r = turn({
			myLastReviewAt: '2026-09-03T00:00:00Z',
			lastCommitAt: '2026-09-05T00:00:00Z'
		});
		expect(r).toMatchObject({ turn: 'you', turnReason: 'New commits since your review' });
	});

	it('after my review with no new commits, it waits on the author', () => {
		const r = turn({ myLastReviewAt: '2026-09-05T00:00:00Z', myLastReviewState: 'APPROVED' });
		expect(r).toMatchObject({ turn: 'them', turnReason: 'You approved' });
	});

	it('my PR: CI failure first, then waiting for review', () => {
		expect(turn({ author: 'ian', ci: 'FAILURE' })).toMatchObject({
			turn: 'you',
			ask: 'fix_ci'
		});
		expect(turn({ author: 'ian' })).toMatchObject({
			turn: 'them',
			turnReason: 'Waiting for review'
		});
		expect(turn({ author: 'ian', draft: true }).turn).toBe('none');
	});

	it('my PR: a human comment after my last commit is my turn', () => {
		const r = turn({
			author: 'ian',
			lastHumanCommentBy: 'bob',
			lastHumanCommentAt: '2026-09-10T00:00:00Z'
		});
		expect(r).toMatchObject({ turn: 'you', turnReason: '@bob commented' });
	});
});

describe('computeTurn: items that ask nothing of you', () => {
	it('says how far a pull request is, not that it involves you', () => {
		const reason = (f: Partial<DashFacts>) => turn({ ...f, author: 'bob' }).turnReason;
		expect(turn({ author: 'bob' }).turn).toBe('none');
		expect(reason({ draft: true })).toBe('Draft');
		expect(reason({ reviewDecision: 'CHANGES_REQUESTED' })).toBe('Changes requested');
		expect(reason({ reviewDecision: 'APPROVED' })).toBe('Approved');
		expect(reason({ reviewed: true })).toBe('In review');
		expect(reason({ reviewed: false, reviewRequestCount: 0 })).toBe('No review yet');
	});
	it('says who has an issue', () => {
		const issue = { kind: 'issue' as const, ci: null, author: 'bob' };
		expect(turn({ ...issue, assignees: ['eve'] }).turnReason).toBe('Assigned to @eve');
		expect(turn(issue).turnReason).toBe('Unassigned');
	});
});

describe('computeTurn: issues', () => {
	const issue = (f: Partial<DashFacts>) => turn({ kind: 'issue', ci: null, ...f });
	it('assigned is your turn, and a reply raises the priority', () => {
		expect(issue({ assignees: ['ian'] })).toMatchObject({ turn: 'you', priority: 3 });
		expect(
			issue({
				assignees: ['ian'],
				lastHumanCommentBy: 'bob',
				lastHumanCommentAt: '2026-09-10T00:00:00Z'
			})
		).toMatchObject({ priority: 1 });
	});
	it('my last comment means I wait', () => {
		expect(issue({ lastHumanCommentBy: 'ian' }).turn).toBe('them');
	});
});

describe('computeTurn: merged and closed', () => {
	const closedAt = '2026-09-21T10:00:00Z';
	it('says how it closed, and waits since it closed', () => {
		expect(turn({ state: 'merged', closedAt, requestedMe: true })).toMatchObject({
			turn: 'none',
			turnReason: 'Merged',
			waitingSince: closedAt
		});
		expect(turn({ state: 'closed', closedAt }).turnReason).toBe('Closed');
		expect(turn({ kind: 'issue', state: 'closed', closeReason: 'not_planned' }).turnReason).toBe(
			'Closed as not planned'
		);
		expect(turn({ kind: 'issue', state: 'closed', closeReason: 'duplicate' }).turnReason).toBe(
			'Closed as duplicate'
		);
	});
	it('falls back to the update time when the close time is not known', () => {
		expect(turn({ state: 'merged' }).waitingSince).toBe('2026-09-20T00:00:00Z');
	});
});

describe('expandTeams', () => {
	const teams = [
		{ slug: 'o/web', name: 'Web', org: 'o' },
		{ slug: 'o/infra', name: 'Infra', org: 'o' }
	];
	it('runs @team once per tracked team', () => {
		expect(expandTeams('is:pr team:@team', ['o/infra'], teams)).toEqual({
			searches: [{ team: 'o/web', q: 'is:pr team:o/web' }],
			skipped: null
		});
	});
	it('runs team review requests as one search, filtered by the tracked teams', () => {
		const { searches, skipped } = expandTeams(
			'is:pr team-review-requested:@team',
			['o/infra'],
			[...teams, ...Array.from({ length: 20 }, (_, i) => ({ slug: `o/t${i}`, name: '', org: 'o' }))]
		);
		expect(searches).toHaveLength(1);
		expect(searches[0].q).toBe('is:pr review-requested:@me');
		expect(searches[0].teams).toHaveLength(21);
		expect(skipped).toBeNull();
	});
	it('runs a negated team review search once per team, as written', () => {
		expect(expandTeams('is:pr -team-review-requested:@team', [], teams).searches).toEqual([
			{ team: 'o/web', q: 'is:pr -team-review-requested:o/web' },
			{ team: 'o/infra', q: 'is:pr -team-review-requested:o/infra' }
		]);
	});
	it('explains team searches without teams, and with more teams than it searches', () => {
		expect(expandTeams('is:open team:@team', [], [])).toEqual({
			searches: [],
			skipped: 'You are not in any tracked team.'
		});
		const many = Array.from({ length: 20 }, (_, i) => ({ slug: `o/t${i}`, name: '', org: 'o' }));
		const { searches, skipped } = expandTeams('is:open team:@team', [], many);
		expect(searches).toHaveLength(15);
		expect(skipped).toBe('Only the first 15 teams are searched.');
	});
	it('filters your review requests by the tracked teams only when you leave a team out', () => {
		const q = 'is:pr review-requested:@me';
		expect(expandTeams(q, [], teams).searches).toEqual([{ q }]);
		expect(expandTeams(q, ['o/infra'], teams).searches).toEqual([
			{ q, teams: ['o/web'], orDirect: true }
		]);
		expect(
			expandTeams('user-review-requested:@me', ['o/infra'], teams).searches[0].teams
		).toBeUndefined();
	});
});

describe('filters, sorting, validation', () => {
	it('hides drafts and bot PRs by others unless my review is requested or I am assigned', () => {
		expect(keepItem(base({ draft: true }), 'ian', DEFAULT_DASH)).toBe(false);
		expect(keepItem(base({ draft: true, author: 'ian' }), 'ian', DEFAULT_DASH)).toBe(true);
		const bot = { author: 'dependabot[bot]', authorIsBot: true };
		expect(keepItem(base(bot), 'ian', DEFAULT_DASH)).toBe(false);
		expect(keepItem(base({ ...bot, requestedMe: true }), 'ian', DEFAULT_DASH)).toBe(true);
		expect(
			keepItem(
				base({ author: 'posthog', authorIsBot: true, assignees: ['Ian'] }),
				'ian',
				DEFAULT_DASH
			)
		).toBe(true);
	});
	it('sorts your turn first, then priority, then the longest wait', () => {
		const items = [
			{ id: 'a', turn: 'them' as const, priority: 0, waitingSince: '2026-01-01T00:00:00Z' },
			{ id: 'b', turn: 'you' as const, priority: 2, waitingSince: '2026-01-01T00:00:00Z' },
			{ id: 'c', turn: 'you' as const, priority: 0, waitingSince: '2026-09-01T00:00:00Z' },
			{ id: 'd', turn: 'you' as const, priority: 0, waitingSince: '2026-08-01T00:00:00Z' },
			{ id: 'e', turn: 'team' as const, priority: 0, waitingSince: '2026-01-01T00:00:00Z' }
		];
		expect(sortItems(items).map((i) => i.id)).toEqual(['d', 'c', 'b', 'e', 'a']);
	});
	it('validates dashboard settings', () => {
		expect(validateDash(DEFAULT_DASH)).toBeNull();
		expect(validateDash({ ...DEFAULT_DASH, staleDays: 0 })).toMatch(/Stale/);
	});
});
