import { describe, expect, it } from 'vitest';
import { HOUR_MS, MINUTE_MS } from '../../src/lib/shared/durations';
import type { ItemView } from '../../src/lib/shared/types';
import { NOW, facts, sighting, team } from '../../src/lib/model/testing';
import { ROUTES_KEY, WorkspaceEngine } from '../workspace/engine';
import type { RouteTable } from '../workspace/routes';
import {
	DISCOVERY_DELAY_MS,
	initialSync,
	PULSE_ACTIVE_MS,
	readRetryDelay,
	readsDone,
	readsFailed,
	requestReads,
	ROUTES_RETRY_MS
} from '../workspace/work';
import { configWith, harness, settingsWith } from './workspace-fixtures';

const views: ItemView[] = [
	{ id: 'v', name: 'Website', searches: ['is:pr is:open repo:PostHog/posthog'], groupBy: 'none' }
];

class FakeRouteTable implements RouteTable {
	readonly userId = 7;
	rows = new Set<string>();
	cleared = 0;
	failNext = false;
	beforeApply: (() => Promise<void>) | null = null;

	async list() {
		return [...this.rows];
	}

	async apply(add: string[], remove: string[]) {
		await this.beforeApply?.();
		if (this.failNext) {
			this.failNext = false;
			throw new Error('D1 is down');
		}
		for (const route of add) this.rows.add(route);
		for (const route of remove) this.rows.delete(route);
	}

	async clear() {
		this.cleared++;
		this.rows.clear();
	}
}

const answerSearch = (ids: string[]) => (specs: { id: string }[]) =>
	new Map(specs.map((spec) => [spec.id, { outcome: 'ok' as const, window: sighting(ids) }]));

async function tracking(ids = ['PR_1']) {
	const h = harness();
	const routes = new FakeRouteTable();
	h.deps.routes = routes;
	for (const id of ids) h.readers.facts.set(id, facts(Number(id.slice(3)), { repoId: 555 }));
	h.readers.sourceResults.push(answerSearch(ids));
	const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
	await workspace.run(h.clock);
	return { ...h, routes, workspace };
}

describe('read renewal', () => {
	it('keeps the backoff of a failed read when a webhook asks again', () => {
		const asked = requestReads(initialSync(NOW), ['PR_1'], NOW);
		const failed = readsFailed(asked, ['PR_1'], NOW, NOW);
		expect(requestReads(failed, ['PR_1'], NOW + 1).pendingReads.PR_1).toEqual({
			requestedAt: NOW + 1,
			attempts: 1,
			notBefore: NOW + readRetryDelay(1)
		});
	});

	it('ends a request with a read that started after it, and keeps a newer request', () => {
		const asked = requestReads(initialSync(NOW), ['PR_1'], NOW);
		expect(readsDone(asked, ['PR_1'], NOW).pendingReads).toEqual({});
		const askedAgain = requestReads(asked, ['PR_1'], NOW + 1);
		expect(readsDone(askedAgain, ['PR_1'], NOW).pendingReads.PR_1.requestedAt).toBe(NOW + 1);
	});
});

describe('Workspace.invalidate', () => {
	it('requests a read of a tracked item, and nothing for a route it does not track', async () => {
		const h = await tracking();
		h.workspace.invalidate(['555#2', '999#1'], h.clock());
		expect(h.workspace.schedule.pendingReads).toEqual({});
		expect(h.workspace.schedule.lastWebhookAt).toBeNull();
		h.workspace.invalidate(['555#1'], h.clock());
		expect(Object.keys(h.workspace.schedule.pendingReads)).toEqual(['PR_1']);
		expect(h.workspace.schedule.lastWebhookAt).toBe(h.clock());
		expect(h.alarms.at(-1)).toBe(h.clock());
	});

	it('searches soon after a request to this person or their team, once for a burst', async () => {
		const h = await tracking();
		h.workspace.apply({ kind: 'teams', teams: [team('PostHog/website')] }, h.clock());
		await h.workspace.run(h.clock);
		h.workspace.touch(h.clock());
		h.workspace.invalidate(['999#1', '@7'], h.clock());
		const soon = h.clock() + DISCOVERY_DELAY_MS;
		expect(h.alarms.at(-1)).toBe(soon);
		h.advance(1000);
		h.workspace.invalidate(['999#2', '@posthog/website'], h.clock());
		expect(h.workspace.schedule.discoverAt).toBe(soon);
		h.advance(DISCOVERY_DELAY_MS);
		const searches = h.readers.sourceCalls;
		await h.workspace.run(h.clock);
		expect(h.readers.sourceCalls).toBe(searches + 1);
		expect(h.alarms.at(-1)).toBe(h.clock() + PULSE_ACTIVE_MS);
	});

	it('asks for one more read when a delivery arrives during a read', async () => {
		const h = await tracking();
		h.workspace.invalidate(['555#1'], h.clock());
		h.readers.beforeItemsAnswer = () => {
			h.advance(1);
			h.workspace.invalidate(['555#1'], h.clock());
		};
		await h.workspace.run(h.clock);
		expect(Object.keys(h.workspace.schedule.pendingReads)).toEqual(['PR_1']);
	});

	it('does nothing for a Workspace that is not active', async () => {
		const h = await tracking();
		h.workspace.stop('Signed out');
		h.workspace.invalidate(['555#1'], h.clock());
		expect(h.workspace.schedule.pendingReads).toEqual({});
	});
});

describe('route sync', () => {
	it('sends the routes of tracked items after the first run, and no route without a repository id', async () => {
		const h = harness();
		const routes = new FakeRouteTable();
		h.deps.routes = routes;
		h.readers.facts.set('PR_1', facts(1, { repoId: 555 }));
		h.readers.facts.set('PR_2', facts(2));
		h.readers.sourceResults.push(answerSearch(['PR_1', 'PR_2']));
		const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
		await workspace.run(h.clock);
		expect([...routes.rows]).toEqual(['555#1', '@7']);
		expect(h.store.readState(ROUTES_KEY)).toEqual(['555#1', '@7']);
		expect(workspace.schedule.routesDue).toBeNull();
	});

	it('retries a failed sync later, and still does the GitHub work of that run', async () => {
		const h = harness();
		const routes = new FakeRouteTable();
		routes.failNext = true;
		h.deps.routes = routes;
		h.readers.facts.set('PR_1', facts(1, { repoId: 555 }));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
		await workspace.run(h.clock);
		expect(workspace.snapshot.items.has('PR_1')).toBe(true);
		expect(routes.rows.size).toBe(0);
		expect(workspace.schedule.routesDue).toBe(h.clock() + ROUTES_RETRY_MS);
		h.advance(ROUTES_RETRY_MS);
		await workspace.run(h.clock);
		expect([...routes.rows]).toEqual(['555#1', '@7']);
	});

	it('syncs routes while GitHub is rate-limited', async () => {
		const h = harness();
		const routes = new FakeRouteTable();
		h.deps.routes = routes;
		h.readers.facts.set('PR_1', facts(1, { repoId: 555 }));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
		routes.failNext = true;
		await workspace.run(h.clock);
		h.readers.beforeSourcesAnswer = (budget) => budget.limitUntil(h.clock() + HOUR_MS);
		h.advance(ROUTES_RETRY_MS);
		workspace.touch(h.clock());
		await workspace.run(h.clock);
		expect(workspace.schedule.retryAt.github).toBeGreaterThan(h.clock());
		expect([...routes.rows]).toEqual(['555#1', '@7']);
	});

	it('clears its routes when it stops, and sends them all again after a restart', async () => {
		const h = await tracking();
		h.readers.beforeSourcesAnswer = (budget) => void (budget.unauthorized = true);
		h.advance(10 * MINUTE_MS);
		await h.workspace.run(h.clock);
		expect(h.routes.rows.size).toBe(0);
		expect(h.store.readState(ROUTES_KEY)).toEqual([]);
		h.readers.beforeSourcesAnswer = null;
		h.workspace.restart(h.clock());
		await h.workspace.run(h.clock);
		expect([...h.routes.rows]).toEqual(['555#1', '@7']);
	});

	it('refuses the checkpoint of a batch that commits after a stop', async () => {
		const h = harness();
		const routes = new FakeRouteTable();
		h.deps.routes = routes;
		h.readers.facts.set('PR_1', facts(1, { repoId: 555 }));
		h.readers.sourceResults.push(answerSearch(['PR_1']));
		const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
		routes.beforeApply = async () => {
			routes.beforeApply = null;
			workspace.stop('Signed out');
		};
		await workspace.run(h.clock);
		expect(routes.rows.size).toBe(0);
		expect(h.store.readState(ROUTES_KEY) ?? []).toEqual([]);
	});

	it('retries a failed daily repair as a repair', async () => {
		const h = await tracking();
		h.routes.rows.clear();
		h.routes.rows.add('1#1');
		h.routes.failNext = true;
		h.advance(25 * HOUR_MS);
		h.workspace.touch(h.clock());
		await h.workspace.run(h.clock);
		expect([...h.routes.rows]).toEqual(['1#1']);
		h.advance(ROUTES_RETRY_MS);
		await h.workspace.run(h.clock);
		expect([...h.routes.rows]).toEqual(['555#1', '@7']);
	});

	it('repairs drift in the daily cleanup', async () => {
		const h = await tracking();
		h.routes.rows.clear();
		h.routes.rows.add('1#1');
		h.advance(25 * HOUR_MS);
		h.workspace.touch(h.clock());
		await h.workspace.run(h.clock);
		expect([...h.routes.rows]).toEqual(['555#1', '@7']);
	});
});
