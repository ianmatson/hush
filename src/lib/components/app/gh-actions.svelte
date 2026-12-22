<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { foldSideways } from '$lib/motion';
	import { createQuery } from '@tanstack/svelte-query';
	import { peekQuery } from '$lib/queries';
	import { palette } from '$lib/palette.svelte';
	import { commandFor, ignoreKey, keysOf } from '$lib/keys.svelte';
	import { joinGroups, type MenuEntry } from '$lib/menu';
	import { acting, focusComposer, sendAction } from '$lib/gh-act.svelte';
	import { preferDeleteBranch, preferMergeMethod, preferredMerge } from '$lib/merge-method.svelte';
	import {
		GH_ACTIONS,
		MERGE_LABEL,
		ghActions,
		mainAction,
		type GhActionGroup,
		type GhActionId,
		type GhActionState
	} from '$lib/shared/actions';
	import { NO_STACK, stackMergeNotice, stackMergePlan } from '$lib/shared/stack-merge';
	import type { ActionKind, MergeMethod } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import AppMenu from './app-menu.svelte';
	import IconButton from './icon-button.svelte';
	import MergeDialog from './merge-dialog.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';

	let {
		repo,
		number,
		need,
		moreAsIcon = false
	}: { repo: string; number: number; need: ActionKind | null; moreAsIcon?: boolean } = $props();

	const q = createQuery(() => peekQuery(repo, number));
	const p = $derived(q.data);
	const states = $derived(p ? ghActions(p) : []);
	// Comment has no button here: the comment box at the end of the conversation is the one place
	// for it (its key and the palette still go there).
	const bar = $derived(states.filter((s) => s.id !== 'comment' && !s.outOfReach));
	const main = $derived(mainAction(need, bar));
	const has = (id: GhActionId) => states.find((s) => s.id === id);
	const methods = $derived(p?.can.pr?.methods ?? []);

	const stackPlan = $derived(p ? stackMergePlan(p.number, p.can.pr?.stack ?? NO_STACK) : null);
	const stackNotice = $derived(stackPlan ? stackMergeNotice(stackPlan) : null);
	const canDeleteBranch = $derived(!!p?.can.pr?.headBranchDeletable && stackPlan?.kind === 'plain');

	let pickedHere = $state<{ pr: string; method: MergeMethod } | null>(null);
	const method = $derived.by((): MergeMethod => {
		const pr = `${repo}#${number}`;
		if (pickedHere?.pr === pr && methods.includes(pickedHere.method)) return pickedHere.method;
		const keepsStackedCommits = stackPlan?.kind === 'leaves_behind' && methods.includes('MERGE');
		if (keepsStackedCommits) return 'MERGE';
		const preferred = preferredMerge.method;
		return methods.length && !methods.includes(preferred) ? methods[0] : preferred;
	});
	function chooseMethod(m: MergeMethod) {
		pickedHere = { pr: `${repo}#${number}`, method: m };
		preferMergeMethod(m);
	}
	const label = (id: GhActionId) => (id === 'merge' ? MERGE_LABEL[method] : GH_ACTIONS[id].label);
	const hint = (id: GhActionId) => {
		const c = GH_ACTIONS[id].command;
		return c ? keysOf(c)[0] : undefined;
	};

	let mergeDialogOpen = $state(false);

	function run(id: GhActionId, when: 'ask' | 'now' = 'ask') {
		const s = has(id);
		if (!p || !s || acting.id) return;
		if (s.blocked) return void toast.error(s.blocked);
		if (id === 'comment' || id === 'request_changes') return focusComposer(id);
		if (GH_ACTIONS[id].confirm && when === 'ask') {
			mergeDialogOpen = true;
			return;
		}
		void sendAction(p, id, {
			method,
			deleteBranch: canDeleteBranch && preferredMerge.deleteBranch
		});
	}

	const MENU_GROUPS: GhActionGroup[] = ['review', 'merge', 'state'];
	const APPROVE_WITH_COMMENT: MenuEntry = {
		type: 'item',
		key: 'approve-with-comment',
		label: 'Approve with a comment…',
		run: () => focusComposer('approve')
	};
	const asksForMore = (id: GhActionId) =>
		GH_ACTIONS[id].confirm || GH_ACTIONS[id].body === 'required';

	function menuEntries(s: GhActionState): MenuEntry[] {
		const entry: MenuEntry = {
			type: 'item',
			key: s.id,
			label: asksForMore(s.id) ? `${label(s.id)}…` : label(s.id),
			note: s.blocked,
			disabled: !!s.blocked,
			shortcut: hint(s.id),
			run: () => run(s.id)
		};
		const own = s.id === main?.id ? [] : [entry];
		return s.id === 'approve' && !s.blocked ? [...own, APPROVE_WITH_COMMENT] : own;
	}
	const menu = $derived(
		joinGroups(
			MENU_GROUPS.map((group) =>
				bar.filter((s) => GH_ACTIONS[s.id].group === group).flatMap(menuEntries)
			)
		)
	);

	function onKey(e: KeyboardEvent) {
		if (ignoreKey(e)) return;
		const cmd = commandFor(e, ['peek']);
		const s = cmd ? states.find((x) => GH_ACTIONS[x.id].command === cmd) : undefined;
		if (!s) return;
		e.preventDefault();
		run(s.id);
	}

	// The same actions in the command palette (⌘K).
	$effect(() =>
		palette.register(() =>
			states
				.filter((s) => !s.blocked)
				.map((s) => ({
					id: `gh:${s.id}`,
					label: label(s.id),
					detail: p ? `${p.repo}#${p.number}` : undefined,
					keywords: ['github', p?.kind === 'pr' ? 'pull request' : 'issue'],
					shortcut: hint(s.id),
					run: () => run(s.id)
				}))
		)
	);
</script>

<svelte:window onkeydown={onKey} />

{#if p && bar.length}
	<div
		class="flex items-center gap-1.5"
		role="group"
		aria-label="Actions on GitHub"
		transition:foldSideways
	>
		{#if main}
			<Button size="sm" disabled={!!acting.id} onclick={() => run(main.id)}>
				{#if acting.id === main.id}<LoaderCircle class="animate-spin" />{/if}
				{label(main.id)}
			</Button>
		{/if}
		{#if menu.length}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						{#if moreAsIcon}
							<IconButton {...props} icon={Ellipsis} label="More actions" disabled={!!acting.id} />
						{:else}
							<Button {...props} size="sm" variant="outline" disabled={!!acting.id}
								>More<ChevronDown class="opacity-60" /></Button
							>
						{/if}
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" side="top" class="w-64">
					<AppMenu entries={menu} kind="dropdown" />
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</div>
{/if}

{#if p}
	<MergeDialog
		bind:open={mergeDialogOpen}
		bind:method={() => method, chooseMethod}
		bind:deleteBranch={() => preferredMerge.deleteBranch, preferDeleteBranch}
		{canDeleteBranch}
		{p}
		notice={stackNotice}
		onconfirm={() => run('merge', 'now')}
	/>
{/if}
