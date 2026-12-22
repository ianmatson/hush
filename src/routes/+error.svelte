<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '$lib/components/ui/button';
	import CenteredPage from '$lib/components/app/centered-page.svelte';

	const NOT_FOUND = 404;
	const missing = $derived(page.status === NOT_FOUND);
</script>

<svelte:head><title>{missing ? 'Page not found' : 'Error'} · Hush</title></svelte:head>

<CenteredPage
	title={missing ? 'Nothing is here' : 'Hush could not show this page'}
	text={missing ? 'There is no page at this address.' : (page.error?.message ?? '')}
>
	<Button variant="outline" class="mt-6" href="/v" data-sveltekit-reload>Go to your views</Button>
</CenteredPage>
