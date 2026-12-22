<script lang="ts">
	import type { Uploads } from '$lib/attachments.svelte';
	import { ATTACHMENT_ACCEPT } from '$lib/shared/attachments';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import IconButton from './icon-button.svelte';

	let { uploads, box }: { uploads: Uploads; box: HTMLTextAreaElement | null } = $props();

	let picker = $state<HTMLInputElement | null>(null);

	function attachPicked() {
		if (box && picker?.files) uploads.add(box, [...picker.files]);
		if (picker) picker.value = '';
		box?.focus();
	}
</script>

{#if uploads.allowed}
	<input
		bind:this={picker}
		type="file"
		multiple
		accept={ATTACHMENT_ACCEPT}
		class="hidden"
		tabindex="-1"
		onchange={attachPicked}
	/>
	<IconButton
		icon={uploads.pending ? LoaderCircle : Paperclip}
		label="Attach images or videos"
		tip="Attach images or videos (or paste or drop them)"
		class={uploads.pending ? '[&_svg]:animate-spin' : ''}
		onclick={() => picker?.click()}
	/>
{/if}
