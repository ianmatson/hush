import { tick } from 'svelte';

const FOLLOW_SLACK_PX = 48;
const SETTLE_MS = 100;

function scrollParentOf(node: Element): HTMLElement | null {
	for (let el = node.parentElement; el; el = el.parentElement) {
		const { overflowY } = getComputedStyle(el);
		if (overflowY === 'auto' || overflowY === 'scroll') return el;
	}
	return null;
}

const gapBelow = (anchor: Element, scroller: HTMLElement) =>
	scroller.getBoundingClientRect().bottom - anchor.getBoundingClientRect().bottom;

export function followWhileGrowing(anchor: Element, durationMs: number) {
	const scroller = scrollParentOf(anchor);
	if (!scroller) return;
	const keptGap = gapBelow(anchor, scroller);
	const anchorWasInView = keptGap >= -FOLLOW_SLACK_PX;
	if (!anchorWasInView) return;
	const targetGap = Math.max(0, keptGap);
	const until = performance.now() + durationMs + SETTLE_MS;
	const step = (now: number) => {
		const pushedDown = targetGap - gapBelow(anchor, scroller);
		if (pushedDown > 0) scroller.scrollTop += pushedDown;
		if (now < until) requestAnimationFrame(step);
	};
	requestAnimationFrame(step);
}

export async function keepInPlace(
	findAnchor: () => Element | null | undefined,
	change: () => void
) {
	const topBefore = findAnchor()?.getBoundingClientRect().top;
	change();
	await tick();
	const anchor = findAnchor();
	if (!anchor || topBefore === undefined) return;
	const scroller = scrollParentOf(anchor) ?? document.scrollingElement;
	if (scroller) scroller.scrollTop += anchor.getBoundingClientRect().top - topBefore;
}
