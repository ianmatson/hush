<script lang="ts">
	import { RadioGroup } from 'bits-ui';
	import { mode, userPrefersMode } from 'mode-watcher';
	import { ALL_THEMES, setMode, setTheme, theme, type Mode } from '$lib/theme.svelte';
	import { Segmented } from '$lib/components/ui/segmented';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const MODES: { value: Mode; label: string; icon: typeof Sun }[] = [
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'system', label: 'System', icon: Monitor }
	];

	const shade = $derived(mode.current ?? 'light');
</script>

<SettingsSection id="theme" title="Theme" description="For this browser only.">
	<SettingRow label="Mode">
		<Segmented label="Mode" options={MODES} value={userPrefersMode.current} onchange={setMode} />
	</SettingRow>
	<RadioGroup.Root
		aria-label="Color theme"
		value={theme.current}
		onValueChange={setTheme}
		class="grid grid-cols-4 gap-x-3 gap-y-4 p-4 sm:grid-cols-8"
	>
		{#each ALL_THEMES as { id, label, ...swatches } (id)}
			{@const { bg, fg, primary } = swatches[shade]}
			<RadioGroup.Item
				value={id}
				class="group grid min-w-0 pressable gap-1.5 text-center text-2xs text-muted-foreground outline-none hover:text-foreground data-[state=checked]:text-foreground"
			>
				<span
					class="flex h-11 items-end justify-between rounded-lg p-2 inset-ring inset-ring-foreground/10 ring-offset-2 ring-offset-panel group-focus-visible:ring-3 group-focus-visible:ring-ring/50 group-data-[state=checked]:ring-2 group-data-[state=checked]:ring-foreground"
					style:background={bg}
				>
					<span class="text-sm leading-none font-semibold" style:color={fg}>Aa</span>
					<span class="size-3 rounded-full" style:background={primary}></span>
				</span>
				<span class="-mx-1.5 truncate">{label}</span>
			</RadioGroup.Item>
		{/each}
	</RadioGroup.Root>
	{#snippet note()}
		Themes by <a class="text-link" href="https://tweakcn.com" target="_blank" rel="noreferrer"
			>tweakcn</a
		>.
	{/snippet}
</SettingsSection>
