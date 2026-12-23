import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { keyActivatesFocusedControl, runCommand } from './keys.svelte';

class FakeElement {
	constructor(private readonly selectorItMatches: string | null) {}
	matches(selectors: string) {
		return (
			this.selectorItMatches !== null && selectors.split(', ').includes(this.selectorItMatches)
		);
	}
}

const pressOn = (key: string, target: unknown) => ({ key, target }) as unknown as KeyboardEvent;

describe('keyActivatesFocusedControl', () => {
	beforeAll(() => vi.stubGlobal('Element', FakeElement));
	afterAll(() => vi.unstubAllGlobals());

	it('leaves Space and Enter to a focused button or interactive role', () => {
		for (const selector of ['button', '[role="checkbox"]', '[role="menuitem"]']) {
			expect(keyActivatesFocusedControl(pressOn(' ', new FakeElement(selector)))).toBe(true);
			expect(keyActivatesFocusedControl(pressOn('Enter', new FakeElement(selector)))).toBe(true);
		}
	});

	it('leaves only Enter to a focused link, so Space still peeks', () => {
		for (const selector of ['a[href]', '[role="link"]']) {
			expect(keyActivatesFocusedControl(pressOn('Enter', new FakeElement(selector)))).toBe(true);
			expect(keyActivatesFocusedControl(pressOn(' ', new FakeElement(selector)))).toBe(false);
		}
	});

	it('keeps row shortcuts on a focused row or the page', () => {
		expect(keyActivatesFocusedControl(pressOn(' ', new FakeElement('[role="option"]')))).toBe(
			false
		);
		expect(keyActivatesFocusedControl(pressOn('Enter', new FakeElement(null)))).toBe(false);
		expect(keyActivatesFocusedControl(pressOn(' ', null))).toBe(false);
	});

	it('keeps other shortcuts on a focused control', () => {
		expect(keyActivatesFocusedControl(pressOn('j', new FakeElement('button')))).toBe(false);
		expect(keyActivatesFocusedControl(pressOn('e', new FakeElement('a[href]')))).toBe(false);
	});
});

describe('runCommand', () => {
	const press = (key: string, handlers: Record<string, () => unknown>, extra = {}) => {
		const preventDefault = vi.fn();
		const e = { key, preventDefault, ...extra } as unknown as KeyboardEvent;
		runCommand(e, ['global', 'list', 'item'], handlers);
		return preventDefault;
	};

	it('runs the command of the key and keeps the key from the browser', () => {
		const mute = vi.fn();
		expect(press('m', { 'dash.mute': mute })).toHaveBeenCalled();
		expect(mute).toHaveBeenCalledOnce();
	});

	it('leaves a key without a handler to the browser', () => {
		expect(press('z', {}, { metaKey: true })).not.toHaveBeenCalled();
		expect(press('m', { 'list.next': vi.fn() })).not.toHaveBeenCalled();
	});

	it('repeats only the commands that move', () => {
		const held = { repeat: true };
		const next = vi.fn();
		const mute = vi.fn();
		press('j', { 'list.next': next }, held);
		expect(next).toHaveBeenCalledOnce();
		expect(press('m', { 'dash.mute': mute }, held)).toHaveBeenCalled();
		expect(mute).not.toHaveBeenCalled();
	});
});
