import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '../../src/lib/shared/durations';
import { SEARCH_VIEW_ID } from '../../src/lib/shared/item-views';
import type { SubjectFacts } from '../../src/lib/shared/subject';
import { facts, sighting, view } from '../../src/lib/model/testing';
import type { SourceSpec } from '../../src/lib/model/types';
import { WorkspaceEngine } from '../workspace/engine';
import { MAX_SEARCH_READS } from '../workspace/search';
import { configWith, harness, settingsWith } from './workspace-fixtures';

const found =
	(ids: string[], truncated = false) =>
	(specs: SourceSpec[]) =>
		new Map(
			specs.map((spec) => [spec.id, { outcome: 'ok' as const, window: sighting(ids, truncated) }])
		);

async function tracking(...tracked: SubjectFacts[]) {
	const h = harness();
	const views = [view('v', ['is:pr is:open repo:PostHog/posthog'])];
	const workspace = WorkspaceEngine.create(h.deps, configWith(settingsWith(views)), h.clock());
	for (const each of tracked) h.readers.facts.set(each.id, each);
	h.readers.sourceResults.push(found(tracked.map(({ id }) => id)));
	await workspace.run(h.clock);
	h.readers.itemCalls = [];
	return {
		...h,
		workspace,
		search(ids: string[], ...others: SubjectFacts[]) {
			for (const each of others) h.readers.facts.set(each.id, each);
			h.readers.sourceResults.push(found(ids));
			return workspace.search('is:pr is:open', h.clock);
		}
	};
}

describe('WorkspaceEngine.search', () => {
	it('reads only the items that Hush does not keep fresh for a view', async () => {
		const h = await tracking(facts(1));
		const answer = await h.search(['PR_1', 'PR_2'], facts(2));
		expect(h.readers.itemCalls).toEqual([['PR_2']]);
		expect(answer.rows.map((row) => row.number).sort()).toEqual([1, 2]);
		expect(answer.rows.every((row) => row.views.includes(SEARCH_VIEW_ID))).toBe(true);
	});

	it('reads an item again that left every view, because nothing keeps it fresh', async () => {
		const h = await tracking(facts(1));
		h.readers.sourceResults.push(found([]));
		h.advance(MINUTE_MS * 20);
		await h.workspace.run(h.clock);
		h.readers.itemCalls = [];
		const answer = await h.search(['PR_1'], facts(1, { title: 'New title' }));
		expect(h.readers.itemCalls).toEqual([['PR_1']]);
		expect(answer.rows[0].title).toBe('New title');
	});

	it('shows an item in your views as you left it, and any other item as read', async () => {
		const h = await tracking(facts(1));
		h.workspace.apply({ kind: 'unread', itemIds: ['PR_1'] }, h.clock());
		const answer = await h.search(['PR_1', 'PR_2'], facts(2));
		expect(Object.fromEntries(answer.rows.map((row) => [row.number, row.unread]))).toEqual({
			1: true,
			2: false
		});
	});

	it('hides no bots and no drafts of others', async () => {
		const h = await tracking();
		const answer = await h.search(
			['PR_1', 'PR_2'],
			facts(1, { author: 'dependabot[bot]', authorIsBot: true }),
			facts(2, { draft: true })
		);
		expect(answer.rows).toHaveLength(2);
	});

	it('keeps nothing and alerts about nothing', async () => {
		const h = await tracking(facts(1));
		const before = h.workspace.snapshot;
		await h.search(['PR_1', 'PR_2'], facts(2, { reviewRequests: [{ name: 'ian', team: false }] }));
		expect(h.workspace.snapshot).toBe(before);
		expect(h.store.load()?.items.has('PR_2')).toBe(false);
		expect(h.store.pendingAlerts()).toEqual([]);
	});

	it('says that results are missing when it could not read them all', async () => {
		const h = await tracking();
		const many = Array.from({ length: MAX_SEARCH_READS + 1 }, (_, k) => facts(k + 1));
		const tooMany = await h.search(
			many.map(({ id }) => id),
			...many
		);
		expect(tooMany.rows).toHaveLength(MAX_SEARCH_READS);
		expect(tooMany.views[0].health[0].truncated).toBe(true);
		const unread = await h.search(['PR_1', 'PR_FAILS']);
		expect(unread.views[0].health[0].truncated).toBe(true);
	});

	it('does not miss an item that GitHub hides from you', async () => {
		const h = await tracking();
		h.readers.inaccessible.add('PR_SECRET');
		const answer = await h.search(['PR_1', 'PR_SECRET'], facts(1));
		expect(answer.rows).toHaveLength(1);
		expect(answer.views[0].health[0].truncated).toBe(false);
	});

	it('gives the error of a search that GitHub refused', async () => {
		const h = await tracking();
		h.readers.sourceResults.push(
			(specs) => new Map(specs.map(({ id }) => [id, { outcome: 'failed', error: 'No such user.' }]))
		);
		const answer = await h.workspace.search('author:nobody', h.clock);
		expect(answer.rows).toEqual([]);
		expect(answer.views[0].health[0]).toMatchObject({ unknown: true, error: 'No such user.' });
	});

	it('says when to try again while GitHub limits Hush, and asks nothing', async () => {
		const h = await tracking();
		h.readers.beforeSourcesAnswer = (budget) => budget.limitUntil(h.clock() + 5 * MINUTE_MS);
		await h.search([]);
		const calls = h.readers.sourceCalls;
		await expect(h.search([])).rejects.toThrow('Try again in 5 minutes.');
		expect(h.readers.sourceCalls).toBe(calls);
		expect(h.alarms.at(-1)).toBeGreaterThanOrEqual(h.clock() + 5 * MINUTE_MS);
	});

	it('says so when GitHub rejects the token', async () => {
		const h = await tracking();
		h.readers.beforeSourcesAnswer = (budget) => void (budget.unauthorized = true);
		await expect(h.search(['PR_1'], facts(1))).rejects.toThrow('GitHub rejected the token.');
		expect(h.readers.itemCalls.flat()).toEqual([]);
	});
});
