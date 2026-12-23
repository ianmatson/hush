import { isAfter, replyFromOthers, reviewFromOthers } from './activity';
import { ciFinished, ciPassing } from './ci';
import type { CiState, DashKind, Enrichment } from './types';

export type SnoozeEvent =
	'ci_pass' | 'ci_done' | 'approved' | 'review' | 'reply' | 'commits' | 'closed';

export interface SnoozeEventInfo {
	id: SnoozeEvent;
	/** Menu label: "Until CI passes". */
	label: string;
	/** Push and chip text when it happens: "CI passed". */
	happened: string;
	kinds: DashKind[];
}

export const SNOOZE_EVENTS: SnoozeEventInfo[] = [
	{ id: 'ci_pass', label: 'CI passes', happened: 'CI passed', kinds: ['pr'] },
	{ id: 'ci_done', label: 'CI finishes', happened: 'CI finished', kinds: ['pr'] },
	{ id: 'approved', label: 'Someone approves', happened: 'Approved', kinds: ['pr'] },
	{ id: 'review', label: 'A new review', happened: 'New review', kinds: ['pr'] },
	{ id: 'commits', label: 'New commits', happened: 'New commits', kinds: ['pr'] },
	{ id: 'reply', label: 'Someone replies', happened: 'New reply', kinds: ['pr', 'issue'] },
	{
		id: 'closed',
		label: 'It is merged or closed',
		happened: 'Merged or closed',
		kinds: ['pr', 'issue']
	}
];

export const snoozeEvent = (id: string | null | undefined) =>
	SNOOZE_EVENTS.find((e) => e.id === id);

/** A conditional snooze also ends at this deadline, so nothing sleeps forever. */
export const SNOOZE_EVENT_MAX_MS = 7 * 24 * 3600_000;

export interface Snoozable {
	kind: DashKind;
	ci?: CiState | null;
	state?: string | null;
}

function isAhead(event: SnoozeEvent, { ci, state }: Snoozable): boolean {
	if (state === 'merged' || state === 'closed') return false;
	if (event === 'ci_pass') return !ciPassing(ci);
	if (event === 'ci_done') return !ciFinished(ci);
	return true;
}

export const eventsAhead = (items: Snoozable[]): SnoozeEventInfo[] =>
	SNOOZE_EVENTS.filter(
		(e) => items.every((i) => e.kinds.includes(i.kind)) && items.some((i) => isAhead(e.id, i))
	);

/** Did the event happen since `since` (ms)? `me` is your login, so your own actions do not count. */
export function eventHappened(
	event: SnoozeEvent,
	e: Enrichment | null,
	since: number,
	me: string
): boolean {
	if (!e) return false;
	switch (event) {
		case 'ci_pass':
			return ciPassing(e.ci);
		case 'ci_done':
			return ciFinished(e.ci);
		case 'approved':
			return e.reviewDecision === 'APPROVED';
		case 'review':
			return !!reviewFromOthers(e.latestReview, me, since);
		case 'commits':
			return isAfter(e.lastCommitAt, since);
		case 'reply':
			return !!replyFromOthers(e, me, since) || !!reviewFromOthers(e.latestReview, me, since);
		case 'closed':
			return e.state === 'merged' || e.state === 'closed';
	}
}

/**
 * Should a conditional snooze end now, and why? The event itself, or a merged/closed subject:
 * then no other event can still happen, so waiting longer is pointless.
 */
export function snoozeOutcome(
	event: SnoozeEvent,
	e: Enrichment | null,
	since: number,
	me: string
): { wake: false } | { wake: true; reason: string } {
	if (eventHappened(event, e, since, me))
		return { wake: true, reason: snoozeEvent(event)!.happened };
	if (e && (e.state === 'merged' || e.state === 'closed'))
		return { wake: true, reason: e.state === 'merged' ? 'Merged' : 'Closed' };
	return { wake: false };
}
