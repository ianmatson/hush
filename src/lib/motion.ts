import { quintOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { slide, type TransitionConfig } from 'svelte/transition';

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
export const EASE_DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)';

export const easeOut = quintOut;

export const FAST_MS = 140;
export const BASE_MS = 200;
export const SLOW_MS = 280;

export const unlessCalm = (amount: number) => (prefersReducedMotion.current ? 0 : amount);

export function fold(node: Element, { duration = BASE_MS } = {}): TransitionConfig {
	const opening = slide(node, { duration: unlessCalm(duration), easing: easeOut });
	return { ...opening, css: (t, u) => `${opening.css?.(t, u) ?? ''}; opacity: ${t}` };
}

export function rise(
	_node: Element,
	{ y = 8, duration = BASE_MS, delay = 0 } = {}
): TransitionConfig {
	const distance = unlessCalm(y);
	return {
		delay,
		duration,
		easing: easeOut,
		css: (t, u) => `opacity: ${t}; transform: translateY(${u * distance}px)`
	};
}

export function foldSideways(node: Element, { duration = BASE_MS } = {}): TransitionConfig {
	const { width } = node.getBoundingClientRect();
	const gap = node.parentElement ? getComputedStyle(node.parentElement).columnGap : '0px';
	const siblingGap = parseFloat(gap) || 0;
	return {
		duration: unlessCalm(duration),
		easing: easeOut,
		css: (t, u) =>
			`overflow: hidden; white-space: nowrap; width: ${t * width}px; margin-inline-start: ${-u * siblingGap}px; opacity: ${t}`
	};
}
