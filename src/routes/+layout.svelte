<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import { ModeWatcher, mode, theme } from 'mode-watcher';

	// Shared by the public pages and the app; the app's providers are in (app)/+layout.svelte.
	let { children } = $props();

	let pageColor = $state<string>();
	$effect(() => {
		void [mode.current, theme.current];
		pageColor = getComputedStyle(document.body).backgroundColor;
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	{#if pageColor}<meta name="theme-color" content={pageColor} />{/if}
	<title>Hush</title>
</svelte:head>

<ModeWatcher synchronousModeChanges />
{@render children()}
