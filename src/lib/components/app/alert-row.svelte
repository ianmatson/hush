<script lang="ts">
	import { iconOfState } from '$lib/item-state';
	import { noteOpened } from '$lib/recheck';
	import { itemPagePath, parseGitHubItemUrl } from '$lib/shared/item-page';
	import type { AlertDTO } from '$lib/shared/types';
	import { clockTime, exactTime } from '$lib/time';
	import { cn } from '$lib/utils';
	import Bell from '@lucide/svelte/icons/bell';
	import Face from './face.svelte';
	import NewDot from './new-dot.svelte';

	let {
		alert: a,
		isNew,
		onopen
	}: { alert: AlertDTO; isNew: boolean; onopen: () => void } = $props();

	const about = $derived(a.item ?? parseGitHubItemUrl(a.url));
	const [bodyTitle, bodyRepo] = $derived(a.body.split('\n'));
	const title = $derived(a.item?.title ?? bodyTitle);
	const place = $derived(about ? `${about.repo.split('/')[1]} #${about.number}` : bodyRepo);
	const Icon = $derived(about ? iconOfState(about.kind, 'open') : Bell);

	const link = $derived(
		about
			? { href: itemPagePath(about.repo, about.number, about.kind), onclick: onopen }
			: { href: a.url, target: '_blank', rel: 'noreferrer', onclick: () => noteOpened(a.url) }
	);
</script>

<a
	{...link}
	class="flex items-start gap-3 rounded-xl list-row px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
>
	<span class="relative mt-0.5 shrink-0">
		{#if a.item}
			<Face src={a.item.authorAvatar} name={a.item.author} class="size-8" />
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
				)}>{title}</span
			>
			<time
				class="shrink-0 text-xs/5 text-muted-foreground tabular-nums"
				datetime={new Date(a.sentAt).toISOString()}
				title={exactTime(a.sentAt)}>{clockTime(a.sentAt)}</time
			>
		</span>
		<span class="dot-separated flex h-5 min-w-0 items-center text-xs text-muted-foreground">
			<span class="truncate">{a.title}</span>
			{#if place}<span class="shrink-0 tabular-nums">{place}</span>{/if}
		</span>
	</span>
</a>
