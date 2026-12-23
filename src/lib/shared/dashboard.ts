import { isAfter } from './activity';
import { ciFailing, ciRunning } from './ci';
import { closedLabel } from './closed-items';
import { DAY_MS } from './durations';
import { statusInWords } from './grouping-sections';
import { sameLogin } from './logins';
import { counted } from './text';
import type { Ask, DashItem, DashSettings, TeamDTO, Turn, TurnedItem } from './types';

export const DEFAULT_DASH: DashSettings = {
	excludedTeams: [],
	staleDays: 3,
	hideOthersDrafts: true,
	hideBots: true
};

export const MAX_SEARCH_TEAMS = 15;

export interface TeamSearch {
	q: string;
	team?: string;
	/** Keep only results that request a review from one of these teams ("org/team"). */
	teams?: string[];
	orDirect?: boolean;
}

/**
 * GitHub's review-requested:@me finds PRs that ask you or one of your teams (not your own PRs),
 * so one search, filtered by your tracked teams, does the work of one search per team.
 */
const TEAM_REVIEW = /(?<![\w-])team-review-requested:@team\b/g;
const REVIEW_REQUESTED_ME = /(?<![\w-])review-requested:@me\b/;

export function expandTeams(
	q: string,
	excludedTeams: string[],
	teams: TeamDTO[]
): { searches: TeamSearch[]; skipped: string | null } {
	const tracked = teams.map((t) => t.slug).filter((slug) => !excludedTeams.includes(slug));
	if (!q.includes('@team')) {
		const leavesTeamsOut = excludedTeams.length > 0 && REVIEW_REQUESTED_ME.test(q);
		return {
			searches: [leavesTeamsOut ? { q, teams: tracked, orDirect: true } : { q }],
			skipped: null
		};
	}
	if (!tracked.length) return { searches: [], skipped: 'You are not in any tracked team.' };
	const one = q.replace(TEAM_REVIEW, 'review-requested:@me');
	if (one !== q && !one.includes('@team'))
		return { searches: [{ q: one, teams: tracked }], skipped: null };
	const searched = tracked.slice(0, MAX_SEARCH_TEAMS);
	return {
		searches: searched.map((team) => ({ team, q: q.replaceAll('@team', team) })),
		skipped:
			tracked.length > searched.length
				? `Only the first ${searched.length} teams are searched.`
				: null
	};
}

export type DashFacts = Omit<
	TurnedItem,
	'turn' | 'turnReason' | 'waitingSince' | 'stale' | 'ask' | 'actionUrl' | 'dismissed' | 'priority'
>;

export interface TurnResult {
	turn: Turn;
	turnReason: string;
	waitingSince: string;
	ask: Ask;
	actionUrl: string;
	/** Lower sorts first inside a turn group. */
	priority: number;
}

export type TurnFacts = Pick<
	DashFacts,
	| 'kind'
	| 'url'
	| 'author'
	| 'authorIsBot'
	| 'state'
	| 'closedAt'
	| 'closeReason'
	| 'draft'
	| 'assignees'
	| 'comments'
	| 'lastHumanCommentBy'
	| 'lastHumanCommentAt'
	| 'ci'
	| 'reviewDecision'
	| 'mergeable'
	| 'lastCommitAt'
	| 'requestedMe'
	| 'requestedTeams'
	| 'requestedAt'
	| 'myLastReviewAt'
	| 'myLastReviewState'
	| 'reviewRequestCount'
	| 'reviewed'
	| 'openThreads'
	| 'createdAt'
	| 'updatedAt'
	| 'commentsNeedMe'
>;

export const ASK_LABEL: Record<Ask, string> = {
	review: 'Review',
	re_review: 'Re-review',
	fix_ci: 'Fix CI',
	address_review: 'Address',
	resolve_conflict: 'Resolve',
	merge: 'Merge',
	reply: 'Reply',
	triage: 'Triage',
	open: 'Open'
};

const NEW_COMMITS_REASON = 'New commits since your review';

export function computeTurn(i: TurnFacts, me: string): TurnResult {
	const mine = sameLogin(i.author, me);
	const assigned = i.assignees.some((a) => sameLogin(a, me));
	const commenter = i.lastHumanCommentBy;
	const commentedAt = i.lastHumanCommentAt;
	const lastByMe = sameLogin(commenter, me);
	const lastByOtherHuman = !!commenter && !lastByMe;
	const commentNeedsNothing = lastByOtherHuman && i.commentsNeedMe === false;
	const commentWaitsOnMe = lastByOtherHuman && !commentNeedsNothing;
	const botPr = !mine && i.authorIsBot;
	const r = (
		turn: Turn,
		turnReason: string,
		priority: number,
		waitingSince: string | null,
		ask: Ask = 'open',
		actionUrl = i.url
	): TurnResult => ({
		turn,
		turnReason,
		priority,
		waitingSince: waitingSince || i.updatedAt,
		ask,
		actionUrl
	});
	const you = (
		turnReason: string,
		priority: number,
		waitingSince: string | null,
		ask: Ask,
		actionUrl = i.url
	) => r('you', turnReason, priority, waitingSince, ask, actionUrl);

	if (i.state === 'merged') return r('none', 'Merged', 0, i.closedAt ?? null);
	if (i.state === 'closed') return r('none', closedLabel(i.closeReason), 0, i.closedAt ?? null);

	if (i.kind === 'issue') {
		if (assigned && commentWaitsOnMe) return you(`@${commenter} replied`, 1, commentedAt, 'reply');
		if (assigned) return you('Assigned to you', 3, i.createdAt, 'triage');
		if (mine && commentWaitsOnMe) return you(`@${commenter} replied`, 2, commentedAt, 'reply');
		if (mine && commentNeedsNothing)
			return r('them', `@${commenter} replied, no reply needed`, 0, commentedAt);
		if (mine)
			return r(
				'them',
				i.comments ? 'Waiting for replies' : 'No replies yet',
				0,
				commentedAt || i.createdAt
			);
		if (lastByMe) return r('them', 'Waiting for a reply', 0, commentedAt);
		return r('none', statusInWords(i), 0, i.updatedAt);
	}

	if (mine) {
		if (i.draft) return r('none', 'Draft', 0, i.updatedAt);
		if (ciFailing(i.ci)) return you('CI failing', 0, i.lastCommitAt, 'fix_ci', `${i.url}/checks`);
		if (i.reviewDecision === 'CHANGES_REQUESTED')
			return you('Changes requested', 1, i.updatedAt, 'address_review');
		if (i.mergeable === 'CONFLICTING')
			return you('Merge conflict', 1, i.updatedAt, 'resolve_conflict');
		// Approved, but a question is still open: someone waits for an answer, so this comes before
		// "Ready to merge".
		if (i.reviewDecision === 'APPROVED' && i.openThreads > 0)
			return you(counted(i.openThreads, 'open thread'), 2, i.updatedAt, 'reply');
		if (i.reviewDecision === 'APPROVED' && !ciRunning(i.ci))
			return you('Ready to merge', 2, i.updatedAt, 'merge');
		if (commentWaitsOnMe && isAfter(commentedAt, i.lastCommitAt))
			return you(`@${commenter} commented`, 2, commentedAt, 'reply');
		if (commentNeedsNothing && isAfter(commentedAt, i.lastCommitAt))
			return r('them', `@${commenter} commented, no reply needed`, 0, commentedAt);
		if (ciRunning(i.ci)) return r('them', 'CI running', 0, i.lastCommitAt);
		return r('them', 'Waiting for review', 0, i.requestedAt || i.createdAt);
	}

	// A bot's PR is FYI, unless it asks for your review by name.
	if (botPr && !i.requestedMe) return r('none', 'Bot PR', 0, i.updatedAt);
	if (i.requestedMe)
		return i.myLastReviewAt
			? you('Re-review requested', 0, i.requestedAt, 'review', `${i.url}/files`)
			: you('Review requested', 0, i.requestedAt || i.createdAt, 'review', `${i.url}/files`);
	if (assigned) return you('Assigned to you', 1, i.updatedAt, 'open');
	if (i.myLastReviewAt && isAfter(i.lastCommitAt, i.myLastReviewAt))
		return you(NEW_COMMITS_REASON, 2, i.lastCommitAt, 're_review', `${i.url}/files`);
	if (i.requestedTeams.length)
		return r(
			'team',
			`Review for ${i.requestedTeams[0]}`,
			0,
			i.requestedAt || i.createdAt,
			'review',
			`${i.url}/files`
		);
	if (i.myLastReviewAt)
		return r(
			'them',
			i.myLastReviewState === 'APPROVED' ? 'You approved' : 'Waiting on author',
			0,
			i.myLastReviewAt
		);
	if (lastByMe) return r('them', 'Waiting for a reply', 0, commentedAt);
	return r('none', statusInWords(i), 0, i.updatedAt);
}

export function finishItem(
	facts: DashFacts,
	me: string,
	staleDays: number,
	now = Date.now()
): TurnedItem {
	const t = computeTurn(facts, me);
	const stale = t.turn !== 'none' && now - Date.parse(t.waitingSince) > staleDays * DAY_MS;
	return { ...facts, ...t, stale, dismissed: false };
}

export type HiddenByDefault = Pick<DashSettings, 'hideOthersDrafts' | 'hideBots'>;

/** Server-side filters from the settings. */
export function keepItem(i: DashFacts, me: string, hidden: HiddenByDefault): boolean {
	const mine = sameLogin(i.author, me);
	const assignedToMe = i.assignees.some((a) => sameLogin(a, me));
	if (hidden.hideOthersDrafts && i.draft && !mine) return false;
	if (hidden.hideBots && i.authorIsBot && !i.requestedMe && !assignedToMe) return false;
	return true;
}

export const TURN_ORDER: Record<Turn, number> = { you: 0, team: 1, them: 2, none: 3 };

export function sortItems<
	T extends Pick<DashItem, 'turn' | 'waitingSince' | 'urgent'> & { priority: number }
>(items: T[]): T[] {
	const urgentFirst = (x: T) => (x.urgent ? 0 : 1);
	const longestWaitFirst = (a: T, b: T) => Date.parse(a.waitingSince) - Date.parse(b.waitingSince);
	const newestFirst = (a: T, b: T) => longestWaitFirst(b, a);
	const nobodyWaits = ({ turn }: T) => turn === 'none';
	return [...items].sort(
		(a, b) =>
			TURN_ORDER[a.turn] - TURN_ORDER[b.turn] ||
			a.priority - b.priority ||
			urgentFirst(a) - urgentFirst(b) ||
			(nobodyWaits(a) ? newestFirst(a, b) : longestWaitFirst(a, b))
	);
}

export function validateDash(d: unknown): string | null {
	if (typeof d !== 'object' || d === null) return 'Dashboard settings must be an object.';
	const x = d as Partial<DashSettings>;
	if (
		x.excludedTeams !== undefined &&
		(!Array.isArray(x.excludedTeams) || x.excludedTeams.some((t) => typeof t !== 'string'))
	)
		return 'Excluded teams must be a list of "org/team" slugs.';
	if (
		x.staleDays !== undefined &&
		(!Number.isInteger(x.staleDays) || x.staleDays < 1 || x.staleDays > 60)
	)
		return 'Stale days must be a whole number from 1 to 60.';
	for (const k of ['hideOthersDrafts', 'hideBots'] as const)
		if (x[k] !== undefined && typeof x[k] !== 'boolean') return `"${k}" must be true or false.`;
	return null;
}
