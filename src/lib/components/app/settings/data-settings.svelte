<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { leaveTo, meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import {
		SETTINGS_PAGES,
		settingsFile,
		settingsFromFile,
		settingsOverrides
	} from '$lib/shared/settings-schema';
	import { undoable } from '$lib/undo.svelte';
	import { Button } from '$lib/components/ui/button';
	import ConfirmButton from '$lib/components/app/confirm-button.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const me = createQuery(meQuery);
	let fileInput = $state<HTMLInputElement | null>(null);

	function exportSettings() {
		if (!me.data) return;
		const file = new Blob([JSON.stringify(settingsFile(me.data.settings), null, '\t')], {
			type: 'application/json'
		});
		const link = document.createElement('a');
		link.href = URL.createObjectURL(file);
		link.download = `hush-settings-${new Date().toISOString().slice(0, 10)}.json`;
		link.click();
		URL.revokeObjectURL(link.href);
	}

	async function importSettings(input: HTMLInputElement) {
		const file = input.files?.[0];
		if (!file || !me.data) return;
		const imported = settingsFromFile(await file.text());
		input.value = '';
		if (typeof imported === 'string') return toast.error(imported);
		const before = settingsOverrides(me.data.settings);
		const replaceAll = (settings: typeof before) => saveSettings(settings, undefined, true);
		if (await replaceAll(imported))
			toast.success(
				`Your settings are now the ones in ${file.name}`,
				undoable(() => replaceAll(before))
			);
	}

	async function deleteAccount() {
		if (await attempt(api.deleteAccount)) leaveTo('/login');
	}
</script>

<SettingsSection id="data" title="Your data">
	<SettingRow
		label="Settings file"
		description="Keep a copy, or bring your setup to another account."
	>
		<Button variant="ghost" size="sm" onclick={exportSettings}>Export</Button>
		<Button variant="outline" size="sm" onclick={() => fileInput?.click()}>Import…</Button>
		<input
			bind:this={fileInput}
			type="file"
			accept="application/json,.json"
			class="hidden"
			onchange={(e) => importSettings(e.currentTarget)}
		/>
	</SettingRow>
	<SettingRow label={SETTINGS_PAGES.json.label} description={SETTINGS_PAGES.json.description}>
		<Button variant="outline" size="sm" href={SETTINGS_PAGES.json.href}>Edit</Button>
	</SettingRow>
	<SettingRow
		label="Delete your account"
		description="Hush forgets everything about you. Nothing changes on GitHub."
	>
		<ConfirmButton label="Delete" question="Delete everything?" onconfirm={deleteAccount} />
	</SettingRow>
</SettingsSection>
