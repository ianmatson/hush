<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Switch } from '$lib/components/ui/switch';
	import SettingRow from './setting-row.svelte';

	let {
		label,
		description,
		checked,
		disabled = false,
		open,
		children,
		onsave
	}: {
		label: string;
		description?: string;
		checked: boolean;
		disabled?: boolean;
		open?: boolean;
		children?: Snippet;
		onsave: (on: boolean) => Promise<boolean> | void;
	} = $props();

	const id = $props.id();
	let shown = $derived(checked);

	async function change(on: boolean) {
		shown = on;
		if ((await onsave(on)) === false) shown = checked;
	}
</script>

<SettingRow {id} {label} {description} open={open ?? shown} extra={children}>
	<Switch {id} {disabled} bind:checked={shown} onCheckedChange={change} />
</SettingRow>
