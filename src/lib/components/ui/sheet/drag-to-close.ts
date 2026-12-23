import { on } from 'svelte/events';

const FLICK_PX_PER_MS = 0.4;
const STILL_AFTER_MS = 80;
const CLOSES_PAST_SHARE = 0.25;
const RESISTANCE_PX = 8;
const TEXT_FIELD = 'input, textarea, select, [contenteditable]';

interface Drag {
	finger: number;
	fromX: number;
	fromY: number;
	y: number;
	at: number;
	speed: number;
	moving: boolean;
}

const resisted = (distance: number) => RESISTANCE_PX * Math.log1p(distance / RESISTANCE_PX);

function isScrolledInside(sheet: Element, target: Element): boolean {
	for (let el: Element | null = target; el && el !== sheet; el = el.parentElement)
		if (el.scrollTop > 0) return true;
	return false;
}

export function dragToClose(sheet: HTMLElement, overlay: HTMLElement, close: () => void) {
	let drag: Drag | null = null;

	const touchOf = (e: TouchEvent) =>
		[...e.changedTouches].find((touch) => touch.identifier === drag?.finger);

	function begin(e: TouchEvent) {
		const target = e.target as Element;
		if (e.touches.length > 1 || target.closest(TEXT_FIELD) || isScrolledInside(sheet, target))
			return;
		const { identifier, clientX, clientY } = e.changedTouches[0];
		drag = {
			finger: identifier,
			fromX: clientX,
			fromY: clientY,
			y: clientY,
			at: e.timeStamp,
			speed: 0,
			moving: false
		};
	}

	function follow(e: TouchEvent) {
		const touch = touchOf(e);
		if (!drag || !touch) return;
		const down = touch.clientY - drag.fromY;
		const across = Math.abs(touch.clientX - drag.fromX);
		if (!drag.moving) {
			if (!down && !across) return;
			if (down < across) return void (drag = null);
			drag.moving = true;
			sheet.style.transition = overlay.style.transition = 'none';
		}
		e.preventDefault();
		drag.speed = (touch.clientY - drag.y) / Math.max(1, e.timeStamp - drag.at);
		drag.y = touch.clientY;
		drag.at = e.timeStamp;
		sheet.style.translate = `0 ${down > 0 ? down : -resisted(-down)}px`;
		overlay.style.opacity = String(1 - Math.max(0, down) / sheet.offsetHeight);
	}

	function settle(): Drag | null {
		const ended = drag?.moving ? drag : null;
		drag = null;
		sheet.style.transition = sheet.style.translate = '';
		overlay.style.transition = overlay.style.opacity = '';
		return ended;
	}

	function release(e: TouchEvent) {
		if (!touchOf(e)) return;
		const ended = settle();
		if (!ended) return;
		const flicked = ended.speed > FLICK_PX_PER_MS && e.timeStamp - ended.at < STILL_AFTER_MS;
		if (flicked || ended.y - ended.fromY > sheet.offsetHeight * CLOSES_PAST_SHARE) close();
	}

	const stopListening = [
		on(sheet, 'touchstart', begin, { passive: true }),
		on(sheet, 'touchmove', follow, { passive: false }),
		on(sheet, 'touchend', release),
		on(sheet, 'touchcancel', (e) => touchOf(e) && settle())
	];
	return () => {
		for (const stop of stopListening) stop();
	};
}
