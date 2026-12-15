<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { markdownEditor } from '$lib/textarea-edit';
	import { commandFor, keysOf } from '$lib/keys.svelte';
	import { acting, composer, sendAction, type ComposeIntent } from '$lib/gh-act.svelte';
	import { ghActions } from '$lib/shared/actions';
	import type { PeekDTO } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import { Textarea } from '$lib/components/ui/textarea';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import { CommentSuggest } from '$lib/comment-suggest.svelte';
	import { clearSentDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { subjectKey } from '$lib/shared/subject';
	import SuggestMenu from './suggest-menu.svelte';
	import AttachButton from './attach-button.svelte';
	import { DROP_TARGET_CLASS, Uploads } from '$lib/attachments.svelte';
	import { canAttach } from '$lib/shared/attachments';
	import { cn } from '$lib/utils';

	/**
	 * The comment box at the end of the conversation, as on GitHub. On a PR you can review, the
	 * text can also go with an approval or a change request. The bar and the keys focus it
	 * (focusComposer); ⌘ Enter does what you came for.
	 */
	let { p }: { p: PeekDTO } = $props();

	const states = $derived(ghActions(p));
	const can = (id: 'approve' | 'request_changes') => {
		const s = states.find((x) => x.id === id);
		return !!s && !s.blocked;
	};
	const review = $derived(can('approve') || can('request_changes'));

	const draft = $derived(subjectKey(p.repo, p.number));
	let text = $state(untrack(() => loadDraft(draft)));
	$effect(() => saveDraft(draft, text));

	let box = $state<HTMLTextAreaElement | null>(null);
	const uploads = new Uploads(() => ({ repo: p.repo, allowed: canAttach(p.can.permission) }));
	let wrap = $state<HTMLElement | null>(null);

	// Focus it when the bar, a key, or the palette asks.
	let seen = composer.focus;
	$effect(() => {
		const n = composer.focus;
		if (n === seen) return;
		seen = n;
		tick().then(() => {
			wrap?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
			box?.focus({ preventScroll: true });
		});
	});

	async function submit(intent: ComposeIntent) {
		const sent = text;
		const sentKey = draft;
		const body = sent.trim();
		if (uploads.pending || acting.id) return;
		if (intent !== 'approve' && !body) return void box?.focus();
		if (!(await sendAction(p, intent, { body: body || undefined }))) return;
		clearSentDraft(sentKey, sent);
		composer.intent = 'comment';
		if (draft === sentKey && text === sent) text = '';
		const nothingLeftToWrite = !text && document.activeElement === box;
		if (nothingLeftToWrite) box?.blur();
	}

	const suggest = new CommentSuggest(() => p, {
		get: () => text,
		set: (next) => (text = next)
	});

	const placeholder = $derived(
		composer.intent === 'request_changes'
			? 'What should change?'
			: composer.intent === 'approve'
				? 'Leave a comment with your approval (optional)'
				: 'Leave a comment'
	);
</script>

{#if p.can.comment}
	<form
		bind:this={wrap}
		class="grid gap-2 border-t pt-4"
		onsubmit={(e) => {
			e.preventDefault();
			submit(composer.intent);
		}}
	>
		<div>
			<Textarea
				bind:ref={box}
				bind:value={text}
				class={cn('min-h-20', DROP_TARGET_CLASS)}
				{@attach uploads.textarea}
				{@attach markdownEditor}
				{placeholder}
				aria-label="Comment"
				aria-autocomplete="list"
				aria-expanded={!!suggest.trigger}
				{@attach suggest.textarea}
				onkeydown={(e) => {
					if (commandFor(e, ['editor']) === 'editor.send') {
						e.preventDefault();
						if (!e.repeat) submit(composer.intent);
					} else if (e.key === 'Escape') {
						e.preventDefault();
						box?.blur();
					}
				}}
			/>
			{#if suggest.menuOpen}
				<SuggestMenu
					items={suggest.items}
					active={suggest.active}
					loading={suggest.loading}
					pos={suggest.pos}
					onpick={suggest.pick}
					onhover={suggest.hover}
				/>
			{/if}
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<AttachButton {uploads} {box} />
			<span class="text-xs text-muted-foreground"
				>Markdown · {keysOf('editor.send')[0] ?? ''} to send</span
			>
			<span class="flex-1"></span>
			{#if review && can('request_changes')}
				<Button
					type="button"
					size="sm"
					variant={composer.intent === 'request_changes' ? 'destructive' : 'ghost'}
					disabled={!!acting.id || !!uploads.pending || !text.trim()}
					onclick={() => submit('request_changes')}>Request changes</Button
				>
			{/if}
			{#if review && can('approve')}
				<Button
					type="button"
					size="sm"
					variant={composer.intent === 'approve' ? 'default' : 'outline'}
					disabled={!!acting.id || !!uploads.pending}
					onclick={() => submit('approve')}>Approve</Button
				>
			{/if}
			<Button
				type="button"
				size="sm"
				variant={composer.intent === 'comment' ? 'default' : 'outline'}
				disabled={!!acting.id || !!uploads.pending || !text.trim()}
				onclick={() => submit('comment')}
			>
				{#if acting.id === 'comment'}<LoaderCircle class="animate-spin" />{/if}Comment
			</Button>
		</div>
	</form>
{/if}
