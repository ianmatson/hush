import { describe, expect, it } from 'vitest';
import {
	COMMANDS,
	bindings,
	chordOf,
	commandIn,
	conflicts,
	keyText,
	MAX_KEYS_PER_COMMAND,
	validChord,
	validateKeys
} from './keymap';

const press = (
	key: string,
	mods: Partial<Record<'meta' | 'ctrl' | 'alt' | 'shift', boolean>> = {}
) =>
	chordOf({
		key,
		metaKey: !!mods.meta,
		ctrlKey: !!mods.ctrl,
		altKey: !!mods.alt,
		shiftKey: !!mods.shift
	});

describe('keymap', () => {
	it('reads key presses', () => {
		expect(press('j')).toBe('j');
		expect(press('J', { shift: true })).toBe('Shift+j');
		expect(press('k', { meta: true })).toBe('Mod+k');
		expect(press('K', { ctrl: true, shift: true })).toBe('Mod+Shift+k');
		expect(press('?', { shift: true })).toBe('?');
		expect(press(' ')).toBe('Space');
		expect(press('Enter', { meta: true })).toBe('Mod+Enter');
		expect(press('Shift', { shift: true })).toBeNull();
	});

	it('has valid, unique defaults with no conflicts', () => {
		const ids = COMMANDS.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
		const map = bindings();
		for (const c of COMMANDS)
			for (const k of c.keys) {
				expect(validChord(k)).toBe(true);
				expect(conflicts(map, c.id, k).map((x) => x.id)).toEqual([]);
			}
	});

	it('finds the command for a key in the active scopes', () => {
		const map = bindings();
		expect(commandIn(map, 'e', ['list', 'item'])).toBe('dash.snooze');
		expect(commandIn(map, 'e', ['item', 'page'])).toBe('dash.snooze');
		expect(commandIn(map, '1', ['list', 'item'])).toBe('dash.view.1');
		expect(commandIn(map, '1', ['item', 'page'])).toBe('page.conversation');
		expect(commandIn(map, 'Mod+k', ['global'])).toBe('palette');
		expect(commandIn(map, 'q', ['list', 'item'])).toBeNull();
	});

	it('applies your changes and sees conflicts', () => {
		const map = bindings({ 'dash.snooze': ['d'], 'list.copy': [] });
		expect(commandIn(map, 'd', ['item'])).toBe('dash.snooze');
		expect(commandIn(map, 'e', ['item'])).toBeNull();
		expect(commandIn(map, 'c', ['item'])).toBeNull();
		expect(conflicts(map, 'peek.approve', 'j').map((c) => c.id)).toEqual(['list.next']);
		expect(conflicts(map, 'page.files', 'd').map((c) => c.id)).toEqual([
			'dash.snooze',
			'page.splitView'
		]);
		expect(conflicts(map, 'page.files', '1').map((c) => c.id)).toEqual(['page.conversation']);
		expect(conflicts(map, 'list.next', 'v')).toEqual([]);
	});

	it('shows keys for people', () => {
		expect(keyText('Mod+Shift+k', true)).toBe('⌘ ⇧ K');
		expect(keyText('Mod+k', false)).toBe('Ctrl + K');
		expect(keyText('ArrowDown', false)).toBe('↓');
	});

	it('checks the setting', () => {
		expect(validateKeys({ 'dash.snooze': ['d', 'Shift+d'] })).toBeNull();
		expect(validateKeys({ nope: ['d'] })).toMatch(/unknown command/);
		expect(validateKeys({ 'dash.snooze': ['D'] })).toMatch(/not a key/);
		expect(validateKeys({ 'dash.snooze': ['Shift+Mod+d'] })).toMatch(/not a key/);
		expect(validateKeys({ 'dash.snooze': 'd' })).toMatch(/list/);
		expect(validateKeys([])).toMatch(/object/);
		const keys = ['a', 'b', 'c', 'd', 'e'];
		expect(validateKeys({ 'dash.snooze': keys.slice(0, MAX_KEYS_PER_COMMAND) })).toBeNull();
		expect(validateKeys({ 'dash.snooze': keys.slice(0, MAX_KEYS_PER_COMMAND + 1) })).toMatch(
			/up to/
		);
	});
});
