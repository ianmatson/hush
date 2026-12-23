import { SvelteMap } from 'svelte/reactivity';
import { itemWriteQueue } from '$lib/item-writes';
import type { ItemRef } from '$lib/shared/item-page';
import { subjectKey } from '$lib/shared/subject';

type Change<Shown> = (shown: Shown) => Shown;

export function pendingChanges<Shown>(refresh: (item: ItemRef) => Promise<unknown>) {
	const pending = new SvelteMap<string, Change<Shown>[]>();
	const keyOf = ({ repo, number }: ItemRef) => subjectKey(repo, number);
	const changesOf = (item: ItemRef) => pending.get(keyOf(item)) ?? [];

	function show(item: ItemRef, change: Change<Shown>) {
		pending.set(keyOf(item), [...changesOf(item), change]);
	}

	function forget(item: ItemRef, changes: Change<Shown>[]) {
		const left = changesOf(item).filter((change) => !changes.includes(change));
		if (left.length) pending.set(keyOf(item), left);
		else pending.delete(keyOf(item));
	}

	const write = itemWriteQueue(async (item) => {
		const written = changesOf(item);
		await refresh(item).catch(() => undefined);
		forget(item, written);
	});

	return {
		over: (item: ItemRef, shown: Shown): Shown =>
			changesOf(item).reduce((result, change) => change(result), shown),

		async showFirst(item: ItemRef, change: Change<Shown>, send: () => Promise<unknown>) {
			show(item, change);
			try {
				await write(item, send);
			} catch (err) {
				forget(item, [change]);
				throw err;
			}
		},

		showAnswer: <Answer>(
			item: ItemRef,
			change: (answer: Answer) => Change<Shown>,
			send: () => Promise<Answer>
		) => write(item, async () => show(item, change(await send())))
	};
}
