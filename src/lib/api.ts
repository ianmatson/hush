import { hc, type ClientResponse } from 'hono/client';
import type { SuccessStatusCode } from 'hono/utils/http-status';
import type { AppType } from '../../.api-types/worker/index';
import type { SnoozeChoice } from '$lib/shared/item-snooze';
import type { Snapshot } from '$lib/shared/changes';
import type { CategoryPin } from '$lib/shared/categories';
import type { DashKind, MergeMethod, ReactionContent, Settings } from '$lib/shared/types';
import type { GhActionId } from '$lib/shared/actions';
import type { ProjectEdit } from '$lib/shared/projects';
import type { ItemFieldEdit } from '$lib/shared/item-fields';
import type { ItemRef } from '$lib/shared/item-page';
import type { SettingsPatch } from '$lib/shared/settings-schema';
import type {
	CommentTarget,
	CommitDiff,
	CompareResult,
	PullFile,
	ReviewEvent,
	ReviewThreads
} from '$lib/shared/diff';

export class ApiError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}

// The typed client: paths, inputs, and outputs come from the Worker's routes (worker/index.ts →
// AppType, emitted as declarations by `pnpm types:api`). A route that changes shape is a type error
// here and in the pages that use it.
const client = hc<AppType>('/');

/** The body of a successful (2xx) answer. */
type Success<R> =
	R extends ClientResponse<infer T, infer S, infer _F>
		? S extends SuccessStatusCode
			? T
			: never
		: never;

/** Await a request: the success body, or an ApiError with the server's message. */
async function ok<R extends ClientResponse<unknown, number, string>>(
	request: Promise<R>
): Promise<Success<R>> {
	const res = await request;
	const data = await res.json().catch(() => ({}));
	if (!res.ok)
		throw new ApiError(
			res.status,
			(data as { error?: string }).error ?? `Request failed (${res.status})`
		);
	return data as Success<R>;
}

function repoParam(repo: string) {
	const [owner, name] = repo.split('/');
	return { owner, repo: name };
}

function itemParam(repo: string, number: number) {
	return { ...repoParam(repo), number: String(number) };
}

export const api = {
	me: () => ok(client.api.me.$get()),
	/** An action on GitHub (approve, comment, merge…); the server reads the PR or issue again. */
	ghAction: (a: {
		repo: string;
		number: number;
		action: GhActionId;
		body?: string;
		method?: MergeMethod;
		deleteBranch?: boolean;
		sha?: string;
		runs?: number[];
		id?: string;
	}) => ok(client.api.actions.$post({ json: a })),
	editComment: (id: string, body: string) =>
		ok(client.api.comments.edit.$post({ json: { id, body } })),
	toggleTask: (task: {
		id: string;
		fingerprint: string;
		index: number;
		count: number;
		checked: boolean;
	}) => ok(client.api.tasks.toggle.$post({ json: task })),
	suggest: (repo: string, kind: 'user' | 'ref', q: string, from: string) =>
		ok(client.api.suggest.$get({ query: { repo, kind, q, from } })),
	react: (id: string, content: ReactionContent, add: boolean) =>
		ok(client.api.reactions.$post({ json: { id, content, add } })),
	attach: (repo: string, file: File, name: string) =>
		ok(
			client.api.attachments.$post(
				{ query: { repo, name, type: file.type } },
				{ headers: { 'Content-Type': 'application/octet-stream' }, init: { body: file } }
			)
		),
	/** Use your own GitHub token in place of the one from Sign in with GitHub. */
	setToken: (token: string) => ok(client.api.account.token.$put({ json: { token } })),
	/** The orgs your GitHub sign-in can see (GitHub omits orgs that have not approved Hush). */
	orgs: () => ok(client.api.account.orgs.$get()),
	webhooks: (refresh = false) =>
		ok(client.api.account.webhooks.$get({ query: refresh ? { refresh: '1' } : {} })),
	logout: () => ok(client.api.auth.logout.$post()),
	deleteAccount: () => ok(client.api.account.$delete()),
	sync: () => ok(client.api.sync.$post()),
	/** You looked at these PRs or issues ("owner/repo#123"). */
	seen: (marks: { itemId: string; revision: number; baseline: Snapshot }[]) =>
		ok(client.api.seen.$post({ json: { marks } })),
	unseen: (ids: string[]) => ok(client.api.unseen.$post({ json: { ids } })),
	saveSettings: (s: SettingsPatch) =>
		ok(client.api.settings.$put({ json: s as Partial<Settings> })),
	/** Replace all your changes (settings.json, import): the rest goes back to defaults. */
	replaceSettings: (s: SettingsPatch) =>
		ok(client.api.settings.all.$put({ json: s as Partial<Settings> })),
	vapidKey: () => ok(client.api.push['vapid-key'].$get()),
	subscriptions: () => ok(client.api.push.subscriptions.$get()),
	subscribe: (sub: PushSubscriptionJSON, label: string) =>
		ok(
			client.api.push.subscribe.$post({
				json: { endpoint: sub.endpoint, keys: sub.keys as { p256dh: string; auth: string }, label }
			})
		),
	unsubscribe: (endpoint: string) => ok(client.api.push.unsubscribe.$post({ json: { endpoint } })),
	testPush: () => ok(client.api.push.test.$post()),
	slack: () => ok(client.api.slack.$get()),
	disconnectSlack: () => ok(client.api.slack.$delete()),
	testSlack: () => ok(client.api.slack.test.$post()),
	disconnectSlackMentions: () => ok(client.api.slack.mentions.$delete()),
	slackMentions: (repo: string, number: number, kind: DashKind, cursor?: string) =>
		ok(
			client.api.slack.mentions[':owner'][':repo'][':number'].$get({
				param: itemParam(repo, number),
				query: cursor ? { kind, cursor } : { kind }
			})
		),
	countSearch: (q: string) => ok(client.api.searches.count.$get({ query: { q } })),
	searchItems: (q: string) => ok(client.api.searches.items.$get({ query: { q } })),
	items: () => ok(client.api.items.$get()),
	snoozeItems: (ids: string[], choice: SnoozeChoice) =>
		ok(client.api.items.snooze.$post({ json: { ids, ...choice } })),
	unsnoozeItems: (ids: string[]) => ok(client.api.items.unsnooze.$post({ json: { ids } })),
	pinItems: (ids: string[], pin: CategoryPin) =>
		ok(client.api.items.pin.$post({ json: { ids, ...pin } })),
	reevaluateItems: () => ok(client.api.items.reevaluate.$post()),
	muteItems: (ids: string[]) => ok(client.api.items.mute.$post({ json: { ids } })),
	teams: (refresh = false) => ok(client.api.teams.$get({ query: refresh ? { refresh: '1' } : {} })),
	recheck: (repo: string, number: number) =>
		ok(client.api.recheck.$post({ json: { repo, number } })),
	peek: (repo: string, number: number) =>
		ok(client.api.peek[':owner'][':repo'][':number'].$get({ param: itemParam(repo, number) })),
	peekOlder: (repo: string, number: number, before: string) =>
		ok(
			client.api.peek[':owner'][':repo'][':number'].older.$get({
				param: itemParam(repo, number),
				query: { before }
			})
		),
	pullFilesPage: async (repo: string, number: number, head: string, page: number) => {
		const files: unknown = await ok(
			client.api.diff[':owner'][':repo'][':number'].$get({
				param: itemParam(repo, number),
				query: { page: String(page), head }
			})
		);
		return files as PullFile[];
	},
	compareCommits: async (repo: string, number: number, base: string, head: string) => {
		const result: unknown = await ok(
			client.api.diff[':owner'][':repo'][':number'].compare.$get({
				param: itemParam(repo, number),
				query: { base, head }
			})
		);
		return result as CompareResult;
	},
	pullCommits: (repo: string, number: number) =>
		ok(
			client.api.diff[':owner'][':repo'][':number'].commits.$get({
				param: itemParam(repo, number)
			})
		),
	commitDiff: async (repo: string, number: number, sha: string) => {
		const result: unknown = await ok(
			client.api.diff[':owner'][':repo'][':number'].commit[':sha'].$get({
				param: { ...itemParam(repo, number), sha }
			})
		);
		return result as CommitDiff;
	},
	fileText: (repo: string, number: number, blob: string) =>
		ok(
			client.api.diff[':owner'][':repo'][':number'].file.$get({
				param: itemParam(repo, number),
				query: { blob }
			})
		),
	viewedFiles: (repo: string, number: number) =>
		ok(
			client.api.diff[':owner'][':repo'][':number'].viewed.$get({
				param: itemParam(repo, number)
			})
		),
	reviewThreads: async (repo: string, number: number) => {
		const result: unknown = await ok(
			client.api.diff[':owner'][':repo'][':number'].threads.$get({
				param: itemParam(repo, number)
			})
		);
		return result as ReviewThreads;
	},
	replyToThread: (item: ItemRef, threadId: string, body: string) =>
		ok(client.api.diff.threads.reply.$post({ json: { ...item, threadId, body } })),
	addLineComment: (
		pull: ItemRef & { pullRequestId: string; commitOid: string },
		target: CommentTarget,
		body: string,
		single: boolean
	) => ok(client.api.diff.comment.$post({ json: { ...pull, ...target, body, single } })),
	submitReview: (item: ItemRef, reviewId: string, event: ReviewEvent, body: string) =>
		ok(client.api.diff.review.submit.$post({ json: { ...item, reviewId, event, body } })),
	discardReview: (item: ItemRef, reviewId: string) =>
		ok(client.api.diff.review.discard.$post({ json: { ...item, reviewId } })),
	editReviewComment: (item: ItemRef, commentId: string, body: string) =>
		ok(client.api.diff.comment.edit.$post({ json: { ...item, commentId, body } })),
	deleteReviewComment: (item: ItemRef, commentId: string) =>
		ok(client.api.diff.comment.delete.$post({ json: { ...item, commentId } })),
	setThreadResolved: (item: ItemRef, threadId: string, resolved: boolean) =>
		ok(client.api.diff.threads.resolve.$post({ json: { ...item, threadId, resolved } })),
	setFileViewed: (pullRequestId: string, path: string, viewed: boolean) =>
		ok(client.api.diff.viewed.$post({ json: { pullRequestId, path, viewed } })),
	projects: (repo: string, number: number) =>
		ok(client.api.projects[':owner'][':repo'][':number'].$get({ param: itemParam(repo, number) })),
	editProject: (edit: ProjectEdit) => ok(client.api.projects.item.$post({ json: edit })),
	repoLabels: (repo: string, q: string) =>
		ok(
			client.api['item-fields'][':owner'][':repo'].labels.$get({
				param: repoParam(repo),
				query: { q }
			})
		),
	assignableUsers: (repo: string, q: string) =>
		ok(
			client.api['item-fields'][':owner'][':repo'].assignees.$get({
				param: repoParam(repo),
				query: { q }
			})
		),
	reviewerCandidates: (repo: string, q: string) =>
		ok(
			client.api['item-fields'][':owner'][':repo'].reviewers.$get({
				param: repoParam(repo),
				query: { q }
			})
		),
	editItemField: (edit: ItemFieldEdit) => ok(client.api['item-fields'].$post({ json: edit })),
	alerts: () => ok(client.api.alerts.$get()),
	feeds: () => ok(client.api.feeds.$get()),
	/** Turn on a feed: 'v:<view id>' or 'c:<category id>'. */
	feedOn: (view: string) => ok(client.api.feeds[':view'].$put({ param: { view } })),
	feedOff: (view: string) => ok(client.api.feeds[':view'].$delete({ param: { view } })),
	sessions: () => ok(client.api.account.sessions.$get()),
	endSession: (id: string) => ok(client.api.account.sessions[':id'].$delete({ param: { id } })),
	/** Sign out every other browser. */
	endOtherSessions: () => ok(client.api.account.sessions.$delete())
};
