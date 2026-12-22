<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import { PREVIEW_MARKS, previewItem } from '$lib/row-preview';
	import { resetSettings, saveSettings } from '$lib/save-settings';
	import { DEFAULT_OPEN_ITEMS, OPEN_ITEMS } from '$lib/shared/open-items';
	import {
		DEFAULT_ROW_LAYOUT,
		DEFAULT_TABLE_COLUMNS,
		ROW_LAYOUTS,
		TABLE_COLUMNS,
		type RowLayout
	} from '$lib/shared/row-layout';
	import { DEFAULT_ROWS, ROW_KINDS, ROW_PARTS } from '$lib/shared/row-parts';
	import type { DashKind } from '$lib/shared/types';
	import { Segmented } from '$lib/components/ui/segmented';
	import DashRow from '$lib/components/app/dash-row.svelte';
	import DashTableRow from '$lib/components/app/dash-table-row.svelte';
	import LayoutList from '@lucide/svelte/icons/layout-list';
	import Rows3 from '@lucide/svelte/icons/rows-3';
	import ChipSet from './chip-set.svelte';
	import ResetButton from './reset-button.svelte';
	import SelectRow from './select-row.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const LAYOUT_ICON: Record<RowLayout, typeof Rows3> = { cards: LayoutList, table: Rows3 };
	const DEFAULTS = {
		rowLayout: DEFAULT_ROW_LAYOUT,
		openItems: DEFAULT_OPEN_ITEMS,
		rows: DEFAULT_ROWS,
		tableColumns: DEFAULT_TABLE_COLUMNS
	};

	const me = createQuery(meQuery);
	const { rowLayout, openItems, rows, tableColumns } = $derived(me.data?.settings ?? DEFAULTS);
	const changed = $derived(
		JSON.stringify({ rowLayout, openItems, rows, tableColumns }) !== JSON.stringify(DEFAULTS)
	);
	const layout = $derived(ROW_LAYOUTS.find((l) => l.id === rowLayout));

	const shownParts = $derived(
		ROW_PARTS.pr.map((part) => part.id).filter((id) => !rows.pr.includes(id))
	);

	function showParts(shown: string[]) {
		const hiddenOn = (kind: DashKind) =>
			ROW_PARTS[kind].map((part) => part.id).filter((id) => !shown.includes(id));
		return saveSettings({ rows: { pr: hiddenOn('pr'), issue: hiddenOn('issue') } });
	}

	const inert = () => {};
	const rowActions = {
		onsnooze: inert,
		onmute: inert,
		oncopy: inert,
		onrowclick: inert,
		ontoggle: inert
	};
</script>

<SettingsSection
	id="lists"
	title="Lists"
	description="How a view shows each pull request and issue."
>
	{#snippet action()}
		<ResetButton
			{changed}
			onreset={() => resetSettings(DEFAULTS, 'Your lists have the default look')}
		/>
	{/snippet}

	<SettingRow label="Layout" description={layout?.description}>
		<Segmented
			label="Layout"
			options={ROW_LAYOUTS.map((l) => ({ value: l.id, label: l.label, icon: LAYOUT_ICON[l.id] }))}
			value={rowLayout}
			onchange={(next) => saveSettings({ rowLayout: next })}
		/>
	</SettingRow>

	<div class="overflow-x-auto">
		<div class="p-1 [--surface:var(--panel)]" inert>
			{#each ROW_KINDS as kind (kind.id)}
				{#if rowLayout === 'table'}
					<DashTableRow
						item={previewItem(kind.id)}
						marks={PREVIEW_MARKS}
						columns={tableColumns}
						hideColumnsToFit={false}
						{...rowActions}
					/>
				{:else}
					<DashRow
						item={previewItem(kind.id)}
						marks={PREVIEW_MARKS}
						hidden={rows[kind.id]}
						onopen={inert}
						{...rowActions}
					/>
				{/if}
			{/each}
		</div>
	</div>

	<div class="px-4 py-3.5">
		{#if rowLayout === 'table'}
			<ChipSet
				label="Columns"
				options={TABLE_COLUMNS}
				chosen={tableColumns}
				onchange={(columns) => saveSettings({ tableColumns: columns })}
			/>
		{:else}
			<ChipSet
				label="Parts of a row"
				options={ROW_PARTS.pr}
				chosen={shownParts}
				onchange={showParts}
			/>
		{/if}
	</div>

	<SelectRow
		label="Click opens"
		value={openItems}
		options={OPEN_ITEMS}
		onchange={(next) => saveSettings({ openItems: next })}
	/>
</SettingsSection>
