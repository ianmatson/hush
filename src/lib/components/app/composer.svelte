<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DROP_TARGET_CLASS, Uploads, getAttachTarget } from '$lib/attachments.svelte';
	import { CommentSuggest } from '$lib/comment-suggest.svelte';
	import { commandFor } from '$lib/keys.svelte';
	import { fold } from '$lib/motion';
	import { MAX_COMMENT_LENGTH } from '$lib/shared/actions';
	import { markdownEditor } from '$lib/textarea-edit';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import AttachButton from './attach-button.svelte';
	import SuggestMenu from './suggest-menu.svelte';
	import Tip from './tip.svelte';

	let {
		text = $bindable(),
		box = $bindable(null),
		label,
		placeholder = '',
		send,
		sending = false,
		busy = sending,
		mayBeEmpty = false,
		compact = false,
		focusNow = false,
		class: className,
		preview,
		tools,
		actions,
		onsend,
		oncancel,
		onleave
	}: {
		text: string;
		box?: HTMLTextAreaElement | null;
		label: string;
		placeholder?: string;
		send: string;
		sending?: boolean;
		busy?: boolean;
		mayBeEmpty?: boolean;
		compact?: boolean;
		focusNow?: boolean;
		class?: string;
		preview?: Snippet;
		tools?: Snippet;
		actions?: Snippet<[blocked: boolean]>;
		onsend: () => unknown;
		oncancel?: () => unknown;
		onleave?: () => unknown;
	} = $props();

	const uploads = new Uploads(getAttachTarget());
	const suggest = new CommentSuggest({ get: () => text, set: (next) => (text = next) });

	let entered = $state(false);
	const open = $derived(!compact || entered || !!text);
	const blocked = $derived(busy || uploads.pending > 0);
	const sendable = $derived(!blocked && (mayBeEmpty || !!text.trim()));

	function onfocusout(e: FocusEvent & { currentTarget: HTMLElement }) {
		const staysInside = e.currentTarget.contains(e.relatedTarget as Node | null);
		const windowSwitched = !document.hasFocus();
		if (staysInside || windowSwitched) return;
		entered = false;
		onleave?.();
	}

	function onkeydown(e: KeyboardEvent) {
		const sends = commandFor(e, ['editor']) === 'editor.send';
		if (!sends && e.key !== 'Escape') return;
		e.preventDefault();
		e.stopPropagation();
		if (sends) {
			if (sendable && !e.repeat) onsend();
		} else if (!oncancel) box?.blur();
		else if (!blocked) oncancel();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	role="group"
	aria-label={label}
	tabindex="-1"
	class={cn(
		'min-w-0 rounded-xl bg-background font-sans text-sm whitespace-normal shadow-raised transition-shadow outline-none focus-within:ring-3 focus-within:ring-ring/35 dark:bg-input/20',
		className
	)}
	onfocusin={() => (entered = true)}
	{onfocusout}
	{onkeydown}
>
	<textarea
		bind:this={box}
		bind:value={text}
		{placeholder}
		maxlength={MAX_COMMENT_LENGTH}
		aria-label={label}
		aria-autocomplete="list"
		readonly={busy}
		rows="1"
		class={cn(
			'block field-sizing-content max-h-[50dvh] w-full resize-none rounded-xl bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground read-only:opacity-60 md:text-sm',
			compact ? 'min-h-9 py-2' : 'min-h-20 py-2.5',
			DROP_TARGET_CLASS
		)}
		{@attach uploads.textarea}
		{@attach markdownEditor}
		{@attach suggest.textarea}
		{@attach (node) => {
			if (focusNow) node.focus();
		}}></textarea>
	{#if suggest.menuOpen}<SuggestMenu {...suggest.menu} />{/if}
	{#if open}
		<div transition:fold>
			{@render preview?.()}
			<div class="flex flex-wrap items-center gap-1 p-1.5 pt-0">
				<AttachButton {uploads} {box} />
				{@render tools?.()}
				<span class="ml-auto flex flex-wrap items-center justify-end gap-1.5">
					{#if oncancel}
						<Button size="sm" variant="ghost" disabled={blocked} onclick={oncancel}>Cancel</Button>
					{/if}
					{@render actions?.(blocked)}
					<Tip text={send} command="editor.send">
						{#snippet children(props)}
							<Button {...props} size="sm" disabled={!sendable} onclick={onsend}>
								{#if sending}<LoaderCircle class="animate-spin" />{/if}{send}
							</Button>
						{/snippet}
					</Tip>
				</span>
			</div>
		</div>
	{/if}
</div>
