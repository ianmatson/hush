<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Verdict } from '$lib/review-state';
	import { profileUrl } from '$lib/shared/github-links';
	import { ago, exactTime } from '$lib/time';
	import { TONE_DOT, TONE_TEXT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import Face from './face.svelte';
	import GhLink from './gh-link.svelte';
	import Tip from './tip.svelte';

	let {
		author,
		at,
		url,
		verdict,
		class: className,
		note,
		controls,
		children,
		replies
	}: {
		author: { login: string; avatar: string | null; bot?: boolean };
		at: string;
		url: string;
		verdict?: Verdict;
		class?: string;
		note?: Snippet;
		controls?: Snippet;
		children?: Snippet;
		replies?: Snippet;
	} = $props();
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
				{#if controls}
					<span
						class="ml-auto flex shrink-0 items-center on-intent has-aria-expanded:opacity-100 pointer-coarse:gap-3"
						>{@render controls()}</span
					>
				{/if}
			</div>
			{@render children?.()}
		</div>
		{@render replies?.()}
	</div>
</div>
