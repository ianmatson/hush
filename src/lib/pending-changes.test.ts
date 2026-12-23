import { describe, expect, it, vi } from 'vitest';
import { pendingChanges } from './pending-changes';

const WEB = { repo: 'sandbox/web', number: 7 };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const add = (word: string) => (words: string[]) =>
	words.includes(word) ? words : [...words, word];

function setup() {
	const refreshed = Promise.withResolvers<void>();
	const refresh = vi.fn(() => refreshed.promise);
	const changes = pendingChanges<string[]>(refresh);
	return { changes, refresh, refreshed };
}

describe('changes on their way to GitHub', () => {
	it('show at once, over every read, until a read that started after the write', async () => {
		const { changes, refresh, refreshed } = setup();
		const answer = Promise.withResolvers<void>();
		const written = changes.showFirst(WEB, add('new'), () => answer.promise);
		expect(changes.over(WEB, ['old'])).toEqual(['old', 'new']);
		expect(changes.over(WEB, ['old', 'other'])).toEqual(['old', 'other', 'new']);
		answer.resolve();
		await written;
		await flush();
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(changes.over(WEB, ['old'])).toEqual(['old', 'new']);
		refreshed.resolve();
		await flush();
		expect(changes.over(WEB, ['old'])).toEqual(['old']);
	});

	it('go away when GitHub refuses them, and the later ones stay', async () => {
		const { changes } = setup();
		const refusal = Promise.withResolvers<void>();
		const later = Promise.withResolvers<void>();
		const refused = changes.showFirst(WEB, add('refused'), () => refusal.promise);
		void changes.showFirst(WEB, add('later'), () => later.promise);
		expect(changes.over(WEB, [])).toEqual(['refused', 'later']);
		refusal.reject(new Error('Refused'));
		await expect(refused).rejects.toThrow('Refused');
		expect(changes.over(WEB, [])).toEqual(['later']);
		later.resolve();
	});

	it('that come from the answer show when GitHub gives it', async () => {
		const { changes } = setup();
		const answer = Promise.withResolvers<string>();
		const written = changes.showAnswer(WEB, add, () => answer.promise);
		expect(changes.over(WEB, ['old'])).toEqual(['old']);
		answer.resolve('answered');
		await written;
		expect(changes.over(WEB, ['old'])).toEqual(['old', 'answered']);
	});

	it('made during the refresh wait for their own', async () => {
		const { changes, refresh, refreshed } = setup();
		await changes.showFirst(WEB, add('first'), async () => {});
		await flush();
		const answer = Promise.withResolvers<void>();
		void changes.showFirst(WEB, add('second'), () => answer.promise);
		refreshed.resolve();
		await flush();
		expect(changes.over(WEB, ['first'])).toEqual(['first', 'second']);
		answer.resolve();
		await flush();
		expect(refresh).toHaveBeenCalledTimes(2);
		expect(changes.over(WEB, ['first', 'second'])).toEqual(['first', 'second']);
	});

	it('made in a quick series stay until the refresh after the last one', async () => {
		const refreshes: PromiseWithResolvers<void>[] = [];
		const changes = pendingChanges<string[]>(() => {
			refreshes.push(Promise.withResolvers<void>());
			return refreshes[refreshes.length - 1].promise;
		});
		for (const word of ['first', 'second', 'third']) {
			await changes.showFirst(WEB, add(word), async () => {});
			await flush();
		}
		refreshes[0].resolve();
		refreshes[1].resolve();
		await flush();
		expect(changes.over(WEB, [])).toEqual(['first', 'second', 'third']);
		refreshes[2].resolve();
		await flush();
		expect(changes.over(WEB, [])).toEqual([]);
	});

	it('belong to one item', () => {
		const { changes } = setup();
		void changes.showFirst(WEB, add('new'), () => new Promise(() => {}));
		expect(changes.over({ ...WEB, number: 8 }, [])).toEqual([]);
	});
});
