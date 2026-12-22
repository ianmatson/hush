<script lang="ts">
	import { optionScore } from '$lib/option-search';
	import { withValues, type FieldOption } from '$lib/shared/conditions';
	import * as Command from '$lib/components/ui/command';

	let {
		label,
		values,
		options,
		placeholder,
		onchange
	}: {
		label: string;
		values: string[];
		options: FieldOption[];
		placeholder?: string;
		onchange: (values: string[]) => void;
	} = $props();

	const MAX_SHOWN = 50;
	const NEW_VALUE = 'new-value';

	let typed = $state('');

	const wanted = $derived(typed.trim());
	const score = ({ value, label }: FieldOption) => optionScore(value, wanted, [label]);
	const isChosen = ({ value }: FieldOption) => values.includes(value);
	const chosen = $derived(
		values.map((value) => options.find((o) => o.value === value) ?? { value, label: value })
	);
	const shown = $derived(
		[...chosen, ...options.filter((o) => !isChosen(o))]
			.filter((o) => score(o) > 0)
			.sort((a, b) => Number(isChosen(b)) - Number(isChosen(a)) || score(b) - score(a))
			.slice(0, MAX_SHOWN)
	);
	const isNew = $derived(
		!!wanted && !shown.some((o) => o.value.toLowerCase() === wanted.toLowerCase())
	);

	function toggle(value: string) {
		onchange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);
		typed = '';
	}

	function addTyped() {
		onchange(withValues(values, typed));
		typed = '';
	}

	function removeLast(e: KeyboardEvent) {
		if (e.key === 'Backspace' && !typed && values.length) onchange(values.slice(0, -1));
	}
</script>

<Command.Root {label} shouldFilter={false} disableInitialScroll>
	<Command.Input
		bind:value={typed}
		aria-label={label}
		{placeholder}
		autocapitalize="off"
		onkeydown={removeLast}
	/>
	<Command.List class="max-h-64">
		{#if shown.length || isNew}
			<Command.Group value="values">
				{#each shown as option (option.value)}
					{@const detail = option.group ?? (option.label === option.value ? '' : option.value)}
					<Command.Item
						value={option.value}
						data-checked={isChosen(option)}
						onSelect={() => toggle(option.value)}
					>
						<span class="truncate">{option.label}</span>
						{#if detail}<span class="truncate text-xs text-muted-foreground">{detail}</span>{/if}
					</Command.Item>
				{/each}
				{#if isNew}
					<Command.Item value={NEW_VALUE} onSelect={addTyped}>
						<span class="truncate">Use “{wanted}”</span>
					</Command.Item>
				{/if}
			</Command.Group>
		{/if}
	</Command.List>
</Command.Root>
