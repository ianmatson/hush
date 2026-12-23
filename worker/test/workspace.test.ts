import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../src/lib/shared/durations';
import type { ItemView } from '../../src/lib/shared/types';
import { ME, facts, sighting } from '../../src/lib/model/testing';
import type { DecisionRequest } from '../../src/lib/shared/decisions';
import {
	DELIVERY_RETRY_MS,
	MAX_DELIVERY_ATTEMPTS,
	RUN_SEND_BUDGET,
	WorkspaceEngine,
	type Analyzed,
	type WorkspaceMoment
} from '../workspace/engine';
import type { Input } from '../workspace/commit';
import {
	discoverSoon,
	initialSync,
	nextPulse,
	slowedUntil,
	DISCOVERY_DELAY_MS,
	PAUSE_AFTER_NO_PUSH_MS,
	PROJECTS_EVERY_MS,
	PULSE_ACTIVE_MS,
	PULSE_IDLE_MS,
	PULSE_IN_USE_MS,
	SAFETY_READ_EVERY_MS,
	TOKEN_REFUSED_LIMIT_MS,
	TOKEN_REFUSED_RETRY_MS,
	USED_WRITE_GAP_MS
} from '../workspace/work';
import { configWith, harness, settingsWith } from './workspace-fixtures';

const views: ItemView[] = [
	{
		id: 'v',
		name: 'Website',
		searches: ['is:pr is:open repo:PostHog/posthog'],
		groupBy: 'none',
		pushNew: true
	}
];

function started() {
	const h = harness();
	const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
	return { ...h, workspace };
}

const answerSearch = (ids: string[]) => (specs: { id: string }[]) =>
	new Map(specs.map((spec) => [spec.id, { outcome: 'ok' as const, window: sighting(ids) }]));

describe('Workspace', () => {
	it('searches, reads what it found, and fills the view on the first run', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		expect(h.readers.itemCalls).toEqual([['PR_1']]);
		expect(h.workspace.snapshot.views.get('v')?.members).toEqual(['PR_1']);
		expect(h.workspace.snapshot.items.get('PR_1')?.attention.seen).not.toBeNull();
		expect(h.announced.at(-1)?.after.data.views.get('v')?.members).toEqual(['PR_1']);
		expect(h.alarms.at(-1)).toBeGreaterThan(h.clock());
	});

	it('loads the same data and schedule back from storage', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		const reopened = WorkspaceEngine.open(h.deps, h.clock())!;
		expect(reopened.snapshot.views.get('v')?.members).toEqual(['PR_1']);
		expect(reopened.snapshot.items.get('PR_1')?.facts.title).toBe('Change 1');
		expect(reopened.schedule.sourceReadAt).toEqual(h.workspace.schedule.sourceReadAt);
	});

	it('reads a tracked item again when the search shows a change, and alerts once', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PULSE_IDLE_MS);
		h.readers.facts.set(
			'PR_1',
			facts(1, {
				updatedAt: new Date(h.clock()).toISOString(),
				reviewRequests: [{ name: ME, team: false }]
			})
		);
		await h.workspace.run(h.clock);
		expect(h.sender.sent.map((m) => [m.tag, m.title])).toEqual([
			['PostHog/posthog#1', 'Review requested']
		]);
		expect(h.store.alertHistory(5)[0]).toMatchObject({
			reasons: ['review-requested'],
			delivery: { status: 'sent' }
		});
		h.advance(PULSE_IDLE_MS);
		const calls = h.readers.itemCalls.length;
		await h.workspace.run(h.clock);
		expect(h.readers.itemCalls.length).toBe(calls);
		expect(h.sender.sent).toHaveLength(1);
	});

	it('reads an item again when only its CI changed', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1, { ci: 'PENDING' }));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		const calls = h.readers.itemCalls.length;
		h.advance(PULSE_IDLE_MS);
		await h.workspace.run(h.clock);
		expect(h.readers.itemCalls.length).toBe(calls);
		h.readers.facts.set('PR_1', facts(1, { ci: 'FAILURE' }));
		h.advance(PULSE_IDLE_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.get('PR_1')?.facts.ci).toBe('FAILURE');
	});

	it('searches every minute in sight, every three minutes after a visit, and slower with a low quota', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch([]));
		await h.workspace.run(h.clock);
		const readAt = h.clock();
		h.workspace.touch(h.clock());
		expect(h.alarms.at(-1)).toBe(readAt + PULSE_ACTIVE_MS);
		h.workspace.appPresent({ focusedUntil: 0, visibleUntil: h.clock() + HOUR_MS }, h.clock());
		expect(h.alarms.at(-1)).toBe(readAt + PULSE_IN_USE_MS);
		h.advance(PULSE_IN_USE_MS);
		h.readers.beforeSourcesAnswer = (budget) => {
			budget.quota = { remaining: 400, limit: 5000, resetAt: h.clock() + HOUR_MS };
		};
		await h.workspace.run(h.clock);
		expect(h.readers.sourceCalls).toBe(2);
		expect(nextPulse(h.workspace.schedule, h.clock())).toBe(h.clock() + PULSE_IDLE_MS);
	});

	const inSightWith = (searches: number, now: number) => ({
		...initialSync(now),
		visibleUntil: now + HOUR_MS,
		sourceReadAt: Object.fromEntries(Array.from({ length: searches }, (_, k) => [k, now]))
	});

	it('spends at most ten points a minute on its searches', () => {
		const now = 1_000_000;
		const pulseAfter = (searches: number) =>
			(nextPulse(inSightWith(searches, now), now) ?? 0) - now;
		expect([3, 10, 20, 60].map(pulseAfter)).toEqual([1, 1, 2, 6].map((n) => n * MINUTE_MS));
	});

	it('keeps to its budget and to a low quota when a webhook asks for the searches', () => {
		const now = 1_000_000;
		const asked = (searches: number) => discoverSoon(inSightWith(searches, now), now);
		expect(nextPulse(asked(1), now)).toBe(now + DISCOVERY_DELAY_MS);
		expect(nextPulse(asked(20), now)).toBe(now + 2 * MINUTE_MS);
		const quota = { remaining: 400, limit: 5000, resetAt: now + 5 * MINUTE_MS };
		expect(nextPulse({ ...asked(1), quota }, now)).toBe(quota.resetAt);
	});

	it('searches at once when a person asks for it, also with a low quota', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch([]));
		h.readers.beforeSourcesAnswer = (budget) => {
			budget.quota = { remaining: 400, limit: 5000, resetAt: h.clock() + HOUR_MS };
		};
		await h.workspace.run(h.clock);
		await h.workspace.run(h.clock);
		expect(h.readers.sourceCalls).toBe(1);
		h.workspace.refreshEverything(h.clock());
		await h.workspace.run(h.clock);
		expect(h.readers.sourceCalls).toBe(2);
	});

	it('goes back to the usual pace when the quota comes back', async () => {
		const h = started();
		const resetAt = h.clock() + 5 * MINUTE_MS;
		h.readers.sourceResults.push(answerSearch([]));
		h.readers.beforeSourcesAnswer = (budget) => {
			budget.quota = { remaining: 400, limit: 5000, resetAt };
		};
		h.workspace.appPresent({ focusedUntil: 0, visibleUntil: h.clock() + HOUR_MS }, h.clock());
		await h.workspace.run(h.clock);
		const slowed = h.workspace.schedule;
		expect(slowedUntil(slowed, h.clock())).toBe(resetAt);
		expect(nextPulse(slowed, h.clock())).toBe(resetAt);
		expect(slowedUntil(slowed, resetAt)).toBeNull();
	});

	it('reads an item again at once when somebody saw a newer version, and only then', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1, { ci: 'PENDING' }));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		const calls = h.readers.itemCalls.length;
		await h.workspace.sighted(facts(1, { ci: 'PENDING' }), h.clock);
		await h.workspace.sighted(facts(2), h.clock);
		expect(h.readers.itemCalls.length).toBe(calls);
		h.readers.facts.set('PR_1', facts(1, { ci: 'FAILURE' }));
		await h.workspace.sighted(facts(1, { ci: 'FAILURE' }), h.clock);
		expect(h.readers.itemCalls.slice(calls)).toEqual([['PR_1']]);
		expect(h.workspace.snapshot.items.get('PR_1')?.facts.ci).toBe('FAILURE');
	});

	it('rechecks one item with no other GitHub work', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PULSE_IDLE_MS);
		h.readers.facts.set('PR_1', facts(1, { reviewDecision: 'APPROVED' }));
		await h.workspace.recheck('PR_1', h.clock);
		expect(h.readers.sourceCalls).toBe(1);
		expect(h.readers.itemCalls.at(-1)).toEqual(['PR_1']);
		expect(h.workspace.snapshot.items.get('PR_1')?.facts.reviewDecision).toBe('APPROVED');
	});

	it('reads a member that left a search before committing the result, and keeps it if it closed', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PROJECTS_EVERY_MS);
		h.readers.facts.set(
			'PR_1',
			facts(1, {
				state: 'merged',
				closedAt: new Date(h.clock()).toISOString(),
				updatedAt: new Date(h.clock()).toISOString()
			})
		);
		h.readers.sourceResults.push(answerSearch([]));
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.views.get('v')).toMatchObject({ members: [], retained: ['PR_1'] });
	});

	it('keeps a member that left a search until it can read why', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PULSE_IDLE_MS);
		h.readers.facts.delete('PR_1');
		h.readers.sourceResults.push(answerSearch([]));
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.views.get('v')).toMatchObject({ members: ['PR_1'], retained: [] });
		h.advance(PULSE_IDLE_MS);
		const closedAt = new Date(h.clock()).toISOString();
		h.readers.facts.set('PR_1', facts(1, { state: 'merged', closedAt, updatedAt: closedAt }));
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.views.get('v')).toMatchObject({ members: [], retained: ['PR_1'] });
	});

	it('waits for the rate limit before it asks GitHub again', async () => {
		const h = started();
		const retryAt = h.clock() + HOUR_MS;
		h.readers.beforeSourcesAnswer = (budget) => budget.limitUntil(retryAt);
		await h.workspace.run(h.clock);
		expect(h.alarms.at(-1)).toBeGreaterThanOrEqual(retryAt);
	});

	const refuseTheToken = (h: ReturnType<typeof started>) => {
		h.readers.beforeSourcesAnswer = (budget) => void (budget.unauthorized = true);
	};

	it('stops when GitHub keeps rejecting the token for ten minutes, with no further alarm', async () => {
		const h = started();
		refuseTheToken(h);
		await h.workspace.run(h.clock);
		expect(h.workspace.schedule).toMatchObject({
			lifecycle: 'active',
			lastError: expect.stringContaining('rejected the token')
		});
		expect(h.alarms.at(-1)).toBe(h.clock() + TOKEN_REFUSED_RETRY_MS);
		expect(h.rejectedCount()).toBe(0);
		h.advance(TOKEN_REFUSED_LIMIT_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.schedule.lifecycle).toBe('stopped');
		expect(h.rejectedCount()).toBe(1);
		expect(h.alarms.at(-1)).toBeNull();
	});

	it('goes on when GitHub accepts the token again', async () => {
		const h = started();
		refuseTheToken(h);
		await h.workspace.run(h.clock);
		h.advance(TOKEN_REFUSED_RETRY_MS);
		h.readers.sourceResults.push(answerSearch([]));
		h.readers.beforeSourcesAnswer = (budget) => {
			budget.quota = { remaining: 4000, limit: 5000, resetAt: h.clock() + HOUR_MS };
		};
		await h.workspace.run(h.clock);
		expect(h.workspace.schedule).toMatchObject({ refusedSince: null, lastError: null });
		h.advance(TOKEN_REFUSED_LIMIT_MS);
		refuseTheToken(h);
		await h.workspace.run(h.clock);
		expect(h.workspace.schedule.lifecycle).toBe('active');
	});

	it('runs again after a new sign-in, and drops work of the old credential', async () => {
		const h = started();
		h.workspace.stop('GitHub rejected the token.');
		const stoppedAt = h.workspace.schedule.generation;
		h.workspace.restart(h.clock());
		expect(h.workspace.schedule).toMatchObject({ lifecycle: 'active', lastError: null });
		expect(h.workspace.schedule.generation).toBeGreaterThan(stoppedAt);
		expect(h.alarms.at(-1)).not.toBeNull();
	});

	it('writes nothing after it is closed', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		h.readers.facts.set('PR_1', facts(1));
		h.workspace.close();
		await h.workspace.run(h.clock);
		expect(h.store.load()?.items.size ?? 0).toBe(0);
	});

	it('drops the results of work that a stop overtook', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		h.readers.facts.set('PR_1', facts(1));
		await h.workspace.run(h.clock);
		h.advance(SAFETY_READ_EVERY_MS);
		h.readers.facts.set(
			'PR_1',
			facts(1, { title: 'Renamed', updatedAt: new Date(h.clock()).toISOString() })
		);
		h.readers.beforeItemsAnswer = () => h.workspace.stop('Signed out.');
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.get('PR_1')?.facts.title).toBe('Change 1');
	});

	it('pauses an account nobody opened for two weeks, and a visit resumes it', async () => {
		const h = started();
		h.advance(PAUSE_AFTER_NO_PUSH_MS + DAY_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.schedule.lifecycle).toBe('paused');
		expect(h.alarms.at(-1)).toBeNull();
		h.workspace.touch(h.clock());
		expect(h.workspace.schedule.lifecycle).toBe('active');
		expect(h.alarms.at(-1)).not.toBeNull();
	});

	it('counts a reader without the app as use, and writes that at most once an hour', async () => {
		const h = started();
		await h.workspace.run(h.clock);
		const writes = h.alarms.length;
		h.advance(USED_WRITE_GAP_MS - 1);
		h.workspace.used(h.clock());
		expect(h.alarms.length).toBe(writes);
		h.advance(1);
		h.workspace.used(h.clock());
		expect(h.workspace.schedule.lastActive).toBe(h.clock());
		h.advance(PAUSE_AFTER_NO_PUSH_MS);
		await h.workspace.run(h.clock);
		h.workspace.used(h.clock());
		expect(h.workspace.schedule.lifecycle).toBe('active');
	});

	it('announces a view whose search failed, even with the same members', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PULSE_IDLE_MS);
		h.readers.sourceResults.push(
			(specs) => new Map(specs.map((spec) => [spec.id, { outcome: 'failed', error: 'timeout' }]))
		);
		await h.workspace.run(h.clock);
		const { before, after } = h.announced.at(-1)!;
		const errorOf = ({ data }: WorkspaceMoment) => [...data.sources.values()][0].error;
		expect([errorOf(before), errorOf(after)]).toEqual([null, 'timeout']);
	});

	it('announces what a passed time boundary changed while it slept', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		const until = h.clock() + HOUR_MS;
		h.workspace.apply(
			{
				kind: 'snooze',
				itemIds: ['PR_1'],
				snooze: { kind: 'time', id: 's', at: h.clock(), until }
			},
			h.clock()
		);
		h.advance(2 * HOUR_MS);
		const sleptSince = h.workspace.schedule.committedAt;
		WorkspaceEngine.open(h.deps, h.clock());
		const { before, after } = h.announced.at(-1)!;
		expect([before.at, after.at]).toEqual([sleptSince, h.clock()]);
		expect(before.data.items.get('PR_1')?.attention.snooze).not.toBeNull();
		expect(after.data.items.get('PR_1')?.attention.snooze).toBeNull();
	});

	it('wakes for the next time boundary even with no GitHub work due', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		const until = h.clock() + 2 * MINUTE_MS;
		h.workspace.apply(
			{
				kind: 'snooze',
				itemIds: ['PR_1'],
				snooze: { kind: 'time', id: 's', at: h.clock(), until }
			},
			h.clock()
		);
		expect(h.workspace.schedule.boundaryAt).toBe(until);
		expect(h.alarms.at(-1)).toBeLessThanOrEqual(until);
	});
});

describe('Workspace analysis', () => {
	const categoryViews: ItemView[] = [
		{
			id: 'low',
			name: 'Low',
			searches: ['is:pr is:open repo:PostHog/posthog category:effort/low'],
			groupBy: 'none'
		}
	];

	function withModel(answer: (request: DecisionRequest) => Analyzed | null) {
		const h = harness();
		const asked: DecisionRequest[] = [];
		h.readers.analyze = async (request) => {
			asked.push(request);
			return answer(request);
		};
		const workspace = WorkspaceEngine.create(
			h.deps,
			configWith(settingsWith(categoryViews)),
			h.clock()
		);
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		return { ...h, workspace, asked };
	}

	const choose =
		(category: string) =>
		(request: DecisionRequest): Analyzed => ({
			tokens: 100,
			answers: Object.fromEntries(
				Object.keys(request.questions).map((key) => [
					key,
					key.startsWith('choice_')
						? { type: 'choice', choice: category, confidence: 0.9 }
						: { type: 'score', score: 0 }
				])
			)
		});

	it('asks the model about items it found, and fills a category view quietly', async () => {
		const h = withModel(choose('low'));
		await h.workspace.run(h.clock);
		expect(h.asked.length).toBeGreaterThan(0);
		expect(h.workspace.snapshot.views.get('low')?.members).toEqual(['PR_1']);
		expect(h.store.pendingAlerts()).toEqual([]);
		expect(h.workspace.schedule.analysis).toEqual([]);
	});

	it('pauses analysis for the day when the token budget is spent', async () => {
		const h = withModel(choose('low'));
		h.deps.analysisBudget = 0;
		await h.workspace.run(h.clock);
		expect(h.asked).toEqual([]);
		expect(h.workspace.schedule.retryAt.ai).toBe(Date.parse('2026-10-23T00:00:00Z'));
	});

	it('drops an answer about facts that changed while the model worked', async () => {
		const h = withModel((request) => {
			h.workspace.apply(
				{
					kind: 'items',
					read: [facts(1, { title: 'Renamed', updatedAt: new Date(h.clock() + 1).toISOString() })],
					inaccessible: [],
					quiet: true
				},
				h.clock()
			);
			return choose('low')(request);
		});
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.get('PR_1')?.analysis?.choices ?? {}).toEqual({});
	});
});

describe('Workspace projects and teams', () => {
	const projectViews: ItemView[] = [
		{
			id: 'p',
			name: 'Board',
			searches: ['is:pr is:open repo:PostHog/posthog'],
			groupBy: 'project:PostHog/7'
		}
	];
	const definition = {
		key: 'PostHog/7',
		title: 'Website',
		url: 'https://github.com/orgs/PostHog/projects/7',
		statuses: []
	};

	function projectHarness() {
		const h = harness();
		const config = { ...configWith(settingsWith(projectViews)), projectAccess: 'read' as const };
		const workspace = WorkspaceEngine.create(h.deps, config, h.clock());
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		return { ...h, workspace };
	}

	it('reads project status for members of project views, and keeps it stale after a failed read', async () => {
		const h = projectHarness();
		await h.workspace.run(h.clock);
		h.readers.projectStatuses = {
			statusOf: new Map([['PR_1', { 'PostHog/7': 'doing' }]]),
			incomplete: new Set(),
			definitions: [definition]
		};
		h.advance(PROJECTS_EVERY_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.get('PR_1')?.project).toEqual({
			state: 'known',
			statuses: { 'PostHog/7': 'doing' },
			stale: false
		});
		expect(h.workspace.snapshot.config.projects).toEqual([definition]);
		h.readers.projectStatuses = {
			statusOf: new Map(),
			incomplete: new Set(['PR_1']),
			definitions: []
		};
		h.advance(PROJECTS_EVERY_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.get('PR_1')?.project).toMatchObject({
			state: 'known',
			stale: true
		});
	});

	it('does not read projects without project access', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		expect(h.readers.projectCalls).toEqual([]);
	});

	it('refreshes teams every six hours, and keeps the last list when GitHub fails', async () => {
		const h = started();
		h.readers.teamsResult = [{ slug: 'posthog/web', name: 'Web', org: 'posthog' }];
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.config.teams.map((t) => t.slug)).toEqual(['posthog/web']);
		h.readers.teamsResult = null;
		h.advance(7 * HOUR_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.config.teams.map((t) => t.slug)).toEqual(['posthog/web']);
	});
});

describe('Workspace failures', () => {
	it('backs off a failed read, retries it, and gives up after five tries', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		expect(h.workspace.schedule.pendingReads['PR_1']).toMatchObject({
			attempts: 1,
			notBefore: h.clock() + MINUTE_MS
		});
		expect(h.alarms.at(-1)).toBeGreaterThanOrEqual(h.clock() + MINUTE_MS);
		for (const wait of [1, 2, 4, 8]) {
			h.advance(wait * MINUTE_MS);
			await h.workspace.run(h.clock);
		}
		expect(h.workspace.schedule.pendingReads['PR_1']).toBeUndefined();
		expect(h.readers.itemCalls).toHaveLength(5);
	});

	it('stops calling GitHub in the same run after a rate limit, and keeps the search healthy', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push((specs) => {
			return new Map(specs.map((spec) => [spec.id, { outcome: 'failed', error: 'limited' }]));
		});
		h.readers.beforeSourcesAnswer = (budget) => budget.limitUntil(h.clock() + HOUR_MS);
		await h.workspace.run(h.clock);
		expect(h.readers.itemCalls).toEqual([]);
		expect([...h.workspace.snapshot.sources.values()][0].failedSince).toBeNull();
	});

	it('keeps memory equal to storage when a save fails', () => {
		const h = started();
		const save = h.store.save.bind(h.store);
		h.store.save = () => {
			throw new Error('disk full');
		};
		expect(() =>
			h.workspace.apply(
				{ kind: 'items', read: [facts(1)], inaccessible: [], quiet: false },
				h.clock()
			)
		).toThrow('disk full');
		expect(h.workspace.broken).toBe(true);
		expect(h.workspace.snapshot.items.has('PR_1')).toBe(false);
		h.store.save = save;
		const reopened = WorkspaceEngine.open(h.deps, h.clock())!;
		reopened.apply({ kind: 'items', read: [facts(1)], inaccessible: [], quiet: false }, h.clock());
		expect(h.store.load()?.items.has('PR_1')).toBe(true);
	});

	it('keeps an item it read lately for 30 days after it leaves every view', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PROJECTS_EVERY_MS);
		h.readers.facts.set('PR_1', facts(1, { title: 'Still open' }));
		h.readers.sourceResults.push(answerSearch([]));
		await h.workspace.run(h.clock);
		h.advance(DAY_MS);
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.has('PR_1')).toBe(true);
		h.advance(30 * DAY_MS);
		h.workspace.touch(h.clock());
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.has('PR_1')).toBe(false);
	});
});

describe('Workspace delivery', () => {
	function withAlert() {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		return h;
	}

	const reviewRequest = (h: ReturnType<typeof started>): Input => ({
		kind: 'items',
		read: [
			facts(1, {
				updatedAt: new Date(h.clock()).toISOString(),
				reviewRequests: [{ name: ME, team: false }]
			})
		],
		inaccessible: [],
		quiet: false
	});

	it('records an alert as skipped while Hush is open, and announces the history', async () => {
		const h = withAlert();
		await h.workspace.run(h.clock);
		const until = h.clock() + MINUTE_MS;
		h.workspace.appPresent({ focusedUntil: until, visibleUntil: until }, h.clock());
		h.workspace.apply(reviewRequest(h), h.clock());
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toEqual([]);
		expect(h.store.alertHistory(5)[0].delivery).toEqual({ status: 'skipped', reason: 'app-open' });
		expect(h.alertAnnouncements()).toBeGreaterThan(0);
	});

	it('waits for the digest window and wakes for it', async () => {
		const h = withAlert();
		await h.workspace.run(h.clock);
		h.workspace.apply(
			{
				kind: 'settings',
				settings: settingsWith(views, { pushDigestMinutes: 30, pushRepeat: 'every' })
			},
			h.clock()
		);
		h.workspace.apply(reviewRequest(h), h.clock());
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toEqual([]);
		expect(h.workspace.schedule.deliveryDue).toBe(h.clock() + 30 * MINUTE_MS);
		h.advance(30 * MINUTE_MS);
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toHaveLength(1);
		const digestAt = h.clock();
		h.advance(MINUTE_MS);
		h.workspace.apply(
			{
				kind: 'items',
				read: [facts(1, { updatedAt: new Date(h.clock()).toISOString() })],
				inaccessible: [],
				quiet: false
			},
			h.clock()
		);
		h.advance(MINUTE_MS);
		h.workspace.apply(reviewRequest(h), h.clock());
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toHaveLength(1);
		expect(h.workspace.schedule.deliveryDue).toBe(digestAt + 30 * MINUTE_MS);
		expect(h.alarms.at(-1)).toBeLessThanOrEqual(digestAt + 30 * MINUTE_MS);
	});

	it('keeps a failed alert pending, retries it, and gives up after the last attempt', async () => {
		const h = withAlert();
		await h.workspace.run(h.clock);
		h.sender.outcome = 'failed';
		h.workspace.apply(reviewRequest(h), h.clock());
		await h.workspace.run(h.clock);
		const [first] = h.store.alertHistory(1);
		expect(first.delivery).toEqual({
			status: 'pending',
			attempts: 1,
			retryAt: h.clock() + DELIVERY_RETRY_MS
		});
		expect(h.store.lastPushOf('PR_1')).toBeNull();
		for (let attempt = 2; attempt <= MAX_DELIVERY_ATTEMPTS; attempt++) {
			h.advance(DELIVERY_RETRY_MS * attempt);
			await h.workspace.run(h.clock);
		}
		expect(h.sender.sent).toHaveLength(MAX_DELIVERY_ATTEMPTS);
		expect(h.store.alertHistory(1)[0].delivery.status).toBe('failed');
	});

	it('counts each device request against the send budget, and leaves the rest pending', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.facts.set('PR_2', facts(2));
		h.readers.sourceResults.push(answerSearch(['PR_1', 'PR_2']));
		await h.workspace.run(h.clock);
		const requested = (n: number) =>
			facts(n, {
				updatedAt: new Date(h.clock()).toISOString(),
				reviewRequests: [{ name: ME, team: false }]
			});
		h.workspace.apply(
			{ kind: 'items', read: [requested(1), requested(2)], inaccessible: [], quiet: false },
			h.clock()
		);
		h.sender.requestsPerMessage = () => RUN_SEND_BUDGET;
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toHaveLength(1);
		expect(h.store.pendingAlerts()).toHaveLength(1);
		expect(h.workspace.schedule.deliveryDue).toBe(h.clock());
	});

	it('checks the alert again before each send', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.facts.set('PR_2', facts(2));
		h.readers.sourceResults.push(answerSearch(['PR_1', 'PR_2']));
		await h.workspace.run(h.clock);
		h.workspace.apply(
			{
				kind: 'items',
				read: [
					facts(1, {
						updatedAt: new Date(h.clock()).toISOString(),
						reviewRequests: [{ name: ME, team: false }]
					}),
					facts(2, {
						updatedAt: new Date(h.clock()).toISOString(),
						reviewRequests: [{ name: ME, team: false }]
					})
				],
				inaccessible: [],
				quiet: false
			},
			h.clock()
		);
		const send = h.sender.send.bind(h.sender);
		h.sender.send = async (message, channels) => {
			const outcomes = await send(message, channels);
			h.workspace.apply({ kind: 'mute', itemIds: ['PR_1', 'PR_2'] }, h.clock());
			return outcomes;
		};
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toHaveLength(1);
	});
});

describe('Workspace storage and retries', () => {
	it('waits after exhausted reads of a candidate it cannot store', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		for (const wait of [0, 1, 2, 4, 8]) {
			h.advance(wait * MINUTE_MS);
			await h.workspace.run(h.clock);
		}
		expect(h.readers.itemCalls).toHaveLength(5);
		await h.workspace.run(h.clock);
		h.advance(MINUTE_MS);
		await h.workspace.run(h.clock);
		expect(h.readers.itemCalls).toHaveLength(5);
	});

	it('waits after a candidate turns out to be inaccessible', async () => {
		const h = started();
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		h.readers.inaccessible.add('PR_1');
		await h.workspace.run(h.clock);
		expect(h.readers.itemCalls).toHaveLength(1);
		expect(h.alarms.at(-1)).toBeGreaterThan(h.clock() + MINUTE_MS);
	});

	it('never writes again from a broken instance after the workspace reopened', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(SAFETY_READ_EVERY_MS);
		const writeState = h.store.writeState.bind(h.store);
		let reopened: WorkspaceEngine | null = null;
		h.readers.beforeItemsAnswer = () => {
			h.readers.beforeItemsAnswer = null;
			h.store.writeState = () => {
				throw new Error('disk full');
			};
			expect(() => h.workspace.touch(h.clock())).toThrow('disk full');
			h.store.writeState = writeState;
			reopened = WorkspaceEngine.open(h.deps, h.clock())!;
			reopened.apply({ kind: 'mute', itemIds: ['PR_1'] }, h.clock());
		};
		await h.workspace.run(h.clock);
		expect(h.store.load()?.items.get('PR_1')?.attention.muted).toBe(true);
		expect(reopened).not.toBeNull();
	});
});

describe('Workspace step 3 fixes', () => {
	it('stays quiet while it first fills', async () => {
		const h = started();
		h.readers.facts.set(
			'PR_1',
			facts(1, {
				reviewRequests: [{ name: ME, team: false }],
				requestEvents: [
					{ at: new Date(h.clock() - MINUTE_MS).toISOString(), team: false, name: ME }
				]
			})
		);
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		expect(h.sender.sent).toEqual([]);
	});

	it('stays quiet while it fills after a first search that failed', async () => {
		const h = started();
		h.readers.facts.set(
			'PR_1',
			facts(1, {
				reviewRequests: [{ name: ME, team: false }],
				requestEvents: [
					{ at: new Date(h.clock() - MINUTE_MS).toISOString(), team: false, name: ME }
				]
			})
		);
		h.readers.sourceResults.push(
			(specs) =>
				new Map(specs.map((spec) => [spec.id, { outcome: 'failed' as const, error: 'timeout' }]))
		);
		await h.workspace.run(h.clock);
		h.advance(PROJECTS_EVERY_MS);
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.views.get('v')?.members).toEqual(['PR_1']);
		expect(h.sender.sent).toEqual([]);
	});

	it('fills quietly again after a pause', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PAUSE_AFTER_NO_PUSH_MS + DAY_MS);
		await h.workspace.run(h.clock);
		const requested = facts(1, {
			updatedAt: new Date(h.clock()).toISOString(),
			reviewRequests: [{ name: ME, team: false }]
		});
		h.readers.facts.set('PR_1', requested);
		h.workspace.touch(h.clock());
		h.readers.sourceResults.push(
			(specs) =>
				new Map(
					specs.map((spec) => [spec.id, { outcome: 'ok' as const, window: sighting(['PR_1']) }])
				)
		);
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.items.get('PR_1')?.facts.reviewRequests).toHaveLength(1);
		expect(h.sender.sent).toEqual([]);
	});

	it('reads project status for every member over time, not only the first 200', async () => {
		const h = harness();
		const ids = Array.from({ length: 201 }, (_, i) => `PR_${i + 1}`);
		const projectView: ItemView[] = [
			{
				id: 'p',
				name: 'Board',
				searches: ['is:pr is:open repo:PostHog/posthog'],
				groupBy: 'project:PostHog/7'
			}
		];
		const workspace = WorkspaceEngine.create(
			h.deps,
			{ ...configWith(settingsWith(projectView)), projectAccess: 'read' },
			h.clock()
		);
		for (const id of ids) h.readers.facts.set(id, facts(Number(id.slice(3))));
		h.readers.sourceResults.push(answerSearch(ids));
		for (let run = 0; run < 12; run++) {
			await workspace.run(h.clock);
			h.advance(PROJECTS_EVERY_MS);
			h.readers.sourceResults.push(answerSearch(ids));
		}
		const asked = new Set(h.readers.projectCalls.flat());
		expect(asked.size).toBe(201);
	});

	it('keeps stale category answers when the model gives no answer, and waits before asking again', async () => {
		const h = harness();
		h.readers.analyze = async () => ({ answers: {}, tokens: 10 });
		const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await workspace.run(h.clock);
		expect(workspace.snapshot.items.get('PR_1')?.analysis).toBeNull();
		expect(workspace.schedule.retryAt.ai).toBeGreaterThan(h.clock());
		expect(workspace.schedule.lastError).toBeNull();
	});

	it('checks the token budget before each model request', async () => {
		const h = harness();
		let calls = 0;
		h.readers.analyze = async (request) => {
			calls++;
			return {
				tokens: 100,
				answers: Object.fromEntries(
					Object.keys(request.questions).map((key) => [key, { type: 'score', score: 0 }])
				)
			};
		};
		h.deps.analysisBudget = 100;
		const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
		h.readers.facts.set('PR_1', facts(1));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await workspace.run(h.clock);
		expect(calls).toBe(1);
	});
});

describe('Workspace resume', () => {
	it('does not announce older items as new after a pause', async () => {
		const h = started();
		h.readers.facts.set('PR_1', facts(1));
		h.readers.facts.set('PR_2', facts(2));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		await h.workspace.run(h.clock);
		h.advance(PAUSE_AFTER_NO_PUSH_MS + DAY_MS);
		await h.workspace.run(h.clock);
		h.workspace.touch(h.clock());
		h.readers.sourceResults.push(answerSearch(['PR_1', 'PR_2']));
		await h.workspace.run(h.clock);
		expect(h.workspace.snapshot.views.get('v')?.members.sort()).toEqual(['PR_1', 'PR_2']);
		expect(h.sender.sent).toEqual([]);
	});
});
