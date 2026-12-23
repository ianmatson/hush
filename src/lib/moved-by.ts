import { on } from 'svelte/events';
import { browser } from '$app/environment';

const MOVES_FOCUS = /^(Tab|Arrow)/;

let heldKey = '';

if (browser) {
	on(window, 'keydown', (e) => (heldKey = e.key), { capture: true });
	on(window, 'keyup', () => (heldKey = ''), { capture: true });
}

export const movedByHand = (e: PointerEvent) => e.movementX !== 0 || e.movementY !== 0;

export const focusMovedByKey = () => MOVES_FOCUS.test(heldKey);
