import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: false }));
vi.mock('svelte-sonner', () => ({ toast: { dismiss: vi.fn() } }));

const { undo, undoable } = await import('./undo.svelte');

const settled = () => new Promise((resolve) => setTimeout(resolve));

function openEnded() {
	let finish = () => {};
	let fail = () => {};
	const work = new Promise<void>((resolve, reject) => {
		finish = resolve;
		fail = () => reject(new Error('GitHub is down'));
	});
	return { work, finish, fail };
}

describe('undo', () => {
	let takenBack: string[];
	const act = (name: string, work?: Promise<unknown>) => undoable(() => takenBack.push(name), work);

	beforeEach(() => {
		takenBack = [];
	});

	it('takes back the last action first, also while its work still runs', async () => {
		const { work, finish } = openEnded();
		act('snooze');
		act('mute', work);
		undo.last?.();
		undo.last?.();
		await settled();
		expect(takenBack).toEqual([]);

		finish();
		await settled();
		expect(takenBack).toEqual(['mute', 'snooze']);
	});

	it('finishes one undo before it starts the next', async () => {
		const { work, finish } = openEnded();
		act('snooze');
		undoable(() => work);
		undo.last?.();
		undo.last?.();
		await settled();
		expect(takenBack).toEqual([]);

		finish();
		await settled();
		expect(takenBack).toEqual(['snooze']);
	});

	it('has nothing to take back for an action that failed', async () => {
		const { work, fail } = openEnded();
		act('snooze');
		act('mute', work);
		undo.last?.();
		undo.last?.();
		fail();
		await settled();
		expect(takenBack).toEqual(['snooze']);
	});

	it('goes on after an undo that fails', async () => {
		act('snooze');
		undoable(() => Promise.reject(new Error('GitHub is down')));
		undo.last?.();
		undo.last?.();
		await settled();
		expect(takenBack).toEqual(['snooze']);
	});

	it('takes back an action once', async () => {
		act('snooze');
		const takeBack = undo.last;
		takeBack?.();
		takeBack?.();
		await settled();
		expect(takenBack).toEqual(['snooze']);
		expect(undo.last).toBeUndefined();
	});
});
