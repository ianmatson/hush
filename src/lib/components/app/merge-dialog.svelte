<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import type { MergeMethod, PeekDTO } from '$lib/shared/types';
	import MergeForm from './merge-form.svelte';

	let {
		open = $bindable(false),
		method = $bindable(),
		deleteBranch = $bindable(false),
		canDeleteBranch,
		p,
		notice,
		onconfirm
	}: {
		open?: boolean;
		method: MergeMethod;
		deleteBranch?: boolean;
		canDeleteBranch: boolean;
		p: PeekDTO;
		notice: string | null;
		onconfirm: () => void;
	} = $props();

	const into = $derived(p.can.pr?.stack.baseOnGitHub ?? p.pr?.base);
	let confirmButton = $state<HTMLElement | null>(null);

	function confirm() {
		onconfirm();
		open = false;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="grid-cols-1 sm:max-w-md"
		onOpenAutoFocus={(e) => {
			e.preventDefault();
			confirmButton?.focus();
		}}
	>
		<Dialog.Header>
			<Dialog.Title>Merge {into ? `into ${into}` : 'this pull request'}?</Dialog.Title>
			<Dialog.Description>
				{p.title} <span class="whitespace-nowrap tabular-nums">#{p.number}</span>
			</Dialog.Description>
		</Dialog.Header>
		<MergeForm
			{p}
			bind:method
			bind:deleteBranch
			{canDeleteBranch}
			{notice}
			bind:confirmButton
			oncancel={() => (open = false)}
			onconfirm={confirm}
		/>
	</Dialog.Content>
</Dialog.Root>
