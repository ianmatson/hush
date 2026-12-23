import { pick } from '$lib/shared/pick';
import { loadPrefs, savePrefs, TAB_STATUS_KEY, type TabStatusPrefs } from '$lib/tab-status';
import { undoable } from '$lib/undo.svelte';

let prefs = $state.raw(loadPrefs());

function show(next: TabStatusPrefs) {
	prefs = next;
	savePrefs(next);
}

export const tabPrefs = {
	get current() {
		return prefs;
	},
	change(patch: Partial<TabStatusPrefs>) {
		const before = pick(prefs, Object.keys(patch) as (keyof TabStatusPrefs)[]);
		show({ ...prefs, ...patch });
		return undoable(() => show({ ...prefs, ...before }));
	},
	followOtherTabs() {
		const reload = (e: StorageEvent) => {
			if (e.key === TAB_STATUS_KEY) prefs = loadPrefs();
		};
		window.addEventListener('storage', reload);
		return () => window.removeEventListener('storage', reload);
	}
};
