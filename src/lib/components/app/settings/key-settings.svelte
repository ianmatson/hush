<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { isMac } from '$lib/keys.svelte';
	import { fold } from '$lib/motion';
	import { meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import {
		COMMAND,
		COMMANDS,
		MAX_KEYS_PER_COMMAND,
		SCOPE_LABEL,
		bindings,
		conflicts,
		keyText,
		type KeyCommand,
		type KeyScope
	} from '$lib/shared/keymap';
	import { counted } from '$lib/shared/text';
	import { Button } from '$lib/components/ui/button';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import Keys from '$lib/components/app/keys.svelte';
	import Notice from '$lib/components/app/notice.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Search from '@lucide/svelte/icons/search';
	import KeyCapture from './key-capture.svelte';
	import ResetButton from './reset-button.svelte';
	import SettingsSection from './settings-section.svelte';

	const NEW_KEY = 'new';

	const me = createQuery(meQuery);
	const changes = $derived(me.data?.settings.keys ?? {});
	const map = $derived(bindings(changes));
	const keysFor = (id: string) => map.get(id) ?? [];

	let search = $state('');
	let capturing = $state<{ id: string; key: string } | null>(null);
	let clash = $state<{ id: string; key: string; chord: string; holders: KeyCommand[] } | null>(
		null
	);

	const text = (chord: string) => keyText(chord, isMac);
	const same = (a: string[], b: string[]) => a.join(' ') === b.join(' ');

	function save(next: Record<string, string[]>) {
		clash = null;
		saveSettings({
			keys: Object.fromEntries(
				Object.entries(next).filter(([id, keys]) => !same(keys, COMMAND.get(id)?.keys ?? []))
			)
		});
	}

	function withKey(id: string, key: string, chord: string): string[] {
		const others = keysFor(id).filter((k) => k !== chord);
		return key === NEW_KEY ? [...others, chord] : others.map((k) => (k === key ? chord : k));
	}

	function setKey(id: string, key: string, chord: string) {
		capturing = null;
		if (chord === key) return;
		const holders = conflicts(map, id, chord);
		if (holders.length) clash = { id, key, chord, holders };
		else save({ ...changes, [id]: withKey(id, key, chord) });
	}

	function removeKey(id: string, key: string) {
		capturing = null;
		if (key !== NEW_KEY) save({ ...changes, [id]: keysFor(id).filter((k) => k !== key) });
	}

	function moveKeyHere({ id, key, chord, holders }: NonNullable<typeof clash>) {
		const freed = holders.map((c) => [c.id, keysFor(c.id).filter((k) => k !== chord)]);
		save({ ...changes, ...Object.fromEntries(freed), [id]: withKey(id, key, chord) });
	}

	const groups = $derived.by(() => {
		const words = search.trim().toLowerCase();
		const matches = ({ id, label }: KeyCommand) =>
			label.toLowerCase().includes(words) ||
			keysFor(id).some((k) => text(k).toLowerCase() === words || k.toLowerCase() === words);
		return (Object.keys(SCOPE_LABEL) as KeyScope[])
			.map((scope) => ({
				scope,
				commands: COMMANDS.filter((c) => c.scope === scope && matches(c))
			}))
			.filter((group) => group.commands.length);
	});
	const changed = $derived(Object.keys(changes).length);
</script>

{#snippet keyButton(id: string, key: string, label: string, content: Snippet)}
	{#if capturing?.id === id && capturing.key === key}
		<KeyCapture
			onkey={(chord) => setKey(id, key, chord)}
			onremove={() => removeKey(id, key)}
			oncancel={() => (capturing = null)}
		/>
	{:else}
		<button
			type="button"
			aria-label={label}
			class="pressable rounded-md p-1 outline-none hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/50"
			onclick={() => {
				clash = null;
				capturing = { id, key };
			}}>{@render content()}</button
		>
	{/if}
{/snippet}

<SettingsSection
	id="keyboard"
	title="Keyboard"
	description="Choose a key, then press another one in its place. ⌫ removes it."
>
	{#snippet action()}
		<ResetButton
			changed={changed > 0}
			label="Reset {counted(changed, 'command')}"
			onreset={() => saveSettings({ keys: {} }, 'Every command has its default keys')}
		/>
	{/snippet}

	<label class="flex h-11 items-center gap-2.5 px-4">
		<Search class="size-4 shrink-0 text-muted-foreground" />
		<input
			type="search"
			class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
			placeholder="Find a command, or type a key"
			aria-label="Find a command"
			bind:value={search}
		/>
	</label>

	{#each groups as { scope, commands } (scope)}
		<div class="py-3" role="group" aria-label={SCOPE_LABEL[scope]}>
			<h3 class="px-4 pb-1 text-xs text-muted-foreground">{SCOPE_LABEL[scope]}</h3>
			{#each commands as { id, label, keys: defaults } (id)}
				{@const keys = keysFor(id)}
				<div
					class="intent-scope flex min-h-8 items-center gap-1 px-4 text-ui hover:bg-foreground/3"
				>
					<span class="mr-auto min-w-0 py-1">{label}</span>
					{#if id in changes}
						<IconButton
							icon={RotateCcw}
							size="icon-xs"
							label="Reset {label}"
							tip="Back to {defaults.map(text).join(' or ') || 'no key'}"
							onclick={() => save({ ...changes, [id]: defaults })}
						/>
					{/if}
					{#if keys.length < MAX_KEYS_PER_COMMAND}
						<span
							class={[
								keys.length && !(capturing?.id === id && capturing.key === NEW_KEY) && 'on-intent'
							]}
						>
							{#snippet plus()}<Plus class="size-3.5 text-muted-foreground" />{/snippet}
							{@render keyButton(id, NEW_KEY, `Add a key for ${label}`, plus)}
						</span>
					{/if}
					{#each keys as key (key)}
						{#snippet cap()}<Keys text={text(key)} />{/snippet}
						{@render keyButton(id, key, `${text(key)} for ${label}: change it`, cap)}
					{/each}
				</div>
				{#if clash?.id === id}
					{@const taken = clash}
					<div class="px-4" transition:fold>
						<Notice tone="warn" class="my-1.5" onclose={() => (clash = null)}>
							{text(taken.chord)} already does {taken.holders
								.map((c) => `“${c.label}”`)
								.join(' and ')}.
							{#snippet actions()}
								<Button size="xs" onclick={() => moveKeyHere(taken)}>Use it here</Button>
							{/snippet}
						</Notice>
					</div>
				{/if}
			{/each}
		</div>
	{:else}
		<p class="px-4 py-8 text-center text-ui text-muted-foreground">
			No command matches “{search}”.
		</p>
	{/each}
</SettingsSection>
