<script lang="ts">
	import type { MenuSpot } from '$lib/caret';
	import type { RefSuggestion, Suggestion } from '$lib/shared/suggest';
	import { MENU_ITEM, MENU_SURFACE } from '$lib/components/ui/menu-styles';
	import { stateIcon, stateTone, type StateFacts } from '$lib/item-state';
	import { TONE_TEXT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import Face from './face.svelte';
	import Users from '@lucide/svelte/icons/users';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';

	/** The list under the caret for "@" and "#" (see comment-box.svelte). */
	let {
		items,
		active,
		loading,
		pos,
		onpick,
		onhover
	}: {
		items: Suggestion[];
		active: number;
		loading: boolean;
		/** On screen (the list is on top of the page, so the peek's edges do not cut it). */
		pos: MenuSpot;
		onpick: (s: Suggestion) => void;
		onhover: (i: number) => void;
	} = $props();

	let scrolled = false;

	/** Move the list to the end of the page. */
	function toBody(node: HTMLElement) {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}

	const factsOf = (s: RefSuggestion): StateFacts => ({
		kind: s.type,
		state: s.state === 'draft' ? 'open' : s.state,
		draft: s.state === 'draft'
	});
</script>

<div
	use:toBody
	role="listbox"
	aria-label="Suggestions"
	data-suggest-menu
	class={cn(
		MENU_SURFACE,
		'pointer-events-auto fixed w-72 origin-top-left overflow-hidden transition-none'
	)}
	style:left="{pos.x}px"
	style:top="{pos.y}px"
	style:transform="scale({pos.scale}){pos.above ? ' translateY(-100%)' : ''}"
>
	{#if !items.length}
		<p class="flex items-center gap-2 px-2 py-1.5 text-ui text-muted-foreground">
			{#if loading}<LoaderCircle class="size-3.5 animate-spin" />Looking…{:else}No matches{/if}
		</p>
	{/if}
	{#each items as s, i (s.kind === 'user' ? s.login : s.kind === 'emoji' ? `:${s.shortcode}:` : `${s.repo}#${s.number}`)}
		<button
			type="button"
			role="option"
			aria-selected={i === active}
			class={cn(MENU_ITEM, 'w-full text-left', i === active && 'bg-accent text-accent-foreground')}
			onpointerdown={(e) => {
				e.preventDefault();
				scrolled = false;
			}}
			onpointercancel={() => (scrolled = true)}
			ontouchend={(e) => {
				e.preventDefault();
				if (!scrolled) onpick(s);
			}}
			onmousemove={() => onhover(i)}
			onclick={() => onpick(s)}
		>
			{#if s.kind === 'user'}
				{#if s.team}
					<Users class="text-muted-foreground" />
				{:else}
					<Face src={s.avatar} name={s.login} class="size-4.5" />
				{/if}
				<span class="shrink-0 font-medium">{s.login}</span>
				{#if s.name}<span class="truncate text-xs text-muted-foreground">{s.name}</span>{/if}
			{:else if s.kind === 'emoji'}
				<span class="w-5 shrink-0 text-center text-base leading-none">{s.emoji}</span>
				<span class="truncate">:{s.shortcode}:</span>
			{:else}
				{@const facts = factsOf(s)}
				{@const Icon = stateIcon(facts)}
				<Icon class={TONE_TEXT[stateTone(facts)]} />
				<span class="shrink-0 text-muted-foreground tabular-nums">{s.repo ?? ''}#{s.number}</span>
				<span class="truncate">{s.title}</span>
			{/if}
		</button>
	{/each}
</div>
