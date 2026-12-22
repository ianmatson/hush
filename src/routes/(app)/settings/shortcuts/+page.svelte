<script lang="ts">
	import KeySettings from '$lib/components/app/settings/key-settings.svelte';
	import MenuSettings from '$lib/components/app/settings/menu-settings.svelte';
	import SwipeSettings from '$lib/components/app/settings/swipe-settings.svelte';
	import { touchScreen } from '$lib/viewport';
</script>

<MenuSettings />
<SwipeSettings />
{#if !touchScreen.current}<KeySettings />{/if}
