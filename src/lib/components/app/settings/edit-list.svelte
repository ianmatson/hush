<script lang="ts" generics="Item extends { name: string }">
	import { tick, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { MAX_NAME_CHARS } from '$lib/shared/text';
	import Disclosure from '$lib/components/app/disclosure.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import ReorderList, { type Grip } from '$lib/components/app/reorder-list.svelte';
	import Trash from '@lucide/svelte/icons/trash';
	import AddRow from './add-row.svelte';

	let {
		items = $bindable(),
		label,
		summary,
		media,
		editor,
		addLabel,
		max,
		create
	}: {
		items: Item[];
		label: string;
		summary: (item: Item) => string;
		media?: Snippet<[Item, number]>;
		editor: Snippet<[Item, number]>;
		addLabel: string;
		max: number;
		create: () => Item;
	} = $props();

	const keys = new WeakMap<Item, string>();
	let made = 0;
	const opened = new SvelteSet<string>();
	let root = $state<HTMLElement | null>(null);

	function keyOf(item: Item): string {
		const key = keys.get(item) ?? `item-${made++}`;
		keys.set(item, key);
		return key;
	}

	async function openRow(item: Item) {
		const key = keyOf(item);
		opened.add(key);
		await tick();
		const row = root?.querySelector<HTMLElement>(`[data-drag-id="${key}"]`);
		row?.scrollIntoView({ block: 'start' });
		return row;
	}

	export const show = (item: Item) => void openRow(item);

	export async function add() {
		items = [...items, create()];
		const row = await openRow(items[items.length - 1]);
		const name = row?.querySelector<HTMLInputElement>('[data-name]');
		name?.focus({ preventScroll: true });
		name?.select();
	}
</script>

{#snippet head(item: Item, index: number, open: boolean, grip?: Grip)}
	{#if !open && items.length > 1}
		{@render grip?.(
			'on-intent absolute inset-y-0 -left-4 my-auto w-4 pointer-coarse:static pointer-coarse:my-0 pointer-coarse:-mr-1 pointer-coarse:-ml-2 pointer-coarse:w-7'
		)}
	{/if}
	{@render media?.(item, index)}
	<span class="grid min-w-0 flex-1 gap-0.5">
		{#if open}
			<input
				type="text"
				data-name
				aria-label="Name"
				maxlength={MAX_NAME_CHARS}
				class="-mx-1.5 -my-0.5 field-sizing-content max-w-full min-w-16 justify-self-start rounded-md bg-transparent px-1.5 py-0.5 text-sm font-medium outline-none hover:bg-foreground/6 focus:bg-foreground/6 pointer-coarse:text-base"
				bind:value={items[index].name}
			/>
		{:else}
			<span class="truncate text-sm font-medium">{item.name || 'No name yet'}</span>
		{/if}
		<span class="truncate text-xs text-muted-foreground">{summary(item)}</span>
	</span>
{/snippet}

<div bind:this={root} class="divide-y divide-hairline">
	<ReorderList
		{items}
		key={keyOf}
		{label}
		class="divide-y divide-hairline"
		onchange={(next) => (items = next)}
	>
		{#snippet row(item, index, grip)}
			{@const key = keyOf(item)}
			{@const open = opened.has(key)}
			<div
				data-no-drag={open || undefined}
				class={['scroll-mt-20 transition-colors', open && 'bg-foreground/2']}
			>
				<Disclosure
					class="min-h-15 px-4 py-2.5"
					label={item.name}
					bind:open={() => open, (next) => void (next ? opened.add(key) : opened.delete(key))}
				>
					{#snippet header()}{@render head(item, index, open, grip)}{/snippet}
					{#snippet controls()}
						{#if open}
							<IconButton
								icon={Trash}
								label="Delete {item.name}"
								tip="Delete"
								onclick={() => (items = items.filter((other) => other !== item))}
							/>
						{/if}
					{/snippet}
					<div class="select-text">{@render editor(item, index)}</div>
				</Disclosure>
			</div>
		{/snippet}
		{#snippet ghost(item)}
			<div class="flex min-h-15 items-center gap-2.5 px-4 py-2.5">
				{@render head(item, items.indexOf(item), false)}
			</div>
		{/snippet}
	</ReorderList>
	{#if items.length < max}<AddRow label={addLabel} onclick={add} />{/if}
</div>
