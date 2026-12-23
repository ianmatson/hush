<script lang="ts">
	import { setAttachTarget } from '$lib/attachments.svelte';
	import { setSuggestSource } from '$lib/comment-suggest.svelte';
	import { SLOW_MS, fold } from '$lib/motion';
	import { verdictOf } from '$lib/review-state';
	import { hiddenOlderCount } from '$lib/shared/peek-timeline';
	import { counted } from '$lib/shared/text';
	import ActionBar from '$lib/components/app/action-bar.svelte';
	import CommentForm from '$lib/components/app/comment-form.svelte';
	import CommentFrame from '$lib/components/app/comment-frame.svelte';
	import DiffStat from '$lib/components/app/diff-stat.svelte';
	import GhLabel from '$lib/components/app/gh-label.svelte';
	import GhLink from '$lib/components/app/gh-link.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import ItemHeader from '$lib/components/app/item-header.svelte';
	import MergeDialog from '$lib/components/app/merge-dialog.svelte';
	import MergeStatus from '$lib/components/app/merge-status.svelte';
	import PanelFrame from '$lib/components/app/panel-frame.svelte';
	import PeekPager from '$lib/components/app/peek-pager.svelte';
	import SnoozeButton from '$lib/components/app/snooze-button.svelte';
	import StatusRow from '$lib/components/app/status-row.svelte';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import Link from '@lucide/svelte/icons/link';
	import { DEMO_REPO } from './demo-data';
	import { DEMO_SUGGESTIONS } from './demo-suggestions';
	import type { Demo } from './demo.svelte';

	let { demo }: { demo: Demo } = $props();

	setAttachTarget(() => ({ repo: DEMO_REPO, allowed: false }));
	setSuggestSource(DEMO_SUGGESTIONS);

	const item = $derived(demo.current);
	const p = $derived(demo.peek);
</script>

{#if item && p}
	<PanelFrame
		label="peek"
		closeCommand="list.peek"
		contentKey={item.id}
		scrollToBottom
		{start}
		{actions}
		{footer}
		onclose={() => (demo.peeking = false)}
	>
		{#key item.id}
			<article class="grid grid-cols-1 gap-6 p-4 pb-6">
				<ItemHeader head={p} {item} href={p.url} fields={p.labels.length ? labels : undefined} />
				{#if p.pr}
					{@const pr = p.pr}
					<MergeStatus {p} {pr}>
						{#snippet files()}
							<StatusRow icon={FileDiff} tone="muted" title={counted(pr.files, 'file')}>
								{#snippet extra()}
									<DiffStat additions={pr.additions} deletions={pr.deletions} class="text-xs" />
								{/snippet}
							</StatusRow>
						{/snippet}
					</MergeStatus>
				{/if}
				<p class="text-sm leading-relaxed text-pretty">{p.body}</p>
				<section
					aria-label="Activity"
					class="grid grid-cols-1 content-start gap-5 border-t border-hairline pt-5"
				>
					{#if hiddenOlderCount(p)}
						<GhLink href={p.url} class="justify-self-start text-xs text-muted-foreground"
							>{hiddenOlderCount(p)} older on GitHub</GhLink
						>
					{/if}
					{#each p.timeline.items as entry (entry.id)}
						<div in:fold={{ duration: SLOW_MS }}>
							<CommentFrame
								author={entry.author}
								at={entry.at}
								url={entry.url}
								verdict={entry.state && verdictOf(entry.state)}
							>
								{#if entry.html}<p class="text-sm leading-relaxed whitespace-pre-line">
										{entry.html}
									</p>{/if}
							</CommentFrame>
						</div>
					{/each}
					<CommentForm
						{p}
						bind:text={demo.draft}
						running={demo.running}
						onsubmit={(intent) => demo.comment(intent)}
					/>
				</section>
			</article>
		{/key}
	</PanelFrame>
	<MergeDialog
		bind:open={demo.merging}
		bind:method={demo.mergeMethod}
		bind:deleteBranch={demo.deleteBranch}
		canDeleteBranch
		{p}
		notice={null}
		onconfirm={() => demo.send('merge')}
	/>
{/if}

{#snippet start()}
	<PeekPager
		place={{ position: demo.place + 1, size: demo.order.length }}
		move={(step) => demo.move(step)}
	/>
{/snippet}

{#snippet actions()}
	<IconButton
		icon={ExternalLink}
		label="Open on GitHub"
		command="list.openGitHub"
		href={p?.url}
		target="_blank"
		rel="noreferrer"
	/>
{/snippet}

{#snippet footer()}
	{#if item && p}
		<SnoozeButton items={[item]} actions={demo} />
		<IconButton
			icon={Link}
			label="Copy link"
			command="list.copy"
			onclick={() => demo.copyLinks([item.id])}
		/>
		<div class="ml-auto">
			<ActionBar
				{p}
				ask={item.ask}
				method={demo.mergeMethod}
				running={demo.running}
				run={demo.run}
			/>
		</div>
	{/if}
{/snippet}

{#snippet labels()}
	<div class="flex flex-wrap items-center gap-1.5">
		{#each p?.labels ?? [] as label (label.name)}<GhLabel {label} repo={DEMO_REPO} />{/each}
	</div>
{/snippet}
