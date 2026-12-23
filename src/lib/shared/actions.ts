import type { Ask, MergeMethod, PeekDTO } from './types';

/**
 * Actions on GitHub from Hush (the peek, its keys, and the command palette). One table: the
 * label, its keyboard command (keys: shared/keymap.ts), and how each action is made safe.
 */
export type GhActionId =
	| 'approve'
	| 'request_changes'
	| 'comment'
	| 'rerun'
	| 'approve_runs'
	| 'merge'
	| 'auto_merge'
	| 'auto_merge_off'
	| 'update_branch'
	| 'update_branch_rebase'
	| 'ready'
	| 'draft'
	| 'close'
	| 'reopen';

export type ComposeIntent = Extract<GhActionId, 'comment' | 'approve' | 'request_changes'>;

export type GhActionGroup = 'review' | 'merge' | 'state';

export interface GhActionInfo {
	label: string;
	group: GhActionGroup;
	pending: string;
	/** The toast when it worked. */
	done: string;
	/** Its keyboard shortcut: a command in shared/keymap.ts (keys are set there). */
	command?: string;
	/** Needs text: the comment box opens (optional for approve). */
	body?: 'required' | 'optional';
	confirm?: boolean;
	/** The action that takes it back from the toast. */
	undo?: GhActionId;
	endsItem?: boolean;
	makes?: Partial<Pick<PeekDTO, 'state' | 'draft'>>;
}

export const GH_ACTIONS: Record<GhActionId, GhActionInfo> = {
	approve: {
		label: 'Approve',
		group: 'review',
		pending: 'Approving…',
		done: 'Approved',
		command: 'peek.approve',
		body: 'optional'
	},
	request_changes: {
		label: 'Request changes',
		group: 'review',
		pending: 'Requesting changes…',
		done: 'Changes requested',
		command: 'peek.requestChanges',
		body: 'required'
	},
	comment: {
		label: 'Comment',
		group: 'review',
		pending: 'Posting comment…',
		done: 'Comment posted',
		command: 'peek.comment',
		body: 'required'
	},
	rerun: {
		label: 'Re-run failed jobs',
		group: 'merge',
		pending: 'Re-running failed jobs…',
		done: 'Failed jobs are running again',
		command: 'peek.rerun'
	},
	approve_runs: {
		label: 'Approve workflows to run',
		group: 'merge',
		pending: 'Approving workflows…',
		done: 'Workflows approved to run'
	},
	merge: {
		label: 'Merge',
		group: 'merge',
		pending: 'Merging…',
		done: 'Merged',
		command: 'peek.merge',
		confirm: true,
		endsItem: true,
		makes: { state: 'merged' }
	},
	auto_merge: {
		label: 'Enable auto-merge',
		group: 'merge',
		pending: 'Turning on auto-merge…',
		done: 'Auto-merge is on',
		undo: 'auto_merge_off'
	},
	auto_merge_off: {
		label: 'Turn off auto-merge',
		group: 'merge',
		pending: 'Turning off auto-merge…',
		done: 'Auto-merge is off',
		undo: 'auto_merge'
	},
	update_branch: {
		label: 'Update branch',
		group: 'merge',
		pending: 'Updating the branch…',
		done: 'Branch updated with a merge commit'
	},
	update_branch_rebase: {
		label: 'Update branch with a rebase',
		group: 'merge',
		pending: 'Rebasing the branch…',
		done: 'Branch rebased on its base'
	},
	ready: {
		label: 'Ready for review',
		group: 'state',
		pending: 'Marking ready for review…',
		done: 'Ready for review',
		command: 'peek.draftReady',
		undo: 'draft',
		makes: { draft: false }
	},
	draft: {
		label: 'Convert to draft',
		group: 'state',
		pending: 'Converting to draft…',
		done: 'Converted to draft',
		command: 'peek.draftReady',
		undo: 'ready',
		makes: { draft: true }
	},
	close: {
		label: 'Close',
		group: 'state',
		pending: 'Closing…',
		done: 'Closed',
		command: 'peek.closeReopen',
		undo: 'reopen',
		endsItem: true,
		makes: { state: 'closed' }
	},
	reopen: {
		label: 'Reopen',
		group: 'state',
		pending: 'Reopening…',
		done: 'Reopened',
		command: 'peek.closeReopen',
		undo: 'close',
		makes: { state: 'open' }
	}
};

export const MERGE_LABEL: Record<MergeMethod, string> = {
	SQUASH: 'Squash and merge',
	MERGE: 'Merge commit',
	REBASE: 'Rebase and merge'
};

/** One action on this PR or issue: shown, and maybe blocked (with the reason). */
export interface GhActionState {
	id: GhActionId;
	blocked?: string;
	outOfReach?: boolean;
}

export const MAX_COMMENT_LENGTH = 65_536;

const NO_AUTO_MERGE_IN_STACK =
	'The GitHub API refuses auto-merge for a stacked pull request. Turn it on at GitHub.';

const OWN_PULL_REQUEST = 'GitHub does not let you review your own pull request.';

const WRITE_PERMISSIONS = new Set(['ADMIN', 'MAINTAIN', 'WRITE']);

export const hasWritePermission = (permission: string | null | undefined): boolean =>
	!!permission && WRITE_PERMISSIONS.has(permission);

export const awaitsMergeState = (p: PeekDTO): boolean =>
	p.state === 'open' && p.can.pr?.mergeState === 'UNKNOWN';

/** Why GitHub would refuse a merge now, or null when it can merge. */
function mergeBlocker(p: PeekDTO): string | null {
	const pr = p.can.pr!;
	if (!hasWritePermission(p.can.permission)) return 'You cannot merge in this repository.';
	if (p.draft) return 'It is a draft.';
	if (!pr.methods.length) return 'The repository allows no merge method.';
	switch (pr.mergeState) {
		case 'CLEAN':
		case 'HAS_HOOKS':
		case 'UNSTABLE':
			return null;
		case 'DIRTY':
			return 'It has merge conflicts.';
		case 'BEHIND':
			return pr.mergeAsAdmin ? null : 'The branch is behind its base.';
		case 'BLOCKED':
			return pr.mergeAsAdmin ? null : 'Required reviews or checks are missing.';
		case 'DRAFT':
			return 'It is a draft.';
		default:
			return 'GitHub is still checking if it can merge.';
	}
}

/** The actions that apply to this PR or issue now, in button order. */
export function ghActions(p: PeekDTO): GhActionState[] {
	const out: GhActionState[] = [];
	const open = p.state === 'open';
	if (p.kind === 'pr' && p.can.pr && open) {
		const pr = p.can.pr;
		const own = p.can.author ? { blocked: OWN_PULL_REQUEST, outOfReach: true } : {};
		out.push({ id: 'approve', ...own }, { id: 'request_changes', ...own });
		if (pr.failedRuns.length) out.push({ id: 'rerun' });
		if (pr.runsAwaitingApproval) out.push({ id: 'approve_runs' });
		out.push({
			id: 'merge',
			blocked: mergeBlocker(p) ?? undefined,
			outOfReach: !hasWritePermission(p.can.permission)
		});
		if (pr.autoMerge.on) {
			if (pr.autoMerge.canDisable) out.push({ id: 'auto_merge_off' });
		} else if (pr.autoMerge.canEnable)
			out.push({
				id: 'auto_merge',
				blocked: pr.stack.numberOnGitHub === null ? undefined : NO_AUTO_MERGE_IN_STACK
			});
		if (pr.updateBranch) {
			const conflicts = pr.mergeState === 'DIRTY' ? 'It has merge conflicts.' : undefined;
			out.push(
				{ id: 'update_branch', blocked: conflicts },
				{ id: 'update_branch_rebase', blocked: conflicts }
			);
		}
		if (p.can.update) out.push({ id: p.draft ? 'ready' : 'draft' });
	}
	if (p.can.comment) out.push({ id: 'comment' });
	if (open && p.can.close) out.push({ id: 'close' });
	if (!open && p.state !== 'merged' && p.can.reopen) out.push({ id: 'reopen' });
	return out;
}

const ANSWER: Partial<Record<Ask, GhActionId>> = {
	review: 'approve',
	re_review: 'approve',
	fix_ci: 'rerun',
	merge: 'merge'
};

export function mainAction(
	ask: Ask | undefined,
	states: GhActionState[]
): GhActionState | undefined {
	const answer = ask && ANSWER[ask];
	return states.find((s) => s.id === answer && !s.blocked) ?? states.find((s) => s.id === 'ready');
}
