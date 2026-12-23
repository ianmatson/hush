import { describe, expect, it } from 'vitest';
import { changesNothing, itemsPatch, MAX_PATCH_ROWS, patchedItems, patchFits } from './patch';
import type { ItemsResponse, ViewRow } from './present';
import { NOW } from './testing';

const row = (n: number, title = `Change ${n}`) => ({ itemId: `PR_${n}`, title }) as ViewRow;

const answer = (revision: number, rows: ViewRow[], over: Partial<ItemsResponse> = {}) => ({
	revision,
	evaluatedAt: NOW + revision,
	rows,
	views: [],
	projects: [],
	teams: [],
	...over
});

const byId = (response: ItemsResponse) => ({
	...response,
	rows: [...response.rows].sort((a, b) => a.itemId.localeCompare(b.itemId))
});

describe('itemsPatch', () => {
	const before = answer(3, [row(1), row(2), row(3)]);
	const after = answer(4, [row(4), row(3), row(1, 'Renamed')], {
		teams: [{ slug: 'o/web', name: 'Web', org: 'o' }]
	});

	it('carries only the rows that changed, and gives the full answer when applied', () => {
		const patch = itemsPatch(before, after)!;
		expect(patch.rows.map((r) => r.itemId)).toEqual(['PR_4', 'PR_1']);
		expect(patch.gone).toEqual(['PR_2']);
		expect(patch).not.toHaveProperty('views');
		expect(byId(patchedItems(before, patch))).toEqual(byId(after));
	});

	it('gives the same answer when it is applied twice', () => {
		const patch = itemsPatch(before, after)!;
		const once = patchedItems(before, patch);
		expect(patchFits(once, patch)).toBe(true);
		expect(patchedItems(once, patch)).toEqual(once);
	});

	it('fits only an answer it starts from', () => {
		const patch = itemsPatch(before, after)!;
		expect(patchFits(before, patch)).toBe(true);
		expect(patchFits(answer(2, []), patch)).toBe(false);
		expect(patchFits(answer(5, []), patch)).toBe(false);
	});

	it('changes nothing when only time passed, and still moves the revision on', () => {
		expect(changesNothing(itemsPatch(before, { ...before, evaluatedAt: NOW + 9 })!)).toBe(true);
		expect(changesNothing(itemsPatch(before, { ...before, revision: 4 })!)).toBe(false);
		expect(changesNothing(itemsPatch(before, after)!)).toBe(false);
	});

	it('leaves a large change to a full read', () => {
		const many = Array.from({ length: MAX_PATCH_ROWS + 1 }, (_, n) => row(n + 10));
		expect(itemsPatch(before, answer(4, many))).toBeNull();
	});
});
