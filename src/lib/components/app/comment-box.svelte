<script lang="ts">
	import { untrack } from 'svelte';
	import { clearSentDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { acting, sendAction } from '$lib/gh-act.svelte';
	import type { ComposeIntent } from '$lib/shared/actions';
	import { subjectKey } from '$lib/shared/subject';
	import type { PeekDTO } from '$lib/shared/types';
	import CommentForm from './comment-form.svelte';

	/**
	 * The comment box at the end of the conversation, as on GitHub. On a PR you can review, the
	 * text can also go with an approval or a change request. The bar and the keys focus it
	 * (focusComposer); ⌘ Enter does what you came for.
	 */
	let { p }: { p: PeekDTO } = $props();

	const draft = $derived(subjectKey(p.repo, p.number));
	let text = $state(untrack(() => loadDraft(draft)));
	$effect(() => saveDraft(draft, text));

	async function submit(intent: ComposeIntent) {
		const sent = text;
		const sentKey = draft;
		if (!(await sendAction(p, intent, { body: sent.trim() || undefined }))) return false;
		clearSentDraft(sentKey, sent);
		if (draft === sentKey && text === sent) text = '';
		return true;
	}
</script>

<CommentForm {p} bind:text running={acting.id} onsubmit={submit} />
