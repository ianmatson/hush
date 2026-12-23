import { describe, expect, it } from 'vitest';
import { countHidden } from '../shared/hideable';
import { awaitsFirstRead, type ViewSummary } from './present';
import type { SourceHealth } from './types';

const health = (over: Partial<SourceHealth> = {}): SourceHealth => ({
	sourceId: 's',
	stale: false,
	unknown: false,
	truncated: false,
	error: null,
	...over
});
const answer = (...health: SourceHealth[]): { views: ViewSummary[] } => ({
	views: [{ id: 'mine', health, skipped: null, hidden: [], nextBoundary: null }]
});

describe('awaitsFirstRead', () => {
	it('is true for a view that the server did not hear about yet', () => {
		expect(awaitsFirstRead(answer(health()), 'just-made')).toBe(true);
	});

	it('is true until each search has its first answer', () => {
		expect(awaitsFirstRead(answer(health(), health({ unknown: true })), 'mine')).toBe(true);
		expect(awaitsFirstRead(answer(health(), health()), 'mine')).toBe(false);
	});

	it('is false when the first read failed, so that the error shows', () => {
		const failed = health({ unknown: true, error: 'GitHub is down.' });
		expect(awaitsFirstRead(answer(failed), 'mine')).toBe(false);
	});
});
