<script lang="ts">
	import { untrack } from 'svelte';
	import { peek, type PeekPage, type PeekTarget } from '$lib/peek.svelte';
	import { noteOpened } from '$lib/recheck';
	import { itemPagePathFromGitHubUrl } from '$lib/shared/item-page';
	import { smoothHeight } from '$lib/smooth-height';
	import { ui } from '$lib/ui.svelte';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import GhActions from './gh-actions.svelte';
	import IconButton from './icon-button.svelte';
	import PeekBody from './peek-body.svelte';
	import PeekPager from './peek-pager.svelte';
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
	closeCommand="list.peek"
	contentKey={target?.id}
	scrollToBottom
>
	{#snippet start()}
		{#if page && place}<PeekPager {place} move={page.move} />{/if}
	{/snippet}
	{#snippet actions()}
		{#if target}
			{@const { url } = target}
			<IconButton
				icon={Maximize2}
				label="Open full page"
				command="list.fullPage"
				href={itemPagePathFromGitHubUrl(url) ?? url}
			/>
			<IconButton
				icon={ExternalLink}
				label="Open on GitHub"
				command="list.openGitHub"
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
			<div class="ml-auto min-h-control">
				<GhActions
					repo={target.repo}
					number={target.number}
					ask={target.item?.ask}
					active={!!peek.target}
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
