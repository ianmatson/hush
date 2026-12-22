<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, text, children }: { title: string; text: string; children?: Snippet } = $props();
</script>

<main
	class="mx-auto flex min-h-[88dvh] max-w-md arrive-in-turn flex-col items-center justify-center px-6 py-16 text-center"
>
	<img src="/icon.svg" alt="" class="size-14 rounded-[0.78rem] shadow-float" />
	<h1 class="mt-6 text-2xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h1>
	<p class="mt-2 text-pretty text-muted-foreground">{text}</p>
	{@render children?.()}
</main>
