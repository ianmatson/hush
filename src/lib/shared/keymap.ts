/**
 * Every keyboard shortcut in Hush, in one table. Handlers ask "which command is this key?"
 * (runCommand in lib/keys.svelte.ts); the help dialogs, the palette, and Settings → Shortcuts
 * read the keys from here. Your changes are the `keys` setting: for each command id,
 * the keys that replace its defaults ([] turns it off).
 *
 * How a key is written: letters are lower case, with Shift as a modifier ("Shift+j", not "J").
 * Modifiers come first, in the order Mod, Alt, Shift. "Mod" is ⌘ on a Mac and Ctrl elsewhere. Named keys use their KeyboardEvent names ("Enter", "ArrowDown", "Escape");
 * the space bar is "Space". Other characters are themselves, without Shift ("?", "/", "1").
 */

/** Where a command works. Scopes that are active together must not share a key. */
export type KeyScope = 'global' | 'list' | 'item' | 'peek' | 'page' | 'editor';

export interface KeyCommand {
	id: string;
	label: string;
	scope: KeyScope;
	keys: string[];
	repeats?: true;
}

export const SCOPE_LABEL: Record<KeyScope, string> = {
	global: 'Everywhere',
	list: 'Views',
	item: 'Pull requests and issues',
	peek: 'Actions on GitHub',
	page: 'Full page',
	editor: 'Text boxes'
};

export const VIEW_SCOPES: KeyScope[] = ['list', 'item'];
export const PAGE_SCOPES: KeyScope[] = ['item', 'page'];

const ACTIVE_TOGETHER: KeyScope[][] = [
	['global', 'peek', ...VIEW_SCOPES],
	['global', 'peek', ...PAGE_SCOPES],
	['editor']
];

const canClash = (a: KeyScope, b: KeyScope) =>
	ACTIVE_TOGETHER.some((scopes) => scopes.includes(a) && scopes.includes(b));

const range = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const COMMANDS: KeyCommand[] = [
	{ id: 'palette', label: 'Search and commands', scope: 'global', keys: ['Mod+k', '/'] },
	{ id: 'undo', label: 'Undo the last action', scope: 'global', keys: ['Mod+z'] },
	{ id: 'help', label: 'Keyboard shortcuts', scope: 'global', keys: ['?'] },

	{ id: 'list.next', label: 'Next', scope: 'list', keys: ['j', 'ArrowDown'], repeats: true },
	{ id: 'list.prev', label: 'Previous', scope: 'list', keys: ['k', 'ArrowUp'], repeats: true },
	{ id: 'list.peek', label: 'Open or close the peek', scope: 'list', keys: ['Space'] },
	{
		id: 'list.open',
		label: 'Main action (review, fix CI, reply…)',
		scope: 'list',
		keys: ['o', 'Enter']
	},
	{ id: 'list.select', label: 'Select or deselect', scope: 'list', keys: ['x'] },
	{
		id: 'list.extendNext',
		label: 'Extend the selection down',
		scope: 'list',
		keys: ['Shift+j'],
		repeats: true
	},
	{
		id: 'list.extendPrev',
		label: 'Extend the selection up',
		scope: 'list',
		keys: ['Shift+k'],
		repeats: true
	},
	{ id: 'list.selectAll', label: 'Select all', scope: 'list', keys: ['Mod+a'] },
	{ id: 'dash.showSnoozed', label: 'Show snoozed and muted items', scope: 'list', keys: ['h'] },
	{ id: 'dash.kind', label: 'Pull requests or issues', scope: 'list', keys: ['t'] },
	...range(1, 9).map((n) => ({
		id: `dash.view.${n}`,
		label: `View ${n}`,
		scope: 'list' as const,
		keys: [String(n)]
	})),
	{ id: 'list.refresh', label: 'Refresh from GitHub', scope: 'list', keys: ['r'] },

	{
		id: 'list.escape',
		label: 'Go back, or clear the selection',
		scope: 'item',
		keys: ['Escape']
	},
	{ id: 'list.fullPage', label: 'Open or close the full page', scope: 'item', keys: ['f'] },
	{ id: 'list.openGitHub', label: 'Open on GitHub', scope: 'item', keys: ['Shift+o'] },
	{ id: 'list.copy', label: 'Copy link', scope: 'item', keys: ['c'] },
	{
		id: 'dash.snooze',
		label: 'Snooze until new activity (or wake it up)',
		scope: 'item',
		keys: ['e']
	},
	{ id: 'dash.snoozeTomorrow', label: 'Snooze until tomorrow 9:00', scope: 'item', keys: ['s'] },
	{ id: 'dash.mute', label: 'Mute (or unmute)', scope: 'item', keys: ['m'] },
	{ id: 'dash.read', label: 'Mark as read or unread', scope: 'item', keys: ['u'] },
	{ id: 'dash.stackUp', label: 'Stack: the PR above', scope: 'item', keys: ['['] },
	{ id: 'dash.stackDown', label: 'Stack: the PR below', scope: 'item', keys: [']'] },

	{ id: 'peek.approve', label: 'Approve', scope: 'peek', keys: ['a'] },
	{ id: 'peek.requestChanges', label: 'Request changes', scope: 'peek', keys: ['Shift+a'] },
	{ id: 'peek.comment', label: 'Comment', scope: 'peek', keys: ['Shift+c'] },
	{ id: 'peek.rerun', label: 'Re-run failed jobs', scope: 'peek', keys: ['Shift+r'] },
	{ id: 'peek.merge', label: 'Merge', scope: 'peek', keys: ['Shift+m'] },
	{ id: 'peek.closeReopen', label: 'Close or reopen', scope: 'peek', keys: ['Shift+x'] },
	{ id: 'peek.draftReady', label: 'Ready for review or draft', scope: 'peek', keys: ['Shift+d'] },

	{ id: 'page.conversation', label: 'Conversation tab', scope: 'page', keys: ['1'] },
	{ id: 'page.files', label: 'Files tab', scope: 'page', keys: ['2'] },
	{ id: 'page.nextFile', label: 'Files: next file', scope: 'page', keys: ['n'], repeats: true },
	{ id: 'page.prevFile', label: 'Files: previous file', scope: 'page', keys: ['p'], repeats: true },
	{ id: 'page.foldFile', label: 'Files: fold or unfold the file', scope: 'page', keys: ['z'] },
	{
		id: 'page.viewFile',
		label: 'Files: mark as viewed, and go to the next file',
		scope: 'page',
		keys: ['v']
	},
	{ id: 'page.splitView', label: 'Files: split or unified view', scope: 'page', keys: ['d'] },

	{ id: 'editor.send', label: 'Send the comment', scope: 'editor', keys: ['Mod+Enter'] },
	{ id: 'editor.suggestNext', label: 'Suggestions: next', scope: 'editor', keys: ['ArrowDown'] },
	{ id: 'editor.suggestPrev', label: 'Suggestions: previous', scope: 'editor', keys: ['ArrowUp'] },
	{
		id: 'editor.suggestPick',
		label: 'Suggestions: use this one',
		scope: 'editor',
		keys: ['Enter', 'Tab']
	},
	{ id: 'editor.suggestClose', label: 'Suggestions: close', scope: 'editor', keys: ['Escape'] },
	{ id: 'editor.save', label: 'Save settings', scope: 'editor', keys: ['Mod+s'] }
];

export const COMMAND = new Map(COMMANDS.map((c) => [c.id, c]));

/** The parts of a KeyboardEvent that matter (the Worker has no DOM types). */
type KeyLike = {
	key: string;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	shiftKey: boolean;
};
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'OS']);

/** The key of a key press, in the form above; null for a bare modifier. */
export function chordOf(e: KeyLike): string | null {
	if (MODIFIER_KEYS.has(e.key) || e.key === 'Dead' || e.key === 'Unidentified') return null;
	let key = e.key === ' ' ? 'Space' : e.key;
	const letter = /^[a-z]$/i.test(key);
	const char = key.length === 1 && !letter;
	if (letter) key = key.toLowerCase();
	const mods = [
		e.metaKey || e.ctrlKey ? 'Mod' : null,
		e.altKey ? 'Alt' : null,
		// A character such as "?" already says Shift.
		e.shiftKey && !char ? 'Shift' : null
	].filter(Boolean);
	return [...mods, key].join('+');
}

const NAMED = new Set([
	'Enter',
	'Escape',
	'Space',
	'Tab',
	'Backspace',
	'Delete',
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
	'PageUp',
	'PageDown',
	...range(1, 12).map((n) => `F${n}`)
]);

/** Is this a key in the form above? */
export function validChord(chord: unknown): chord is string {
	if (typeof chord !== 'string') return false;
	const parts = chord.split('+');
	const key = parts.pop()!;
	const mods = parts;
	const order = ['Mod', 'Alt', 'Shift'];
	if (
		mods.some((m, i) => !order.includes(m) || (i && order.indexOf(m) <= order.indexOf(mods[i - 1])))
	)
		return false;
	if (/^[a-z]$/.test(key) || NAMED.has(key)) return true;
	// Other characters: one character, not a capital letter, no Shift.
	return key.length === 1 && !/[A-Z\s]/.test(key) && !mods.includes('Shift');
}

/** The keys in effect: your changes over the defaults. */
export function bindings(changes: Record<string, string[]> = {}): Map<string, string[]> {
	return new Map(COMMANDS.map((c) => [c.id, changes[c.id] ?? c.keys]));
}

/** The command a key runs in these scopes (the first scope wins), or null. */
export function commandIn(
	map: Map<string, string[]>,
	chord: string,
	scopes: KeyScope[]
): string | null {
	for (const scope of scopes)
		for (const c of COMMANDS) if (c.scope === scope && map.get(c.id)?.includes(chord)) return c.id;
	return null;
}

/** Commands that share a key with this one where both are active (the key, and who has it). */
export function conflicts(map: Map<string, string[]>, id: string, chord: string): KeyCommand[] {
	const own = COMMAND.get(id);
	if (!own) return [];
	return COMMANDS.filter(
		(c) => c.id !== id && canClash(own.scope, c.scope) && map.get(c.id)?.includes(chord)
	);
}

/** A key for people: "⌘ K" on a Mac, "Ctrl + K" elsewhere; arrows and Space by name. */
export function keyText(chord: string, mac: boolean): string {
	const parts = chord.split('+');
	const key = parts.pop()!;
	const name: Record<string, string> = {
		ArrowUp: '↑',
		ArrowDown: '↓',
		ArrowLeft: '←',
		ArrowRight: '→',
		Escape: 'Esc',
		Space: 'Space',
		Enter: mac ? '↩' : 'Enter'
	};
	const shown = name[key] ?? (key.length === 1 ? key.toUpperCase() : key);
	const mod: Record<string, string> = mac
		? { Mod: '⌘', Alt: '⌥', Shift: '⇧' }
		: { Mod: 'Ctrl', Alt: 'Alt', Shift: 'Shift' };
	return [...parts.map((m) => mod[m]), shown].join(mac ? ' ' : ' + ');
}

export const MAX_KEYS_PER_COMMAND = 4;

export const knownKeys = (saved: Record<string, string[]> | undefined): Record<string, string[]> =>
	Object.fromEntries(Object.entries(saved ?? {}).filter(([id]) => COMMAND.has(id)));

/** Check the `keys` setting. Returns an error message, or null. */
export function validateKeys(v: unknown): string | null {
	if (typeof v !== 'object' || v === null || Array.isArray(v))
		return '"keys" must be an object: { "command id": ["key", …] }.';
	for (const [id, list] of Object.entries(v)) {
		if (!COMMAND.has(id)) return `"keys": unknown command "${id}".`;
		if (!Array.isArray(list) || list.length > MAX_KEYS_PER_COMMAND)
			return `"keys.${id}" must be a list of up to ${MAX_KEYS_PER_COMMAND} keys.`;
		for (const k of list) if (!validChord(k)) return `"keys.${id}": "${String(k)}" is not a key.`;
	}
	return null;
}
