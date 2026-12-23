<script lang="ts">
	import { goto } from '$app/navigation';
	import { randomId } from '$lib/draft-edits';
	import { cachedSettings } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { MAX_NAME_CHARS } from '$lib/shared/text';
	import type { ItemView } from '$lib/shared/types';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import * as Popover from '$lib/components/ui/popover';

	let {
		search,
		suggestedName = '',
		class: className
	}: { search: ItemView; suggestedName?: string; class?: string } = $props();

	let name = $derived(suggestedName.slice(0, MAX_NAME_CHARS));
	let saving = $state(false);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		const view = { ...search, id: randomId('view'), name: name.trim() };
		const views = [...(cachedSettings()?.views ?? []), view];
		saving = true;
		const saved = await saveSettings({ views }, 'View saved');
		saving = false;
		if (saved) await goto(`/v/${view.id}`);
	}
</script>

<Popover.Root>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="outline"
				size="sm"
				aria-label="Save as view"
				class={cn('gap-0', className)}>Save<span class="max-sm:hidden">&nbsp;as view</span></Button
			>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content align="end" class="w-80 max-w-[calc(100vw-1rem)]">
		<form class="grid gap-2.5" onsubmit={save}>
			<p class="text-ui text-pretty text-muted-foreground">
				A view stays in the top bar, and Hush keeps it up to date.
			</p>
			<div class="flex gap-2">
				<Input
					bind:value={name}
					aria-label="Name of the view"
					placeholder="Name"
					maxlength={MAX_NAME_CHARS}
					autocomplete="off"
				/>
				<Button type="submit" disabled={!name.trim() || saving}>Save</Button>
			</div>
		</form>
	</Popover.Content>
</Popover.Root>
