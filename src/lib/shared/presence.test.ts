import { describe, expect, it } from 'vitest';
import {
	FOCUS_LASTS_MS,
	leaseOf,
	longestLease,
	NOT_PRESENT,
	PRESENCE_LASTS_MS,
	PRESENCE_RENEW_MS,
	presenceOf,
	reportIsDue
} from './presence';

const NOW = 1_800_000_000_000;

describe('presenceOf', () => {
	const page = { visible: true, focused: true, activeAt: NOW };

	it('is focused while you use the page, and visible after five quiet minutes', () => {
		expect(presenceOf(page, NOW)).toBe('focused');
		expect(presenceOf(page, NOW + FOCUS_LASTS_MS)).toBe('visible');
	});

	it('is visible beside the app you work in, and hidden in the background', () => {
		expect(presenceOf({ ...page, focused: false }, NOW)).toBe('visible');
		expect(presenceOf({ ...page, visible: false }, NOW)).toBe('hidden');
	});
});

describe('reportIsDue', () => {
	it('reports a change at once, and renews before the lease ends', () => {
		const last = { presence: 'visible', at: NOW } as const;
		expect(reportIsDue(null, 'hidden', NOW)).toBe(true);
		expect(reportIsDue(last, 'focused', NOW)).toBe(true);
		expect(reportIsDue(last, 'visible', NOW + PRESENCE_RENEW_MS - 1)).toBe(false);
		expect(reportIsDue(last, 'visible', NOW + PRESENCE_RENEW_MS)).toBe(true);
		expect(PRESENCE_RENEW_MS).toBeLessThan(PRESENCE_LASTS_MS);
	});

	it('never renews a hidden page', () => {
		const last = { presence: 'hidden', at: NOW } as const;
		expect(reportIsDue(last, 'hidden', NOW + PRESENCE_LASTS_MS * 10)).toBe(false);
	});
});

describe('leases', () => {
	it('keeps the longest lease of all open pages', () => {
		const focused = leaseOf('focused', NOW);
		const visible = leaseOf('visible', NOW + 1);
		expect(longestLease([leaseOf('hidden', NOW), focused, visible])).toEqual({
			focusedUntil: NOW + PRESENCE_LASTS_MS,
			visibleUntil: NOW + 1 + PRESENCE_LASTS_MS
		});
		expect(longestLease([])).toEqual(NOT_PRESENT);
	});
});
