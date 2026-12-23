import {
	QueryCache,
	QueryClient,
	infiniteQueryOptions,
	keepPreviousData,
	partialMatchKey,
	queryOptions,
	type QueryKey
} from '@tanstack/svelte-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { browser } from '$app/environment';
import { live } from '$lib/live-state.svelte';
import { DRAFTS_KEY } from '$lib/drafts';
import { awaitsMergeState } from '$lib/shared/actions';
import { MINUTE_MS, SECOND_MS } from '$lib/shared/durations';
import { fileLinesOf, pullFilePageCount } from '$lib/shared/diff';
import { searchError } from '$lib/shared/item-views';
import { keepLoadedOlder } from '$lib/shared/peek-timeline';
import { api, ApiError } from '$lib/api';
import { mcpApi } from '$lib/mcp-api';
import { withUnsavedSettings } from '$lib/unsaved-settings';
import type { DashKind, MeDTO, PeekDTO, Settings } from '$lib/shared/types';
import type { FieldOption, ItemField } from '$lib/shared/item-fields';
import type { ItemsResponse } from '$lib/model/present';

export const queryClient = new QueryClient({
	// Any "not signed in" answer ends the session in this tab, once.
	queryCache: new QueryCache({
		onError: (err) => {
			if (err instanceof ApiError && err.status === 401) leaveTo('/login');
		}
	}),
	defaultOptions: {
		queries: {
			staleTime: 30_000,
			// Keep data long enough for the persisted cache to be useful after a reload.
			gcTime: 24 * 60 * MINUTE_MS,
			refetchOnWindowFocus: true,
			// Do not retry client errors (401, 400…).
			retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2
		}
	}
});

const MEMORY_ONLY_KEYS = new Set([
	'peek',
	'slack-mentions',
	'mcp-grants',
	'pull-files',
	'pull-compare',
	'pull-viewed',
	'pull-commits',
	'commit-diff',
	'file-lines',
	'review-threads',
	'suggest',
	'search-count',
	'search-items'
]);

const TYPED_QUERY_FRESH_MS = 5 * MINUTE_MS;
const TYPED_QUERY_GC_MS = 5 * MINUTE_MS;
const QUERY_CACHE_KEY = 'hush:query-cache';

/** Cache in localStorage so a reload shows the last data at once, then revalidates. */
export const persistOptions = {
	persister: createSyncStoragePersister({
		storage: browser ? window.localStorage : undefined,
		key: QUERY_CACHE_KEY,
		throttleTime: 1000
	}),
	maxAge: 24 * 60 * MINUTE_MS,
	// Peeks are large and cheap to fetch again: keep them in memory only.
	dehydrateOptions: {
		shouldDehydrateQuery: (q: { state: { status: string }; queryKey: readonly unknown[] }) =>
			q.state.status === 'success' && !MEMORY_ONLY_KEYS.has(String(q.queryKey[0]))
	},
	// Change this when a cached shape changes, to drop old caches.
	buster: 'v11'
};

const inRepo = <Rest extends unknown[]>(kind: string, repo: string, ...rest: Rest) =>
	[kind, repo.toLowerCase(), ...rest] as const;

export const keys = {
	me: ['me'] as const,
	items: ['items'] as const,
	feeds: ['feeds'] as const,
	sessions: ['sessions'] as const,
	webhooks: ['webhooks'] as const,
	orgs: ['orgs'] as const,
	mcpGrants: ['mcp-grants'] as const,
	pushDevices: ['push-devices'] as const,
	slack: ['slack'] as const,
	slackMentions: (repo: string, number: number, kind: DashKind) =>
		inRepo('slack-mentions', repo, number, kind),
	teams: ['teams'] as const,
	peeks: ['peek'] as const,
	peek: (repo: string, number: number) => inRepo('peek', repo, number),
	pullFiles: (repo: string, number: number, ...ends: string[]) =>
		inRepo('pull-files', repo, number, ...ends),
	pullCompare: (repo: string, number: number, base: string, head: string) =>
		inRepo('pull-compare', repo, number, base, head),
	pullViewed: (repo: string, number: number) => inRepo('pull-viewed', repo, number),
	pullCommits: (repo: string, number: number, head: string) =>
		inRepo('pull-commits', repo, number, head),
	commitDiff: (repo: string, sha: string) => inRepo('commit-diff', repo, sha),
	fileLines: (repo: string, blob: string) => inRepo('file-lines', repo, blob),
	reviewThreads: (repo: string, number: number) => inRepo('review-threads', repo, number),
	projects: (repo: string, number: number) => inRepo('projects', repo, number),
	fieldOptions: (field: ItemField, repo: string, q: string) =>
		inRepo('field-options', repo, field, q),
	alerts: ['alerts'] as const,
	suggest: (repo: string, kind: 'user' | 'ref', query: string, from: string) =>
		inRepo('suggest', repo, kind, query, from),
	searchCount: (q: string) => ['search-count', q] as const,
	searchItems: (...q: string[]) => ['search-items', ...q] as const
};

export function readAgain(queryKey: QueryKey) {
	void queryClient.cancelQueries({ queryKey }, { silent: true });
	return queryClient.invalidateQueries({ queryKey, refetchType: 'all' });
}

export function refetchUnlessLive(...queryKeys: QueryKey[]): Promise<unknown> {
	if (live.connected) return Promise.resolve();
	return Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export const refetchLists = () =>
	Promise.all([
		refetchUnlessLive(keys.items),
		queryClient.invalidateQueries({ queryKey: keys.searchItems() })
	]);

/**
 * Without the live socket: the server gets new data only when it polls GitHub (every 1 to 15
 * minutes), so refresh just after each poll; focus still refreshes at once. Falls back to every
 * minute while the next poll time is unknown or past (a poll can run late).
 */
const afterNextPoll = (extra: number) => (): number | false => {
	// The live socket says what changed; the timer is only for when it is down.
	if (live.connected) return false;
	const next = queryClient.getQueryData<MeDTO>(keys.me)?.nextPollAt;
	const wait = next ? next - Date.now() + extra : 0;
	return wait > 5_000 ? Math.min(wait, 16 * MINUTE_MS) : MINUTE_MS;
};

async function fetchMe() {
	const me = await api.me();
	const known = queryClient.getQueryData<MeDTO>(keys.me);
	if (known && known.login !== me.login) leaveTo('/v');
	return { ...me, settings: withUnsavedSettings(me.settings) };
}

export const meQuery = () =>
	queryOptions({
		queryKey: keys.me,
		queryFn: fetchMe,
		staleTime: MINUTE_MS,
		refetchOnWindowFocus: 'always',
		refetchInterval: afterNextPoll(5_000)
	});

/** The alert history (the bell), refreshed when the live socket says so (or after each poll). */
export const alertsQuery = () =>
	queryOptions({
		queryKey: keys.alerts,
		queryFn: api.alerts,
		refetchInterval: afterNextPoll(10_000)
	});

const LIVE_ITEMS_FRESH_MS = 5 * MINUTE_MS;

export const itemsQuery = () =>
	queryOptions({
		queryKey: keys.items,
		queryFn: api.items,
		staleTime: () => (live.connected ? LIVE_ITEMS_FRESH_MS : MINUTE_MS),
		refetchInterval: afterNextPoll(5_000)
	});

export const knownItemsQuery = () => ({ ...itemsQuery(), enabled: false });

export const rowsOfKind = (data: ItemsResponse | undefined, kind: DashKind) =>
	(data?.rows ?? []).filter((row) => row.kind === kind);

export const feedsQuery = () =>
	queryOptions({ queryKey: keys.feeds, queryFn: api.feeds, staleTime: 5 * MINUTE_MS });
export const sessionsQuery = () => queryOptions({ queryKey: keys.sessions, queryFn: api.sessions });
export const webhooksQuery = () =>
	queryOptions({ queryKey: keys.webhooks, queryFn: () => api.webhooks() });
export const orgsQuery = () => queryOptions({ queryKey: keys.orgs, queryFn: api.orgs });
export const mcpGrantsQuery = () =>
	queryOptions({ queryKey: keys.mcpGrants, queryFn: mcpApi.grants });
export const pushDevicesQuery = () =>
	queryOptions({ queryKey: keys.pushDevices, queryFn: api.subscriptions });
export const slackQuery = () => queryOptions({ queryKey: keys.slack, queryFn: api.slack });
export const slackMentionsQuery = (repo: string, number: number, kind: DashKind) =>
	infiniteQueryOptions({
		queryKey: keys.slackMentions(repo, number, kind),
		queryFn: ({ pageParam }) => api.slackMentions(repo, number, kind, pageParam ?? undefined),
		initialPageParam: null as string | null,
		getNextPageParam: (page) => page.nextCursor,
		staleTime: 5 * MINUTE_MS,
		gcTime: 5 * MINUTE_MS,
		refetchOnWindowFocus: false,
		retry: false
	});
export const teamsQuery = () =>
	queryOptions({ queryKey: keys.teams, queryFn: () => api.teams(), staleTime: 60 * MINUTE_MS });

export const suggestQuery = (repo: string, kind: 'user' | 'ref', query: string, from: string) =>
	queryOptions({
		queryKey: keys.suggest(repo, kind, query.toLowerCase(), from),
		queryFn: () => api.suggest(repo, kind, query, from).then((r) => r.items),
		staleTime: TYPED_QUERY_FRESH_MS,
		gcTime: TYPED_QUERY_GC_MS
	});

export const searchCountQuery = (q: string) =>
	queryOptions({
		queryKey: keys.searchCount(q),
		queryFn: () => api.countSearch(q),
		staleTime: TYPED_QUERY_FRESH_MS,
		gcTime: TYPED_QUERY_GC_MS,
		retry: false
	});

export const searchItemsQuery = (question: string) =>
	queryOptions({
		queryKey: keys.searchItems(question),
		queryFn: async () => ({ ...(await api.searchItems(question)), question }),
		enabled: searchError(question) === null,
		staleTime: MINUTE_MS,
		gcTime: 10 * MINUTE_MS,
		retry: false,
		placeholderData: keepPreviousData
	});

export const cachedSettings = (): Settings | undefined =>
	queryClient.getQueryData<MeDTO>(keys.me)?.settings;

export function updateCachedSettings(change: (settings: Settings) => Settings) {
	queryClient.setQueryData<MeDTO>(keys.me, (old) =>
		old ? { ...old, settings: change(old.settings) } : old
	);
}

/** Forget everything, e.g. on sign-out. */
function clearCache() {
	queryClient.clear();
	if (!browser) return;
	localStorage.removeItem(QUERY_CACHE_KEY);
	localStorage.removeItem(DRAFTS_KEY);
}

let leaving = false;

/**
 * Clear the cache and do a full page load. Open components keep their last query results after
 * `clear()`, so a client-side navigation would still see the old account.
 */
export function leaveTo(path: '/login' | '/v') {
	if (!browser || leaving) return;
	if (path === '/login' && location.pathname === '/login') return;
	leaving = true;
	clearCache();
	location.replace(path);
}

export async function signOut() {
	await api.logout().catch(() => {});
	leaveTo('/login');
}

export const projectsQuery = (repo: string, number: number) =>
	queryOptions({
		queryKey: keys.projects(repo, number),
		queryFn: () => api.projects(repo, number),
		staleTime: 2 * MINUTE_MS,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

const FIELD_OPTIONS: Record<ItemField, (repo: string, q: string) => Promise<FieldOption[]>> = {
	labels: async (repo, q) =>
		(await api.repoLabels(repo, q)).labels.map((l) => ({
			value: l.name,
			detail: l.description,
			color: l.color
		})),
	assignees: async (repo, q) =>
		(await api.assignableUsers(repo, q)).users.map((u) => ({
			value: u.login,
			detail: u.name,
			avatar: u.avatar
		})),
	reviewers: async (repo, q) =>
		(await api.reviewerCandidates(repo, q)).reviewers.map((r) => ({
			value: r.value,
			detail: r.name,
			avatar: r.avatar
		}))
};

export const fieldOptionsQuery = (field: ItemField, repo: string, q: string) =>
	queryOptions({
		queryKey: keys.fieldOptions(field, repo, q),
		queryFn: () => FIELD_OPTIONS[field](repo, q),
		staleTime: 5 * MINUTE_MS,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

export const pullFilesQuery = (
	repo: string,
	number: number,
	{ base, head, changedFiles }: { base: string; head: string; changedFiles: number }
) =>
	queryOptions({
		queryKey: keys.pullFiles(repo, number, base, head),
		queryFn: async () => {
			const pages = Array.from({ length: pullFilePageCount(changedFiles) }, (_, i) => i + 1);
			const results = await Promise.all(
				pages.map((page) => api.pullFilesPage(repo, number, head, page))
			);
			return { head, files: results.flat() };
		},
		placeholderData: (shown, query) =>
			query && partialMatchKey(query.queryKey, keys.pullFiles(repo, number)) ? shown : undefined,
		staleTime: Infinity,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

export const pullCompareQuery = (repo: string, number: number, base: string, head: string) =>
	queryOptions({
		queryKey: keys.pullCompare(repo, number, base, head),
		queryFn: () => api.compareCommits(repo, number, base, head),
		staleTime: Infinity,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

export const pullCommitsQuery = (repo: string, number: number, head: string) =>
	queryOptions({
		queryKey: keys.pullCommits(repo, number, head),
		queryFn: () => api.pullCommits(repo, number),
		staleTime: Infinity,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

export const commitDiffQuery = (repo: string, number: number, sha: string) =>
	queryOptions({
		queryKey: keys.commitDiff(repo, sha),
		queryFn: () => api.commitDiff(repo, number, sha),
		staleTime: Infinity,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

export const fileLinesQuery = (repo: string, number: number, blob: string) =>
	queryOptions({
		queryKey: keys.fileLines(repo, blob),
		queryFn: async () => fileLinesOf((await api.fileText(repo, number, blob)).text),
		staleTime: Infinity,
		gcTime: 10 * MINUTE_MS,
		refetchOnWindowFocus: false
	});

const MERGE_STATE_READ_MS = 3 * SECOND_MS;
const OPEN_ITEM_READ_MS = 4 * MINUTE_MS;

export const reviewThreadsQuery = (repo: string, number: number) =>
	queryOptions({
		queryKey: keys.reviewThreads(repo, number),
		queryFn: () => api.reviewThreads(repo, number),
		staleTime: MINUTE_MS,
		gcTime: 10 * MINUTE_MS,
		refetchInterval: OPEN_ITEM_READ_MS
	});

export const pullViewedQuery = (repo: string, number: number) =>
	queryOptions({
		queryKey: keys.pullViewed(repo, number),
		queryFn: () => api.viewedFiles(repo, number),
		staleTime: MINUTE_MS,
		gcTime: 10 * MINUTE_MS,
		refetchInterval: OPEN_ITEM_READ_MS
	});

export const peekQuery = (repo: string, number: number) =>
	queryOptions({
		queryKey: keys.peek(repo, number),
		queryFn: async () => {
			const fresh = await api.peek(repo, number);
			return keepLoadedOlder(queryClient.getQueryData<PeekDTO>(keys.peek(repo, number)), fresh);
		},
		staleTime: 2 * MINUTE_MS,
		gcTime: 10 * MINUTE_MS,
		refetchInterval: ({ state: { data, error } }) =>
			data && !error && awaitsMergeState(data) ? MERGE_STATE_READ_MS : OPEN_ITEM_READ_MS
	});
