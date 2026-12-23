import { describe, expect, it } from 'vitest';
import { ghActions, hasWritePermission, mainAction } from './actions';
import { NO_STACK } from './stack-merge';
import type { PeekDTO } from './types';

const pr = (over: Partial<PeekDTO> = {}, can: Partial<PeekDTO['can']['pr']> = {}): PeekDTO =>
	({
		kind: 'pr',
		number: 1,
		title: 'T',
		url: 'u',
		repo: 'acme/web',
		state: 'open',
		draft: false,
		author: { login: 'bob', avatar: null, bot: false },
		createdAt: '',
		html: '',
		labels: [],
		assignees: [],
		timeline: { total: 0, items: [], before: null },
		can: {
			id: 'PR_1',
			author: false,
			close: true,
			reopen: false,
			comment: true,
			permission: 'WRITE',
			pr: {
				headOid: 'a'.repeat(40),
				mergeState: 'CLEAN',
				methods: ['SQUASH'],
				mergeAsAdmin: false,
				updateBranch: false,
				headBranchDeletable: false,
				autoMerge: { on: false, method: null, canEnable: false, canDisable: false },
				failedRuns: [],
				runsAwaitingApproval: 0,
				stack: NO_STACK,
				...can
			}
		},
		...over
	}) as PeekDTO;

const ids = (p: PeekDTO) => ghActions(p).map((a) => a.id);
const blocked = (p: PeekDTO, id: string) => ghActions(p).find((a) => a.id === id)?.blocked;

describe('actions on GitHub', () => {
	it('offers review, merge, comment, and close on an open PR', () => {
		expect(ids(pr())).toEqual(['approve', 'request_changes', 'merge', 'comment', 'close']);
		expect(blocked(pr(), 'merge')).toBeUndefined();
	});

	it('blocks reviews of your own PR', () => {
		const own = pr({ can: { ...pr().can, author: true } });
		expect(blocked(own, 'approve')).toMatch(/own pull request/);
	});

	it('marks what you can never do on this item', () => {
		const outOfReach = (p: PeekDTO) =>
			ghActions(p)
				.filter((a) => a.outOfReach)
				.map((a) => a.id);
		expect(outOfReach(pr())).toEqual([]);
		expect(outOfReach(pr({}, { mergeState: 'DIRTY' }))).toEqual([]);
		expect(outOfReach(pr({ can: { ...pr().can, author: true } }))).toEqual([
			'approve',
			'request_changes'
		]);
		expect(outOfReach(pr({ can: { ...pr().can, permission: 'READ' } }))).toEqual(['merge']);
	});

	it('explains why a merge is blocked', () => {
		expect(blocked(pr({}, { mergeState: 'DIRTY' }), 'merge')).toMatch(/conflicts/);
		expect(blocked(pr({}, { mergeState: 'BLOCKED' }), 'merge')).toMatch(/Required/);
		expect(blocked(pr({}, { mergeState: 'BLOCKED', mergeAsAdmin: true }), 'merge')).toBeUndefined();
		expect(blocked(pr({ can: { ...pr().can, permission: 'READ' } }), 'merge')).toMatch(
			/cannot merge/
		);
	});

	it('offers re-run and auto-merge only when they apply', () => {
		expect(ids(pr({}, { failedRuns: [7] }))).toContain('rerun');
		expect(ids(pr())).not.toContain('approve_runs');
		expect(ids(pr({}, { runsAwaitingApproval: 2 }))).toContain('approve_runs');
		const auto = { on: false, method: null, canEnable: true, canDisable: false };
		expect(ids(pr({}, { autoMerge: auto }))).toContain('auto_merge');
		expect(ids(pr({}, { autoMerge: { ...auto, on: true, canDisable: true } }))).toContain(
			'auto_merge_off'
		);
	});

	it('blocks auto-merge for a pull request in a GitHub stack', () => {
		const auto = { on: false, method: null, canEnable: true, canDisable: false };
		const stacked = pr({}, { autoMerge: auto, stack: { ...NO_STACK, baseOnGitHub: 'main' } });
		expect(blocked(stacked, 'auto_merge')).toMatch(/stacked/);
		expect(blocked(pr({}, { autoMerge: auto }), 'auto_merge')).toBeUndefined();
	});

	it('offers both branch updates only when the branch is behind and you can update it', () => {
		expect(ids(pr())).not.toContain('update_branch');
		expect(ids(pr({}, { updateBranch: true }))).toEqual([
			'approve',
			'request_changes',
			'merge',
			'update_branch',
			'update_branch_rebase',
			'comment',
			'close'
		]);
	});

	it('blocks a branch update when the branch has merge conflicts', () => {
		const conflicted = pr({}, { updateBranch: true, mergeState: 'DIRTY' });
		expect(blocked(conflicted, 'update_branch')).toMatch(/conflicts/);
		expect(blocked(conflicted, 'update_branch_rebase')).toMatch(/conflicts/);
	});

	it('offers ready for review on a draft and convert to draft otherwise, when you can edit it', () => {
		const editable = { ...pr().can, update: true };
		expect(ids(pr({ can: editable }))).toContain('draft');
		const draft = pr({ draft: true, can: editable });
		expect(ids(draft)).toContain('ready');
		expect(ids(draft)).not.toContain('draft');
		expect(ids(pr())).not.toContain('draft');
		expect(mainAction('open', ghActions(draft))?.id).toBe('ready');
		expect(mainAction('review', ghActions(pr({ can: editable })))?.id).toBe('approve');
	});

	it('closes issues and reopens closed ones', () => {
		const issue = pr({ kind: 'issue', can: { ...pr().can, pr: undefined } });
		expect(ids(issue)).toEqual(['comment', 'close']);
		const closed = pr({
			kind: 'issue',
			state: 'closed',
			can: { ...pr().can, pr: undefined, reopen: true }
		});
		expect(ids(closed)).toEqual(['comment', 'reopen']);
		expect(ids(pr({ state: 'merged' }))).toEqual(['comment']);
	});

	it('picks the main action from what the item asks of you', () => {
		expect(mainAction('review', ghActions(pr()))?.id).toBe('approve');
		expect(mainAction('merge', ghActions(pr()))?.id).toBe('merge');
		expect(mainAction('fix_ci', ghActions(pr({}, { failedRuns: [1] })))?.id).toBe('rerun');
	});

	it('has no main action when GitHub would refuse it, or when the item asks for none', () => {
		expect(mainAction('merge', ghActions(pr({}, { mergeState: 'DIRTY' })))).toBeUndefined();
		expect(mainAction('fix_ci', ghActions(pr()))).toBeUndefined();
		expect(mainAction('reply', ghActions(pr()))).toBeUndefined();
		expect(mainAction(undefined, ghActions(pr()))).toBeUndefined();
	});
});

describe('hasWritePermission', () => {
	it('accepts the permissions that can write and merge', () => {
		expect(['ADMIN', 'MAINTAIN', 'WRITE'].every(hasWritePermission)).toBe(true);
		expect(hasWritePermission('TRIAGE')).toBe(false);
		expect(hasWritePermission('READ')).toBe(false);
		expect(hasWritePermission(null)).toBe(false);
		expect(hasWritePermission(undefined)).toBe(false);
	});
});
