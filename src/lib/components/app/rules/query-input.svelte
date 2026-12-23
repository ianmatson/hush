<script lang="ts">
	import { tick } from 'svelte';
	import { searchError } from '$lib/shared/item-views';
	import { queryError, suggest, type QueryPlace, type Suggestion } from '$lib/shared/query';
	import { MENU_ITEM } from '$lib/components/ui/menu-styles';
	import * as Popover from '$lib/components/ui/popover';
	import { Textarea } from '$lib/components/ui/textarea';
	import { cn } from '$lib/utils';

	let {
		value = $bindable(),
		label,
		place = 'rule',
		onsubmit,
		class: className
	}: {
		value: string;
		label: string;
		place?: QueryPlace;
		onsubmit?: () => void;
		class?: string;
	} = $props();

	const MAX_SHOWN = 8;
	const EXAMPLE: Record<QueryPlace, string> = {
		rule: 'repo:acme/* label:bug -author:bots',
		section: 'repo:acme/* label:bug -author:bots',
		search: 'is:open review-requested:@me'
	};
	const STEP: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
	const NONE = -1;
	const id = $props.id();

	let input = $state<HTMLTextAreaElement | null>(null);
	let open = $state(false);
	let caret = $state(0);
	let active = $state(0);

	const found = $derived(suggest(value, caret, place));
	const shown = $derived(open ? found.items.slice(0, MAX_SHOWN) : []);
	const errorIn = $derived(
		place === 'search' ? searchError : (rule: string) => queryError(rule, place)
	);
	const error = $derived(value.trim() ? errorIn(value) : null);

	function oninput() {
		value = value.replaceAll('\n', ' ');
		show();
	}

	function show() {
		caret = input?.selectionStart ?? value.length;
		active = onsubmit ? NONE : 0;
		open = true;
	}

	async function pick({ insert }: Suggestion) {
		const end = found.from + insert.length;
		value = value.slice(0, found.from) + insert + value.slice(found.to);
		await tick();
		input?.setSelectionRange(end, end);
		show();
	}

	function submit() {
		open = false;
		if (!onsubmit || error) return;
		input?.blur();
		onsubmit();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.isComposing) return;
		const step = STEP[e.key];
		if (step) {
			e.preventDefault();
			const from = Math.max(active, step < 0 ? 0 : NONE);
			if (shown.length) active = (from + step + shown.length) % shown.length;
			else show();
		} else if (shown.length && e.key === 'Tab' && !e.shiftKey) {
			e.preventDefault();
			void pick(shown[Math.max(active, 0)]);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (shown[active]) void pick(shown[active]);
			else submit();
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
		aria-activedescendant={shown[active] && `${id}-${active}`}
		aria-invalid={!!error}
		rows={1}
		class={cn('min-h-8 py-1.5 font-mono wrap-anywhere md:text-xs', className)}
		placeholder={EXAMPLE[place]}
		spellcheck={false}
		autocapitalize="off"
		autocomplete="off"
		enterkeyhint={onsubmit && 'search'}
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
