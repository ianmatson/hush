import { ciFailing, ciPassing } from './ci';
import { requestedByName, sameLogin } from './logins';
import type { SubjectFacts } from './subject';
import { counted } from './text';
import type { Change, DashItem } from './types';

/**
 * "Since you last looked": when you see an item, Hush keeps a small snapshot of its facts. Each
 * row then shows what changed since that snapshot: new commits, CI, reviews, comments, state.
 */
export interface Snapshot {
	commits: number;
	comments: number;
	ci: SubjectFacts['ci'];
	state: SubjectFacts['state'];
	draft: boolean;
	/** Each reviewer's latest approval or change request: login → state. */
	verdicts: Record<string, string>;
	/** Open review requests to you (by name). */
	requestedMe: boolean;
	labels: string[];
}

/** The snapshot of a subject when you look at it. */
export function snapshotOf(s: SubjectFacts, me: string): Snapshot {
	return {
		commits: s.commits ?? 0,
		comments: s.comments,
		ci: s.ci,
		state: s.state,
		draft: s.draft,
		verdicts: Object.fromEntries(s.verdicts.map((v) => [v.by, v.state])),
		requestedMe: requestedByName(s.reviewRequests, me),
		labels: s.labels.map((l) => l.name).sort()
	};
}

const COUNT_IN_WORDS = {
	commits: (count: number) => `+${counted(count, 'commit')}`,
	comments: (count: number) => counted(count, 'new comment')
};
type CountedKind = keyof typeof COUNT_IN_WORDS;

const isCounted = (kind: Change['kind']): kind is CountedKind => kind in COUNT_IN_WORDS;

const countedChange = (kind: CountedKind, count: number): Change => ({
	kind,
	text: COUNT_IN_WORDS[kind](count),
	tone: null,
	count
});

/** What changed from `before` to `now`, most important first. Your own changes do not count. */
export function changesSince(before: Snapshot, now: SubjectFacts, me: string): Change[] {
	const after = snapshotOf(now, me);
	const out: Change[] = [];
	if (after.state !== before.state)
		out.push({
			kind: 'state',
			text: after.state === 'merged' ? 'Merged' : after.state === 'closed' ? 'Closed' : 'Reopened',
			tone: after.state === 'merged' ? 'good' : null
		});
	if (after.requestedMe && !before.requestedMe)
		out.push({ kind: 'requested', text: 'Your review is requested', tone: null });
	for (const [by, state] of Object.entries(after.verdicts)) {
		if (sameLogin(by, me) || before.verdicts[by] === state) continue;
		if (state === 'APPROVED')
			out.push({ kind: 'review', text: `@${by} approved`, tone: 'good', reviewer: by });
		else if (state === 'CHANGES_REQUESTED')
			out.push({ kind: 'review', text: `@${by} requested changes`, tone: 'bad', reviewer: by });
	}
	// 0 is "not known" (a PR has at least one commit; facts from before the count existed).
	if (before.commits > 0 && after.commits > before.commits)
		out.push(countedChange('commits', after.commits - before.commits));
	if (after.ci !== before.ci && after.ci)
		out.push(
			ciPassing(after.ci)
				? { kind: 'ci', text: before.ci ? 'CI passes now' : 'CI passes', tone: 'good' }
				: ciFailing(after.ci)
					? { kind: 'ci', text: 'CI fails', tone: 'bad' }
					: { kind: 'ci', text: 'CI running', tone: null }
		);
	if (after.comments > before.comments)
		out.push(countedChange('comments', after.comments - before.comments));
	// Only the author moves a PR in and out of draft: on your own PR, that was you.
	if (after.draft !== before.draft && !sameLogin(now.author, me))
		out.push({
			kind: 'draft',
			text: after.draft ? 'Back to draft' : 'Ready for review',
			tone: null
		});
	const added = after.labels.filter((l) => !before.labels.includes(l));
	if (added.length)
		out.push({
			kind: 'labels',
			text: added.map((l) => `+${l}`).join(' '),
			tone: null,
			labels: added
		});
	return out;
}

const KIND_ORDER: Change['kind'][] = [
	'state',
	'requested',
	'review',
	'commits',
	'ci',
	'comments',
	'draft',
	'labels'
];

const subjectOf = (c: Change) =>
	c.kind === 'review' ? `review:${(c.reviewer ?? c.text).toLowerCase()}` : c.kind;

function together(earlier: Change[], later: Change[]): Change[] {
	const bySubject = new Map(earlier.map((c) => [subjectOf(c), c]));
	for (const change of later) {
		const { kind } = change;
		const count = (bySubject.get(subjectOf(change))?.count ?? 0) + (change.count ?? 0);
		bySubject.set(
			subjectOf(change),
			count && isCounted(kind) ? countedChange(kind, count) : change
		);
	}
	return [...bySubject.values()].sort(
		(a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
	);
}

export type OpenItem = Pick<DashItem, 'id' | 'revision' | 'unread' | 'seenAt' | 'changes'>;

export interface Visit {
	item: OpenItem;
	seenBefore: number | null;
	readHere: Change[];
}

export function visitWith(item: OpenItem, visit: Visit | null): Visit {
	const last = visit?.item;
	const markedUnread = item.unread && !last?.unread && item.revision === last?.revision;
	if (!visit || last?.id !== item.id || markedUnread)
		return { item, seenBefore: item.seenAt ?? null, readHere: [] };
	const readAgain = item.seenAt !== last.seenAt;
	return { ...visit, item, readHere: readAgain ? changesDuring(visit) : visit.readHere };
}

export const changesDuring = ({ item, readHere }: Visit): Change[] =>
	together(readHere, item.changes ?? []);
