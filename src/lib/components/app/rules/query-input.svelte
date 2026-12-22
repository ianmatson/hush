<script lang="ts">
	import { tick } from 'svelte';
	import { queryError, suggest, type QueryPlace, type Suggestion } from '$lib/shared/query';
	import { MENU_ITEM } from '$lib/components/ui/menu-styles';
	import * as Popover from '$lib/components/ui/popover';
	import { Textarea } from '$lib/components/ui/textarea';
	import { cn } from '$lib/utils';

	let {
		value = $bindable(),
		label,
		place = 'rule',
		class: className
	}: { value: string; label: string; place?: QueryPlace; class?: string } = $props();

	const MAX_SHOWN = 8;
	const EXAMPLE: Record<QueryPlace, string> = {
		rule: 'repo:acme/* label:bug -author:bots',
		section: 'repo:acme/* label:bug -author:bots',
		search: 'is:open review-requested:@me'
	};
	const STEP: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
	const id = $props.id();

	let input = $state<HTMLTextAreaElement | null>(null);
	let open = $state(false);
	let caret = $state(0);
	let active = $state(0);

	const found = $derived(suggest(value, caret, place));
	const shown = $derived(open ? found.items.slice(0, MAX_SHOWN) : []);
	const error = $derived(value.trim() ? queryError(value, place) : null);

	function oninput() {
		value = value.replaceAll('\n', ' ');
		show();
	}

	function show() {
		caret = input?.selectionStart ?? value.length;
		active = 0;
		open = true;
	}

	async function pick({ insert }: Suggestion) {
		const end = found.from + insert.length;
		value = value.slice(0, found.from) + insert + value.slice(found.to);
		await tick();
		input?.setSelectionRange(end, end);
		show();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.isComposing) return;
		const step = STEP[e.key];
		if (step) {
			e.preventDefault();
			if (shown.length) active = (active + step + shown.length) % shown.length;
			else show();
		} else if (e.key === 'Enter' || (shown.length && e.key === 'Tab' && !e.shiftKey)) {
			e.preventDefault();
			if (shown.length) void pick(shown[active]);
		} else if (shown.length && e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			open = false;
		}
	}
</script>

<div class="grid min-w-0 flex-1 gap-1">
	<Textarea
		bind:ref={input}
		bind:value
		aria-label={label}
		role="combobox"
		aria-autocomplete="list"
		aria-expanded={shown.length > 0}
		aria-controls="{id}-list"
		aria-activedescendant={shown.length ? `${id}-${active}` : undefined}
		aria-invalid={!!error}
		rows={1}
		class={cn('min-h-8 py-1.5 font-mono wrap-anywhere md:text-xs', className)}
		placeholder={EXAMPLE[place]}
		spellcheck={false}
		autocapitalize="off"
		autocomplete="off"
		{oninput}
		onblur={() => (open = false)}
		{onkeydown}
	/>
	{#if error}<p class="text-xs text-pretty text-destructive">{error}</p>{/if}
</div>

<Popover.Root open={shown.length > 0} onOpenChange={(next) => (open = next)}>
	<Popover.Content
		customAnchor={input}
		align="start"
		trapFocus={false}
		onOpenAutoFocus={(e) => e.preventDefault()}
		onCloseAutoFocus={(e) => e.preventDefault()}
		interactOutsideBehavior="ignore"
		escapeKeydownBehavior="ignore"
		class="w-[min(28rem,calc(100vw-1rem))] gap-0 p-1 transition-none"
	>
		<ul id="{id}-list" role="listbox" aria-label="Suggestions">
			{#each shown as suggestion, k (suggestion.label)}
				<li id="{id}-{k}" role="option" aria-selected={k === active}>
					<button
						type="button"
						tabindex="-1"
						class={cn(MENU_ITEM, 'w-full text-left', k === active && 'bg-accent')}
						onmousedown={(e) => e.preventDefault()}
						onmouseenter={() => (active = k)}
						onclick={() => pick(suggestion)}
					>
						<span class="shrink-0 font-mono text-xs">{suggestion.label}</span>
						<span class="truncate text-xs text-muted-foreground">{suggestion.help}</span>
					</button>
				</li>
			{/each}
		</ul>
	</Popover.Content>
</Popover.Root>
