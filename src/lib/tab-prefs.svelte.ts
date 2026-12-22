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
		const before = prefs;
		show({ ...before, ...patch });
		return undoable(() => show(before));
	},
	followOtherTabs() {
		const reload = (e: StorageEvent) => {
			if (e.key === TAB_STATUS_KEY) prefs = loadPrefs();
		};
		window.addEventListener('storage', reload);
		return () => window.removeEventListener('storage', reload);
	}
};
