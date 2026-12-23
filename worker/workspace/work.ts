import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from '../../src/lib/shared/durations';
import { NOT_PRESENT, type PresenceLease } from '../../src/lib/shared/presence';
import type { DeliveryState } from '../../src/lib/shared/push-policy';
import type { ItemId } from '../../src/lib/model/types';

export const PULSE_IN_USE_MS = MINUTE_MS;
export const PULSE_ACTIVE_MS = 3 * MINUTE_MS;
export const PULSE_IDLE_MS = 15 * MINUTE_MS;
export const ACTIVE_WINDOW_MS = 15 * MINUTE_MS;
export const SAFETY_READ_EVERY_MS = 6 * HOUR_MS;
export const SAFETY_READ_SLACK_MS = 10 * MINUTE_MS;
export const UNREADABLE_RETRY_MS = HOUR_MS;
export const TOKEN_REFUSED_RETRY_MS = MINUTE_MS;
export const TOKEN_REFUSED_LIMIT_MS = 10 * MINUTE_MS;
export const USED_WRITE_GAP_MS = HOUR_MS;
export const DISCOVERY_DELAY_MS = 10 * SECOND_MS;
export const DISCOVERY_GAP_MS = MINUTE_MS;
export const LOW_QUOTA_SHARE = 0.2;
export const PULSE_POINTS_A_MINUTE = 10;
export const CLEANUP_EVERY_MS = DAY_MS;
export const PROJECTS_EVERY_MS = 15 * MINUTE_MS;
export const TEAMS_EVERY_MS = 6 * HOUR_MS;
export const TEAMS_RETRY_MS = 10 * MINUTE_MS;
export const PAUSE_AFTER_NO_PUSH_MS = 14 * DAY_MS;
export const PAUSE_AFTER_WITH_PUSH_MS = 90 * DAY_MS;
export const READ_BATCH = 48;
export const SOURCE_BATCH = 20;
export const MAX_PENDING_READS = 500;
export const MAX_READ_ATTEMPTS = 5;
export const READ_RETRY_BASE_MS = MINUTE_MS;
export const READ_RETRY_MAX_MS = 30 * MINUTE_MS;
export const MAX_ANALYSIS_QUEUE = 200;
export const ALERT_HISTORY_MS = 30 * DAY_MS;
export const MAX_INDIVIDUAL_PUSHES = 3;
export const ANALYSIS_BATCH = 12;
export const ANALYSIS_RETRY_MS = 5 * MINUTE_MS;
export const ROUTES_RETRY_MS = 5 * MINUTE_MS;

const NEVER = 0;

export type Lifecycle = 'active' | 'paused' | 'stopped';
export type Resource = 'github' | 'ai';

export interface ReadRequest {
	requestedAt: number;
	attempts: number;
	notBefore: number;
}

export interface GithubQuota {
	remaining: number;
	limit: number;
	resetAt: number;
}

export interface Sync extends PresenceLease {
	generation: number;
	lifecycle: Lifecycle;
	lastActive: number;
	hasPush: boolean;
	sourceReadAt: Record<string, number>;
	discoverAt: number;
	checkedAt: number | null;
	quota: GithubQuota | null;
	projectReadAt: Record<ItemId, number>;
	quietReads: ItemId[];
	projectsDue: number;
	teamsDue: number;
	pendingReads: Record<ItemId, ReadRequest>;
	readAt: Record<ItemId, number>;
	analysis: ItemId[];
	boundaryAt: number | null;
	cleanupAt: number;
	retryAt: Record<Resource, number>;
	deliveryDue: number | null;
	routesDue: number | null;
	lastWebhookAt: number | null;
	delivery: DeliveryState;
	appSeenAt: number;
	analysisUsage: { day: string; tokens: number };
	refusedSince: number | null;
	lastError: string | null;
	committedAt: number;
}

export function initialSync(now: number): Sync {
	return {
		generation: 1,
		lifecycle: 'active',
		lastActive: now,
		hasPush: false,
		sourceReadAt: {},
		discoverAt: 0,
		checkedAt: null,
		quota: null,
		projectReadAt: {},
		quietReads: [],
		projectsDue: now,
		teamsDue: now,
		pendingReads: {},
		readAt: {},
		analysis: [],
		boundaryAt: null,
		cleanupAt: now + CLEANUP_EVERY_MS,
		retryAt: { github: 0, ai: 0 },
		deliveryDue: null,
		routesDue: null,
		lastWebhookAt: null,
		delivery: { recentSends: [], lastDigestAt: 0 },
		appSeenAt: 0,
		...NOT_PRESENT,
		analysisUsage: { day: '', tokens: 0 },
		refusedSince: null,
		lastError: null,
		committedAt: 0
	};
}

export function restoredSync(stored: Partial<Sync> | null, now: number): Sync {
	const fresh = initialSync(now);
	return Object.fromEntries(
		Object.entries(fresh).map(([key, value]) => [key, stored?.[key as keyof Sync] ?? value])
	) as unknown as Sync;
}

const inUse = (sync: Sync, now: number) => now < sync.visibleUntil;

const isActive = (sync: Sync, now: number) =>
	sync.hasPush || now - Math.max(sync.lastActive, sync.appSeenAt) < ACTIVE_WINDOW_MS;

export function slowedUntil({ quota }: Sync, now: number): number | null {
	if (!quota || now >= quota.resetAt) return null;
	return quota.remaining < quota.limit * LOW_QUOTA_SHARE ? quota.resetAt : null;
}

function wantedPulseGap(sync: Sync, now: number): number {
	if (inUse(sync, now)) return PULSE_IN_USE_MS;
	return isActive(sync, now) ? PULSE_ACTIVE_MS : PULSE_IDLE_MS;
}

const affordablePulseGap = (sync: Sync) =>
	(Object.keys(sync.sourceReadAt).length / PULSE_POINTS_A_MINUTE) * MINUTE_MS;

function sourcesDue(sync: Sync, now: number): (readonly [id: string, due: number])[] {
	const gap = wantedPulseGap(sync, now);
	const shortestGap = affordablePulseGap(sync);
	const longestGap = Math.max(PULSE_IDLE_MS, shortestGap);
	const slowed = slowedUntil(sync, now) ?? 0;
	return Object.entries(sync.sourceReadAt).map(([id, readAt]) => {
		const discovery = readAt < sync.discoverAt ? sync.discoverAt : Infinity;
		const due = Math.max(Math.min(readAt + gap, discovery), readAt + shortestGap, slowed);
		return [id, Math.min(due, readAt + longestGap)];
	});
}

const safetyReadDue = (sync: Sync, id: ItemId) => (sync.readAt[id] ?? 0) + SAFETY_READ_EVERY_MS;

const earliest = (values: (number | null | undefined)[]) =>
	values.reduce<number | null>(
		(soonest, value) =>
			value === null || value === undefined
				? soonest
				: soonest === null
					? value
					: Math.min(soonest, value),
		null
	);

export const nextPulse = (sync: Sync, now: number): number | null => {
	const due = earliest(sourcesDue(sync, now).map(([, at]) => at));
	return due === null ? null : Math.max(due, sync.retryAt.github);
};

function githubDue(sync: Sync, interest: ReadonlySet<ItemId>, now: number): number | null {
	const due = earliest([
		sync.teamsDue,
		sync.projectsDue,
		nextPulse(sync, now),
		...Object.values(sync.pendingReads).map((request) => request.notBefore),
		...[...interest].filter((id) => !(id in sync.pendingReads)).map((id) => safetyReadDue(sync, id))
	]);
	return due === null ? null : Math.max(due, sync.retryAt.github);
}

export function nextWake(sync: Sync, interest: ReadonlySet<ItemId>, now: number): number | null {
	if (sync.lifecycle !== 'active') return null;
	const analysisDue = sync.analysis.length ? sync.retryAt.ai : null;
	return earliest([
		githubDue(sync, interest, now),
		analysisDue,
		sync.boundaryAt,
		sync.cleanupAt,
		sync.deliveryDue,
		sync.routesDue
	]);
}

export function sourcesToRead(sync: Sync, now: number): string[] {
	const due = sourcesDue(sync, now).sort(([, a], [, b]) => a - b);
	if (!due.length || due[0][1] > now) return [];
	const readTogether = now + Math.max(wantedPulseGap(sync, now), affordablePulseGap(sync)) / 2;
	return due
		.filter(([, at]) => at <= readTogether)
		.slice(0, SOURCE_BATCH)
		.map(([id]) => id);
}

export function itemsToRead(sync: Sync, interest: ReadonlySet<ItemId>, now: number): ItemId[] {
	const requested = Object.entries(sync.pendingReads)
		.filter(([, request]) => request.notBefore <= now)
		.map(([id]) => id);
	const safety = [...interest]
		.filter((id) => !(id in sync.pendingReads))
		.map((id) => [id, safetyReadDue(sync, id)] as const)
		.filter(([, due]) => due <= now + SAFETY_READ_SLACK_MS)
		.sort(([, a], [, b]) => a - b)
		.map(([id]) => id);
	return [...requested, ...safety].slice(0, READ_BATCH);
}

export const itemsToAnalyze = (sync: Sync, now: number): ItemId[] =>
	now >= sync.retryAt.ai ? sync.analysis.slice(0, ANALYSIS_BATCH) : [];

export const isDue = (at: number | null, now: number) => at !== null && at <= now;

export function withSources(sync: Sync, sourceIds: Iterable<string>): Sync {
	const sourceReadAt = Object.fromEntries(
		[...new Set(sourceIds)].map((id) => [id, sync.sourceReadAt[id] ?? NEVER])
	);
	return { ...sync, sourceReadAt };
}

export const githubOpen = (sync: Sync, now: number) => now >= sync.retryAt.github;

export function requestReads(sync: Sync, ids: Iterable<ItemId>, now: number): Sync {
	const pendingReads = { ...sync.pendingReads };
	for (const id of ids) {
		const { attempts, notBefore } = pendingReads[id] ?? { attempts: 0, notBefore: now };
		pendingReads[id] = { requestedAt: now, attempts, notBefore };
	}
	const newest = Object.entries(pendingReads)
		.sort(([, a], [, b]) => a.requestedAt - b.requestedAt)
		.slice(-MAX_PENDING_READS);
	return { ...sync, pendingReads: Object.fromEntries(newest) };
}

export function readsDone(sync: Sync, ids: Iterable<ItemId>, startedAt: number): Sync {
	const pendingReads = { ...sync.pendingReads };
	const readAt = { ...sync.readAt };
	const done = new Set(ids);
	for (const id of done) {
		readAt[id] = Math.max(readAt[id] ?? 0, startedAt);
		if (pendingReads[id]?.requestedAt <= startedAt) delete pendingReads[id];
	}
	const quietReads = sync.quietReads.filter((id) => !done.has(id));
	return { ...sync, pendingReads, readAt, quietReads };
}

export const readRetryDelay = (attempts: number) =>
	Math.min(READ_RETRY_BASE_MS * 2 ** (attempts - 1), READ_RETRY_MAX_MS);

export function readsFailed(
	sync: Sync,
	ids: Iterable<ItemId>,
	startedAt: number,
	now: number
): Sync {
	const pendingReads = { ...sync.pendingReads };
	const readAt = { ...sync.readAt };
	for (const id of ids) {
		const attempts = (pendingReads[id]?.attempts ?? 0) + 1;
		if (attempts >= MAX_READ_ATTEMPTS) {
			delete pendingReads[id];
			readAt[id] = startedAt;
			continue;
		}
		pendingReads[id] = {
			requestedAt: pendingReads[id]?.requestedAt ?? startedAt,
			attempts,
			notBefore: now + readRetryDelay(attempts)
		};
	}
	return { ...sync, pendingReads, readAt };
}

export function forgetReads(sync: Sync, remembered: ReadonlySet<ItemId>): Sync {
	const readAt = Object.fromEntries(
		Object.entries(sync.readAt).filter(([id]) => remembered.has(id))
	);
	return { ...sync, readAt };
}

export function sourcesRead(sync: Sync, ids: Iterable<string>, startedAt: number): Sync {
	const sourceReadAt = { ...sync.sourceReadAt };
	for (const id of ids) if (id in sourceReadAt) sourceReadAt[id] = startedAt;
	return { ...sync, sourceReadAt };
}

export const readAgainNow = (sync: Sync, sourceIds: Iterable<string>, now: number): Sync => ({
	...sourcesRead(sync, sourceIds, NEVER),
	projectsDue: now
});

export function discoverSoon(sync: Sync, now: number): Sync {
	if (sync.discoverAt > now) return sync;
	const discoverAt = Math.max(now + DISCOVERY_DELAY_MS, sync.discoverAt + DISCOVERY_GAP_MS);
	return { ...sync, discoverAt };
}

export const pausedUntil = (sync: Sync, resource: Resource, until: number): Sync => ({
	...sync,
	retryAt: { ...sync.retryAt, [resource]: Math.max(sync.retryAt[resource], until) }
});

export const githubUnavailable = (sync: Sync, until: number, lastError: string): Sync => ({
	...pausedUntil(sync, 'github', until),
	lastError
});

export function tokenRefused(sync: Sync, now: number): Sync {
	const refusedSince = sync.refusedSince ?? now;
	return now - refusedSince >= TOKEN_REFUSED_LIMIT_MS
		? stopped(sync, 'GitHub rejected the token. Sign in again.')
		: githubUnavailable(
				{ ...sync, refusedSince },
				now + TOKEN_REFUSED_RETRY_MS,
				'GitHub rejected the token. Hush tries again in a minute.'
			);
}

export function seenBy(sync: Sync, lease: PresenceLease, now: number): Sync {
	const inFocus = now < Math.max(sync.focusedUntil, lease.focusedUntil);
	return { ...sync, ...lease, appSeenAt: inFocus ? now : sync.appSeenAt };
}

export function touched(sync: Sync, now: number): Sync {
	if (sync.lifecycle === 'stopped') return sync;
	const resumed = sync.lifecycle === 'paused';
	return {
		...sync,
		lifecycle: 'active',
		generation: resumed ? sync.generation + 1 : sync.generation,
		lastActive: now
	};
}

export function pausedIfIdle(sync: Sync, now: number): Sync {
	if (sync.lifecycle !== 'active') return sync;
	const limit = sync.hasPush ? PAUSE_AFTER_WITH_PUSH_MS : PAUSE_AFTER_NO_PUSH_MS;
	if (now - sync.lastActive < limit) return sync;
	return {
		...sync,
		lifecycle: 'paused',
		generation: sync.generation + 1,
		pendingReads: {},
		analysis: []
	};
}

export function stopped(sync: Sync, error: string): Sync {
	return {
		...sync,
		lifecycle: 'stopped',
		generation: sync.generation + 1,
		pendingReads: {},
		analysis: [],
		lastError: error
	};
}

export const restarted = (sync: Sync): Sync => ({
	...sync,
	lifecycle: 'active',
	generation: sync.generation + 1,
	pendingReads: {},
	analysis: [],
	refusedSince: null,
	lastError: null
});

export const cleanedUp = (sync: Sync, now: number): Sync => ({
	...sync,
	cleanupAt: now + CLEANUP_EVERY_MS
});

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

export const nextUtcDay = (now: number) => Math.floor(now / DAY_MS) * DAY_MS + DAY_MS;

export function analysisSpent(sync: Sync, now: number): number {
	return sync.analysisUsage.day === utcDay(now) ? sync.analysisUsage.tokens : 0;
}

export function analysisUsed(sync: Sync, tokens: number, now: number): Sync {
	return {
		...sync,
		analysisUsage: { day: utcDay(now), tokens: analysisSpent(sync, now) + tokens }
	};
}
