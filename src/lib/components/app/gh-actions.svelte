<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { acting, sendAction } from '$lib/gh-act.svelte';
	import { ghActionGroups, ghActionRunner } from '$lib/gh-action-menu';
	import { commandFor, ignoreKey } from '$lib/keys.svelte';
	import { preferDeleteBranch, preferMergeMethod, preferredMerge } from '$lib/merge-method.svelte';
	import { menuCommands } from '$lib/palette-groups';
	import { palette } from '$lib/palette.svelte';
	import { peekQuery } from '$lib/queries';
	import { GH_ACTIONS, ghActions, type GhActionId } from '$lib/shared/actions';
	import { NO_STACK, stackMergeNotice, stackMergePlan } from '$lib/shared/stack-merge';
	import { subjectKey } from '$lib/shared/subject';
	import type { Ask, MergeMethod } from '$lib/shared/types';
	import ActionBar from './action-bar.svelte';
	import MergeDialog from './merge-dialog.svelte';

	let {
		repo,
		number,
		ask,
		compact = false
	}: { repo: string; number: number; ask?: Ask; compact?: boolean } = $props();

	const q = createQuery(() => peekQuery(repo, number));
	const p = $derived(q.data);
	const states = $derived(p ? ghActions(p) : []);
	const methods = $derived(p?.can.pr?.methods ?? []);

	const stackPlan = $derived(p ? stackMergePlan(p.number, p.can.pr?.stack ?? NO_STACK) : null);
	const stackNotice = $derived(stackPlan ? stackMergeNotice(stackPlan) : null);
	const canDeleteBranch = $derived(!!p?.can.pr?.headBranchDeletable && stackPlan?.kind === 'plain');

	const subject = $derived(subjectKey(repo, number));
	let pickedHere = $state<{ subject: string; method: MergeMethod } | null>(null);
	const method = $derived.by((): MergeMethod => {
		if (pickedHere?.subject === subject && methods.includes(pickedHere.method))
			return pickedHere.method;
		const keepsStackedCommits = stackPlan?.kind === 'leaves_behind' && methods.includes('MERGE');
		if (keepsStackedCommits) return 'MERGE';
		const preferred = preferredMerge.method;
		return methods.length && !methods.includes(preferred) ? methods[0] : preferred;
	});
	function chooseMethod(m: MergeMethod) {
		pickedHere = { subject, method: m };
		preferMergeMethod(m);
	}

	let mergeDialogOpen = $state(false);

	const send = (id: GhActionId) =>
		p &&
		sendAction(p, id, { method, deleteBranch: canDeleteBranch && preferredMerge.deleteBranch });

	const run = ghActionRunner({
		states: () => states,
		running: () => acting.id,
		confirm: () => (mergeDialogOpen = true),
		send
	});

	function onKey(e: KeyboardEvent) {
		if (ignoreKey(e)) return;
		const command = commandFor(e, ['peek']);
		const state = command && states.find((s) => GH_ACTIONS[s.id].command === command);
		if (!state) return;
		e.preventDefault();
		run(state.id);
	}

	$effect(() =>
		palette.register(() =>
			p ? [{ heading: p.title, commands: menuCommands(ghActionGroups(p, method, run).flat()) }] : []
		)
	);
</script>

<svelte:window onkeydown={onKey} />

{#if p}
	<ActionBar {p} {ask} {method} running={acting.id} {compact} {run} />
	<MergeDialog
		bind:open={mergeDialogOpen}
		bind:method={() => method, chooseMethod}
		bind:deleteBranch={() => preferredMerge.deleteBranch, preferDeleteBranch}
		{canDeleteBranch}
		{p}
		notice={stackNotice}
		onconfirm={() => send('merge')}
	/>
{/if}
