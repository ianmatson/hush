<script lang="ts">
	import { MERGE_LABEL } from '$lib/shared/actions';
	import type { MergeMethod, PeekDTO } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Segmented } from '$lib/components/ui/segmented';
	import Notice from './notice.svelte';

	const SHORT_LABEL: Record<MergeMethod, string> = {
		SQUASH: 'Squash',
		MERGE: 'Merge commit',
		REBASE: 'Rebase'
	};

	let {
		p,
		method = $bindable(),
		deleteBranch = $bindable(false),
		canDeleteBranch,
		notice = null,
		confirmButton = $bindable(null),
		oncancel,
		onconfirm
	}: {
		p: PeekDTO;
		method: MergeMethod;
		deleteBranch?: boolean;
		canDeleteBranch: boolean;
		notice?: string | null;
		confirmButton?: HTMLElement | null;
		oncancel: () => void;
		onconfirm: () => void;
	} = $props();

	const id = $props.id();
	const methods = $derived(p.can.pr?.methods ?? []);
	const methodOptions = $derived(methods.map((m) => ({ value: m, label: SHORT_LABEL[m] })));
</script>

{#if methods.length > 1}
	<Segmented
		label="Merge method"
		options={methodOptions}
		value={method}
		grow
		onchange={(m) => (method = m)}
	/>
{/if}
{#if canDeleteBranch && p.pr}
	<label for="{id}-delete" class="flex cursor-pointer items-start gap-2 text-ui wrap-anywhere">
		<Checkbox id="{id}-delete" class="mt-0.5" bind:checked={deleteBranch} />
		<span>Delete <span class="font-mono text-xs">{p.pr.head}</span> after the merge</span>
	</label>
{/if}
{#if notice}<Notice>{notice}</Notice>{/if}
<div class="flex justify-end gap-2">
	<Button variant="outline" onclick={oncancel}>Cancel</Button>
	<Button bind:ref={confirmButton} onclick={onconfirm}>{MERGE_LABEL[method]}</Button>
</div>
