<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { clearSentDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { acting, compose, sendAction, type ComposeIntent } from '$lib/gh-act.svelte';
	import { GH_ACTIONS, ghActions } from '$lib/shared/actions';
	import { subjectKey } from '$lib/shared/subject';
	import type { PeekDTO } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Composer from './composer.svelte';

	/**
	 * The comment box at the end of the conversation, as on GitHub. On a PR you can review, the
	 * text can also go with an approval or a change request. The bar and the keys focus it
	 * (focusComposer); ⌘ Enter does what you came for.
	 */
	let { p }: { p: PeekDTO } = $props();

	const INTENTS: ComposeIntent[] = ['request_changes', 'approve', 'comment'];
	const PLACEHOLDER: Record<ComposeIntent, string> = {
		request_changes: 'What should change?',
		approve: 'Add a comment to your approval (optional)',
		comment: 'Leave a comment'
	};

	const allowed = $derived(new Set(ghActions(p).flatMap((s) => (s.blocked ? [] : [s.id]))));
	const intents = $derived(INTENTS.filter((id) => allowed.has(id)));
	const main = $derived(intents.includes(compose.intent) ? compose.intent : 'comment');

	const draft = $derived(subjectKey(p.repo, p.number));
	let text = $state(untrack(() => loadDraft(draft)));
	$effect(() => saveDraft(draft, text));

	let box = $state<HTMLTextAreaElement | null>(null);
	let seen = compose.focus;
	$effect(() => {
		const n = compose.focus;
		if (n === seen) return;
		seen = n;
		tick().then(() => {
			box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
			box?.focus({ preventScroll: true });
		});
	});

	async function submit(intent: ComposeIntent) {
		if (acting.id) return;
		const sent = text;
		const sentKey = draft;
		if (!(await sendAction(p, intent, { body: sent.trim() || undefined }))) return;
		clearSentDraft(sentKey, sent);
		compose.intent = 'comment';
		if (draft === sentKey && text === sent) text = '';
		const nothingLeftToWrite = !text && document.activeElement === box;
		if (nothingLeftToWrite) box?.blur();
	}
</script>

{#if p.can.comment}
	<Composer
		bind:text
		bind:box
		label="Comment"
		placeholder={PLACEHOLDER[main]}
		send={GH_ACTIONS[main].label}
		sending={acting.id === main}
		busy={!!acting.id}
		mayBeEmpty={main === 'approve'}
		onsend={() => submit(main)}
	>
		{#snippet actions(blocked)}
			{#each intents.filter((id) => id !== main) as intent (intent)}
				<Button
					size="sm"
					variant="ghost"
					disabled={blocked || (intent !== 'approve' && !text.trim())}
					onclick={() => submit(intent)}
				>
					{#if acting.id === intent}<LoaderCircle class="animate-spin" />{/if}
					{GH_ACTIONS[intent].label}
				</Button>
			{/each}
		{/snippet}
	</Composer>
{/if}
