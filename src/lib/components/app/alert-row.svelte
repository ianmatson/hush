<script lang="ts">
	import { iconOfState } from '$lib/item-state';
	import { itemPagePath } from '$lib/shared/item-page';
	import type { AlertDTO } from '$lib/shared/types';
	import { clockTime, exactTime } from '$lib/time';
	import { cn } from '$lib/utils';
	import Face from './face.svelte';
	import NewDot from './new-dot.svelte';

	let { alert, isNew, onopen }: { alert: AlertDTO; isNew: boolean; onopen: () => void } = $props();

	const { title, sentAt, item } = $derived(alert);
	const Icon = $derived(iconOfState(item.kind, 'open'));
</script>

<a
	href={itemPagePath(item.repo, item.number, item.kind)}
	onclick={onopen}
	class="flex items-start gap-3 rounded-xl list-row px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
>
	<span class="relative mt-0.5 shrink-0">
		{#if item.author}
			<Face src={item.authorAvatar} name={item.author} class="size-8" />
		{:else}
			<span class="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground">
				<Icon class="size-4" />
			</span>
		{/if}
		{#if isNew}<NewDot onFace label="New" />{/if}
	</span>
	<span class="grid min-w-0 flex-1 grid-cols-1 gap-1">
		<span class="flex items-start gap-3 leading-5">
			<span
				class={cn(
					'line-clamp-2 min-w-0 flex-1 text-sm wrap-anywhere sm:line-clamp-1',
					isNew ? 'font-semibold' : 'font-medium'
				)}>{item.title}</span
			>
			<time
				class="shrink-0 text-xs/5 text-muted-foreground tabular-nums"
				datetime={new Date(sentAt).toISOString()}
				title={exactTime(sentAt)}>{clockTime(sentAt)}</time
			>
		</span>
		<span class="dot-separated flex h-5 min-w-0 items-center text-xs text-muted-foreground">
			<span class="truncate">{title}</span>
			<span class="shrink-0 tabular-nums">{item.repo.split('/')[1]} #{item.number}</span>
		</span>
	</span>
</a>
