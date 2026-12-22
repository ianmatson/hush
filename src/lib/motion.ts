import { quintOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
export const EASE_DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)';

export const easeOut = quintOut;

export const FAST_MS = 140;
export const BASE_MS = 200;
export const SLOW_MS = 280;

export const unlessCalm = (ms: number) => (prefersReducedMotion.current ? 0 : ms);
