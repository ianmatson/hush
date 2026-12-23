<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import { cn } from '$lib/utils';
	import IconButton from './icon-button.svelte';

	let { text, label, class: className }: { text: string; label: string; class?: string } = $props();

	const COPIED_MS = 1600;
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		await navigator.clipboard.writeText(text);
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), COPIED_MS);
	}
</script>

<IconButton
	icon={copied ? Check : Copy}
	{label}
	tip={copied ? 'Copied' : label}
	size="icon-xs"
	class={cn(copied && 'text-signal-merge [&_svg]:draw-check', className)}
	onclick={copy}
/>
