<script lang="ts">
	import { untrack } from 'svelte';
	import { clearSentDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { suggestedChange, suggestionBlock, suggestionIn } from '$lib/shared/diff';
	import { Button } from '$lib/components/ui/button';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Composer from './composer.svelte';
	import DiffExcerpt from './diff-excerpt.svelte';
	import IconButton from './icon-button.svelte';

	let {
		label,
		draftKey,
		firstLine,
		selectedText,
		linesChanged,
		hasPendingReview,
		onsubmit,
		oncancel
	}: {
		label: string;
		draftKey: string;
		firstLine: number;
		selectedText: string | null;
		linesChanged: boolean;
		hasPendingReview: boolean;
		onsubmit: (body: string, single: boolean) => Promise<boolean>;
		oncancel: () => void;
	} = $props();

	let text = $state(untrack(() => loadDraft(draftKey)));
	$effect(() => saveDraft(draftKey, text));
	let box = $state<HTMLTextAreaElement | null>(null);
	let sending = $state<'review' | 'single' | null>(null);
	const suggestion = $derived(suggestionIn(text));

	function suggestChange() {
		if (selectedText === null) return;
		const block = suggestionBlock(selectedText);
		text = text.trim() ? `${text.trimEnd()}\n\n${block}` : block;
		box?.focus();
	}

	async function send(how: 'review' | 'single') {
		const sent = text;
		sending = how;
		const posted = await onsubmit(sent.trim(), how === 'single');
		sending = null;
		if (posted) clearSentDraft(draftKey, sent);
	}
</script>

<Composer
	bind:text
	bind:box
	label="Comment on {label}"
	placeholder="Comment on {label}"
	send={hasPendingReview ? 'Add to review' : 'Start a review'}
	sending={sending === 'review'}
	busy={!!sending}
	focusNow
	onsend={() => send('review')}
	{oncancel}
>
	{#snippet preview()}
		{#if linesChanged}
			<p class="mx-3 mb-2 text-xs text-pretty text-signal-warn" role="status">
				A new commit changed the lines of this comment. Check its place before you post it.
			</p>
		{/if}
		{#if suggestion !== null && selectedText !== null}
			<figure aria-label="Suggested change" class="mx-3 mb-2">
				<DiffExcerpt
					lines={suggestedChange(selectedText, suggestion, firstLine)}
					class="rounded-lg shadow-raised"
				/>
			</figure>
		{/if}
	{/snippet}
	{#snippet tools()}
		{#if selectedText !== null}
			<IconButton icon={FileDiff} label="Suggest a change" onclick={suggestChange} />
		{/if}
	{/snippet}
	{#snippet actions(blocked)}
		{#if !hasPendingReview}
			<Button
				size="sm"
				variant="ghost"
				disabled={blocked || !text.trim()}
				onclick={() => send('single')}
			>
				{#if sending === 'single'}<LoaderCircle class="animate-spin" />{/if}
				Comment now
			</Button>
		{/if}
	{/snippet}
</Composer>
