<script lang="ts">
	import { untrack } from 'svelte';
	import { keysOf } from '$lib/keys.svelte';
	import { peek, type PeekPage, type PeekTarget } from '$lib/peek.svelte';
	import { noteOpened } from '$lib/recheck';
	import { itemPagePathFromGitHubUrl } from '$lib/shared/item-page';
	import { smoothHeight } from '$lib/smooth-height';
	import { ui } from '$lib/ui.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import GhActions from './gh-actions.svelte';
	import IconButton from './icon-button.svelte';
	import PeekBody from './peek-body.svelte';
	import SidePanel from './side-panel.svelte';

	// The peek and the alert history share the right side: the one opened last stays.
	$effect(() => {
		if (peek.target) untrack(() => (ui.alertsOpen = false));
	});
	$effect(() => {
		if (ui.alertsOpen && untrack(() => peek.target)) peek.close();
	});

	let shown = $state.raw<{ target: PeekTarget; page: PeekPage | null } | null>(null);
	$effect.pre(() => {
		if (peek.target) shown = { target: peek.target, page: peek.page };
	});
	const target = $derived(shown?.target);
	const page = $derived(shown?.page);
	const place = $derived(page?.place);
</script>

<SidePanel
	open={!!peek.target}
	onclose={() => peek.close()}
	onclosecomplete={() => {
		if (!peek.target) shown = null;
	}}
	label="peek"
	title={target?.title ?? 'Peek'}
	closeKeys={keysOf('list.peek')[0]}
	contentKey={target?.id}
	scrollToBottom
>
	{#snippet start()}
		{#if page && place}
			<IconButton
				icon={ChevronUp}
				label="Previous"
				keys={keysOf('list.prev')[0]}
				disabled={place.position <= 1}
				onclick={() => page.move(-1)}
			/>
			<IconButton
				icon={ChevronDown}
				label="Next"
				keys={keysOf('list.next')[0]}
				disabled={place.position >= place.size}
				onclick={() => page.move(1)}
			/>
			<span class="ml-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
				>{place.position} of {place.size}</span
			>
		{/if}
	{/snippet}
	{#snippet actions()}
		{#if target}
			{@const { url } = target}
			<IconButton
				icon={Maximize2}
				label="Open full page"
				keys={keysOf('list.fullPage')[0]}
				href={itemPagePathFromGitHubUrl(url) ?? url}
			/>
			<IconButton
				icon={ExternalLink}
				label="Open on GitHub"
				keys={keysOf('list.openGitHub')[0]}
				href={url}
				target="_blank"
				rel="noreferrer"
				onclick={() => noteOpened(url)}
			/>
		{/if}
	{/snippet}
	{#snippet footer()}
		{#if target}
			{#if target.item}{@render page?.footer(target.item)}{/if}
			<div class="ml-auto">
				<GhActions
					repo={target.repo}
					number={target.number}
					need={target.item?.requestedMe ? 'review' : null}
				/>
			</div>
		{/if}
	{/snippet}
	{#if target}
		<div class="overflow-hidden" {@attach smoothHeight}>
			<div>{@render page?.header(target)}</div>
		</div>
		{#key target.id}
			<PeekBody repo={target.repo} number={target.number} item={target.item} />
		{/key}
	{/if}
</SidePanel>
