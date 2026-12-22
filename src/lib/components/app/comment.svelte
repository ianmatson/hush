<script lang="ts">
	import { tick, type ComponentProps, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { sanitize } from '$lib/html';
	import { ReactionState } from '$lib/reactions.svelte';
	import type { Reactions } from '$lib/shared/types';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import CommentFrame from './comment-frame.svelte';
	import Composer from './composer.svelte';
	import ConfirmButton from './confirm-button.svelte';
	import IconButton from './icon-button.svelte';
	import ReactionBar from './reaction-bar.svelte';
	import ReactionPicker from './reaction-picker.svelte';

	let {
		html,
		body = '',
		reactions: saved,
		tasks,
		children,
		onsave,
		onremove,
		...frame
	}: Omit<ComponentProps<typeof CommentFrame>, 'controls' | 'children' | 'replies'> & {
		html: string;
		body?: string;
		reactions?: Reactions;
		tasks?: Attachment<HTMLElement>;
		children?: Snippet;
		onsave?: (text: string) => Promise<boolean>;
		onremove?: () => Promise<boolean>;
	} = $props();

	const reactions = new ReactionState(() => saved);

	let draft = $state<string | null>(null);
	let saving = $state(false);
	let editButton = $state<HTMLElement | null>(null);

	async function closeEditor() {
		draft = null;
		await tick();
		editButton?.focus();
	}

	async function save() {
		const text = draft?.trim();
		if (!text || !onsave) return;
		if (text === body.trim()) return closeEditor();
		saving = true;
		const saved = await onsave(text);
		saving = false;
		if (saved) await closeEditor();
	}
</script>

<CommentFrame {...frame} {controls} replies={children}>
	{#if draft !== null}
		<Composer
			bind:text={draft}
			label="Edit the comment"
			send="Save"
			sending={saving}
			focusNow
			class="mt-1.5"
			onsend={save}
			oncancel={closeEditor}
		/>
	{:else if html.trim()}
		<div class="gh-html" {@attach tasks}>
			{@html sanitize(html, { editableTasks: !!tasks })}
		</div>
	{/if}
	{#if reactions.groups.length}<ReactionBar {reactions} class="mt-2" />{/if}
</CommentFrame>

{#snippet controls()}
	{#if draft === null}
		{#if !reactions.groups.length}<ReactionPicker {reactions} />{/if}
		{#if onsave}
			<IconButton
				bind:ref={editButton}
				icon={Pencil}
				label="Edit comment"
				size="icon-xs"
				onclick={() => (draft = body)}
			/>
		{/if}
		{#if onremove}
			<ConfirmButton
				icon={Trash2}
				label="Delete comment"
				question="Delete?"
				size="xs"
				onconfirm={onremove}
			/>
		{/if}
	{/if}
{/snippet}
