import { untrack } from 'svelte';
import { changesDuring, visitWith, type OpenItem, type Visit } from './shared/changes';

export function changesSinceOpening(openItem: () => OpenItem | null | undefined) {
	let visit = $state.raw<Visit | null>(null);
	$effect.pre(() => {
		const item = openItem();
		visit = item
			? visitWith(
					item,
					untrack(() => visit)
				)
			: null;
	});
	const shown = $derived({
		changes: visit ? changesDuring(visit) : [],
		seenAt: visit?.seenBefore ?? null
	});
	return {
		get current() {
			return shown;
		}
	};
}
