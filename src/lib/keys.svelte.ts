import { COMMAND, bindings, chordOf, commandIn, keyText, type KeyScope } from '$lib/shared/keymap';

/**
 * Keyboard shortcuts in the browser: your changes (the `keys` setting, set by the app shell)
 * over the defaults in shared/keymap.ts. Handlers use runCommand(); buttons and help ask keysOf().
 */
export const keymap = $state<{ changes: Record<string, string[]> }>({ changes: {} });

export const isMac =
	typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export function setKeyChanges(changes: Record<string, string[]>) {
	keymap.changes = changes;
}

/** The keys in effect now. */
const currentBindings = () => bindings(keymap.changes);

/** The command this key press runs in these scopes (the first scope wins), or null. */
export function commandFor(e: KeyboardEvent, scopes: KeyScope[]): string | null {
	const chord = chordOf(e);
	return chord ? commandIn(currentBindings(), chord, scopes) : null;
}

export type KeyHandlers = Record<string, (() => unknown) | undefined>;

export function runCommand(e: KeyboardEvent, scopes: KeyScope[], handlers: KeyHandlers) {
	const command = COMMAND.get(commandFor(e, scopes) ?? '');
	const run = command && handlers[command.id];
	if (!run) return;
	e.preventDefault();
	if (!e.repeat || command.repeats) run();
}

/** A command's keys as people read them ("⌘ K", "Shift + A"). */
export function keysOf(id: string): string[] {
	return (currentBindings().get(id) ?? []).map((k) => keyText(k, isMac));
}

const OWNS_ITS_KEYS =
	'input, textarea, [contenteditable], [role="menu"], [role="dialog"]:not([data-shares-keys])';

export function ignoreKey(e: KeyboardEvent): boolean {
	const target = e.target;
	return e.defaultPrevented || (target instanceof Element && !!target.closest(OWNS_ITS_KEYS));
}

const CONTROLS = [
	'button',
	'select',
	'summary',
	'[role="button"]',
	'[role="checkbox"]',
	'[role="switch"]',
	'[role="radio"]',
	'[role="tab"]',
	'[role="menuitem"]',
	'[role="combobox"]'
];
const LINKS = ['a[href]', '[role="link"]'];
const ACTIVATED_BY = new Map([
	[' ', CONTROLS.join(', ')],
	['Enter', [...CONTROLS, ...LINKS].join(', ')]
]);

export function keyActivatesFocusedControl({ key, target }: KeyboardEvent): boolean {
	const activated = ACTIVATED_BY.get(key);
	return !!activated && target instanceof Element && target.matches(activated);
}
