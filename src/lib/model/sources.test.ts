import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '../shared/durations';
import {
	applySourceRead,
	changedSince,
	newSource,
	sourceHealth,
	STALE_SOURCE_LIMIT_MS,
	usableWindow,
	withSpec
} from './sources';
import { facts, fingerprint, NOW, sighting } from './testing';
import type { SourceSpec } from './types';

const spec: SourceSpec = { id: 's1', adapter: 'search', kind: 'pr', query: 'is:pr is:open' };

describe('source windows', () => {
	it('replaces the window on success, also when GitHub returned a full page of 100', () => {
		const first = applySourceRead(
			newSource(spec),
			{ outcome: 'ok', window: sighting(['A', 'B']) },
			NOW
		);
		const hundred = Array.from({ length: 100 }, (_, i) => `N${i}`);
		const next = applySourceRead(first, { outcome: 'ok', window: sighting(hundred, true) }, NOW);
		expect(usableWindow(next, NOW)?.candidates.map((c) => c.id)).toEqual(hundred.sort());
		expect(sourceHealth(next, spec.id, NOW)).toMatchObject({ truncated: true, stale: false });
	});

	it('keeps the last good window for at most an hour after failures, marked stale', () => {
		const good = applySourceRead(newSource(spec), { outcome: 'ok', window: sighting(['A']) }, NOW);
		const failed = applySourceRead(good, { outcome: 'failed', error: 'timeout' }, NOW);
		const failedAgain = applySourceRead(
			failed,
			{ outcome: 'failed', error: 'timeout' },
			NOW + 30 * MINUTE_MS
		);
		expect(failedAgain.failedSince).toBe(NOW);
		expect(usableWindow(failedAgain, NOW + 59 * MINUTE_MS)).not.toBeNull();
		expect(sourceHealth(failedAgain, spec.id, NOW + 59 * MINUTE_MS)).toMatchObject({ stale: true });
		expect(usableWindow(failedAgain, NOW + STALE_SOURCE_LIMIT_MS)).toBeNull();
		expect(sourceHealth(failedAgain, spec.id, NOW + STALE_SOURCE_LIMIT_MS)).toMatchObject({
			unknown: true
		});
	});

	it('keeps the results when GitHub hid some of them, with what GitHub said', () => {
		const read = applySourceRead(
			newSource(spec),
			{ outcome: 'ok', window: sighting(['A']), error: 'Protected by SAML' },
			NOW
		);
		expect(sourceHealth(read, spec.id, NOW)).toMatchObject({
			stale: false,
			unknown: false,
			error: 'Protected by SAML'
		});
		const next = applySourceRead(read, { outcome: 'ok', window: sighting(['A']) }, NOW);
		expect(sourceHealth(next, spec.id, NOW).error).toBeNull();
	});

	it('drops the window at once when the source is gone', () => {
		const good = applySourceRead(newSource(spec), { outcome: 'ok', window: sighting(['A']) }, NOW);
		expect(
			usableWindow(applySourceRead(good, { outcome: 'gone', error: 'not found' }, NOW), NOW)
		).toBeNull();
	});

	it('treats a source that never ran as unknown, not empty', () => {
		expect(sourceHealth(newSource(spec), spec.id, NOW)).toMatchObject({
			unknown: true,
			stale: false
		});
	});

	it('keeps the window when only the query that runs changes', () => {
		const good = applySourceRead(newSource(spec), { outcome: 'ok', window: sighting(['A']) }, NOW);
		const rolled = withSpec(good, { ...spec, query: 'is:pr is:open updated:>2026-10-16' });
		expect(usableWindow(rolled, NOW)?.candidates).toHaveLength(1);
	});
});

describe('changedSince', () => {
	const stored = facts(1);
	const seen = (over: Parameters<typeof fingerprint>[1] = {}) => fingerprint(stored.id, over);

	it('sees nothing new when the fingerprint is the same', () => {
		expect(changedSince(stored, seen())).toBe(false);
	});

	it('sees CI, a resolved thread, and a conflict, which do not change the update time', () => {
		expect(changedSince(stored, seen({ ci: 'FAILURE' }))).toBe(true);
		expect(changedSince(facts(1, { openThreads: 2 }), seen({ openThreads: 1 }))).toBe(true);
		expect(changedSince(stored, seen({ mergeable: 'CONFLICTING' }))).toBe(true);
		expect(changedSince(facts(1, { mergeable: 'CONFLICTING' }), seen())).toBe(true);
	});

	it('waits while GitHub still computes the merge state', () => {
		expect(
			changedSince(facts(1, { mergeable: 'CONFLICTING' }), seen({ mergeable: 'UNKNOWN' }))
		).toBe(false);
		expect(changedSince(facts(1, { mergeable: 'UNKNOWN' }), seen())).toBe(false);
	});

	it('follows the update time first, and ignores an answer older than the stored facts', () => {
		const later = new Date(NOW).toISOString();
		expect(changedSince(stored, seen({ updatedAt: later }))).toBe(true);
		expect(changedSince(facts(1, { updatedAt: later }), seen({ ci: 'FAILURE' }))).toBe(false);
	});
});
