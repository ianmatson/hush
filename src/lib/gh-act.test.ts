import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PeekDTO } from './shared/types';

vi.mock('$app/environment', () => ({ browser: false }));
vi.mock('svelte-sonner', () => ({
	toast: Object.assign(vi.fn(), {
		loading: vi.fn(() => 'toast'),
		success: vi.fn(),
		error: vi.fn(),
		dismiss: vi.fn()
	})
}));
vi.mock('$lib/api', () => ({ ApiError: class extends Error {}, api: { ghAction: vi.fn() } }));

const { api } = await import('$lib/api');
const { sendAction } = await import('./gh-act.svelte');
const { keys, queryClient } = await import('./queries');
const { undo } = await import('./undo.svelte');

const HEAD = 'a'.repeat(40);
const pull = {
	repo: 'acme/web',
	number: 7,
	state: 'open',
	draft: false,
	timeline: { items: [], total: 0 },
	can: {
		id: 'PR_7',
		pr: { headOid: HEAD, failedRuns: [], autoMerge: { on: true, method: 'REBASE' } }
	}
} as unknown as PeekDTO;

const shown = () => queryClient.getQueryData<PeekDTO>(keys.peek('acme/web', 7));
const sent = () =>
	vi.mocked(api.ghAction).mock.calls.map(([{ action, method }]) => [action, method]);
const accepted = async () => ({ entry: null, stillMerging: false }) as never;

describe('sendAction', () => {
	beforeEach(() => {
		while (undo.last) undo.last();
		queryClient.clear();
		queryClient.setQueryData(keys.peek('acme/web', 7), pull);
		vi.mocked(api.ghAction).mockReset().mockImplementation(accepted);
	});

	it('shows the new state at once', async () => {
		await sendAction(pull, 'close');
		expect(shown()).toMatchObject({ state: 'closed' });
		await sendAction(pull, 'draft');
		expect(shown()).toMatchObject({ draft: true });
	});

	it('keeps the state while GitHub still merges', async () => {
		vi.mocked(api.ghAction).mockResolvedValue({ entry: null, stillMerging: true } as never);
		await sendAction(pull, 'merge', { method: 'SQUASH' });
		expect(shown()).toMatchObject({ state: 'open' });
	});

	it('reads the item again when GitHub refuses', async () => {
		vi.mocked(api.ghAction).mockRejectedValue(new Error('The branch has new commits.'));
		expect(await sendAction(pull, 'merge', { method: 'SQUASH' })).toBe(false);
		expect(queryClient.getQueryState(keys.peek('acme/web', 7))?.isInvalidated).toBe(true);
		expect(undo.last).toBeUndefined();
	});

	it('takes an action back once, with the merge method that it had', async () => {
		await sendAction(pull, 'auto_merge_off');
		undo.last?.();
		await vi.waitFor(() =>
			expect(sent()).toEqual([
				['auto_merge_off', undefined],
				['auto_merge', 'REBASE']
			])
		);
		expect(undo.last).toBeUndefined();
	});

	it('waits for the answer before it takes an action back', async () => {
		let answer: () => void = () => {};
		vi.mocked(api.ghAction).mockImplementationOnce(
			() => new Promise((resolve) => (answer = () => resolve({ entry: null } as never)))
		);
		const closing = sendAction(pull, 'close');
		undo.last?.();
		await new Promise((resolve) => setTimeout(resolve));
		expect(sent()).toEqual([['close', undefined]]);

		answer();
		await closing;
		await vi.waitFor(() => expect(sent().at(-1)?.[0]).toBe('reopen'));
	});
});
