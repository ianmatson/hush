<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { renewSignatures, sanitize } from '$lib/html';
	import { withoutSignatures } from '$lib/shared/attachments';

	let { html, tasks }: { html: string; tasks?: Attachment<HTMLElement> } = $props();

	let shown = '';
	const steady = $derived.by(() => {
		if (withoutSignatures(html) !== withoutSignatures(shown)) shown = html;
		return shown;
	});
	const clean = $derived(sanitize(steady, { editableTasks: !!tasks }));

	let text = $state<HTMLElement>();
	$effect(() => {
		if (text && html !== steady) renewSignatures(text, html);
	});
</script>

<div class="gh-html" bind:this={text} {@attach tasks}>
	{@html clean}
</div>
