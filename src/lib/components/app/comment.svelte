<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { sanitize } from '$lib/html';
	import { ReactionState } from '$lib/reactions.svelte';
	import type { Verdict } from '$lib/review-state';
	import { profileUrl } from '$lib/shared/github-links';
	import type { Reactions } from '$lib/shared/types';
	import { ago, exactTime } from '$lib/time';
	import { TONE_DOT, TONE_TEXT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Composer from './composer.svelte';
	import ConfirmButton from './confirm-button.svelte';
	import Face from './face.svelte';
	import GhLink from './gh-link.svelte';
	import IconButton from './icon-button.svelte';
	import ReactionBar from './reaction-bar.svelte';
	import ReactionPicker from './reaction-picker.svelte';
	import Tip from './tip.svelte';

	let {
		author,
		at,
		url,
		html,
		body = '',
		verdict,
		reactions: saved,
		tasks,
		class: className,
		note,
		children,
		onsave,
		onremove
	}: {
		author: { login: string; avatar: string | null; bot?: boolean };
		at: string;
		url: string;
		html: string;
		body?: string;
		verdict?: Verdict;
		reactions?: Reactions;
		tasks?: Attachment<HTMLElement>;
		class?: string;
		note?: Snippet;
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

<div class={cn('grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2.5 text-ui', className)}>
	<span class="relative size-6">
		<Face src={author.avatar} name={author.login} class="size-6" />
		{#if verdict?.icon}
			<span
				class={cn(
					'absolute -right-1 -bottom-1 grid size-3.5 place-items-center rounded-full text-surface ring-2 ring-surface',
					TONE_DOT[verdict.tone]
				)}><verdict.icon class="size-2.5 stroke-3" /></span
			>
		{/if}
	</span>
	<div class="min-w-0">
		<div class="intent-scope">
			<div class="flex min-h-6 items-center gap-1.5">
				<GhLink href={profileUrl(author.login, author.bot)} class="truncate font-medium"
					>{author.login}</GhLink
				>
				{#if verdict}
					<span class={cn('shrink-0', TONE_TEXT[verdict.tone])}>{verdict.verb}</span>
				{/if}
				<Tip focusable={false} text={exactTime(at)}>
					{#snippet children(props)}
						<GhLink
							{...props}
							href={url}
							class="shrink-0 text-xs text-muted-foreground tabular-nums">{ago(at)}</GhLink
						>
					{/snippet}
				</Tip>
				{@render note?.()}
				<span
					class="ml-auto flex shrink-0 items-center on-intent has-aria-expanded:opacity-100 pointer-coarse:gap-3"
				>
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
				</span>
			</div>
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
		</div>
		{@render children?.()}
	</div>
</div>
