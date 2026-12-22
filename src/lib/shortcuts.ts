import { isMac, keysOf } from './keys.svelte';
import { COMMANDS, SCOPE_LABEL, keyText, type KeyScope } from './shared/keymap';

interface Shortcut {
	label: string;
	keys: string[];
}

interface ShortcutGroup {
	heading: string;
	shortcuts: Shortcut[];
}

const VIEW_COMMAND = /^dash\.view\.\d$/;

function viewKeys(): Shortcut[] {
	const keys = COMMANDS.filter((c) => VIEW_COMMAND.test(c.id)).flatMap(
		(c) => keysOf(c.id)[0] ?? []
	);
	return keys.length ? [{ label: 'Open a view', keys: [`${keys[0]} – ${keys.at(-1)}`] }] : [];
}

const mouseShortcuts = (): Shortcut[] => [
	{ label: 'Add to the selection', keys: [keyText('Mod+click', isMac)] },
	{ label: 'Select a range', keys: [keyText('Shift+click', isMac)] }
];

const commandKeys = (scope: KeyScope): Shortcut[] =>
	COMMANDS.filter((c) => c.scope === scope && !VIEW_COMMAND.test(c.id))
		.map((c) => ({ label: c.label, keys: keysOf(c.id) }))
		.filter((shortcut) => shortcut.keys.length);

export const shortcutGroups = (): ShortcutGroup[] =>
	(Object.keys(SCOPE_LABEL) as KeyScope[]).map((scope) => ({
		heading: SCOPE_LABEL[scope],
		shortcuts: [
			...(scope === 'list' ? [...viewKeys(), ...mouseShortcuts()] : []),
			...commandKeys(scope)
		]
	}));
