<script lang="ts">
	import { commandFor } from '$lib/keys.svelte';
	import type { SettingsDraftControls } from '$lib/settings-draft.svelte';
	import { Button } from '$lib/components/ui/button';
	import Dock from '$lib/components/app/dock.svelte';
	import Keys from '$lib/components/app/keys.svelte';

	let { draft, error = null }: { draft: SettingsDraftControls; error?: string | null } = $props();

	const ready = $derived(draft.dirty && !draft.saving && !error);

	function saveWithKey(e: KeyboardEvent) {
		if (commandFor(e, ['editor']) !== 'editor.save') return;
		e.preventDefault();
		if (ready) void draft.save();
	}
</script>

<svelte:window onkeydown={saveWithKey} />

{#if draft.dirty}
	<Dock label="Unsaved changes" transient>
		<p class={['mr-2 min-w-0 px-2.5 text-ui', error && 'text-destructive']} role="status">
			{error ?? 'Unsaved changes'}
		</p>
		<Button variant="ghost" size="sm" onclick={draft.discard} disabled={draft.saving}
			>Discard</Button
		>
		<Button size="sm" onclick={draft.save} disabled={!ready}>
			Save<Keys command="editor.save" class="opacity-60 pointer-coarse:hidden" />
		</Button>
	</Dock>
{/if}
