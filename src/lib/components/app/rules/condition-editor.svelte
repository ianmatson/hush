<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { RadioGroup } from 'bits-ui';
	import {
		NUMBER_COMPARISONS,
		numberDraftOf,
		numberValue,
		type Condition,
		type ConditionField,
		type FieldOption,
		type NumberDraft
	} from '$lib/shared/conditions';
	import { Input } from '$lib/components/ui/input';
	import { MENU_ITEM } from '$lib/components/ui/menu-styles';
	import { Segmented } from '$lib/components/ui/segmented';
	import * as Select from '$lib/components/ui/select';
	import Check from '@lucide/svelte/icons/check';
	import ValuePicker from './value-picker.svelte';

	let {
		condition,
		field,
		suggestions,
		onchange,
		ondone
	}: {
		condition: Condition;
		field: ConditionField;
		suggestions: FieldOption[];
		onchange: (condition: Condition) => void;
		ondone: () => void;
	} = $props();

	const IS_OR_NOT = [
		{ value: 'is', label: 'Is' },
		{ value: 'not', label: 'Is not' }
	] as const;

	const value = $derived(condition.values[0] ?? '');
	const setValues = (values: string[]) => onchange({ ...condition, values });
	const setValue = (next: string) => setValues(next ? [next] : []);

	let draft = $state(untrack(() => numberDraftOf(value)));

	function setNumber(change: Partial<NumberDraft>) {
		draft = { ...draft, ...change };
		setValue(numberValue(draft));
	}

	let root = $state<HTMLElement | null>(null);
	onMount(() => {
		const first = root?.querySelector<HTMLElement>('input, [role=radio][tabindex="0"]');
		first?.focus({ preventScroll: true });
	});

	function doneOnEnter(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.isComposing) return;
		e.preventDefault();
		ondone();
	}
</script>

{#snippet number(end: 'from' | 'to', label: string)}
	<Input
		type="number"
		min={0}
		class="h-control w-16"
		aria-label={label}
		value={draft[end]}
		oninput={(e) => setNumber({ [end]: e.currentTarget.value })}
		onkeydown={doneOnEnter}
	/>
{/snippet}

<div class="flex items-center justify-between gap-3 py-1.5 pr-1.5 pl-3">
	<span class="truncate text-ui font-medium">{field.label}</span>
	<Segmented
		size="sm"
		label="Is or is not"
		options={IS_OR_NOT}
		value={condition.negate ? 'not' : 'is'}
		onchange={(choice) => onchange({ ...condition, negate: choice === 'not' })}
	/>
</div>
<div bind:this={root}>
	{#if field.input === 'list'}
		<ValuePicker
			label={field.label}
			values={condition.values}
			options={suggestions}
			placeholder={field.placeholder}
			onchange={setValues}
		/>
	{:else if field.input === 'number'}
		<div class="flex flex-wrap items-center gap-2 px-3 pb-3 text-ui text-muted-foreground">
			<Select.Root
				type="single"
				value={draft.op}
				onValueChange={(op) => setNumber({ op: op as NumberDraft['op'] })}
			>
				<Select.Trigger size="sm" class="w-26" aria-label="Comparison"
					>{NUMBER_COMPARISONS.find((o) => o.value === draft.op)?.label}</Select.Trigger
				>
				<Select.Content>
					{#each NUMBER_COMPARISONS as option (option.value)}
						<Select.Item value={option.value} label={option.label} />
					{/each}
				</Select.Content>
			</Select.Root>
			{@render number('from', field.label)}
			{#if draft.op === '..'}and {@render number('to', `${field.label}, up to`)}{/if}
			{field.unit}
		</div>
	{:else}
		{#if field.input === 'text'}
			<div class="grid gap-2 px-3 pb-3">
				<Input
					aria-label={field.label}
					placeholder={field.placeholder}
					{value}
					oninput={(e) => setValue(e.currentTarget.value)}
					onkeydown={doneOnEnter}
				/>
				{#if field.help}<p class="text-xs text-pretty text-muted-foreground">{field.help}</p>{/if}
			</div>
		{/if}
		{#if field.options}
			<RadioGroup.Root aria-label={field.label} {value} onValueChange={setValue} class="p-1 pt-0">
				{#each field.options as option (option.value)}
					<RadioGroup.Item
						value={option.value}
						class="{MENU_ITEM} w-full hover:bg-accent focus-visible:bg-accent"
						onclick={ondone}
					>
						<span class="truncate">{option.label}</span>
						{#if condition.values.includes(option.value)}<Check class="ml-auto" />{/if}
					</RadioGroup.Item>
				{/each}
			</RadioGroup.Root>
		{/if}
	{/if}
</div>
