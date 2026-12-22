<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '$lib/components/ui/button';
	import CenteredPage from '$lib/components/app/centered-page.svelte';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import Notice from '$lib/components/app/notice.svelte';
	import { GITHUB_MARK } from '$lib/components/site/github-mark';

	// The callback sends you back here with ?error= when GitHub or the org check says no.
	const error = $derived(page.url.searchParams.get('error'));
</script>

<CenteredPage
	title="Sign in to Hush"
	text="Your pull requests and issues, in views that you define."
>
	<div class="mt-8 grid w-full max-w-xs gap-4">
		{#if error}<Notice tone="bad" class="text-left">{error}</Notice>{/if}
		<!-- A full page load: the Worker sends you on to GitHub. -->
		<Button href="/api/auth/github" data-sveltekit-reload class="h-11 gap-2.5">
			<svg viewBox="0 0 16 16" class="size-4.5" aria-hidden="true" fill="currentColor"
				><path d={GITHUB_MARK} /></svg
			>
			Sign in with GitHub
		</Button>
		<p class="text-xs text-pretty text-muted-foreground">
			Hush reads your notifications, repositories, and teams. It changes something on GitHub only
			when you do. <DocsLink page="github-access">What it can do</DocsLink>
		</p>
	</div>
</CenteredPage>
