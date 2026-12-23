import { describe, expect, it } from 'vitest';
import { snapshotOf } from '../shared/changes';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../shared/durations';
import { conditionId } from '../shared/decisions';
import { SNOOZE_EVENT_MAX_MS } from '../shared/snooze';
import type { SubjectFacts } from '../shared/subject';
import type { CategoryGroup, Hideable, ItemView } from '../shared/types';
import { analysisView, identityInput, identityInputOf, replyInputOf } from './analysis';
import { attentionState, snoozeIsOver } from './evaluate';
import type { Attention, Snooze } from './types';
import {
	BY_TOPIC,
	EFFORT,
	IMPACT,
	ANALYSIS_VERSION,
	ME,
	NOW,
	answeredEffort,
	facts,
	item,
	noAttention,
	view,
	world
} from './testing';

const ids = (rows: { itemId: string }[]) => rows.map((row) => row.itemId).sort();

describe('membership', () => {
	it('applies each search filter only to the results of its own search', () => {
		const small = facts(1, { additions: 5, deletions: 5 });
		const big = facts(2, { additions: 500, deletions: 500 });
		const w = world({
			views: [
				view('v', ['is:pr is:open repo:PostHog/posthog size:<50', 'is:pr is:open author:@me'])
			],
			items: [item(small), item(big)],
			results: { 0: [small.id, big.id], 1: [] }
		});
		expect([...w.evaluator.membership(w.compiled.views[0]).members]).toEqual([small.id]);
	});

	it('hides only what the view says, and remembers what that was', () => {
		const bot = facts(3, { author: 'dependabot', authorIsBot: true });
		const draft = facts(4, { draft: true });
		const search = ['is:pr is:open repo:PostHog/posthog'];
		const w = world({
			views: [view('all', search), view('people', search, { hide: ['bots'] })],
			items: [item(bot), item(draft)],
			results: { 0: [bot.id, draft.id] }
		});
		const [all, people] = w.compiled.views.map((v) => w.evaluator.membership(v));
		expect([...all.members]).toEqual([bot.id, draft.id]);
		expect(all.hidden.size).toBe(0);
		expect([...people.members]).toEqual([draft.id]);
		expect([...people.hidden]).toEqual([[bot.id, { kind: 'pr', as: ['bots'] }]]);
		expect(people.unsettled.size).toBe(0);
	});

	it('does not count an item as hidden when another search of the view shows it', () => {
		const bot = facts(3, { author: 'dependabot', authorIsBot: true });
		const w = world({
			views: [
				view('v', ['is:pr is:open repo:PostHog/posthog', 'is:pr is:open author:app/dependabot'], {
					hide: ['bots']
				})
			],
			items: [item(bot)],
			results: { 0: [bot.id], 1: [bot.id] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect([...found.members]).toEqual([bot.id]);
		expect(found.hidden.size).toBe(0);
	});

	it('shows the bot PRs and the drafts that a search asks for by name', () => {
		const bot = facts(3, { author: 'dependabot', authorIsBot: true });
		const draft = facts(4, { draft: true });
		const hide: Hideable[] = ['bots', 'drafts'];
		const w = world({
			views: [
				view('bots', ['is:pr repo:PostHog/posthog author:dependabot*'], { hide }),
				view('drafts', ['is:pr repo:PostHog/posthog is:draft'], { hide })
			],
			items: [item(bot), item(draft)],
			results: { 0: [bot.id, draft.id], 1: [draft.id] }
		});
		const members = w.compiled.views.map((v) => [...w.evaluator.membership(v).members]);
		expect(members).toEqual([[bot.id], [draft.id]]);
	});

	it('drops a closed item from an open-only search at once, before the search runs again', () => {
		const closed = facts(4, { state: 'merged', closedAt: new Date(NOW - MINUTE_MS).toISOString() });
		const w = world({
			views: [view('v', ['is:pr is:open repo:PostHog/posthog'])],
			items: [item(closed)],
			results: { 0: [closed.id] }
		});
		expect(w.evaluator.membership(w.compiled.views[0]).members.size).toBe(0);
	});

	it('keeps a candidate that has no facts yet out of the view, as unsettled', () => {
		const w = world({
			views: [view('v', ['is:pr is:open'])],
			items: [],
			results: { 0: ['PR_new'] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect([...found.unsettled]).toEqual(['PR_new']);
	});

	it('treats a source that failed for over an hour as unknown, and keeps a stale one', () => {
		const one = facts(5);
		const failedAt = (minutesAgo: number) => () => ({
			failedSince: NOW - minutesAgo * MINUTE_MS,
			error: 'timeout'
		});
		const membersWith = (minutesAgo: number) => {
			const w = world({
				views: [view('v', ['is:pr is:open'])],
				items: [item(one)],
				results: { 0: [one.id] },
				sources: failedAt(minutesAgo)
			});
			const found = w.evaluator.membership(w.compiled.views[0]);
			return { members: found.members.size, health: found.health[0] };
		};
		expect(membersWith(30)).toMatchObject({ members: 1, health: { stale: true } });
		expect(membersWith(61)).toMatchObject({ members: 0, health: { unknown: true } });
	});
});

describe('search filters', () => {
	const foundBy = (ids: string[]) => () => ({
		window: {
			candidates: ids.map((id) => ({ id })),
			truncated: false
		}
	});
	const viewsWith = (views: ItemView[], subject: SubjectFacts) => {
		const w = world({
			views,
			items: [item(subject)],
			results: {},
			sources: foundBy([subject.id])
		});
		return w.compiled.views
			.filter((v) => w.evaluator.membership(v).members.has(subject.id))
			.map((v) => v.view.id);
	};

	it('keep a view only when one of its searches finds the item and its filter passes', () => {
		const bug = facts(32, {
			labels: [{ name: 'bug', color: 'red' }],
			additions: 20,
			deletions: 10
		});
		const views = [
			view('quick', ['is:pr is:open size:<20']),
			view('mine', ['is:pr is:open']),
			view('both', ['is:pr is:open size:<20', 'is:pr is:open label:bug*'])
		];
		expect(viewsWith(views, bug)).toEqual(['mine', 'both']);
	});

	it('keep an item whose label matches a label wildcard of the search', () => {
		const views = [view('quick', ['is:pr is:open label:area/*'])];
		const labeled = (name: string) => facts(33, { labels: [{ name, color: 'blue' }] });
		expect(viewsWith(views, labeled('area/api'))).toEqual(['quick']);
		expect(viewsWith(views, labeled('bug'))).toEqual([]);
	});
});

describe('attentionState', () => {
	const at = NOW - HOUR_MS;
	const pending = facts(34, { ci: 'PENDING' });
	const active = { ...pending, updatedAt: new Date(NOW).toISOString() };
	const stateOf = (attention: Partial<Attention>, subject = pending, now = NOW) =>
		attentionState({ ...noAttention(), ...attention }, subject, ME, now);

	it('keeps an item awake without a snooze or a mute', () => {
		expect(stateOf({})).toEqual({ kind: 'awake' });
	});

	it('snoozes until new activity: the item comes back when it changes', () => {
		const snooze: Snooze = { kind: 'activity', id: 's', at, activityAt: pending.updatedAt };
		expect(stateOf({ snooze })).toEqual({ kind: 'snoozed', choice: {} });
		expect(stateOf({ snooze }, active)).toEqual({ kind: 'awake' });
	});

	it('snoozes until a time, also through new activity', () => {
		const until = NOW + 2 * HOUR_MS;
		const snooze: Snooze = { kind: 'time', id: 's', at, until };
		expect(stateOf({ snooze }, active)).toEqual({ kind: 'snoozed', choice: { until } });
		expect(stateOf({ snooze }, pending, until)).toEqual({ kind: 'awake' });
	});

	it('snoozes until something happens, or until the deadline', () => {
		const until = at + SNOOZE_EVENT_MAX_MS;
		const snooze: Snooze = { kind: 'event', id: 's', at, event: 'ci_pass', until };
		expect(stateOf({ snooze })).toEqual({ kind: 'snoozed', choice: { event: 'ci_pass' } });
		expect(stateOf({ snooze }, { ...pending, ci: 'SUCCESS' })).toEqual({ kind: 'awake' });
		expect(stateOf({ snooze }, { ...pending, state: 'merged' })).toEqual({ kind: 'awake' });
		expect(stateOf({ snooze }, pending, until)).toEqual({ kind: 'awake' });
		expect(snoozeIsOver(snooze, pending, ME, until - 1)).toBe(false);
	});

	it('does not wake for your own reply', () => {
		const snooze: Snooze = {
			kind: 'event',
			id: 's',
			at,
			event: 'reply',
			until: at + SNOOZE_EVENT_MAX_MS
		};
		const reply = (author: string) => ({
			...pending,
			lastComment: {
				author,
				authorIsBot: false,
				body: 'ok',
				url: 'https://github.com/PostHog/posthog/pull/34#c',
				createdAt: new Date(NOW - MINUTE_MS).toISOString()
			}
		});
		expect(stateOf({ snooze }, reply(ME)).kind).toBe('snoozed');
		expect(stateOf({ snooze }, reply('bob')).kind).toBe('awake');
	});

	it('mutes until you unmute it, through new activity and over a snooze', () => {
		const snooze: Snooze = { kind: 'time', id: 's', at, until: NOW + HOUR_MS };
		expect(stateOf({ muted: true }, active, NOW + 365 * DAY_MS)).toEqual({ kind: 'muted' });
		expect(stateOf({ muted: true, snooze })).toEqual({ kind: 'muted' });
	});
});

describe('categories in view searches', () => {
	const lowEffort = 'is:pr is:open category:effort/low';

	it('waits for the first answer: no membership, unsettled, also for a negated filter', () => {
		const pr = facts(6);
		for (const search of [lowEffort, 'is:pr is:open -category:effort/low']) {
			const w = world({ views: [view('v', [search])], items: [item(pr)], results: { 0: [pr.id] } });
			const found = w.evaluator.membership(w.compiled.views[0]);
			expect(found.members.size).toBe(0);
			expect(found.unsettled.has(pr.id)).toBe(true);
		}
	});

	it('uses the last answer while a new one is on its way, and stays unsettled', () => {
		const pr = facts(7);
		const w = world({
			views: [view('v', [lowEffort])],
			items: [item(pr, { analysis: answeredEffort(pr, 'low', true) })],
			results: { 0: [pr.id] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.has(pr.id)).toBe(true);
		expect(found.unsettled.has(pr.id)).toBe(true);
		expect(w.evaluator.evaluate(w.compiled.views[0], null).rows[0].analysisStale).toBe(true);
	});

	it('settles with a current answer', () => {
		const pr = facts(8);
		const w = world({
			views: [view('v', [lowEffort])],
			items: [item(pr, { analysis: answeredEffort(pr, 'low') })],
			results: { 0: [pr.id] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.has(pr.id)).toBe(true);
		expect(found.unsettled.size).toBe(0);
	});

	it('does not wait for answers when smart decisions are off', () => {
		const pr = facts(9);
		const w = world({
			views: [view('v', ['is:pr is:open -category:effort/low'])],
			items: [item(pr)],
			results: { 0: [pr.id] },
			smartDecisions: false
		});
		expect(w.evaluator.membership(w.compiled.views[0]).members.has(pr.id)).toBe(true);
	});

	it('pins settle the category without any answer', () => {
		const pr = facts(10);
		const w = world({
			views: [view('v', [lowEffort])],
			items: [item(pr, { attention: { ...noAttention(), pins: ['low'] } })],
			results: { 0: [pr.id] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.has(pr.id)).toBe(true);
		expect(found.unsettled.size).toBe(0);
	});
});

describe('unknown answers', () => {
	it('keeps an about: rule unknown until it is answered, also when negated', () => {
		const pr = facts(20);
		const topicView = [view('v', ['is:pr is:open category:topic/other'])];
		const w = world({
			views: topicView,
			items: [item(pr)],
			results: { 0: [pr.id] },
			compile: { categoryGroups: [BY_TOPIC] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect(found.unsettled.has(pr.id)).toBe(true);
		const answered = item(pr, {
			analysis: {
				...answeredEffort(pr, 'low'),
				choices: {},
				about: { [conditionId('database migrations')]: 0.01 }
			}
		});
		const after = world({
			views: topicView,
			items: [answered],
			results: { 0: [pr.id] },
			compile: { categoryGroups: [BY_TOPIC] }
		});
		const settled = after.evaluator.membership(after.compiled.views[0]);
		expect(settled.members.has(pr.id)).toBe(true);
		expect(settled.unsettled.size).toBe(0);
	});

	it('does not treat an answer set without this group as an answer for it', () => {
		const pr = facts(21);
		const otherGroupOnly = item(pr, { analysis: { ...answeredEffort(pr, 'low'), choices: {} } });
		const w = world({
			views: [view('v', ['is:pr is:open -category:effort/low'])],
			items: [otherGroupOnly],
			results: { 0: [pr.id] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect(found.unsettled.has(pr.id)).toBe(true);
	});

	it('settles with a pin, whatever other groups still wait for', () => {
		const pr = facts(22);
		const w = world({
			views: [view('v', ['is:pr is:open category:effort/low'])],
			items: [item(pr, { attention: { ...noAttention(), pins: ['low'] } })],
			results: { 0: [pr.id] },
			compile: { categoryGroups: [EFFORT, IMPACT] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.has(pr.id)).toBe(true);
		expect(found.unsettled.size).toBe(0);
	});

	it('settles a rejection from known facts without waiting for answers', () => {
		const big = facts(23, { additions: 500, deletions: 500 });
		const w = world({
			views: [view('v', ['is:pr is:open size:<50 category:effort/low'])],
			items: [item(big)],
			results: { 0: [big.id] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect(found.unsettled.size).toBe(0);
	});

	it('ignores stored answers while smart decisions are off', () => {
		const pr = facts(24);
		const w = world({
			views: [view('v', ['is:pr is:open category:effort/low'])],
			items: [item(pr, { analysis: answeredEffort(pr, 'low') })],
			results: { 0: [pr.id] },
			smartDecisions: false
		});
		expect(w.evaluator.membership(w.compiled.views[0]).members.size).toBe(0);
	});
});

describe('uncertain and ordered answers', () => {
	const topicView = [view('v', ['is:pr is:open category:topic/other'])];

	it('keeps an uncertain about: answer unknown, also when negated', () => {
		const pr = facts(26);
		const uncertain = item(pr, {
			analysis: {
				...answeredEffort(pr, 'low'),
				choices: {},
				about: { [conditionId('database migrations')]: 0.5 }
			}
		});
		const w = world({
			views: topicView,
			items: [uncertain],
			results: { 0: [pr.id] },
			compile: { categoryGroups: [BY_TOPIC] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect(found.unsettled.has(pr.id)).toBe(true);
	});

	it('rejects a category that an earlier rule already ruled out, while a later rule waits', () => {
		const sized: CategoryGroup = {
			id: 'sized',
			name: 'Sized',
			categories: [
				{
					id: 'low',
					name: 'Low',
					color: 'green',
					icon: 'lucide:dot',
					rule: 'size:<50',
					description: ''
				},
				{
					id: 'db',
					name: 'Db',
					color: 'red',
					icon: 'lucide:database',
					rule: 'about:"database migrations"',
					description: ''
				}
			]
		};
		const big = facts(27, { additions: 500, deletions: 500 });
		const w = world({
			views: [view('v', ['is:pr is:open category:sized/low'])],
			items: [item(big)],
			results: { 0: [big.id] },
			compile: { categoryGroups: [sized] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect(found.unsettled.size).toBe(0);
	});
});

describe('Jev choices', () => {
	it('only waits on categories Jev can choose', () => {
		const mixed: CategoryGroup = {
			id: 'size',
			name: 'Size',
			categories: [
				{
					id: 'low',
					name: 'Low',
					color: 'green',
					icon: 'lucide:dot',
					rule: 'size:<50',
					description: ''
				},
				{
					id: 'high',
					name: 'High',
					color: 'amber',
					icon: 'lucide:circle',
					rule: '',
					description: 'big'
				},
				{
					id: 'huge',
					name: 'Huge',
					color: 'red',
					icon: 'lucide:circle',
					rule: '',
					description: 'very big'
				}
			]
		};
		const big = facts(29, { additions: 500, deletions: 500 });
		const w = world({
			views: [view('v', ['is:pr is:open category:size/low'])],
			items: [item(big)],
			results: { 0: [big.id] },
			compile: { categoryGroups: [mixed] }
		});
		const found = w.evaluator.membership(w.compiled.views[0]);
		expect(found.members.size).toBe(0);
		expect(found.unsettled.size).toBe(0);
	});
});

describe('analysis inputs', () => {
	it('gives category questions only identity fields, so roles cannot make their answers stale', () => {
		const requested = facts(28, { reviewRequests: [{ name: ME, team: false }] });
		const notRequested = { ...requested, reviewRequests: [] };
		expect(identityInput(requested)).toMatchObject({
			comments: [],
			newCommentsForYou: [],
			you: { login: '', roles: [] }
		});
		expect(identityInputOf(notRequested)).toBe(identityInputOf(requested));
		expect(replyInputOf(notRequested, ME)).not.toBe(replyInputOf(requested, ME));
	});
});

describe('time', () => {
	it('evaluates category rules at the given time, not the wall clock', () => {
		const pr = facts(25, { updatedAt: new Date(NOW - 36 * HOUR_MS).toISOString() });
		const fresh: CategoryGroup = {
			id: 'age',
			name: 'Age',
			categories: [
				{
					id: 'fresh',
					name: 'Fresh',
					color: 'green',
					icon: 'lucide:leaf',
					rule: 'updated:>=@today-1d',
					description: ''
				}
			]
		};
		const membersAt = (now: number) => {
			const w = world({
				views: [view('v', ['is:pr is:open category:age/fresh'])],
				items: [item(pr)],
				results: { 0: [pr.id] },
				now,
				compile: { categoryGroups: [fresh] }
			});
			const result = w.evaluator.evaluate(w.compiled.views[0], null);
			return { size: result.membership.members.size, boundary: result.nextBoundary };
		};
		const today = membersAt(NOW);
		expect(today.size).toBe(1);
		expect(today.boundary).toBe(Date.parse('2026-10-23T00:00:00Z'));
		expect(membersAt(NOW + 2 * DAY_MS).size).toBe(0);
	});
});

describe('analysis', () => {
	it('never uses a reply or urgency answer about other content or other roles', () => {
		const requested = facts(11, { reviewRequests: [{ name: ME, team: false }] });
		const answered = { ...answeredEffort(requested, 'low'), reply: 0.99, urgency: 99 };
		const current = analysisView(answered, requested, ME, true, ANALYSIS_VERSION).decisions;
		expect(current).toMatchObject({ commentsNeedMe: true, urgent: true });
		const noLongerRequested = { ...requested, reviewRequests: [] };
		expect(
			analysisView(answered, noLongerRequested, ME, true, ANALYSIS_VERSION).decisions
		).toMatchObject({ commentsNeedMe: null, urgent: false });
	});

	it('ignores answers from another question-set version', () => {
		const pr = facts(12);
		expect(analysisView(answeredEffort(pr, 'low'), pr, ME, true, 'v2').lenient.choices.size).toBe(
			0
		);
	});
});

describe('rows', () => {
	it('keeps snoozed and muted items as members, and marks them put aside', () => {
		const snoozed = facts(13);
		const muted = facts(14);
		const until = NOW + HOUR_MS;
		const w = world({
			views: [view('v', ['is:pr is:open'])],
			items: [
				item(snoozed, {
					attention: { ...noAttention(), snooze: { kind: 'time', id: 's1', at: NOW, until } }
				}),
				item(muted, { attention: { ...noAttention(), muted: true } })
			],
			results: { 0: [snoozed.id, muted.id] }
		});
		const result = w.evaluator.evaluate(w.compiled.views[0], null);
		expect(result.membership.members.size).toBe(2);
		expect(result.rows.every((row) => row.dismissed)).toBe(true);
		expect(result.rows.find((row) => row.itemId === muted.id)?.muted).toBe(true);
		expect(result.nextBoundary).toBe(until);
	});

	it('wakes an activity snooze when GitHub shows newer activity', () => {
		const pr = facts(15, { updatedAt: new Date(NOW).toISOString() });
		const snooze = {
			kind: 'activity' as const,
			id: 's2',
			at: NOW - HOUR_MS,
			activityAt: new Date(NOW - HOUR_MS).toISOString()
		};
		const w = world({
			views: [view('v', ['is:pr is:open'])],
			items: [item(pr, { attention: { ...noAttention(), snooze } })],
			results: { 0: [pr.id] }
		});
		expect(w.evaluator.evaluate(w.compiled.views[0], null).rows[0].dismissed).toBe(false);
	});

	it('shows what changed since you looked, and labels alone do not make an item unread', () => {
		const before = facts(16);
		const relabeled = { ...before, labels: [{ name: 'bug', color: 'red' }] };
		const recommented = { ...before, comments: 2 };
		const seen = { at: NOW - HOUR_MS, revision: 1, snapshot: snapshotOf(before, ME) };
		const rowFor = (subject: typeof before) => {
			const w = world({
				views: [view('v', ['is:pr is:open'])],
				items: [item(subject, { attention: { ...noAttention(), seen } })],
				results: { 0: [subject.id] }
			});
			return w.evaluator.evaluate(w.compiled.views[0], null).rows[0];
		};
		expect(rowFor(relabeled)).toMatchObject({ unread: false, seenAt: seen.at });
		expect(rowFor(recommented)).toMatchObject({ unread: true });
		expect(rowFor(recommented).changes?.[0].kind).toBe('comments');
	});

	it('gives the same turn in every view, whatever the view is called', () => {
		const pr = facts(17);
		const w = world({
			views: [view('Website', ['is:pr is:open']), view('Infra', ['is:pr is:open author:alice'])],
			items: [item(pr)],
			results: { 0: [pr.id], 1: [pr.id] }
		});
		const [a, b] = w.compiled.views.map((v) => w.evaluator.evaluate(v, null).rows[0]);
		expect(a.turnReason).toBe(b.turnReason);
	});

	it('shows project status only when it is known', () => {
		const pr = facts(18);
		const w = world({
			views: [view('v', ['is:pr is:open'])],
			items: [
				item(pr, { project: { state: 'known', statuses: { 'PostHog/7': 'doing' }, stale: false } }),
				item(facts(19), { project: { state: 'unknown' } })
			],
			results: { 0: [pr.id, 'PR_19'] }
		});
		const rows = w.evaluator.evaluate(w.compiled.views[0], null).rows;
		expect(rows.find((r) => r.itemId === pr.id)).toMatchObject({
			projectStatus: { 'PostHog/7': 'doing' }
		});
		expect(rows.find((r) => r.itemId === 'PR_19')).toMatchObject({ projectStatusUnknown: true });
		expect(ids(rows)).toEqual([pr.id, 'PR_19'].sort());
	});
});
