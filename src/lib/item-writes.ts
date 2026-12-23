import type { ItemRef } from '$lib/shared/item-page';
import { subjectKey } from '$lib/shared/subject';

export function itemWriteQueue(onIdle: (item: ItemRef) => unknown) {
	const last = new Map<string, Promise<unknown>>();

	return function write<Answer>(item: ItemRef, send: () => Promise<Answer>): Promise<Answer> {
		const key = subjectKey(item.repo, item.number);
		const written = (last.get(key) ?? Promise.resolve()).then(send);
		const finished = written.catch(() => undefined);
		last.set(key, finished);
		void finished.then(() => {
			if (last.get(key) !== finished) return;
			last.delete(key);
			onIdle(item);
		});
		return written;
	};
}
