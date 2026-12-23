<script lang="ts">
	import { onMount } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import {
		CLEAR_NOTIFICATIONS_OPTIONS,
		DIGEST_MINUTES,
		LIMIT_COUNT,
		LIMIT_MINUTES,
		PUSH_REPEAT_OPTIONS
	} from '$lib/shared/push-policy';
	import { fromClock, inQuietHours, toClock } from '$lib/shared/quiet';
	import type { QuietHours, Settings } from '$lib/shared/types';
	import { Input } from '$lib/components/ui/input';
	import Chip from './chip.svelte';
	import NumberSetting from './number-setting.svelte';
	import SelectRow from './select-row.svelte';
	import SettingsSection from './settings-section.svelte';
	import SwitchRow from './switch-row.svelte';

	type Pace = 'each' | 'limit' | 'digest';

	const PACES: { id: Pace; label: string; description: string }[] = [
		{ id: 'each', label: 'One by one', description: 'Each alert comes at once.' },
		{ id: 'limit', label: 'Up to a limit', description: 'Then the rest wait, and come as one.' },
		{ id: 'digest', label: 'Together', description: 'Alerts wait, and come as one.' }
	];
	const PACE_SETTINGS: Record<Pace, Pick<Settings, 'pushDigestMinutes' | 'pushLimit'>> = {
		each: { pushDigestMinutes: null, pushLimit: null },
		limit: { pushDigestMinutes: null, pushLimit: { count: 6, minutes: 30 } },
		digest: { pushDigestMinutes: 30, pushLimit: null }
	};
	const NIGHT = { from: 22 * 60, to: 7 * 60, weekends: false };
	const CLOCK_CHECK_MS = 60_000;
	const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

	const me = createQuery(meQuery);
	const settings = $derived(me.data?.settings);
	const quiet = $derived(settings?.quietHours ?? null);
	const digest = $derived(settings?.pushDigestMinutes ?? null);
	const limit = $derived(settings?.pushLimit ?? null);
	const pace = $derived<Pace>(digest ? 'digest' : limit ? 'limit' : 'each');

	let now = $state(Date.now());
	onMount(() => {
		const clock = setInterval(() => (now = Date.now()), CLOCK_CHECK_MS);
		return () => clearInterval(clock);
	});

	const setQuiet = (change: Partial<QuietHours>) =>
		saveSettings({ quietHours: { ...(quiet ?? { ...NIGHT, timeZone }), ...change } });

	function setClock(end: 'from' | 'to', value: string) {
		const minute = fromClock(value);
		if (minute !== null) void setQuiet({ [end]: minute });
	}
</script>

{#snippet clock(end: 'from' | 'to', minute: number)}
	<label class="flex items-center gap-2 text-ui"
		>{end === 'from' ? 'From' : 'to'}
		<Input
			type="time"
			class="h-control w-auto px-2 tabular-nums"
			value={toClock(minute)}
			onchange={(e) => setClock(end, e.currentTarget.value)}
		/></label
	>
{/snippet}

{#if settings}
	<SettingsSection id="when" title="When they come">
		<SwitchRow
			label="Quiet hours"
			description={inQuietHours(quiet, now)
				? 'Quiet now. The bell keeps what waits.'
				: 'Alerts wait, and come as one when these hours end.'}
			checked={!!quiet}
			onsave={(on) => (on ? setQuiet({}) : saveSettings({ quietHours: null }))}
		>
			{#if quiet}
				<div class="flex flex-wrap items-center gap-2">
					{@render clock('from', quiet.from)}
					{@render clock('to', quiet.to)}
					<Chip on={quiet.weekends} onclick={() => setQuiet({ weekends: !quiet.weekends })}
						>All weekend</Chip
					>
				</div>
				{#if quiet.timeZone !== timeZone}
					<p class="mt-2 text-xs text-muted-foreground">
						These are times in {quiet.timeZone}.
						<button type="button" class="text-link" onclick={() => setQuiet({ timeZone })}
							>Use {timeZone}</button
						>
					</p>
				{/if}
			{/if}
		</SwitchRow>
		<SelectRow
			label="Pace"
			value={pace}
			options={PACES}
			open={pace !== 'each'}
			onchange={(next) => saveSettings(PACE_SETTINGS[next])}
		>
			<div class="flex flex-wrap items-center gap-2">
				{#if digest}
					<NumberSetting
						before="Every"
						after="minutes"
						value={digest}
						range={DIGEST_MINUTES}
						onsave={(pushDigestMinutes) => saveSettings({ pushDigestMinutes })}
					/>
				{:else if limit}
					<NumberSetting
						before="At most"
						after="alerts"
						value={limit.count}
						range={LIMIT_COUNT}
						onsave={(count) => saveSettings({ pushLimit: { ...limit, count } })}
					/>
					<NumberSetting
						before="in"
						after="minutes"
						value={limit.minutes}
						range={LIMIT_MINUTES}
						onsave={(minutes) => saveSettings({ pushLimit: { ...limit, minutes } })}
					/>
				{/if}
				{#if settings.smartDecisions}
					<Chip
						on={settings.pushUrgentNow}
						hint="For an item whose text says that it blocks something, or is about an incident."
						onclick={() => saveSettings({ pushUrgentNow: !settings.pushUrgentNow })}
						>Blockers at once</Chip
					>
				{/if}
			</div>
		</SelectRow>
		<SelectRow
			label="The same item"
			value={settings.pushRepeat}
			options={PUSH_REPEAT_OPTIONS}
			onchange={(pushRepeat) => saveSettings({ pushRepeat })}
		/>
		<SwitchRow
			label="Also while you use Hush"
			description="Off: what happens then shows only in Hush."
			checked={settings.pushWhileOpen}
			onsave={(pushWhileOpen) => saveSettings({ pushWhileOpen })}
		/>
		<SelectRow
			label="Clear old alerts"
			value={settings.clearNotifications}
			options={CLEAR_NOTIFICATIONS_OPTIONS}
			onchange={(clearNotifications) => saveSettings({ clearNotifications })}
		/>
	</SettingsSection>
{/if}
