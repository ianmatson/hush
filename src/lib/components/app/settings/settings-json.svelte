<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { meQuery } from '$lib/queries';
	import { applySettings } from '$lib/save-settings';
	import { createSettingsDraft } from '$lib/settings-draft.svelte';
	import {
		defaultOf,
		SETTINGS_DOCS,
		SETTINGS_PAGES,
		settingsOverrides,
		type SettingsPatch
	} from '$lib/shared/settings-schema';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import SettingsSection from './settings-section.svelte';
	import UnsavedChanges from './unsaved-changes.svelte';

	const LONG_DEFAULT_CHARS = 40;

	const me = createQuery(meQuery);

	let refused = $state<{ text: string; reason: string } | null>(null);
	const editor = createSettingsDraft<string>({
		saved: () => {
			const settings = me.data?.settings;
			return settings && JSON.stringify(settingsOverrides(settings), null, 2);
		},
		save: saveText
	});
	const error = $derived(refused?.text === editor.draft ? refused?.reason : null);

	function settingsIn(text: string): SettingsPatch {
		const settings: unknown = JSON.parse(text || '{}');
		if (typeof settings !== 'object' || settings === null || Array.isArray(settings))
			throw new Error('settings.json must be an object: { "key": value }.');
		return settings as SettingsPatch;
	}

	async function saveText(text: string): Promise<boolean> {
		try {
			await applySettings(settingsIn(text), true);
			toast.success('settings.json saved');
			return true;
		} catch (err) {
			refused = { text, reason: (err as Error).message };
			return false;
		}
	}

	function defaultText(key: string): string {
		const value = defaultOf(key);
		const text = JSON.stringify(value);
		return Array.isArray(value) && value.length && text.length > LONG_DEFAULT_CHARS
			? `[${value.length} items]`
			: text;
	}
</script>

<SettingsSection id="yours" title="What you changed">
	{#snippet description()}
		Remove a key to go back to its default. <DocsLink page="settings"
			>What each setting does</DocsLink
		>
	{/snippet}
	<textarea
		class="block field-sizing-content min-h-48 w-full resize-none overflow-x-auto bg-transparent px-4 py-3.5 font-mono text-xs leading-relaxed outline-none pointer-coarse:text-base"
		wrap="off"
		spellcheck={false}
		autocapitalize="off"
		aria-label="settings.json"
		value={editor.draft ?? ''}
		oninput={(e) => (editor.draft = e.currentTarget.value)}></textarea>
</SettingsSection>

<SettingsSection id="every" title="Every setting">
	{#each SETTINGS_DOCS as { key, page, description } (key)}
		<div class="grid gap-1 px-4 py-3 text-xs">
			<h3 class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
				<code class="text-ui font-medium wrap-anywhere">{key}</code>
				<a class="text-muted-foreground hover:text-foreground" href={SETTINGS_PAGES[page].href}
					>{SETTINGS_PAGES[page].label}</a
				>
			</h3>
			<p class="text-pretty text-muted-foreground">{description}</p>
			<p class="text-muted-foreground">Default: <code>{defaultText(key)}</code></p>
		</div>
	{/each}
</SettingsSection>

<UnsavedChanges draft={editor} {error} />
