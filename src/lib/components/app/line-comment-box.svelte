<script lang="ts">
	import { untrack } from 'svelte';
	import { clearSentDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { suggestionBlock, suggestionIn } from '$lib/shared/diff';
	import { Button } from '$lib/components/ui/button';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Composer from './composer.svelte';
	import IconButton from './icon-button.svelte';

	let {
		label,
		draftKey,
		selectedText,
		hasPendingReview,
		onsubmit,
		oncancel
	}: {
		label: string;
		draftKey: string;
		selectedText: string | null;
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
		{#if suggestion !== null && selectedText !== null}
			<div
				class="mx-3 mb-2 overflow-x-auto rounded-lg font-mono text-xs leading-5 shadow-raised"
				aria-label="Suggested change"
			>
				{#each selectedText.split('\n') as line, i (i)}
					<div class="bg-signal-fail/10 px-2 whitespace-pre">− {line}</div>
				{/each}
				{#each suggestion.split('\n') as line, i (i)}
					<div class="bg-signal-merge/10 px-2 whitespace-pre">+ {line}</div>
				{/each}
			</div>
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
