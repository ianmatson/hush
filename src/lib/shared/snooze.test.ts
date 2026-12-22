import { describe, expect, it } from 'vitest';
import { eventHappened, eventsAhead, snoozeOutcome, type Snoozable } from './snooze';
import type { Enrichment } from './types';

const since = Date.parse('2026-09-20T12:00:00Z');
const pr = (e: Partial<Enrichment> = {}): Enrichment => ({ kind: 'pr', state: 'open', ...e });
const before = '2026-09-20T11:00:00Z';
const later = '2026-09-20T13:00:00Z';

describe('eventHappened', () => {
	it('CI passes / finishes', () => {
		expect(eventHappened('ci_pass', pr({ ci: 'SUCCESS' }), since, 'ian')).toBe(true);
		expect(eventHappened('ci_pass', pr({ ci: 'FAILURE' }), since, 'ian')).toBe(false);
		expect(eventHappened('ci_done', pr({ ci: 'FAILURE' }), since, 'ian')).toBe(true);
		expect(eventHappened('ci_done', pr({ ci: 'PENDING' }), since, 'ian')).toBe(false);
	});
	it('a reply counts only when it is newer, human, and not mine', () => {
		const c = (author: string, createdAt: string, authorIsBot = false) =>
			pr({ lastComment: { author, createdAt, authorIsBot, body: '', url: '' } });
		expect(eventHappened('reply', c('bob', later), since, 'ian')).toBe(true);
		expect(eventHappened('reply', c('bob', before), since, 'ian')).toBe(false);
		expect(eventHappened('reply', c('ian', later), since, 'ian')).toBe(false);
		expect(eventHappened('reply', c('ci[bot]', later, true), since, 'ian')).toBe(false);
		expect(
			eventHappened(
				'reply',
				pr({ latestReview: { author: 'bob', at: later, state: 'COMMENTED' } }),
				since,
				'ian'
			)
		).toBe(true);
	});
	it('a review by a bot is not a reply or a new review', () => {
		const copilot = pr({
			latestReview: {
				author: 'copilot-pull-request-reviewer',
				authorIsBot: true,
				at: later,
				state: 'COMMENTED'
			}
		});
		expect(eventHappened('reply', copilot, since, 'ian')).toBe(false);
		expect(eventHappened('review', copilot, since, 'ian')).toBe(false);
	});
	it('a reply counts when a bot commented after it', () => {
		const replied = pr({
			previousComment: { author: 'bob', createdAt: later, authorIsBot: false, body: '', url: '' },
			lastComment: { author: 'ci-bot', createdAt: later, authorIsBot: true, body: '', url: '' }
		});
		expect(eventHappened('reply', replied, since, 'ian')).toBe(true);
	});
	it('new commits and new reviews compare with the snooze time', () => {
		expect(eventHappened('commits', pr({ lastCommitAt: later }), since, 'ian')).toBe(true);
		expect(eventHappened('commits', pr({ lastCommitAt: before }), since, 'ian')).toBe(false);
		expect(
			eventHappened(
				'review',
				pr({ latestReview: { author: 'ian', at: later, state: 'APPROVED' } }),
				since,
				'ian'
			)
		).toBe(false);
	});
	it('approved and closed read the current state', () => {
		expect(eventHappened('approved', pr({ reviewDecision: 'APPROVED' }), since, 'ian')).toBe(true);
		expect(eventHappened('closed', pr({ state: 'merged' }), since, 'ian')).toBe(true);
		expect(eventHappened('closed', null, since, 'ian')).toBe(false);
	});
});

describe('eventsAhead', () => {
	const idsAhead = (...items: Snoozable[]) => eventsAhead(items).map((e) => e.id);

	it('offers only events that fit every item', () => {
		expect(idsAhead({ kind: 'pr' })).toContain('ci_pass');
		expect(idsAhead({ kind: 'pr' }, { kind: 'issue' })).toEqual(['reply', 'closed']);
		expect(idsAhead()).toEqual([]);
	});
	it('leaves out an event that already happened for every item', () => {
		const passing: Snoozable = { kind: 'pr', ci: 'SUCCESS' };
		const failing: Snoozable = { kind: 'pr', ci: 'FAILURE' };
		expect(idsAhead(passing)).not.toContain('ci_pass');
		expect(idsAhead(failing)).toContain('ci_pass');
		expect(idsAhead(failing)).not.toContain('ci_done');
		expect(idsAhead(passing, failing)).toContain('ci_pass');
	});
	it('offers no event for a merged or closed item', () => {
		expect(idsAhead({ kind: 'pr', state: 'merged' })).toEqual([]);
		expect(idsAhead({ kind: 'issue', state: 'closed' })).toEqual([]);
	});
});

describe('snoozeOutcome', () => {
	it('wakes on the event', () => {
		expect(snoozeOutcome('ci_pass', pr({ ci: 'SUCCESS' }), since, 'ian')).toEqual({
			wake: true,
			reason: 'CI passed'
		});
	});
	it('wakes when the PR is merged or closed, whatever the condition', () => {
		expect(snoozeOutcome('ci_pass', pr({ state: 'merged', ci: 'FAILURE' }), since, 'ian')).toEqual({
			wake: true,
			reason: 'Merged'
		});
		expect(snoozeOutcome('reply', { kind: 'issue', state: 'closed' }, since, 'ian')).toEqual({
			wake: true,
			reason: 'Closed'
		});
	});
	it('keeps waiting otherwise, and when the PR cannot be read', () => {
		expect(snoozeOutcome('ci_pass', pr({ ci: 'PENDING' }), since, 'ian')).toEqual({ wake: false });
		expect(snoozeOutcome('reply', null, since, 'ian')).toEqual({ wake: false });
	});
});
