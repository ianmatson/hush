<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import * as Select from '$lib/components/ui/select';
	import { QUIET_SELECT_CLASS } from '$lib/components/ui/select/select-trigger.svelte';
	import SettingRow from './setting-row.svelte';

	let {
		label,
		description,
		value,
		options,
		open,
		children,
		onchange
	}: {
		label: string;
		description?: string;
		value: T;
		options: readonly { id: T; label: string; description?: string }[];
		open?: boolean;
		children?: Snippet;
		onchange: (id: T) => void;
	} = $props();

	const chosen = $derived(options.find((o) => o.id === value));
</script>

<SettingRow {label} description={description ?? chosen?.description} {open} extra={children}>
	<Select.Root type="single" {value} onValueChange={(id) => onchange(id as T)}>
		<Select.Trigger size="sm" class={QUIET_SELECT_CLASS} aria-label={label}
			>{chosen?.label ?? value}</Select.Trigger
		>
		<Select.Content align="end">
			{#each options as o (o.id)}
				<Select.Item value={o.id} label={o.label} />
			{/each}
		</Select.Content>
	</Select.Root>
</SettingRow>
