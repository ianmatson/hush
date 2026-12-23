import { describe, expect, it } from 'vitest';
import { itemFacts } from './item-facts';
import { previewItem } from './row-preview';
import type { DashItem } from '$lib/shared/types';

const quietPr = (over: Partial<DashItem> = {}): DashItem => ({
	...previewItem('pr'),
	turnReason: 'Waiting for review',
	ci: null,
	reviewDecision: null,
	openThreads: 0,
	mergeable: 'MERGEABLE',
	draft: false,
	changes: [],
	muted: false,
	snooze: undefined,
	authorAssociation: 'MEMBER',
	...over
});

const labels = (i: DashItem) => itemFacts(i).map((f) => f.label);

describe('itemFacts', () => {
	it('has nothing to say about a quiet pull request', () => {
		expect(itemFacts(quietPr())).toEqual([]);
	});

	it('leaves out what the reason already says', () => {
		const failing = { ci: 'FAILURE', mergeable: 'CONFLICTING' } as const;
		expect(labels(quietPr(failing))).toEqual(['Checks fail', 'Conflicts']);
		expect(labels(quietPr({ ...failing, turnReason: 'CI fails' }))).toEqual(['Conflicts']);
	});

	it('puts what changed since you looked before the standing facts', () => {
		const item = quietPr({
			reviewDecision: 'APPROVED',
			changes: [{ kind: 'commits', text: '+2 commits', tone: null }]
		});
		expect(labels(item)).toEqual(['+2 commits', 'Approved']);
	});

	it('does not repeat changes that the row shows in another place', () => {
		const item = quietPr({
			ci: 'SUCCESS',
			changes: [
				{ kind: 'ci', text: 'CI passes', tone: 'good' },
				{ kind: 'labels', text: 'Labels added', tone: null, labels: ['bug'] }
			]
		});
		expect(labels(item)).toEqual(['Checks pass']);
	});

	it('says how an item was put aside, muted before snoozed', () => {
		expect(labels(quietPr({ snooze: {} }))).toEqual(['Until new activity']);
		expect(labels(quietPr({ snooze: {}, muted: true }))).toEqual(['Muted']);
	});

	it('counts one open thread in the singular', () => {
		expect(labels(quietPr({ openThreads: 1 }))).toEqual(['1 open thread']);
		expect(labels(quietPr({ openThreads: 2 }))).toEqual(['2 open threads']);
	});

	it('ends with the place in the stack', () => {
		const facts = itemFacts(quietPr({ draft: true }), { position: 2, size: 3 });
		expect(facts.map((f) => f.label)).toEqual(['Draft', '2 of 3']);
	});
});
