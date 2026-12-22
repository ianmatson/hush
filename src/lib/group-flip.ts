import { flip, type AnimationConfig, type FlipParams } from 'svelte/animate';
import { EASE_IN_OUT, SLOW_MS, unlessCalm } from './motion';

type Moved = { from: DOMRect; to: DOMRect };
type PlaceInGroup = { group: Element; x: number; y: number };

const ROWS_OF_GROUP = ':scope > ul > li';
const placesInGroup = new WeakMap<Element, PlaceInGroup>();

const rectAt = (left: number, top: number, size: DOMRect) =>
	({ left, top, width: size.width, height: size.height }) as DOMRect;

export function recordPlacesInGroups(groups: Iterable<Element>) {
	for (const group of groups) {
		const groupRect = group.getBoundingClientRect();
		for (const row of group.querySelectorAll(ROWS_OF_GROUP)) {
			const rowRect = row.getBoundingClientRect();
			placesInGroup.set(row, {
				group,
				x: rowRect.left - groupRect.left,
				y: rowRect.top - groupRect.top
			});
		}
	}
}

export function flipGroup(
	node: Element,
	{ from, to }: Moved,
	params?: FlipParams
): AnimationConfig {
	return flip(node, { from: rectAt(from.left, from.top, to), to }, params);
}

export function flipInGroup(
	node: Element,
	{ from, to }: Moved,
	params?: FlipParams
): AnimationConfig {
	const place = placesInGroup.get(node);
	if (!place || !place.group.contains(node)) return flip(node, { from, to }, params);
	const groupNow = place.group.getBoundingClientRect();
	const fromInGroup = rectAt(groupNow.left + place.x, groupNow.top + place.y, from);
	return flip(node, { from: fromInGroup, to }, params);
}

export type RowPlaces = Map<string | undefined, number>;

const HEADINGS = ':scope > * > :not(ul)';

const rowsIn = (groups: Element) =>
	[...groups.children].flatMap((group) => [...group.querySelectorAll<HTMLElement>(ROWS_OF_GROUP)]);

const topOf = (row: Element) => row.getBoundingClientRect().top;

const itemIn = (row: Element) => row.querySelector<HTMLElement>('[data-row-id]')?.dataset.rowId;

export const rowPlaces = (groups: Element): RowPlaces =>
	new Map(rowsIn(groups).map((row) => [itemIn(row), topOf(row)]));

export function glideFrom(before: RowPlaces, groups: Element, duration = SLOW_MS) {
	const room = window.innerHeight;
	const inView = (top: number) => top > -room / 4 && top < room;
	const moves = rowsIn(groups).flatMap((row) => {
		const now = topOf(row);
		const was = before.get(itemIn(row)) ?? now;
		if (was === now || !(inView(was) || inView(now))) return [];
		return [{ row, distance: Math.max(-room, Math.min(room, was - now)) }];
	});
	for (const { row, distance } of moves)
		row.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }], {
			duration: unlessCalm(duration),
			easing: EASE_IN_OUT
		});
	for (const heading of groups.querySelectorAll(HEADINGS))
		heading.animate([{ opacity: 0 }, { opacity: 1 }], duration);
}
