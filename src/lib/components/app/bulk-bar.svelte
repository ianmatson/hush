<script lang="ts">
	import { willRead, type ItemActions } from '$lib/item-toggles';
	import type { DashItem } from '$lib/shared/types';
	import { inYourViews } from '$lib/shared/view-projection';
	import Link from '@lucide/svelte/icons/link';
	import MailOpen from '@lucide/svelte/icons/mail-open';
	import X from '@lucide/svelte/icons/x';
	import Dock from './dock.svelte';
	import IconButton from './icon-button.svelte';
	import SnoozeButton from './snooze-button.svelte';

	let {
		items,
		actions,
		onclear
	}: { items: DashItem[]; actions: ItemActions; onclear: () => void } = $props();

	const ids = $derived(items.map((i) => i.id));
</script>

{#if items.length}
	<Dock transient label="Actions for selected items">
		<span class="flex gap-1 pr-1.5 pl-2 text-ui font-medium whitespace-nowrap tabular-nums">
			{items.length}<span class="max-sm:hidden">selected</span>
		</span>
		{#if items.every(inYourViews)}
			<SnoozeButton {items} {actions} />
			<IconButton
				icon={MailOpen}
				label="Mark as read or unread"
				command="dash.read"
				onclick={() => actions.setRead(ids, willRead(items))}
			/>
		{/if}
		<IconButton
			icon={Link}
			label="Copy links"
			command="list.copy"
			onclick={() => actions.copyLinks(ids)}
		/>
		<hr />
		<IconButton icon={X} label="Clear selection" command="list.escape" onclick={onclear} />
	</Dock>
{/if}
