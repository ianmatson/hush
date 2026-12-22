<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { mode, setMode } from 'mode-watcher';
	import { isMac } from '$lib/keys.svelte';
	import { iconOfState, stateIcon, stateTone } from '$lib/item-state';
	import { browseGroups, searchGroups } from '$lib/palette-groups';
	import { palette, type PaletteCommand, type PaletteGroup } from '$lib/palette.svelte';
	import { itemsQuery, meQuery, signOut } from '$lib/queries';
	import { openOnGitHub } from '$lib/recheck';
	import { SETTING_TOGGLES } from '$lib/setting-toggles';
	import { inAppPathForGitHubUrl } from '$lib/shared/in-app-links';
	import { itemPagePath, parseGitHubItemUrl } from '$lib/shared/item-page';
	import { keyText } from '$lib/shared/keymap';
	import { SETTINGS_SECTIONS, type SettingsSection } from '$lib/shared/settings-schema';
	import { inSavedView } from '$lib/shared/view-projection';
	import { ALL_THEMES, setTheme, theme } from '$lib/theme.svelte';
	import { TONE_TEXT } from '$lib/tones';
	import { ui } from '$lib/ui.svelte';
	import { undo } from '$lib/undo.svelte';
	import { cn } from '$lib/utils';
	import { touchScreen } from '$lib/viewport';
	import * as Command from '$lib/components/ui/command';
	import * as Dialog from '$lib/components/ui/dialog';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import LayoutList from '@lucide/svelte/icons/layout-list';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Palette from '@lucide/svelte/icons/palette';
	import Settings from '@lucide/svelte/icons/settings';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import ToggleLeft from '@lucide/svelte/icons/toggle-left';
	import ToggleRight from '@lucide/svelte/icons/toggle-right';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Keys from './keys.svelte';
	import MarkIcon from './marks/mark-icon.svelte';

	/**
	 * ⌘K / Ctrl+K: find a PR or issue (Enter peeks it or opens its full page, ⌘Enter opens GitHub), run an action on the
	 * current row, go to a page, or run a command. Searches only data Hush already has.
	 */
	const me = createQuery(meQuery);
	const items = createQuery(itemsQuery);
	const settings = $derived(me.data?.settings);

	const SETTINGS_JSON: SettingsSection = {
		label: 'settings.json',
		href: '/settings/json',
		keywords: ['json', 'advanced', 'raw']
	};
	const RECENT = 'recent:';

	let search = $state('');
	let highlighted = $state('');

	const isHere = (href: string) => page.url.pathname === href;
	const opensFullPage = $derived(settings?.openItems === 'page');

	const itemGroup = $derived.by((): PaletteGroup => ({
		heading: 'Pull requests and issues',
		commands: (items.data?.rows ?? []).flatMap((i) => {
			const home = settings?.views.find((v) => inSavedView(i, v));
			if (!home) return [];
			return {
				key: `item:${i.id}`,
				label: i.title,
				icon: stateIcon(i),
				tone: stateTone(i),
				detail: `${i.repo.split('/')[1]} #${i.number}`,
				url: i.url,
				keywords: [i.repo, `#${i.number}`, i.author, i.turnReason, ...i.labels.map((l) => l.name)],
				whenSearched: true,
				run: () => {
					if (opensFullPage) return void goto(itemPagePath(i.repo, i.number, i.kind));
					palette.peekRequest = { view: home.id, kind: i.kind, id: i.id };
					goto(`/v/${home.id}`);
				}
			};
		})
	}));

	const viewGroup = $derived<PaletteGroup>({
		heading: 'Views',
		commands: (settings?.views ?? []).map((v) => {
			const href = `/v/${v.id}`;
			return {
				key: `view:${v.id}`,
				label: v.name,
				icon: LayoutList,
				keywords: ['view', ...v.searches],
				whenSearched: isHere(href),
				run: () => goto(href)
			};
		})
	});

	const settingsGroup = $derived<PaletteGroup>({
		heading: 'Settings',
		commands: [...Object.values(SETTINGS_SECTIONS), SETTINGS_JSON]
			.filter((section) => !section.needsKeyboard || !touchScreen.current)
			.map((section) => ({
				key: `settings:${section.href}`,
				label: section.label,
				icon: Settings,
				keywords: ['settings', 'preferences', ...section.keywords],
				whenSearched: isHere(section.href),
				run: () => goto(section.href)
			}))
	});

	const toggleGroup = $derived<PaletteGroup>({
		heading: 'Turn on or off',
		commands: SETTING_TOGGLES.map((toggle) => {
			const on = !!settings && toggle.isOn(settings);
			return {
				key: `toggle:${toggle.key}`,
				label: toggle.label,
				icon: on ? ToggleRight : ToggleLeft,
				detail: on ? 'On' : 'Off',
				keywords: ['turn', 'on', 'off', 'enable', 'disable', 'setting', ...toggle.keywords],
				whenSearched: true,
				run: () => toggle.save(!on, `${toggle.label}: ${on ? 'off' : 'on'}`)
			};
		})
	});

	const otherMode = $derived(mode.current === 'dark' ? 'light' : 'dark');
	const hushGroup = $derived<PaletteGroup>({
		heading: 'Hush',
		commands: [
			...(undo.possible
				? [
						{
							key: 'undo',
							label: 'Undo the last action',
							icon: Undo2,
							command: 'undo',
							run: undo.last
						}
					]
				: []),
			{
				key: 'mode',
				label: `Switch to ${otherMode} mode`,
				icon: SunMoon,
				keywords: ['theme', 'appearance'],
				run: () => setMode(otherMode)
			},
			...ALL_THEMES.filter((t) => t.id !== theme.current).map((t) => ({
				key: `theme:${t.id}`,
				label: `Theme: ${t.label}`,
				icon: Palette,
				keywords: ['colors', 'appearance'],
				whenSearched: true,
				run: () => setTheme(t.id)
			})),
			...(touchScreen.current
				? []
				: [
						{
							key: 'help',
							label: 'Keyboard shortcuts',
							icon: Keyboard,
							command: 'help',
							keywords: ['keys', 'help'],
							run: () => (ui.shortcutsOpen = true)
						}
					]),
			{ key: 'sign-out', label: 'Sign out', icon: LogOut, keywords: ['log out'], run: signOut }
		]
	});

	const places = $derived(
		new Map([itemGroup, viewGroup, settingsGroup].flatMap((g) => g.commands).map((c) => [c.key, c]))
	);

	const recentGroup = $derived<PaletteGroup>({
		heading: 'Recent',
		commands: palette.recent.flatMap((key) => {
			const place = places.get(key);
			const isItem = key.startsWith('item:');
			return place
				? { ...place, key: RECENT + key, whenSearched: !isItem && place.whenSearched }
				: [];
		})
	});

	function linkGroup(text: string): PaletteGroup | null {
		const path = inAppPathForGitHubUrl(text);
		const link = path && parseGitHubItemUrl(text);
		if (!link) return null;
		const name = `${link.repo} #${link.number}`;
		const known = items.data?.rows.find((i) => i.repo === link.repo && i.number === link.number);
		const command = {
			key: 'link',
			label: known?.title ?? name,
			detail: known && name,
			icon: known ? stateIcon(known) : iconOfState(link.kind, 'open'),
			tone: known && stateTone(known),
			url: text,
			run: () => goto(path)
		};
		return { heading: 'Open in Hush', commands: [command] };
	}

	function onGitHubGroup(text: string): PaletteGroup {
		const url = `https://github.com/search?${new URLSearchParams({ type: 'pullrequests', q: text })}`;
		const command = {
			key: 'search-github',
			label: `Search GitHub for “${text}”`,
			icon: ExternalLink,
			run: () => openOnGitHub(url)
		};
		return { heading: '', commands: [command] };
	}

	const groups = $derived.by((): PaletteGroup[] => {
		if (!palette.open) return [];
		const all = [
			...palette.pageGroups,
			viewGroup,
			itemGroup,
			settingsGroup,
			toggleGroup,
			hushGroup
		];
		const query = search.trim();
		if (!query) return browseGroups([recentGroup, ...all]);
		const link = linkGroup(query);
		return link ? [link] : [...searchGroups(all, query), onGitHubGroup(query)];
	});

	const current = $derived(
		groups.flatMap((g) => g.commands).find((c) => c.key === highlighted) ?? null
	);
	const verb = $derived.by(() => {
		if (!current) return 'Run';
		const key = current.key.replace(RECENT, '');
		if (key.startsWith('item:') && !opensFullPage) return 'Peek';
		return places.has(key) || current.url ? 'Open' : 'Run';
	});

	/**
	 * Runs once the palette has closed. A dialog that opens while this one is still closing (the
	 * peek sheet on phones) would take its close as an outside click and close at once.
	 */
	let pending: (() => void) | null = null;

	function finish() {
		const run = pending;
		pending = null;
		search = highlighted = '';
		run?.();
	}

	function choose(command: PaletteCommand, onGitHub = false) {
		const key = command.key.replace(RECENT, '');
		if (places.has(key)) palette.remember(key);
		// A new tab must open inside the key or click handler, or the browser blocks it.
		if (onGitHub && command.url) openOnGitHub(command.url);
		else pending = command.run;
		palette.open = false;
	}

	/** ⌘Enter / Ctrl+Enter: open the highlighted item on GitHub instead of peeking. */
	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || !current?.url) return;
		e.preventDefault();
		e.stopPropagation();
		choose(current, true);
	}
</script>

<Dialog.Root bind:open={palette.open} onOpenChangeComplete={(open) => !open && finish()}>
	<Dialog.Content
		instant
		showCloseButton={false}
		class="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 max-sm:inset-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:rounded-none sm:max-w-xl"
	>
		<Dialog.Title class="sr-only">Search and commands</Dialog.Title>
		<Dialog.Description class="sr-only"
			>Find a pull request or issue, run an action, or go to a page.</Dialog.Description
		>
		<Command.Root
			bind:value={highlighted}
			shouldFilter={false}
			class="rounded-none! max-sm:h-full"
			{onkeydown}
			loop
		>
			<Command.Input
				bind:value={search}
				placeholder="Search, or paste a GitHub link"
				class="h-12 md:text-sm"
			>
				<button
					type="button"
					class="touch-target relative shrink-0 text-sm text-muted-foreground sm:hidden"
					onclick={() => (palette.open = false)}>Cancel</button
				>
			</Command.Input>
			<Command.List class="max-h-[min(28rem,60vh)] max-sm:max-h-none max-sm:flex-1">
				{#each groups as group (group.heading)}
					<Command.Group heading={group.heading}>
						{#each group.commands as command (command.key)}
							<Command.Item
								value={command.key}
								onSelect={() => choose(command)}
								data-checked={command.checked}
								class="min-h-9 gap-2.5"
							>
								{#if command.mark}
									<MarkIcon {...command.mark} class="size-4" />
								{:else if command.icon}
									<command.icon class={TONE_TEXT[command.tone ?? 'muted']} />
								{/if}
								<span class="min-w-0 flex-1 truncate">{command.label}</span>
								{#if command.detail}
									<span class="shrink-0 text-xs text-muted-foreground tabular-nums"
										>{command.detail}</span
									>
								{/if}
								<Keys command={command.command} class="pointer-coarse:hidden" />
							</Command.Item>
						{/each}
					</Command.Group>
				{/each}
			</Command.List>
			<div
				class={cn(
					'flex h-9 shrink-0 items-center gap-4 border-t border-hairline px-3 text-xs text-muted-foreground',
					'*:flex *:items-center *:gap-1.5 max-sm:hidden pointer-coarse:hidden'
				)}
			>
				<span><Keys text={keyText('Enter', isMac)} />{verb}</span>
				{#if current?.url}
					<span><Keys text={keyText('Mod+Enter', isMac)} />Open on GitHub</span>
				{/if}
				<span class="ml-auto"><Keys text={keyText('Escape', isMac)} />Close</span>
			</div>
		</Command.Root>
	</Dialog.Content>
</Dialog.Root>
