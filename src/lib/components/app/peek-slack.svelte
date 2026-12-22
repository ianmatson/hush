<script lang="ts">
	import { tick } from 'svelte';
	import { createInfiniteQuery, createQuery } from '@tanstack/svelte-query';
	import { slackMentionsQuery, slackQuery } from '$lib/queries';
	import { rise } from '$lib/motion';
	import type { DashKind } from '$lib/shared/types';
	import { ago } from '$lib/time';
	import { cn } from '$lib/utils';
	import * as Popover from '$lib/components/ui/popover';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import IconButton from './icon-button.svelte';
	import SlackLogo from './slack-logo.svelte';
	import Tip from './tip.svelte';

	let {
		repo,
		number,
		kind,
		class: className
	}: { repo: string; number: number; kind: DashKind; class?: string } = $props();

	const slack = createQuery(slackQuery);
	const mentionsConnected = $derived(slack.data?.mentions.connected ?? false);
	const mentions = createInfiniteQuery(() => ({
		...slackMentionsQuery(repo, number, kind),
		enabled: mentionsConnected
	}));
	const found = $derived(mentions.data?.pages.flatMap((p) => p.mentions) ?? []);
	const shown = $derived(mentionsConnected && found.length > 0);
	const slackFailed = $derived(slack.isError && !slack.data);
	const mentionsFailed = $derived(mentionsConnected && mentions.isError && !mentions.data);
	const retrying = $derived(slack.isFetching || mentions.isFetching);
	function retryFirstLoad() {
		if (slackFailed) slack.refetch();
		else mentions.refetch();
	}
	const countLabel = $derived(`${found.length}${mentions.hasNextPage ? '+' : ''}`);
	const label = $derived(
		`Mentioned in Slack: ${countLabel} ${found.length === 1 && !mentions.hasNextPage ? 'message' : 'messages'}`
	);

	const LOAD_AHEAD_PX = 120;

	let scroller = $state<HTMLElement | null>(null);
	let sentinel = $state<HTMLElement | null>(null);

	function sentinelNearEnd() {
		if (!scroller || !sentinel) return false;
		const end = scroller.getBoundingClientRect().bottom + LOAD_AHEAD_PX;
		return sentinel.getBoundingClientRect().top < end;
	}

	async function loadMore() {
		if (!mentions.hasNextPage || mentions.isFetchingNextPage || mentions.isFetchNextPageError)
			return;
		await fetchNextPage();
	}

	async function fetchNextPage() {
		const page = await mentions.fetchNextPage();
		if (page.isError) return;
		await tick();
		if (sentinelNearEnd()) loadMore();
	}

	function openInSlackApp(event: MouseEvent, appUrl: string) {
		event.preventDefault();
		location.assign(appUrl);
	}

	$effect(() => {
		if (!scroller || !sentinel) return;
		const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadMore(), {
			root: scroller,
			rootMargin: `0px 0px ${LOAD_AHEAD_PX}px 0px`
		});
		observer.observe(sentinel);
		return () => observer.disconnect();
	});
</script>

{#if slackFailed || mentionsFailed}
	<IconButton
		icon={RotateCw}
		label="Slack mentions did not load. Try again"
		size="icon-xs"
		class={cn(retrying && '[&_svg]:animate-spin', className)}
		disabled={retrying}
		onclick={retryFirstLoad}
	/>
{:else if shown}
	<div class={cn('shrink-0', className)} in:rise={{ y: 0 }}>
		<Popover.Root>
			<Tip text={label}>
				{#snippet children(props)}
					<Popover.Trigger
						{...props}
						class="touch-target relative flex h-6 items-center gap-1.5 rounded-md px-1.5 font-medium text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground"
						aria-label={label}
					>
						<SlackLogo class="size-3.5" />{countLabel}
					</Popover.Trigger>
				{/snippet}
			</Tip>
			<Popover.Content align="end" class="grid w-80 grid-cols-1 gap-1 p-1">
				<p class="px-2 pt-1.5 text-2xs font-medium text-muted-foreground">Mentioned in Slack</p>
				<ul
					bind:this={scroller}
					class="grid max-h-96 grid-cols-1 overflow-y-auto overscroll-contain"
				>
					{#each found as m (m.permalink)}
						{@const appUrl = m.appUrl}
						<li>
							<a
								href={appUrl ?? m.permalink}
								target={appUrl ? undefined : '_blank'}
								rel="noreferrer"
								onclick={appUrl ? (e) => openInSlackApp(e, appUrl) : undefined}
								class="grid grid-cols-1 gap-0.5 rounded-lg px-2 py-1.5 text-ui hover:bg-accent"
							>
								<span class="flex items-baseline gap-1.5">
									<span class="truncate font-medium">{m.authorName}</span>
									{#if m.channelName}
										<span class="truncate text-xs text-muted-foreground">#{m.channelName}</span>
									{/if}
									<span class="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums"
										>{ago(m.at)}</span
									>
								</span>
								<span class="line-clamp-4 wrap-anywhere text-muted-foreground">{m.extract}</span>
							</a>
						</li>
					{/each}
					{#if mentions.hasNextPage && mentions.isFetchNextPageError && !mentions.isFetchingNextPage}
						<li class="px-2 py-1.5 text-xs text-muted-foreground">
							More messages did not load.
							<button type="button" class="text-link" onclick={fetchNextPage}>Try again</button>
						</li>
					{:else if mentions.hasNextPage}
						<li bind:this={sentinel} class="flex justify-center py-1.5 text-muted-foreground">
							<LoaderCircle class="size-3.5 animate-spin" aria-label="Loading more messages" />
						</li>
					{/if}
				</ul>
			</Popover.Content>
		</Popover.Root>
	</div>
{/if}
