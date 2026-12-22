<script lang="ts">
	import AppSettings from '$lib/components/app/settings/app-settings.svelte';
	import BrowserSettings from '$lib/components/app/settings/browser-settings.svelte';
	import DataSettings from '$lib/components/app/settings/data-settings.svelte';
	import GithubSettings from '$lib/components/app/settings/github-settings.svelte';
	import SlackSettings from '$lib/components/app/settings/slack-settings.svelte';
	import WebhookSettings from '$lib/components/app/settings/webhook-settings.svelte';
</script>

<GithubSettings />
<WebhookSettings />
<SlackSettings />
<BrowserSettings />
<AppSettings />
<DataSettings />
