<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SITE_URL } from '$lib/site';

	let { page, children }: { page: string; children: Snippet } = $props();
</script>

<a class="text-link" href="{SITE_URL}/docs/{page}" target="_blank" rel="noreferrer"
	>{@render children()}</a
>
