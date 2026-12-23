import { MediaQuery } from 'svelte/reactivity';

export const phoneWidth = new MediaQuery('max-width: 639px');
export const roomForSidebar = new MediaQuery('min-width: 768px');
export const wideScreen = new MediaQuery('min-width: 1024px', true);
export const touchScreen = new MediaQuery('pointer: coarse');
