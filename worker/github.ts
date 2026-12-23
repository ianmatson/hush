import type {
	CheckState,
	CiState,
	CloseReason,
	DashKind,
	LastComment,
	LinkedItem,
	PeekDTO,
	PeekEntry,
	PeekPerson,
	PeekTimelinePage,
	StackLink,
	TeamDTO
} from '../src/lib/shared/types';
import { newestFirst, SOURCE_RESULTS_MAX } from '../src/lib/shared/item-views';
import { isBot } from '../src/lib/shared/bots';
import { ciWord, latestRunOfEachCheck } from '../src/lib/shared/ci';
import { bodyExcerpt } from '../src/lib/shared/decisions';
import { sameLogin } from '../src/lib/shared/logins';
import { REACTION_FIELDS, reactionsOf } from '../src/lib/shared/reactions';
import type { SubjectFacts, TeamMention } from '../src/lib/shared/subject';
import { NO_STACK } from '../src/lib/shared/stack-merge';
import { hushCanDeleteHeadBranch } from '../src/lib/shared/head-branch';
import { hasWritePermission } from '../src/lib/shared/actions';
import { SECOND_MS } from '../src/lib/shared/durations';
import type { Fingerprint, SourceRead } from '../src/lib/model/sources';
import type { SourceSpec } from '../src/lib/model/types';
import type { GithubQuota } from './workspace/work';
import { readStack } from './stacks';

const API = 'https://api.github.com';
const UA = 'hush-notifications (+https://github.com)';

export interface GraphqlError {
	message: string;
	type?: string;
	path?: (string | number)[];
}

export function graphqlErrorAt(
	errors: GraphqlError[],
	path: (string | number)[]
): GraphqlError | undefined {
	return errors.find(
		(error) =>
			!error.path?.length ||
			path
				.slice(0, Math.min(path.length, error.path.length))
				.every((part, i) => part === error.path![i])
	);
}

export const hasGraphqlErrorAt = (errors: GraphqlError[], path: (string | number)[]) =>
	!!graphqlErrorAt(errors, path);

export const isNoAccess = ({ type }: GraphqlError) => type === 'NOT_FOUND' || type === 'FORBIDDEN';

export const hidesOneItem = (error: GraphqlError) =>
	isNoAccess(error) && !!error.path?.some((part) => typeof part === 'number');

export class GitHubError extends Error {
	constructor(
		public status: number,
		message: string,
		public resetAt?: number
	) {
		super(message);
	}
}

/**
 * The longest Hush waits for GitHub. GitHub stops a request itself after about 10 seconds; a
 * request with no answer at all (a broken connection) must not keep work open forever.
 */
const GITHUB_WAIT_MS = 20_000;
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

export async function gh(token: string, path: string, init: RequestInit = {}): Promise<Response> {
	const headers = new Headers(init.headers);
	headers.set('Authorization', `Bearer ${token}`);
	if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');
	headers.set('X-GitHub-Api-Version', '2022-11-28');
	headers.set('User-Agent', UA);
	const url = path.startsWith('http') ? path : `${API}${path}`;
	if (init.signal) return fetch(url, { ...init, headers });
	const noAnswer = new AbortController();
	const waitForAnswer = setTimeout(
		() => noAnswer.abort(new DOMException('The operation timed out.', 'TimeoutError')),
		GITHUB_WAIT_MS
	);
	try {
		const res = await fetch(url, { ...init, headers, signal: noAnswer.signal });
		const body = NULL_BODY_STATUSES.has(res.status) ? null : await res.arrayBuffer();
		return new Response(body, {
			status: res.status,
			statusText: res.statusText,
			headers: res.headers
		});
	} finally {
		clearTimeout(waitForAnswer);
	}
}

export const githubStatusMessage = (status: number) => `GitHub returned ${status}.`;

export async function refusal(res: Response): Promise<string> {
	const answer = (await res.json().catch(() => ({}))) as {
		message?: string;
		errors?: ({ message?: string } | string)[];
	};
	const detail = answer.errors?.map((e) => (typeof e === 'string' ? e : e.message)).filter(Boolean);
	return (
		[answer.message, ...(detail ?? [])].filter(Boolean).join(': ') ||
		githubStatusMessage(res.status)
	);
}

export interface GraphqlResult<T> {
	ok: boolean;
	status: number;
	data?: T;
	errors: GraphqlError[];
}

function quotaOf(headers: Headers): GithubQuota | null {
	const [remaining, limit, reset] = ['Remaining', 'Limit', 'Reset'].map((name) =>
		Number(headers.get(`X-RateLimit-${name}`) ?? NaN)
	);
	return Number.isFinite(remaining + limit + reset)
		? { remaining, limit, resetAt: reset * SECOND_MS }
		: null;
}

export const NO_CALL_LEFT = 0;
const RATE_LIMITED = 'RATE_LIMITED';
const RATE_LIMITED_WAIT_MS = 60_000;

export class CallBudget {
	retryAt: number | null = null;
	quota: GithubQuota | null = null;
	unauthorized = false;

	constructor(private remaining: number) {}

	get open(): boolean {
		return this.retryAt === null && !this.unauthorized && this.remaining > 0;
	}

	take(count = 1): boolean {
		if (!this.open || count > this.remaining) return false;
		this.remaining -= count;
		return true;
	}

	note(res: Response) {
		if (res.status === 401) this.unauthorized = true;
		this.quota = quotaOf(res.headers) ?? this.quota;
		const at = rateLimitRetryAt(res.headers);
		const refused = res.status === 403 || res.status === 429;
		if (at !== undefined && (refused || res.headers.get('X-RateLimit-Remaining') === '0'))
			this.limitUntil(at);
	}

	limitUntil(at: number) {
		this.retryAt = Math.max(this.retryAt ?? 0, at);
	}
}

export const GITHUB_GAVE_NO_ANSWER = 'GitHub did not answer.';

export async function graphql<T = Node>(
	token: string,
	query: string,
	variables: Record<string, unknown>,
	budget?: CallBudget
): Promise<GraphqlResult<T>> {
	if (budget && !budget.take()) return { ok: false, status: NO_CALL_LEFT, errors: [] };
	const res = await gh(token, '/graphql', {
		method: 'POST',
		body: JSON.stringify({ query, variables })
	});
	budget?.note(res);
	const answer = (await res.json().catch(() => null)) as {
		data?: T | null;
		errors?: GraphqlError[];
	} | null;
	if (!answer && res.ok) throw new GitHubError(502, GITHUB_GAVE_NO_ANSWER);
	if (budget && answer?.errors?.some((error) => error.type === RATE_LIMITED))
		budget.limitUntil(rateLimitRetryAt(res.headers) ?? Date.now() + RATE_LIMITED_WAIT_MS);
	return {
		ok: res.ok,
		status: res.status,
		data: answer?.data ?? undefined,
		errors: answer?.errors ?? []
	};
}

export function graphqlFailure(result: GraphqlResult<unknown>): string | null {
	if (result.ok && !result.errors.length) return null;
	return result.errors[0]?.message || githubStatusMessage(result.status);
}

export async function graphqlData<T>(
	token: string,
	query: string,
	variables: Record<string, unknown>
): Promise<T> {
	const result = await graphql<T>(token, query, variables);
	const failure = graphqlFailure(result);
	if (failure || !result.data)
		throw new GitHubError(
			result.ok ? 502 : result.status,
			failure ?? githubStatusMessage(result.status)
		);
	return result.data;
}

export interface WriteFailure {
	error: string;
	status: 422 | 502;
}

const REFUSED: WriteFailure['status'] = 422;
const FAILED: WriteFailure['status'] = 502;

export const failedWriteStatus = (githubStatus: number): WriteFailure['status'] =>
	githubStatus >= 500 ? FAILED : REFUSED;

const GITHUB_UNREACHABLE: WriteFailure = { error: GITHUB_GAVE_NO_ANSWER, status: FAILED };

export const refusedWrite = (error: string): WriteFailure => ({ error, status: REFUSED });

export async function restWriteFailure(res: Response | null): Promise<WriteFailure> {
	return res
		? { error: await refusal(res), status: failedWriteStatus(res.status) }
		: GITHUB_UNREACHABLE;
}

export function graphqlWriteFailure(result: GraphqlResult<unknown> | null): WriteFailure | null {
	if (!result) return GITHUB_UNREACHABLE;
	const error = graphqlFailure(result);
	return error ? { error, status: failedWriteStatus(result.status) } : null;
}

export interface GhUser {
	id: number;
	login: string;
	name: string | null;
	avatar_url: string;
}

export async function getViewer(token: string): Promise<{ user: GhUser; scopes: string[] }> {
	const res = await gh(token, '/user');
	if (!res.ok) throw new GitHubError(res.status, `GitHub rejected the token (${res.status}).`);
	const scopes = (res.headers.get('X-OAuth-Scopes') ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
	return { user: (await res.json()) as GhUser, scopes };
}

export async function revokeGrant(
	app: { GITHUB_CLIENT_ID: string; GITHUB_CLIENT_SECRET: string },
	token: string
): Promise<void> {
	const { GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret } = app;
	const res = await fetch(`${API}/applications/${id}/grant`, {
		method: 'DELETE',
		headers: {
			Accept: 'application/vnd.github+json',
			Authorization: `Basic ${btoa(`${id}:${secret}`)}`,
			'Content-Type': 'application/json',
			'User-Agent': UA
		},
		body: JSON.stringify({ access_token: token })
	}).catch(() => null);
	if (!res?.ok) console.error('grant revoke failed', res?.status ?? 'no answer');
}

export function rateLimitRetryAt(headers: Headers, now = Date.now()): number | undefined {
	const retryAfter = headers.get('Retry-After')?.trim();
	if (retryAfter) {
		const seconds = Number(retryAfter);
		const at = Number.isFinite(seconds) ? now + seconds * SECOND_MS : Date.parse(retryAfter);
		if (!Number.isNaN(at)) return at;
	}
	const reset = Number(headers.get('X-RateLimit-Reset'));
	const quotaUsedUp = headers.get('X-RateLimit-Remaining') === '0';
	return quotaUsedUp && reset > 0 ? reset * SECOND_MS : undefined;
}

// ---------------------------------------------------------------------------
// PR and issue facts: one fragment set and one parser for every read (item read, quick check,
// peek), so every view sees the same facts (see SubjectFacts).

const MAX_STACK_LEVELS_BELOW = 3;
const stackBelowFields = (depth: number): string =>
	depth === 0
		? ''
		: `baseRef { associatedPullRequests(first: 1, states: OPEN) { nodes { number title url isDraft baseRefName author { login } ${stackBelowFields(depth - 1)} } } }`;

const SUBMITTED_REVIEW_STATES = '[APPROVED, CHANGES_REQUESTED, COMMENTED, DISMISSED]';
const THREAD_STATES = 'reviewThreads(first: 100) { nodes { isResolved } }';
const MENTION_EVENTS_READ = 20;
const MENTION_EVENTS = `mentionEvents: timelineItems(itemTypes: [MENTIONED_EVENT], last: ${MENTION_EVENTS_READ}) {
    nodes { ... on MentionedEvent { createdAt actor { login } } }
  }`;

/** Fragments P (pull request) and I (issue). Queries that use them declare `$me: String!`. */
export const SUBJECT_FIELDS = `
fragment P on PullRequest {
  id number title url isDraft state merged closedAt createdAt updatedAt additions deletions reviewDecision mergeable bodyText
  repository { nameWithOwner databaseId defaultBranchRef { name } }
  baseRefName ${stackBelowFields(MAX_STACK_LEVELS_BELOW)}
  author { login avatarUrl(size: 48) __typename } authorAssociation
  labels(first: 10) { nodes { name color } }
  assignees(first: 10) { nodes { login } }
  comments(last: 2) { totalCount nodes { author { login __typename } bodyText url createdAt } }
  ${MENTION_EVENTS}
  commits(last: 1) { totalCount nodes { commit { committedDate statusCheckRollup { state } } } }
  reviewRequests(first: 20) { nodes { requestedReviewer { __typename ... on User { login } ... on Team { combinedSlug } } } }
  requestEvents: timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT], last: 3) {
    nodes { ... on ReviewRequestedEvent { createdAt requestedReviewer { __typename ... on User { login } ... on Team { combinedSlug } } } }
  }
  latestReview: reviews(last: 1, states: ${SUBMITTED_REVIEW_STATES}) { nodes { author { login __typename } submittedAt state } }
  myReviews: reviews(author: $me, last: 1, states: ${SUBMITTED_REVIEW_STATES}) { nodes { submittedAt state } }
  verdicts: latestOpinionatedReviews(first: 10) { nodes { author { login } submittedAt state } }
  ${THREAD_STATES}
}
fragment I on Issue {
  id number title url state stateReason closedAt createdAt updatedAt bodyText
  repository { nameWithOwner databaseId }
  author { login avatarUrl(size: 48) __typename } authorAssociation
  labels(first: 10) { nodes { name color } }
  assignees(first: 10) { nodes { login } }
  comments(last: 2) { totalCount nodes { author { login __typename } bodyText url createdAt } }
  ${MENTION_EVENTS}
}`;

type Node = Record<string, any>;

const itemState = (n: Node): 'open' | 'closed' | 'merged' =>
	n.merged ? 'merged' : n.state === 'CLOSED' ? 'closed' : 'open';

const reviewer = (r: Node | null | undefined) =>
	r?.__typename === 'Team'
		? { team: true, name: String(r.combinedSlug ?? '') }
		: { team: false, name: String(r?.login ?? '') };

const COMMENT_CHARS = 280;

const CLOSE_REASONS: Record<string, CloseReason> = {
	COMPLETED: 'completed',
	NOT_PLANNED: 'not_planned',
	DUPLICATE: 'duplicate'
};

const closeReasonOf = (n: Node): CloseReason | null =>
	n.__typename === 'Issue' && n.state === 'CLOSED' ? (CLOSE_REASONS[n.stateReason] ?? null) : null;

const isBotAuthor = (author: Node | null | undefined) =>
	author?.__typename === 'Bot' || isBot(author?.login);

const toComment = (c: Node): LastComment => ({
	author: c.author?.login ?? 'ghost',
	authorIsBot: isBotAuthor(c.author),
	body: String(c.bodyText ?? '').slice(0, COMMENT_CHARS),
	url: c.url,
	createdAt: c.createdAt
});

function openPrsBelowInStack(n: Node): StackLink[] {
	const defaultBranch = n.repository?.defaultBranchRef?.name;
	const seen = new Set<number>([n.number]);
	const links: StackLink[] = [];
	let at: Node = n;
	while (at.baseRefName && at.baseRefName !== defaultBranch) {
		const under: Node | undefined = at.baseRef?.associatedPullRequests?.nodes?.[0];
		if (!under || seen.has(under.number)) break;
		seen.add(under.number);
		links.push({
			number: under.number,
			title: under.title ?? '',
			url: under.url,
			author: under.author?.login ?? 'ghost',
			draft: !!under.isDraft
		});
		at = under;
	}
	return links;
}

const TEAM_MENTION = /@([a-z0-9-]+\/[a-z0-9._-]+)/gi;

const teamsWrittenIn = (text: unknown): string[] =>
	[...String(text ?? '').matchAll(TEAM_MENTION)].map((m) => m[1].toLowerCase());

function newestMentionOf(n: Node, me: string): string | null {
	const mine = (n.mentionEvents?.nodes ?? []).filter(
		(e: Node) => e?.createdAt && sameLogin(e.actor?.login, me)
	);
	return mine.at(-1)?.createdAt ?? null;
}

function teamMentionsOf(n: Node, recentComments: Node[], me: string): TeamMention[] {
	const writings = [
		{ author: n.author, text: n.bodyText, at: n.createdAt },
		...recentComments.map((c) => ({ author: c.author, text: c.bodyText, at: c.createdAt }))
	].filter((w) => w.at && !isBotAuthor(w.author) && !sameLogin(w.author?.login, me));
	const newestPerTeam = new Map<string, string>();
	for (const w of writings)
		for (const team of teamsWrittenIn(w.text)) newestPerTeam.set(team, w.at);
	return [...newestPerTeam].map(([team, at]) => ({ team, at }));
}

/** A PR or issue node (fragments P and I) as SubjectFacts. */
export function toSubject(n: Node, me: string): SubjectFacts {
	const pr = n.__typename === 'PullRequest';
	const recentComments: Node[] = (n.comments?.nodes ?? []).filter(Boolean);
	const c = recentComments.at(-1);
	const previous = recentComments.length > 1 ? recentComments.at(-2) : undefined;
	const commit = n.commits?.nodes?.[0]?.commit;
	const latest = n.latestReview?.nodes?.[0];
	const mine = n.myReviews?.nodes?.[0];
	return {
		id: n.id,
		kind: pr ? 'pr' : 'issue',
		repo: n.repository?.nameWithOwner ?? '',
		repoId: n.repository?.databaseId ?? null,
		number: n.number,
		title: n.title ?? '',
		url: n.url,
		author: n.author?.login ?? 'ghost',
		authorAvatar: n.author?.avatarUrl ?? null,
		authorIsBot: isBotAuthor(n.author),
		authorAssociation: n.authorAssociation ?? null,
		createdAt: n.createdAt,
		updatedAt: n.updatedAt,
		state: itemState(n),
		closedAt: n.closedAt ?? null,
		closeReason: closeReasonOf(n),
		draft: !!n.isDraft,
		labels: (n.labels?.nodes ?? []).map((l: Node) => ({ name: l.name, color: l.color })),
		assignees: (n.assignees?.nodes ?? []).map((a: Node) => a.login),
		comments: n.comments?.totalCount ?? 0,
		commits: pr ? (n.commits?.totalCount ?? 0) : 0,
		lastComment: c ? toComment(c) : null,
		previousComment: previous ? toComment(previous) : null,
		body: bodyExcerpt(n.bodyText),
		ci: pr ? ((commit?.statusCheckRollup?.state as CiState | undefined) ?? null) : null,
		reviewDecision: pr ? (n.reviewDecision ?? null) : null,
		mergeable: pr ? (n.mergeable ?? null) : null,
		additions: n.additions ?? 0,
		deletions: n.deletions ?? 0,
		lastCommitAt: commit?.committedDate ?? null,
		reviewRequests: (n.reviewRequests?.nodes ?? [])
			.map((r: Node) => reviewer(r.requestedReviewer))
			.filter((r: { name: string }) => r.name),
		requestEvents: (n.requestEvents?.nodes ?? [])
			.filter((e: Node) => e?.createdAt && e.requestedReviewer)
			.map((e: Node) => ({ at: e.createdAt, ...reviewer(e.requestedReviewer) })),
		mentionedAt: newestMentionOf(n, me),
		teamMentions: teamMentionsOf(n, recentComments, me),
		myReview: mine?.submittedAt ? { at: mine.submittedAt, state: mine.state } : null,
		latestReview: latest
			? {
					author: latest.author?.login ?? 'ghost',
					authorIsBot: isBotAuthor(latest.author),
					at: latest.submittedAt,
					state: latest.state
				}
			: null,
		verdicts: (n.verdicts?.nodes ?? [])
			.filter((v: Node) => v?.author?.login && v.submittedAt)
			.map((v: Node) => ({ by: v.author.login, at: v.submittedAt, state: v.state })),
		openThreads: pr
			? (n.reviewThreads?.nodes ?? []).filter((t: Node) => t && t.isResolved === false).length
			: 0,
		...(pr && { stackBelowNearestFirst: openPrsBelowInStack(n) })
	};
}

const isDeletedOrNoAccess = (node: Node | null | undefined, errors: GraphqlError[]) =>
	(node === null && !errors.length) ||
	(errors.length > 0 &&
		errors.every(isNoAccess) &&
		errors.every((error) => !!error.path?.length && error.path.length <= 2));

// ---------------------------------------------------------------------------
// Teams and dashboard searches.

export async function fetchTeams(
	token: string,
	login: string,
	budget?: CallBudget
): Promise<{ teams: TeamDTO[]; error?: string }> {
	const query = `query($login: String!) {
  viewer { organizations(first: 50) { nodes { login teams(first: 100, userLogins: [$login]) { nodes { combinedSlug name } } } } }
}`;
	const result = await graphql(token, query, { login }, budget);
	if (!result.ok) return { teams: [], error: `GitHub returned ${result.status} for your teams.` };
	const teams: TeamDTO[] = [];
	for (const org of result.data?.viewer?.organizations?.nodes ?? []) {
		for (const t of org?.teams?.nodes ?? [])
			teams.push({ slug: t.combinedSlug, name: t.name, org: org.login });
	}
	teams.sort((a, b) => a.slug.localeCompare(b.slug));
	return {
		teams,
		error: hasGraphqlErrorAt(result.errors, ['viewer']) ? result.errors[0].message : undefined
	};
}

/** GitHub's answers when a request took too long (it stops after about 10 seconds). */
const TIMED_OUT = new Set([502, 504]);

interface BatchedRead<T> {
	size: number;
	build: (chunk: T[]) => { query: string; variables: Record<string, unknown> };
	use: (chunk: T[], data: Record<string, Node | null> | undefined, errors: GraphqlError[]) => void;
	failed: (chunk: T[], error: string) => void;
}

/**
 * Send items in GraphQL requests of `size`. A request that GitHub stopped (too slow) is sent
 * again in two halves, down to one item. `use` reads each answer; `failed` gets the rest.
 */
async function inRequests<T>(
	token: string,
	items: T[],
	{ size, build, use, failed }: BatchedRead<T>,
	budget?: CallBudget
): Promise<void> {
	async function ask(chunk: T[]): Promise<void> {
		const { query, variables } = build(chunk);
		const result = await graphql<Record<string, Node | null>>(
			token,
			query,
			variables,
			budget
		).catch(() => null);
		if (!result || result.status === NO_CALL_LEFT)
			return failed(chunk, 'GitHub did not answer. Hush tries again on the next refresh.');
		const tookTooLong = TIMED_OUT.has(result.status);
		if (tookTooLong && chunk.length > 1 && budget?.open !== false) {
			const half = Math.ceil(chunk.length / 2);
			await ask(chunk.slice(0, half));
			await ask(chunk.slice(half));
			return;
		}
		if (tookTooLong)
			return failed(chunk, 'GitHub took too long to answer. Hush tries again on the next refresh.');
		if (!result.ok) return failed(chunk, githubStatusMessage(result.status));
		use(chunk, result.data, result.errors);
	}
	const chunks: T[][] = [];
	for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
	await Promise.all(chunks.map(ask));
}

const SEARCH_CHUNK = 3;
const DETAILS_CHUNK = 8;
const COUNTS_CHUNK = 10;

export type SightingDetail = 'fingerprint' | 'id';

export const SIGHTING_FIELDS: Record<SightingDetail, string> = {
	fingerprint: `__typename
  ... on PullRequest { id updatedAt mergeable reviewDecision statusCheckRollup { state } }
  ... on Issue { id updatedAt }`,
	id: `__typename
  ... on PullRequest { id updatedAt }
  ... on Issue { id updatedAt }`
};

const fingerprintOf = (n: Node): Fingerprint => ({
	id: n.id,
	updatedAt: n.updatedAt,
	ci: n.statusCheckRollup?.state ?? null,
	reviewDecision: n.reviewDecision ?? null,
	mergeable: n.mergeable ?? null
});

export const sightingOf = (
	nodes: (Node | null)[],
	truncated: boolean,
	error?: string
): SourceRead => ({
	outcome: 'ok',
	window: { candidates: nodes.flatMap((n) => (n?.id ? [fingerprintOf(n)] : [])), truncated },
	error
});

export async function readSearches(
	token: string,
	specs: SourceSpec[],
	budget?: CallBudget,
	detail: SightingDetail = 'fingerprint'
): Promise<Map<string, SourceRead>> {
	const reads = new Map<string, SourceRead>();
	await inRequests(
		token,
		specs,
		{
			size: SEARCH_CHUNK,
			build: (chunk) => ({
				query: `query(${chunk.map((_, j) => `$q${j}: String!`).join(', ')}) {\n${chunk
					.map(
						(_, j) =>
							`s${j}: search(type: ISSUE, query: $q${j}, first: ${SOURCE_RESULTS_MAX}) { nodes { ${SIGHTING_FIELDS[detail]} } }`
					)
					.join('\n')}\n}`,
				variables: Object.fromEntries(chunk.map((spec, j) => [`q${j}`, newestFirst(spec.query)]))
			}),
			use: (chunk, data, errors) => {
				const failures = errors.filter((error) => !hidesOneItem(error));
				const hidden = errors.filter(hidesOneItem);
				chunk.forEach(({ id }, j) => {
					const nodes: (Node | null)[] | undefined = data?.[`s${j}`]?.nodes;
					const failure = graphqlErrorAt(failures, [`s${j}`]);
					const itemHidden = graphqlErrorAt(hidden, [`s${j}`]);
					reads.set(
						id,
						nodes && !failure
							? sightingOf(nodes, nodes.length >= SOURCE_RESULTS_MAX, itemHidden?.message)
							: {
									outcome: 'failed',
									error:
										failure?.message ?? 'GitHub did not return this search. Hush tries again later.'
								}
					);
				});
			},
			failed: (chunk, error) =>
				chunk.forEach(({ id }) => reads.set(id, { outcome: 'failed', error }))
		},
		budget
	);
	return reads;
}

export async function searchCounts(token: string, queries: string[]): Promise<(number | null)[]> {
	const counts = new Map<string, number>();
	await inRequests(token, [...new Set(queries)], {
		size: COUNTS_CHUNK,
		build: (chunk) => ({
			query: `query(${chunk.map((_, j) => `$q${j}: String!`).join(', ')}) {\n${chunk
				.map((_, j) => `c${j}: search(type: ISSUE, query: $q${j}, first: 0) { issueCount }`)
				.join('\n')}\n}`,
			variables: Object.fromEntries(chunk.map((q, j) => [`q${j}`, q]))
		}),
		use: (chunk, data) =>
			chunk.forEach((q, j) => {
				const count: number | undefined = data?.[`c${j}`]?.issueCount;
				if (count !== undefined) counts.set(q, count);
			}),
		failed: () => {}
	});
	return queries.map((q) => counts.get(q) ?? null);
}

export interface ItemReads {
	read: SubjectFacts[];
	inaccessible: string[];
	failed: string[];
}

export async function fetchItems(
	token: string,
	me: string,
	ids: string[],
	budget?: CallBudget
): Promise<ItemReads> {
	const reads: ItemReads = { read: [], inaccessible: [], failed: [] };
	await inRequests(
		token,
		ids,
		{
			size: DETAILS_CHUNK,
			build: (chunk) => ({
				query: `query($me: String!, $ids: [ID!]!) { nodes(ids: $ids) { __typename ...P ...I } }\n${SUBJECT_FIELDS}`,
				variables: { me, ids: chunk }
			}),
			use: (chunk, data, errors) => {
				const nodes = (data?.nodes as unknown as (Node | null)[] | undefined) ?? [];
				chunk.forEach((id, index) => {
					const node = nodes[index];
					const errorsHere = errors.filter((error) => hasGraphqlErrorAt([error], ['nodes', index]));
					if (node?.id && !errorsHere.length) reads.read.push(toSubject(node, me));
					else if (data && isDeletedOrNoAccess(node, errorsHere)) reads.inaccessible.push(id);
					else reads.failed.push(id);
				});
			},
			failed: (chunk) => reads.failed.push(...chunk)
		},
		budget
	);
	return reads;
}

// ---------------------------------------------------------------------------
// Peek: one PR or issue with its description, checks, and latest comments. About 1 point.

const PEEK_TIMELINE_PAGE = 25;
const PEEK_LABELS = 100;
const PEEK_LINKED = 10;

const PERSON = `login avatarUrl(size: 48) __typename`;

const COMMENT_ENTRY = `... on IssueComment { author { ${PERSON} } body bodyHTML viewerDidAuthor viewerCanUpdate createdAt url ${REACTION_FIELDS} }`;
const REVIEW_ENTRY = `... on PullRequestReview { author { ${PERSON} } body bodyHTML viewerDidAuthor viewerCanUpdate state submittedAt createdAt url comments { totalCount } ${REACTION_FIELDS} }`;
const PR_TIMELINE = {
	types: 'ISSUE_COMMENT, PULL_REQUEST_REVIEW',
	entries: `${COMMENT_ENTRY} ${REVIEW_ENTRY}`
};
const ISSUE_TIMELINE = { types: 'ISSUE_COMMENT', entries: COMMENT_ENTRY };

const peekTimeline = (
	timeline: { types: string; entries: string },
	cursorArgument = ''
) => `timelineItems(last: ${PEEK_TIMELINE_PAGE}${cursorArgument}, itemTypes: [${timeline.types}]) {
        filteredCount
        pageInfo { hasPreviousPage startCursor }
        nodes { __typename ${timeline.entries} }
      }`;

const PEEK_OLDER_QUERY = `query($o: String!, $r: String!, $n: Int!, $before: String!) {
  repository(owner: $o, name: $r) { issueOrPullRequest(number: $n) {
    __typename
    ... on PullRequest { ${peekTimeline(PR_TIMELINE, ', before: $before')} }
    ... on Issue { ${peekTimeline(ISSUE_TIMELINE, ', before: $before')} }
  } }
}`;

// The peek also asks for fragments P and I, so each peek refreshes the stored facts too.
const PEEK_QUERY = `query($me: String!, $o: String!, $r: String!, $n: Int!) {
  repository(owner: $o, name: $r) { issueOrPullRequest(number: $n) {
    __typename ...P ...I
    ... on PullRequest {
      id number title url state isDraft merged createdAt body bodyHTML additions deletions changedFiles
      baseRefName headRefName headRefOid headRepository { nameWithOwner } reviewDecision mergeable mergeStateStatus locked
      ${REACTION_FIELDS}
      viewerDidAuthor viewerCanClose viewerCanReopen viewerCanUpdate viewerCanMergeAsAdmin viewerCanUpdateBranch
      viewerCanEnableAutoMerge viewerCanDisableAutoMerge autoMergeRequest { mergeMethod }
      repository { nameWithOwner viewerPermission mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed deleteBranchOnMerge }
      author { ${PERSON} }
      peekLabels: labels(first: ${PEEK_LABELS}) { nodes { name color } }
      assignees(first: 10) { nodes { ${PERSON} } }
      latestOpinionatedReviews(first: 20) { nodes { state author { ${PERSON} } } }
      viewerLatestReview { submittedAt commit { oid } }
      ${THREAD_STATES}
      reviewRequests(first: 20) { nodes { requestedReviewer { __typename ... on User { login avatarUrl(size: 48) } ... on Bot { login avatarUrl(size: 48) } ... on Mannequin { login avatarUrl(size: 48) } ... on Team { name combinedSlug avatarUrl(size: 48) } } } }
      closingIssuesReferences(first: ${PEEK_LINKED}) { nodes { number title state repository { nameWithOwner } } }
      commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 100) {
        totalCount
        nodes {
          __typename
          ... on CheckRun { name status conclusion detailsUrl databaseId checkSuite { app { databaseId } workflowRun { databaseId workflow { databaseId } } } }
          ... on StatusContext { context state targetUrl createdAt }
        }
      } } } } }
      ${peekTimeline(PR_TIMELINE)}
    }
    ... on Issue {
      id number title url state createdAt body bodyHTML locked ${REACTION_FIELDS}
      viewerDidAuthor viewerCanClose viewerCanReopen viewerCanUpdate
      repository { nameWithOwner viewerPermission }
      author { ${PERSON} }
      peekLabels: labels(first: ${PEEK_LABELS}) { nodes { name color } }
      assignees(first: 10) { nodes { ${PERSON} } }
      closedByPullRequestsReferences(first: ${PEEK_LINKED}, includeClosedPrs: true) {
        nodes { number title state isDraft merged repository { nameWithOwner } }
      }
      ${peekTimeline(ISSUE_TIMELINE)}
    }
  } }
}
${SUBJECT_FIELDS}`;

const person = (a: Node | null | undefined): PeekPerson => ({
	login: a?.login ?? 'ghost',
	avatar: a?.avatarUrl ?? null,
	bot: isBotAuthor(a)
});

const linkedItem =
	(kind: DashKind) =>
	(n: Node): LinkedItem => ({
		kind,
		repo: n.repository?.nameWithOwner ?? '',
		number: n.number,
		title: n.title,
		state: itemState(n),
		draft: !!n.isDraft
	});

const PEEK_AVATAR_SIZE = '48';

export interface RestFullMediaTimelineEntry {
	node_id: string;
	html_url: string;
	body_html?: string;
	body?: string;
	created_at?: string;
	submitted_at?: string;
	state?: PeekEntry['state'];
	user: { login: string; avatar_url: string; type: string } | null;
}

function restAvatar(url: string): string {
	const sized = new URL(url);
	sized.searchParams.set('s', PEEK_AVATAR_SIZE);
	return sized.toString();
}

export function peekEntryFromRest(
	type: PeekEntry['type'],
	j: RestFullMediaTimelineEntry,
	now = new Date()
): PeekEntry {
	return {
		type,
		id: j.node_id,
		author: {
			login: j.user?.login ?? 'ghost',
			avatar: j.user ? restAvatar(j.user.avatar_url) : null,
			bot: j.user?.type === 'Bot' || isBot(j.user?.login)
		},
		at: j.submitted_at ?? j.created_at ?? now.toISOString(),
		url: j.html_url,
		html: j.body_html ?? '',
		body: j.body ?? '',
		canEdit: typeof j.body === 'string',
		canUpdate: typeof j.body === 'string',
		...(type === 'review' ? { state: j.state ?? 'COMMENTED', inline: 0 } : {}),
		reactions: { id: j.node_id, canReact: true, groups: [] }
	};
}

export async function fetchPeekOlder(
	token: string,
	owner: string,
	repo: string,
	number: number,
	before: string
): Promise<PeekTimelinePage | null> {
	const result = await graphql(token, PEEK_OLDER_QUERY, { o: owner, r: repo, n: number, before });
	if (!result.ok) throw new GitHubError(result.status, githubStatusMessage(result.status));
	const n: Node | null | undefined = result.data?.repository?.issueOrPullRequest;
	if (!n?.timelineItems) {
		if (result.errors.length) throw new GitHubError(502, result.errors[0].message);
		return null;
	}
	return peekTimelinePage(n.timelineItems);
}

function checkState(n: Node): CheckState {
	if (n.__typename === 'StatusContext') return ciWord(n.state as CiState) ?? 'failure';
	if (n.status !== 'COMPLETED') return 'pending';
	switch (n.conclusion) {
		case 'SUCCESS':
			return 'success';
		case 'NEUTRAL':
		case 'SKIPPED':
		case 'STALE':
			return 'neutral';
		default:
			return 'failure';
	}
}

function stateOfChecks(checks: { state: CheckState }[]): CiState {
	if (checks.some((c) => c.state === 'failure')) return 'FAILURE';
	if (checks.some((c) => c.state === 'pending')) return 'PENDING';
	return 'SUCCESS';
}

const CHECK_ORDER: Record<CheckState, number> = { failure: 0, pending: 1, neutral: 2, success: 3 };

function peekTimelinePage(timeline: Node | null | undefined): PeekTimelinePage {
	const items: PeekEntry[] = (timeline?.nodes ?? [])
		.filter((t: Node) => t?.__typename)
		.map((t: Node) =>
			t.__typename === 'PullRequestReview'
				? {
						type: 'review',
						id: t.id,
						author: person(t.author),
						at: t.submittedAt ?? t.createdAt,
						url: t.url,
						html: t.bodyHTML ?? '',
						body: t.body ?? '',
						canEdit: !!t.viewerDidAuthor && !!t.viewerCanUpdate && !!t.body?.trim(),
						canUpdate: !!t.viewerCanUpdate,
						state: t.state,
						inline: t.comments?.totalCount ?? 0,
						reactions: reactionsOf(t)
					}
				: {
						type: 'comment',
						id: t.id,
						author: person(t.author),
						at: t.createdAt,
						url: t.url,
						html: t.bodyHTML ?? '',
						body: t.body ?? '',
						canEdit: !!t.viewerDidAuthor && !!t.viewerCanUpdate,
						canUpdate: !!t.viewerCanUpdate,
						reactions: reactionsOf(t)
					}
		);
	const pageInfo = timeline?.pageInfo;
	return { items, before: pageInfo?.hasPreviousPage ? (pageInfo.startCursor ?? null) : null };
}

export async function runsAwaitingApproval(
	token: string,
	repo: string,
	headOid: string
): Promise<number[]> {
	const res = await gh(
		token,
		`/repos/${repo}/actions/runs?head_sha=${headOid}&status=action_required&per_page=100`
	);
	if (!res.ok) throw new GitHubError(res.status, githubStatusMessage(res.status));
	const answer = (await res.json()) as { workflow_runs?: { id: number }[] };
	return (answer.workflow_runs ?? []).map((run) => run.id);
}

/**
 * Fetch one PR or issue for the peek panel, with its facts for the store. Returns null when it
 * does not exist or is hidden.
 */
export async function fetchPeek(
	token: string,
	me: string,
	owner: string,
	repo: string,
	number: number
): Promise<{ peek: PeekDTO; subject: SubjectFacts | null } | null> {
	const result = await graphql(token, PEEK_QUERY, { me, o: owner, r: repo, n: number });
	if (!result.ok) throw new GitHubError(result.status, githubStatusMessage(result.status));
	const n: Node | null | undefined = result.data?.repository?.issueOrPullRequest;
	if (!n) {
		if (result.errors.length && result.data?.repository !== null)
			throw new GitHubError(502, result.errors[0].message);
		return null;
	}
	const pr = n.__typename === 'PullRequest';
	const parsedSubject = toSubject(n, me);
	const subject = hasGraphqlErrorAt(result.errors, ['repository', 'issueOrPullRequest'])
		? null
		: parsedSubject;
	const page = peekTimelinePage(n.timelineItems);
	const base: PeekDTO = {
		kind: pr ? 'pr' : 'issue',
		number: n.number,
		title: n.title,
		url: n.url,
		repo: n.repository?.nameWithOwner ?? `${owner}/${repo}`,
		state: itemState(n),
		draft: !!n.isDraft,
		author: person(n.author),
		authorAssociation: n.authorAssociation ?? null,
		createdAt: n.createdAt,
		body: n.body ?? '',
		html: n.bodyHTML ?? '',
		reactions: reactionsOf(n),
		labels: (n.peekLabels?.nodes ?? []).map((l: Node) => ({ name: l.name, color: l.color })),
		assignees: (n.assignees?.nodes ?? []).map(person),
		linked: pr
			? (n.closingIssuesReferences?.nodes ?? []).filter(Boolean).map(linkedItem('issue'))
			: (n.closedByPullRequestsReferences?.nodes ?? []).filter(Boolean).map(linkedItem('pr')),
		timeline: { total: n.timelineItems?.filteredCount ?? page.items.length, ...page },
		can: {
			id: n.id,
			author: !!n.viewerDidAuthor,
			close: !!n.viewerCanClose,
			reopen: !!n.viewerCanReopen,
			update: !!n.viewerCanUpdate,
			comment: !n.locked || hasWritePermission(n.repository?.viewerPermission),
			permission: n.repository?.viewerPermission ?? null
		}
	};
	if (!pr) return { peek: base, subject };

	const rollup = n.commits?.nodes?.[0]?.commit?.statusCheckRollup;
	const latestChecks: Node[] = latestRunOfEachCheck<Node>(
		(rollup?.contexts?.nodes ?? []).filter((c: Node) => c?.__typename),
		(c) =>
			c.__typename === 'CheckRun'
				? {
						check: c.name,
						source: `run ${c.checkSuite?.app?.databaseId} ${c.checkSuite?.workflowRun?.workflow?.databaseId}`,
						attempt: c.checkSuite?.workflowRun?.databaseId ?? c.databaseId ?? 0
					}
				: { check: c.context, source: 'status', attempt: Date.parse(c.createdAt) || 0 }
	);
	const checks = latestChecks
		.map((c: Node) => ({
			name: c.__typename === 'CheckRun' ? c.name : c.context,
			state: checkState(c),
			url: (c.__typename === 'CheckRun' ? c.detailsUrl : c.targetUrl) ?? null
		}))
		.sort(
			(a: { state: CheckState }, b: { state: CheckState }) =>
				CHECK_ORDER[a.state] - CHECK_ORDER[b.state]
		);
	const rollupState = (rollup?.state as CiState | undefined) ?? null;
	const listedTotal: number = rollup?.contexts?.totalCount ?? checks.length;
	const everyCheckListed =
		checks.length > 0 && listedTotal <= (rollup?.contexts?.nodes?.length ?? 0);
	const r = n.repository ?? {};
	const failedRuns = [
		...new Set<number>(
			latestChecks
				.filter((c: Node) => c.__typename === 'CheckRun' && checkState(c) === 'failure')
				.map((c: Node) => c.checkSuite?.workflowRun?.databaseId)
				.filter((id: unknown): id is number => typeof id === 'number')
		)
	];
	const isOpen = n.state === 'OPEN';
	const [stack, waitingRuns] = await Promise.all([
		isOpen
			? readStack(token, `${owner}/${repo}`, {
					number: n.number,
					head: n.headRefName,
					base: n.baseRefName,
					defaultBranch: r.defaultBranchRef?.name ?? ''
				}).catch(() => null)
			: NO_STACK,
		isOpen && hasWritePermission(r.viewerPermission)
			? runsAwaitingApproval(token, `${owner}/${repo}`, n.headRefOid).catch(() => [])
			: []
	]);
	base.can.pr = {
		headOid: n.headRefOid,
		mergeState: n.mergeStateStatus ?? 'UNKNOWN',
		methods: [
			...(r.squashMergeAllowed ? ['SQUASH' as const] : []),
			...(r.mergeCommitAllowed ? ['MERGE' as const] : []),
			...(r.rebaseMergeAllowed ? ['REBASE' as const] : [])
		],
		mergeAsAdmin: !!n.viewerCanMergeAsAdmin,
		updateBranch: !!n.viewerCanUpdateBranch,
		headBranchDeletable:
			stack !== null &&
			hushCanDeleteHeadBranch({
				repo: r.nameWithOwner ?? `${owner}/${repo}`,
				head: n.headRefName,
				headRepo: n.headRepository?.nameWithOwner ?? null,
				defaultBranch: r.defaultBranchRef?.name ?? '',
				repoDeletesHeadBranches: !!r.deleteBranchOnMerge
			}),
		autoMerge: {
			on: !!n.autoMergeRequest,
			method: n.autoMergeRequest?.mergeMethod ?? null,
			canEnable: !!n.viewerCanEnableAutoMerge,
			canDisable: !!n.viewerCanDisableAutoMerge
		},
		failedRuns,
		runsAwaitingApproval: waitingRuns.length,
		stack: stack ?? NO_STACK
	};
	const peek: PeekDTO = {
		...base,
		pr: {
			base: n.baseRefName,
			head: n.headRefName,
			headRepo: n.headRepository?.nameWithOwner ?? null,
			additions: n.additions ?? 0,
			deletions: n.deletions ?? 0,
			files: n.changedFiles ?? 0,
			openThreads: parsedSubject.openThreads,
			reviewDecision: n.reviewDecision ?? null,
			mergeable: n.mergeable ?? null,
			reviews: (n.latestOpinionatedReviews?.nodes ?? []).map((r: Node) => ({
				who: person(r.author),
				state: r.state
			})),
			requested: (n.reviewRequests?.nodes ?? [])
				.map((r: Node) => r.requestedReviewer)
				.filter((r: Node | null) => r?.login || r?.name)
				.map((r: Node) => ({
					name: r.login ?? r.name,
					team: r.__typename === 'Team',
					slug: r.combinedSlug ?? null,
					avatar: r.avatarUrl ?? null
				})),
			ci: everyCheckListed ? stateOfChecks(checks) : rollupState,
			checks,
			checksTotal: everyCheckListed ? checks.length : listedTotal,
			lastReview: n.viewerLatestReview?.commit?.oid
				? { oid: n.viewerLatestReview.commit.oid, at: n.viewerLatestReview.submittedAt }
				: null
		}
	};
	return { peek, subject };
}
