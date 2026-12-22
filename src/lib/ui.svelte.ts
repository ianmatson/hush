/** Small shared UI state. */
export const ui = $state({
	docksOpen: 0,
	/** The peek panel is docked on the right (wide screens): the page makes room for it. */
	peekDocked: false,
	/** The alert history panel (the bell) is open. It and the peek share the right side. */
	alertsOpen: false,
	shortcutsOpen: false
});
