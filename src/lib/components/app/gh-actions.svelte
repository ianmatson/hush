<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { foldSideways } from '$lib/motion';
	import { createQuery } from '@tanstack/svelte-query';
	import { peekQuery } from '$lib/queries';
	import { ghActionIcon } from '$lib/gh-action-icons';
	import { palette } from '$lib/palette.svelte';
	import { menuCommands } from '$lib/palette-groups';
	import { commandFor, ignoreKey } from '$lib/keys.svelte';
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
	import MessageSquareCheck from '@lucide/svelte/icons/message-square-check';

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
		icon: MessageSquareCheck,
		run: () => focusComposer('approve')
	};
	const asksForMore = (id: GhActionId) =>
		GH_ACTIONS[id].confirm || GH_ACTIONS[id].body === 'required';

	const entry = (s: GhActionState): MenuEntry => ({
		type: 'item',
		key: s.id,
		label: asksForMore(s.id) ? `${label(s.id)}…` : label(s.id),
		icon: p && ghActionIcon(s.id, p.kind),
		note: s.blocked,
		disabled: !!s.blocked,
		command: GH_ACTIONS[s.id].command,
		run: () => run(s.id)
	});
	const entriesIn = (group: GhActionGroup) =>
		states
			.filter((s) => !s.outOfReach && GH_ACTIONS[s.id].group === group)
			.flatMap((s) =>
				s.id === 'approve' && !s.blocked ? [entry(s), APPROVE_WITH_COMMENT] : [entry(s)]
			);
	const isElsewhere = (e: MenuEntry) => e.key === main?.id || e.key === 'comment';
	const menu = $derived(
		joinGroups(MENU_GROUPS.map((group) => entriesIn(group).filter((e) => !isElsewhere(e))))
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
			p ? [{ heading: p.title, commands: menuCommands(MENU_GROUPS.flatMap(entriesIn)) }] : []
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
