import type { TurnedItem } from './types';

export const EVERYTHING_ELSE_SECTION = 'Everything else';

export const ROLE_SECTIONS = [
	{ key: 'opened', label: 'You opened' },
	{ key: 'reviews', label: 'Reviews' },
	{ key: 'assigned', label: 'Assigned to you' },
	{ key: 'involved', label: 'Involved' }
] as const;

export const STATUS_SECTIONS = [
	{ key: 'no-review', label: 'No review yet' },
	{ key: 'in-review', label: 'In review' },
	{ key: 'changes', label: 'Changes requested' },
	{ key: 'approved', label: 'Approved' },
	{ key: 'drafts', label: 'Drafts' },
	{ key: 'unassigned', label: 'Unassigned' },
	{ key: 'assigned', label: 'Assigned' }
] as const;

export type ItemStatus = (typeof STATUS_SECTIONS)[number]['key'];

export type StatusFacts = Pick<
	TurnedItem,
	'kind' | 'assignees' | 'draft' | 'reviewDecision' | 'reviewRequestCount' | 'reviewed'
>;

export function statusOf(i: StatusFacts): ItemStatus {
	if (i.kind === 'issue') return i.assignees.length ? 'assigned' : 'unassigned';
	if (i.draft) return 'drafts';
	if (i.reviewDecision === 'CHANGES_REQUESTED') return 'changes';
	if (i.reviewDecision === 'APPROVED') return 'approved';
	return i.reviewRequestCount > 0 || i.reviewed ? 'in-review' : 'no-review';
}

export function statusInWords(i: StatusFacts): string {
	const status = statusOf(i);
	if (status === 'drafts') return 'Draft';
	if (status === 'assigned') return `Assigned to @${i.assignees[0]}`;
	return STATUS_SECTIONS.find(({ key }) => key === status)!.label;
}
