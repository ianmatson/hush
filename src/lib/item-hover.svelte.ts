import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';
import type { RowMark } from '$lib/marks';
import { peek } from '$lib/peek.svelte';
import { movedByHand } from '$lib/moved-by';
import type { DashItem } from '$lib/shared/types';

export const HOVER_OPEN_DELAY_MS = 500;
export const HOVER_CLOSE_DELAY_MS = 120;

const PARTS_WITH_THEIR_OWN_HOVER = 'button, [data-slot="tooltip-trigger"]';

export interface HoveredItem {
	item: DashItem;
	marks: RowMark[];
}

export interface HoverAnchor {
	getBoundingClientRect(): DOMRect;
}

interface Shown {
	zone: HTMLElement;
	entry: HoveredItem;
	anchor: HoverAnchor;
}

function anchorBelowPointer(zone: HTMLElement, pointerX: number): HoverAnchor {
	return {
		getBoundingClientRect() {
			const r = zone.getBoundingClientRect();
			return new DOMRect(pointerX, r.top, 0, r.height);
		}
	};
}

class ItemHover {
	shown = $state.raw<Shown | null>(null);
	#zone: HTMLElement | null = null;
	#timer: ReturnType<typeof setTimeout> | undefined;

	follow(zone: HTMLElement, entry: HoveredItem, pointerX: number) {
		clearTimeout(this.#timer);
		this.#zone = zone;
		if (this.shown?.zone === zone) return;
		const show = () => {
			this.shown = { zone, entry, anchor: anchorBelowPointer(zone, pointerX) };
		};
		if (this.shown) show();
		else this.#timer = setTimeout(show, HOVER_OPEN_DELAY_MS);
	}

	leave() {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.close(), HOVER_CLOSE_DELAY_MS);
	}

	forget(zone: HTMLElement) {
		if (this.#zone === zone) this.close();
	}

	close() {
		clearTimeout(this.#timer);
		this.#zone = null;
		this.shown = null;
	}
}

export const itemHover = new ItemHover();

function onPartWithItsOwnHover(zone: HTMLElement, target: EventTarget | null): boolean {
	const part = target instanceof Element ? target.closest(PARTS_WITH_THEIR_OWN_HOVER) : null;
	return !!part && part !== zone && zone.contains(part);
}

const isInThePeek = (item: DashItem) => peek.target?.id === item.id;

export function itemHoverZone(hovered: () => HoveredItem): Attachment<HTMLElement> {
	return (zone) => {
		const follow = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse' || !movedByHand(e)) return;
			const entry = hovered();
			if (isInThePeek(entry.item) || onPartWithItsOwnHover(zone, e.target)) itemHover.leave();
			else itemHover.follow(zone, entry, e.clientX);
		};
		const stopListening = [
			on(zone, 'pointermove', follow),
			on(zone, 'pointerleave', () => itemHover.leave())
		];
		return () => {
			for (const stop of stopListening) stop();
			itemHover.forget(zone);
		};
	};
}
