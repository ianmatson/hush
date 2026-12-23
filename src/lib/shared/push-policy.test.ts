import { describe, expect, it } from 'vitest';
import {
	isWholeIn,
	keptSends,
	mayBuzzAgain,
	validateClearNotifications,
	validateDigestMinutes,
	validatePushLimit,
	validatePushRepeat
} from './push-policy';

const MIN = 60_000;
const NOW = Date.UTC(2026, 9, 7, 12, 0);
const pushedEarlier = { pushedAt: NOW - 10 * MIN, reason: 'review_requested' };

describe('mayBuzzAgain', () => {
	it('lets an item buzz the first time in every mode', () => {
		for (const mode of ['once', 'reason', 'every'] as const)
			expect(mayBuzzAgain(mode, null, 'ci_failed', 0)).toBe(true);
	});
	it('"once": not again until Hush was open after the push', () => {
		expect(mayBuzzAgain('once', pushedEarlier, 'changes_requested', NOW - 20 * MIN)).toBe(false);
		expect(mayBuzzAgain('once', pushedEarlier, 'review_requested', NOW - MIN)).toBe(true);
	});
	it('"reason": also when the reason changes', () => {
		expect(mayBuzzAgain('reason', pushedEarlier, 'review_requested', 0)).toBe(false);
		expect(mayBuzzAgain('reason', pushedEarlier, 'changes_requested', 0)).toBe(true);
	});
	it('"every": always', () => {
		expect(mayBuzzAgain('every', pushedEarlier, 'review_requested', 0)).toBe(true);
	});
});

describe('keptSends', () => {
	it('keeps only the sends inside the limit window, and none without a limit', () => {
		const sends = [NOW - 40 * MIN, NOW - 10 * MIN, NOW];
		expect(keptSends(sends, NOW, { count: 5, minutes: 30 })).toEqual([NOW - 10 * MIN, NOW]);
		expect(keptSends(sends, NOW, null)).toEqual([]);
	});
});

describe('validation', () => {
	it('accepts the documented values', () => {
		expect(validatePushRepeat('once')).toBeNull();
		expect(validateClearNotifications('item')).toBeNull();
		expect(validateDigestMinutes(null)).toBeNull();
		expect(validateDigestMinutes(60)).toBeNull();
		expect(validatePushLimit(null)).toBeNull();
		expect(validatePushLimit({ count: 6, minutes: 30 })).toBeNull();
	});
	it('refuses values out of range or of the wrong shape', () => {
		expect(validatePushRepeat('sometimes')).not.toBeNull();
		expect(validateClearNotifications(true)).not.toBeNull();
		expect(validateDigestMinutes(2)).not.toBeNull();
		expect(validateDigestMinutes(30.5)).not.toBeNull();
		expect(validatePushLimit({ count: 0, minutes: 30 })).not.toBeNull();
		expect(validatePushLimit({ count: 3, minutes: 30, burst: 1 })).not.toBeNull();
	});
});

describe('isWholeIn', () => {
	const range = { min: 5, max: 240 };

	it('takes whole numbers from min to max', () => {
		expect(isWholeIn(5, range)).toBe(true);
		expect(isWholeIn(240, range)).toBe(true);
	});

	it('refuses numbers out of range, parts of a number, and other types', () => {
		expect(isWholeIn(4, range)).toBe(false);
		expect(isWholeIn(241, range)).toBe(false);
		expect(isWholeIn(7.5, range)).toBe(false);
		expect(isWholeIn('30', range)).toBe(false);
	});
});
