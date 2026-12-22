import type { Attachment } from 'svelte/attachments';
import { prefersReducedMotion } from 'svelte/motion';
import { BASE_MS, EASE_OUT } from './motion';

export const smoothHeight: Attachment<HTMLElement> = (outer) => {
	const content = outer.firstElementChild;
	if (!(content instanceof HTMLElement)) return;
	let shownHeight = content.offsetHeight;
	const observer = new ResizeObserver(() => {
		const nextHeight = content.offsetHeight;
		if (nextHeight === shownHeight) return;
		const fromHeight = shownHeight;
		shownHeight = nextHeight;
		if (prefersReducedMotion.current) return;
		outer.animate([{ height: `${fromHeight}px` }, { height: `${nextHeight}px` }], {
			duration: BASE_MS,
			easing: EASE_OUT
		});
	});
	observer.observe(content);
	return () => observer.disconnect();
};
