import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DiffLine } from '$lib/shared/diff';
import { highlightHunksNow } from './highlight-core';

const context = (text: string): DiffLine => ({ kind: 'context', text, oldLine: 1, newLine: 1 });

function slowClock(msPerReading: number) {
	let now = 0;
	vi.spyOn(Date, 'now').mockImplementation(() => (now += msPerReading));
}

afterEach(() => vi.restoreAllMocks());

describe('highlightHunksNow', () => {
	it('colors a call in a browser that is slow to compile the grammar', async () => {
		slowClock(1000);
		const lines = [context('return code'), context("\t.replace(key, '')")];
		const [tokens] = (await highlightHunksNow([{ lines }], 'tsx')) ?? [];
		const call = tokens?.[1]?.find((token) => token.content.includes('replace'));
		expect(call?.color).toBe('var(--shiki-token-function)');
	});
});
