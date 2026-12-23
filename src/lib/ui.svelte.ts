import { untrack } from 'svelte';

/** Small shared UI state. */
export const ui = $state({
	docksOpen: 0,
	/** The alert history panel (the bell) is open. It and the peek share the right side. */
	alertsOpen: false,
	shortcutsOpen: false
});

export function raiseToasts() {
	untrack(() => (ui.docksOpen += 1));
	return () => (ui.docksOpen -= 1);
}
