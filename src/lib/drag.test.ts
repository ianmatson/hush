import { afterEach, describe, expect, it, vi } from 'vitest';

const { ListDrag } = await import('./drag.svelte');

function fakeWindow() {
	const listeners = new Map<string, Set<EventListener>>();
	return {
		listeners,
		addEventListener: vi.fn((type: string, fn: EventListener) => {
			if (!listeners.has(type)) listeners.set(type, new Set());
			listeners.get(type)!.add(fn);
		}),
		removeEventListener: vi.fn((type: string, fn: EventListener) => {
			listeners.get(type)?.delete(fn);
		})
	};
}

const live = (win: ReturnType<typeof fakeWindow>) =>
	[...win.listeners.values()].reduce((sum, set) => sum + set.size, 0);

function press(heldStill: object | null = null) {
	return {
		pointerType: 'mouse',
		button: 0,
		clientX: 10,
		clientY: 10,
		pointerId: 1,
		target: { closest: (selector: string) => (selector === '[data-no-drag]' ? heldStill : null) }
	} as unknown as PointerEvent;
}

describe('ListDrag', () => {
	afterEach(() => vi.unstubAllGlobals());

	function dragOf() {
		const win = fakeWindow();
		vi.stubGlobal('window', win);
		vi.stubGlobal('cancelAnimationFrame', vi.fn());
		return { win, drag: new ListDrag(vi.fn()) };
	}

	it('removes the listeners of a press when it is disposed', () => {
		const { win, drag } = dragOf();
		drag.pointerdown(press(), 'a', {} as HTMLElement);
		expect(live(win)).toBe(3);

		drag.dispose();
		expect(live(win)).toBe(0);
	});

	it('leaves a press on a still part of the row to that part', () => {
		const { win, drag } = dragOf();
		const part = {};
		const rowWith = (holds: boolean) => ({ contains: () => holds }) as unknown as HTMLElement;
		drag.pointerdown(press(part), 'a', rowWith(true));
		expect(live(win)).toBe(0);
		drag.pointerdown(press(part), 'a', rowWith(false));
		expect(live(win)).toBe(3);
	});

	it('ignores presses after it is disposed', () => {
		const { win, drag } = dragOf();
		drag.dispose();
		drag.pointerdown(press(), 'a', {} as HTMLElement);
		expect(live(win)).toBe(0);
	});
});
