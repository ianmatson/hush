import { tick } from 'svelte';
import { Spring } from 'svelte/motion';

const MOUSE_SLOP = 4; // px before a press becomes a drag
const EDGE = 72; // px from the viewport edge where auto-scroll starts
const MAX_SCROLL = 18; // px per frame at the very edge
const REACH_PX = 56;
const TRAVEL_BEFORE_SCROLL_PX = 24;
const LANDING_MS = 320;
const SETTLE_MS = 400;
const CLICK_AFTER_DROP_MS = 350;

const HANDLE = '[data-drag-handle]';
const HELD_STILL = '[data-no-drag]';
const PLACEHOLDER = ':scope > [data-drag-placeholder]';

export type DropRow = (id: string, index: number) => void;

export class ListDrag {
	id = $state<string | null>(null);
	index = $state(0);
	gap = $state(0);
	width = $state(0);
	/** The first placement must not animate (it replaces the rows the drag just lifted). */
	fresh = $state(true);
	/** True for the one update that ends a drag: rows and placeholder swap with no transition. */
	settling = $state(false);
	/** Where the pointer holds the card, so the lift scales around that point. */
	grab = $state({ x: 0, y: 0 });

	pos = new Spring({ x: 0, y: 0 }, { stiffness: 0.3, damping: 0.8 });
	lift = new Spring(0, { stiffness: 0.18, damping: 0.6 });

	#drop: DropRow;
	#list: HTMLElement | null = null;
	#pointer = { x: 0, y: 0 };
	#startY = 0;
	#startIndex = 0;
	#hitFrame = 0;
	#scrollFrame = 0;
	#settleTimer: ReturnType<typeof setTimeout> | undefined;
	#ending = false;
	#disposed = false;
	/** Removes the window listeners of the current press. */
	#release = () => {};

	constructor(drop: DropRow) {
		this.#drop = drop;
	}

	get active() {
		return this.id !== null;
	}

	/** Call from each row's `onpointerdown`. Mouse and pen only: touch must scroll the page. */
	pointerdown(e: PointerEvent, id: string, row: HTMLElement) {
		const target = e.target as Element;
		const touchOffHandle = e.pointerType === 'touch' && !target.closest(HANDLE);
		if (this.#disposed || this.active || e.button !== 0 || touchOffHandle) return;
		const heldStill = target.closest(HELD_STILL);
		if (heldStill && row.contains(heldStill)) return;
		const start = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };

		const onMove = (ev: PointerEvent) => {
			if (ev.pointerId !== start.pointerId) return;
			if (this.active) return this.#move(ev.clientX, ev.clientY);
			if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > MOUSE_SLOP)
				this.#begin(id, row, start, { x: ev.clientX, y: ev.clientY });
		};
		const onUp = (ev: PointerEvent) => {
			if (ev.pointerId !== start.pointerId) return;
			cleanup();
			if (!this.active) return;
			// The browser sends the click right after pointerup; block it now, not after the animation.
			suppressNextClick();
			this.#end(ev.type === 'pointercancel');
		};
		const cleanup = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onUp);
		};
		this.#release = cleanup;
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onUp);
	}

	#begin(id: string, row: HTMLElement, start: Point, now: Point) {
		this.#list = row.parentElement;
		const rect = row.getBoundingClientRect();
		this.#startY = start.y;
		this.#startIndex = this.#rows().indexOf(row);
		this.grab = { x: start.x - rect.left, y: start.y - rect.top };
		this.width = rect.width;
		this.gap = row.offsetHeight;
		this.fresh = true;
		this.pos.set({ x: rect.left, y: rect.top }, { instant: true });
		this.lift.set(0, { instant: true });
		this.lift.target = 1;
		this.index = this.#startIndex;
		this.id = id;
		document.documentElement.classList.add('is-dragging');
		window.addEventListener('keydown', this.#onKey, true);
		this.#move(now.x, now.y);
		this.#scrollFrame = requestAnimationFrame(this.#autoscroll);
	}

	#rows(): HTMLElement[] {
		const children = [...(this.#list?.children ?? [])] as HTMLElement[];
		return children.filter((el) => el.dataset.dragId);
	}

	#move(x: number, y: number) {
		this.#pointer = { x, y };
		this.pos.target = { x: x - this.grab.x, y: y - this.grab.y };
		cancelAnimationFrame(this.#hitFrame);
		this.#hitFrame = requestAnimationFrame(() => this.#hit());
	}

	#hit() {
		const { y } = this.#pointer;
		const list = this.#list?.getBoundingClientRect();
		if (!list || y < list.top - REACH_PX || y > list.bottom + REACH_PX) return;
		const restingMiddle = (row: HTMLElement) => list.top + row.offsetTop + row.offsetHeight / 2;
		const index = this.#rows().filter((row) => y > restingMiddle(row)).length;
		if (index === this.index) return;
		this.fresh = false;
		this.index = index;
	}

	#autoscroll = () => {
		if (!this.active) return;
		const { y } = this.#pointer;
		// A drag that starts near an edge must not scroll until the pointer really moves.
		if (Math.abs(y - this.#startY) < TRAVEL_BEFORE_SCROLL_PX) {
			this.#scrollFrame = requestAnimationFrame(this.#autoscroll);
			return;
		}
		let v = 0;
		if (y < EDGE) v = -((EDGE - y) / EDGE) * MAX_SCROLL;
		else if (y > innerHeight - EDGE) v = ((y - (innerHeight - EDGE)) / EDGE) * MAX_SCROLL;
		if (v) {
			scrollBy(0, v);
			this.#hit();
		}
		this.#scrollFrame = requestAnimationFrame(this.#autoscroll);
	};

	#onKey = (e: KeyboardEvent) => {
		if (e.key !== 'Escape') return;
		e.preventDefault();
		e.stopPropagation();
		this.#end(true);
	};

	async #end(cancel: boolean) {
		const id = this.id;
		if (id === null || this.#ending) return;
		this.#ending = true;
		cancelAnimationFrame(this.#hitFrame);
		cancelAnimationFrame(this.#scrollFrame);
		window.removeEventListener('keydown', this.#onKey, true);
		// Esc ends the drag while the button is still down: stop listening to this press.
		this.#release();
		if (cancel) {
			this.index = this.#startIndex;
			await tick();
			if (this.#disposed) return;
		}

		// Spring the card into its slot. Do not wait long for the last sub-pixel.
		const slot = this.#list?.querySelector<HTMLElement>(PLACEHOLDER)?.getBoundingClientRect();
		this.lift.target = 0;
		if (slot) await Promise.race([this.pos.set({ x: slot.left, y: slot.top }), wait(LANDING_MS)]);
		if (this.#disposed) return;
		if (this.index !== this.#startIndex) this.#drop(id, this.index);

		// One update: the rows come back where the card is, with no transitions.
		this.settling = true;
		this.id = null;
		document.documentElement.classList.remove('is-dragging');
		await tick();
		this.#ending = false;
		if (this.#disposed) return;
		this.#settleTimer = setTimeout(() => (this.settling = false), SETTLE_MS);
	}

	dispose() {
		if (this.#disposed) return;
		this.#disposed = true;
		this.#release();
		cancelAnimationFrame(this.#hitFrame);
		cancelAnimationFrame(this.#scrollFrame);
		clearTimeout(this.#settleTimer);
		window.removeEventListener('keydown', this.#onKey, true);
		if (this.active) document.documentElement.classList.remove('is-dragging');
		this.id = null;
		this.settling = false;
	}
}

interface Point {
	x: number;
	y: number;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The pointerup that ends a drag must not also click the row or its link. */
function suppressNextClick() {
	const stop = (e: Event) => {
		e.preventDefault();
		e.stopPropagation();
	};
	window.addEventListener('click', stop, { capture: true, once: true });
	setTimeout(
		() => window.removeEventListener('click', stop, { capture: true }),
		CLICK_AFTER_DROP_MS
	);
}
