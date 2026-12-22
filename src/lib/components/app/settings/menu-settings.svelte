<script lang="ts">
	import { untrack } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { keysOf } from '$lib/keys.svelte';
	import { MENU_ICONS } from '$lib/menu-icons';
	import { meQuery } from '$lib/queries';
	import { resetSettings, saveSettings } from '$lib/save-settings';
	import { DEFAULT_MENUS, MENU_ITEMS, SEP, tidySeparators } from '$lib/shared/menus';
	import { MENU_ITEM, MENU_SEPARATOR, MENU_SHORTCUT } from '$lib/components/ui/menu-styles';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import ReorderList, { type Grip } from '$lib/components/app/reorder-list.svelte';
	import { cn } from '$lib/utils';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import X from '@lucide/svelte/icons/x';
	import ChipSet from './chip-set.svelte';
	import ResetButton from './reset-button.svelte';
	import SettingsSection from './settings-section.svelte';

	interface Row {
		id: string;
		key: string;
	}

	const INFO = new Map(MENU_ITEMS.dash.map((item) => [item.id, item]));
	const same = (a: string[], b: string[]) => a.join() === b.join();

	const me = createQuery(meQuery);
	const saved = $derived(me.data?.settings.menus.dash ?? DEFAULT_MENUS.dash);

	let linesMade = 0;
	const rowFor = (id: string): Row => ({ id, key: id === SEP ? `${SEP}-${linesMade++}` : id });
	const menuOf = (list: Row[]) =>
		tidySeparators(
			list.map((row) => row.id),
			(id) => id === SEP
		);

	let rows = $state.raw<Row[]>([]);
	const shownMenu = () => untrack(() => menuOf(rows));
	$effect.pre(() => {
		if (!same(saved, shownMenu())) rows = saved.map(rowFor);
	});

	const unused = $derived(
		MENU_ITEMS.dash.filter((item) => !rows.some((row) => row.id === item.id))
	);

	function change(next: Row[]) {
		rows = next;
		const menu = menuOf(next);
		if (!same(menu, saved)) saveSettings({ menus: { dash: menu } });
	}
</script>

{#snippet item({ id, key }: Row, grip?: Grip)}
	<div class={cn('group/item', MENU_ITEM, id === SEP && 'min-h-4 py-0 pointer-coarse:min-h-8')}>
		{#if id === SEP}
			<hr class={cn('flex-1 border-0', MENU_SEPARATOR)} />
		{:else}
			{@const Icon = MENU_ICONS[id]}
			{@const { label, command } = INFO.get(id)!}
			<Icon />
			<span class="truncate">{label}</span>
			<span
				class={cn(
					MENU_SHORTCUT,
					'pointer-coarse:hidden',
					grip && 'group-focus-within/item:opacity-0 group-hover/item:opacity-0'
				)}
			>
				{#if command}{keysOf(command)[0]}{:else}<ChevronRight />{/if}
			</span>
		{/if}
		{#if grip}
			<span class="absolute inset-y-0 right-1 my-auto flex h-7 items-center bg-popover on-intent">
				<IconButton
					icon={X}
					size="icon-xs"
					data-no-drag
					label="Remove {INFO.get(id)?.label ?? 'divider'}"
					onclick={() => change(rows.filter((row) => row.key !== key))}
				/>
				{@render grip()}
			</span>
		{/if}
	</div>
{/snippet}

<SettingsSection
	id="menu"
	title="Menu"
	description="The right-click menu of a pull request or issue, and its ⋯ menu on a phone. Drag to sort it."
>
	{#snippet action()}
		<ResetButton
			changed={!same(saved, DEFAULT_MENUS.dash)}
			onreset={() => resetSettings({ menus: DEFAULT_MENUS }, 'The menu is the default again')}
		/>
	{/snippet}
	<div class="flex justify-center bg-muted/60 px-4 py-6">
		<ReorderList
			items={rows}
			key={(row) => row.key}
			label="The menu, in order"
			class="w-full max-w-60 rounded-xl bg-popover p-1 shadow-float"
			onchange={change}
		>
			{#snippet row(row, _index, grip)}{@render item(row, grip)}{/snippet}
			{#snippet ghost(row)}{@render item(row)}{/snippet}
		</ReorderList>
	</div>
	<div class="px-4 py-3.5">
		<ChipSet
			label="Add to the menu"
			options={[...unused, { id: SEP, label: 'Divider' }]}
			chosen={[]}
			onchange={([id]) => change([...rows, rowFor(id)])}
		/>
	</div>
</SettingsSection>
