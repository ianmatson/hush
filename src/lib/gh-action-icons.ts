import type { Component } from 'svelte';
import { iconOfState, type ShownState } from '$lib/item-state';
import type { GhActionId } from '$lib/shared/actions';
import type { DashKind } from '$lib/shared/types';
import Check from '@lucide/svelte/icons/check';
import CirclePlay from '@lucide/svelte/icons/circle-play';
import FileDiff from '@lucide/svelte/icons/file-diff';
import GitBranchPlus from '@lucide/svelte/icons/git-branch-plus';
import MessageSquare from '@lucide/svelte/icons/message-square';
import RotateCw from '@lucide/svelte/icons/rotate-cw';

const LOOK: Record<GhActionId, Component | ShownState> = {
	approve: Check,
	request_changes: FileDiff,
	comment: MessageSquare,
	rerun: RotateCw,
	approve_runs: CirclePlay,
	merge: 'merged',
	auto_merge: 'merged',
	auto_merge_off: 'merged',
	update_branch: GitBranchPlus,
	update_branch_rebase: GitBranchPlus,
	ready: 'open',
	draft: 'draft',
	close: 'closed',
	reopen: 'open'
};

export function ghActionIcon(id: GhActionId, kind: DashKind): Component {
	const look = LOOK[id];
	return typeof look === 'string' ? iconOfState(kind, look) : look;
}
