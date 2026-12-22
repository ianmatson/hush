<script lang="ts">
	import { tick } from 'svelte';
	import {
		conditionInWords,
		isComplete,
		type Condition,
		type ConditionField,
		type FieldOption
	} from '$lib/shared/conditions';
	import { upperFirst } from '$lib/shared/text';
	import * as Popover from '$lib/components/ui/popover';
	import { cn } from '$lib/utils';
	import X from '@lucide/svelte/icons/x';
	import ConditionEditor from './condition-editor.svelte';

	let {
		condition,
		field,
		suggestions,
		open = $bindable(),
		onchange,
		onremove
	}: {
		condition: Condition;
		field: ConditionField;
		suggestions: FieldOption[];
		open: boolean;
		onchange: (condition: Condition) => void;
		onremove: () => void;
	} = $props();

	let trigger = $state<HTMLButtonElement | null>(null);

	const words = $derived(
		isComplete(condition) ? upperFirst(conditionInWords(condition)) : `${field.label}…`
	);

	async function close() {
		open = false;
		await tick();
		if (!isComplete(condition)) onremove();
	}
</script>

<Popover.Root bind:open={() => open, (next) => (next ? (open = true) : close())}>
	<span
		class="inline-flex h-7 max-w-full min-w-0 items-center rounded-full bg-foreground/8 pointer-coarse:h-9"
	>
		<Popover.Trigger
			bind:ref={trigger}
			class="h-full min-w-0 pressable truncate rounded-full pr-0.5 pl-3 text-ui outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
			>{words}</Popover.Trigger
		>
		<button
			type="button"
			aria-label="Remove “{words}”"
			class="flex h-full w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
			onclick={onremove}><X class="size-3.5" /></button
		>
	</span>
	<Popover.Content
		align="start"
		onOpenAutoFocus={(e) => e.preventDefault()}
		onCloseAutoFocus={(e) => {
			e.preventDefault();
			trigger?.focus();
		}}
		class={cn(
			'max-w-[calc(100vw-1rem)] gap-0 p-0',
			field.input === 'number' ? 'w-fit min-w-64' : 'w-80'
		)}
	>
		<ConditionEditor {condition} {field} {suggestions} {onchange} ondone={close} />
	</Popover.Content>
</Popover.Root>
