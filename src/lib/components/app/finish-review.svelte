<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '$lib/api';
	import { clearDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { reloadPeek } from '$lib/peek-cache';
	import { withProgress } from '$lib/progress-toast';
	import { keys, queryClient, refetchLists } from '$lib/queries';
	import type { PendingReview, ReviewEvent, ReviewThreads } from '$lib/shared/diff';
	import { counted } from '$lib/shared/text';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { Segmented } from '$lib/components/ui/segmented';
	import Composer from './composer.svelte';
	import ConfirmButton from './confirm-button.svelte';

	let {
		repo,
		number,
		pending,
		isAuthor
	}: { repo: string; number: number; pending: PendingReview; isAuthor: boolean } = $props();

	const VERDICTS: { value: ReviewEvent; label: string }[] = [
		{ value: 'COMMENT', label: 'Comment' },
		{ value: 'APPROVE', label: 'Approve' },
		{ value: 'REQUEST_CHANGES', label: 'Request changes' }
	];

	let open = $state(false);
	let verdict = $state<ReviewEvent>('COMMENT');
	let busy = $state<'submit' | 'discard' | null>(null);
	const draftKey = $derived(`review:${pending.id}`);
	let summary = $state(untrack(() => loadDraft(draftKey)));
	$effect(() => saveDraft(draftKey, summary));

	const count = $derived(counted(pending.comments, 'comment'));

	function showFinished(repo: string, number: number) {
		const threads = keys.reviewThreads(repo, number);
		queryClient.setQueryData<ReviewThreads>(
			threads,
			(old) => old && { ...old, pendingReview: null }
		);
		void queryClient.invalidateQueries({ queryKey: threads });
		void reloadPeek(repo, number);
		void refetchLists();
	}

	async function finish(
		how: 'submit' | 'discard',
		[doing, done]: [string, string],
		work: () => Promise<unknown>
	) {
		const reviewed = { id: pending.id, repo, number };
		busy = how;
		const finished = await withProgress(doing, done, async () => {
			await work();
			clearDraft(`review:${reviewed.id}`);
			showFinished(reviewed.repo, reviewed.number);
		});
		busy = null;
		if (finished) open = false;
	}

	const submit = () =>
		finish('submit', ['Submitting review…', 'Review submitted'], () =>
			api.submitReview({ repo, number }, pending.id, verdict, summary)
		);

	const discard = () =>
		finish('discard', ['Discarding review…', 'Review discarded'], () =>
			api.discardReview({ repo, number }, pending.id)
		);
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button {...props} size="sm" aria-label="Finish review">
				<span>Finish<span class="max-sm:hidden">&nbsp;review</span></span>
				<span class="tabular-nums opacity-60">{pending.comments}</span>
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content
		side="top"
		sideOffset={14}
		class="w-[min(27rem,calc(100vw-1rem))] gap-3 rounded-2xl"
	>
		<p class="px-0.5 text-ui text-muted-foreground">
			<span class="font-medium text-foreground">{count} ready.</span> Nobody else can see
			{pending.comments === 1 ? 'it' : 'them'} yet.
		</p>
		{#if !isAuthor}
			<Segmented
				options={VERDICTS}
				value={verdict}
				label="Verdict"
				grow
				onchange={(next) => (verdict = next)}
			/>
		{/if}
		<Composer
			bind:text={summary}
			label="Review summary"
			placeholder={verdict === 'REQUEST_CHANGES' ? 'What should change?' : 'Summary (optional)'}
			send="Submit"
			sending={busy === 'submit'}
			busy={!!busy}
			mayBeEmpty={verdict !== 'REQUEST_CHANGES'}
			focusNow
			onsend={submit}
		>
			{#snippet actions(blocked)}
				<ConfirmButton
					label="Discard"
					question="Discard {count}?"
					disabled={blocked}
					onconfirm={discard}
				/>
			{/snippet}
		</Composer>
	</Popover.Content>
</Popover.Root>
