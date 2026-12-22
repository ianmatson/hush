<script lang="ts">
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import Bell from '@lucide/svelte/icons/bell';
	import Tip from './tip.svelte';

	let { count, open, onclick }: { count: number | undefined; open: boolean; onclick: () => void } =
		$props();

	const MAX_COUNT = 9;

	let ringing = $state(false);
	let countBefore: number | undefined;
	$effect(() => {
		if (count === undefined) return;
		if (countBefore !== undefined && count > countBefore) ringing = true;
		countBefore = count;
	});
</script>

<Tip text="Alerts">
	{#snippet children(props)}
		<Button
			{...props}
			variant="ghost"
			size="icon-sm"
			aria-label={count ? `Alerts, ${count} new` : 'Alerts'}
			aria-pressed={open}
			class={cn('text-muted-foreground', open && 'bg-muted text-foreground')}
			{onclick}
		>
			<Bell
				class={cn('origin-top', ringing && 'animate-bell')}
				onanimationend={() => (ringing = false)}
			/>
			{#if count}
				<span
					class="absolute top-0 right-0 min-w-3.5 rounded-full bg-signal-review px-0.5 text-center text-[0.5625rem] leading-3.5 font-semibold text-background tabular-nums ring-2 ring-background"
					>{count > MAX_COUNT ? `${MAX_COUNT}+` : count}</span
				>
			{/if}
		</Button>
	{/snippet}
</Tip>
