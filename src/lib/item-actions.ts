import { toast } from 'svelte-sonner';
import { api } from '$lib/api';
import { willMute } from '$lib/item-toggles';
import { keys, queryClient, refetchUnlessLive } from '$lib/queries';
import { pinsAfter, type CategoryPin } from '$lib/shared/categories';
import { groupedBy } from '$lib/shared/grouped-by';
import { UNTIL_NEW_ACTIVITY, snoozeLabel, type SnoozeChoice } from '$lib/shared/item-snooze';
import { lowerFirstWord } from '$lib/shared/text';
import type { CategoryGroup, DashItem } from '$lib/shared/types';
import { undoable } from '$lib/undo.svelte';
import type { ItemsResponse } from '$lib/model/present';

const ITEMS_PER_REQUEST = 50;

const cancelItems = () => queryClient.cancelQueries({ queryKey: keys.items });

const invalidateItems = () => queryClient.invalidateQueries({ queryKey: keys.items });

const refetchItems = () => refetchUnlessLive(keys.items);

function cachedRows(ids: string[]): DashItem[] {
	const rows = queryClient.getQueryData<ItemsResponse>(keys.items)?.rows ?? [];
	const byId = new Map(rows.map((row) => [row.id, row]));
	return ids.flatMap((id) => byId.get(id) ?? []);
}

function patchRows(ids: Pick<Set<string>, 'has'>, patch: (x: DashItem) => Partial<DashItem>) {
	queryClient.setQueryData<ItemsResponse>(keys.items, (old) =>
		old?.rows.some((x) => ids.has(x.id))
			? { ...old, rows: old.rows.map((x) => (ids.has(x.id) ? { ...x, ...patch(x) } : x)) }
			: old
	);
}

const itemIdsOf = (rows: DashItem[]) => rows.map((row) => row.itemId);

const seenMarksOf = (rows: DashItem[]) =>
	rows.map(({ itemId, revision, baseline }) => ({ itemId, revision, baseline }));

const PLACE_FIELDS = ['dismissed', 'muted', 'snooze'] as const satisfies (keyof DashItem)[];
const READ_FIELDS = ['unread', 'seenAt', 'changes'] as const satisfies (keyof DashItem)[];
const PIN_FIELDS = ['categories', 'pinnedCategories'] as const satisfies (keyof DashItem)[];

type ActionFields = readonly (keyof DashItem)[];

const pickFields = (item: DashItem, fields: ActionFields): Partial<DashItem> =>
	Object.fromEntries(fields.map((field) => [field, item[field]]));

const fieldsById = (items: DashItem[], fields: ActionFields) =>
	new Map(items.map((item) => [item.id, pickFields(item, fields)]));

const describe = (items: DashItem[]) =>
	items.length === 1 ? items[0].title : `${items.length} items`;

function sendInBatches<T>(values: T[], send: (batch: T[]) => Promise<unknown>) {
	const batches = Array.from({ length: Math.ceil(values.length / ITEMS_PER_REQUEST) }, (_, k) =>
		values.slice(k * ITEMS_PER_REQUEST, (k + 1) * ITEMS_PER_REQUEST)
	);
	return Promise.all(batches.map((batch) => send(batch)));
}

interface ItemWrite {
	items: DashItem[];
	fields: ActionFields;
	patch: (x: DashItem) => Partial<DashItem>;
	send: () => Promise<unknown>;
}

interface ItemChange extends ItemWrite {
	done?: string;
	undo?: () => Promise<unknown>;
}

async function write({ items, fields, patch, send }: ItemWrite) {
	await cancelItems();
	const before = fieldsById(cachedRows(items.map((i) => i.id)), fields);
	patchRows(before, patch);
	try {
		await send();
	} catch (err) {
		patchRows(before, (x) => before.get(x.id) ?? {});
		invalidateItems();
		throw err;
	}
	refetchItems();
}

async function change({ done, undo, ...edit }: ItemChange) {
	if (!edit.items.length) return;
	const written = write(edit);
	const step = undo && undoable(() => putBack(edit, undo), written);
	const description = describe(edit.items);
	const toastId = done ? toast(done, { description, ...step }) : undefined;
	try {
		await written;
	} catch (err) {
		toast.error((err as Error).message, { id: toastId, action: undefined });
	}
}

function putBack(edit: ItemWrite, send: () => Promise<unknown>) {
	const earlier = fieldsById(edit.items, edit.fields);
	return change({ ...edit, patch: (x) => earlier.get(x.id) ?? {}, send, done: 'Undone' });
}

type Place = Pick<DashItem, (typeof PLACE_FIELDS)[number]>;
const IN_THE_LIST: Place = { dismissed: false, muted: false, snooze: undefined };
const MUTED: Place = { dismissed: true, muted: true, snooze: undefined };
const snoozed = (choice: SnoozeChoice): Place => ({
	dismissed: true,
	muted: false,
	snooze: choice
});

const samePlace = ({ dismissed, muted, snooze }: Place) =>
	JSON.stringify([dismissed, !!muted, snooze]);

function sendTo({ dismissed, muted, snooze }: Place, items: DashItem[]) {
	const ids = itemIdsOf(items);
	if (muted) return sendInBatches(ids, api.muteItems);
	if (dismissed)
		return sendInBatches(ids, (batch) => api.snoozeItems(batch, snooze ?? UNTIL_NEW_ACTIVITY));
	return sendInBatches(ids, api.unsnoozeItems);
}

function move(items: DashItem[], place: Place, done: string) {
	return change({
		items,
		fields: PLACE_FIELDS,
		patch: () => place,
		send: () => sendTo(place, items),
		done,
		undo: () =>
			Promise.all([...groupedBy(items, samePlace).values()].map((group) => sendTo(group[0], group)))
	});
}

export const snoozeItems = (ids: string[], choice: SnoozeChoice) =>
	move(cachedRows(ids), snoozed(choice), `Snoozed ${lowerFirstWord(snoozeLabel(choice))}`);

export const unsnoozeItems = (ids: string[]) =>
	move(cachedRows(ids), IN_THE_LIST, 'Back in the list');

export function toggleMuteItems(ids: string[]) {
	const items = cachedRows(ids);
	return willMute(items) ? move(items, MUTED, 'Muted') : move(items, IN_THE_LIST, 'Unmuted');
}

const sendRead = (items: DashItem[], read: boolean) =>
	read ? sendInBatches(seenMarksOf(items), api.seen) : sendInBatches(itemIdsOf(items), api.unseen);

export async function markItemsSeen(ids: string[]) {
	const items = cachedRows(ids);
	const unread = new Set(items.filter((i) => i.unread).map((i) => i.id));
	if (unread.size) {
		await cancelItems();
		patchRows(unread, () => ({ unread: false }));
	}
	sendRead(items, true).catch(() => {
		patchRows(unread, () => ({ unread: true }));
		invalidateItems();
	});
}

export function setItemsRead(ids: string[], read: boolean) {
	const items = cachedRows(ids);
	const changed = items.filter((i) => !!i.unread === read);
	return change({
		items,
		fields: READ_FIELDS,
		patch: () =>
			read ? { unread: false, seenAt: Date.now(), changes: [] } : { unread: true, seenAt: null },
		send: () => sendRead(items, read),
		done: items.length > 1 ? `Marked ${items.length} as ${read ? 'read' : 'unread'}` : undefined,
		undo: () => sendRead(changed, !read)
	});
}

export function pinItems(ids: string[], pin: CategoryPin, groups: CategoryGroup[]) {
	const group = groups.find((g) => g.id === pin.group);
	if (!group) return;
	const items = cachedRows(ids);
	const chosen = group.categories.find((c) => c.id === pin.category);
	const pinnedHere = (i: DashItem) =>
		group.categories.find((c) => i.pinnedCategories?.includes(c.id))?.id ?? null;
	const sendPin = (category: string | null, to: DashItem[]) =>
		sendInBatches(itemIdsOf(to), (batch) => api.pinItems(batch, { group: group.id, category }));
	const withPin = (categories: string[] = []) => pinsAfter(categories, pin, groups) ?? categories;
	return change({
		items,
		fields: PIN_FIELDS,
		patch: (x) =>
			chosen
				? { categories: withPin(x.categories), pinnedCategories: withPin(x.pinnedCategories) }
				: {},
		send: () => sendPin(pin.category, items),
		done: chosen ? `${group.name}: ${chosen.name}` : 'Hush chooses the category again',
		undo: () =>
			Promise.all(
				[...groupedBy(items, pinnedHere)].map(([category, same]) => sendPin(category, same))
			)
	});
}
