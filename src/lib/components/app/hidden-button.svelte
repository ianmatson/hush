<script lang="ts">
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import Tip from './tip.svelte';
	import ToolbarButton from './toolbar-button.svelte';

	let { count, active, onclick }: { count: number; active: boolean; onclick: () => void } =
		$props();
</script>

{#if count || active}
	<Tip
		text={active ? 'Back to the list' : 'Show snoozed and muted items'}
		command="dash.showSnoozed"
	>
		{#snippet children(props)}
			<ToolbarButton
				{...props}
				icon={AlarmClock}
				label="Hidden"
				count={count || undefined}
				{active}
				aria-pressed={active}
				aria-label="Hidden, {count}"
				{onclick}
			/>
		{/snippet}
	</Tip>
{/if}
