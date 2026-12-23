import { DurableObject } from 'cloudflare:workers';
import type { CategoryPin } from '../../src/lib/shared/categories';
import { allCategories, pinsAfter } from '../../src/lib/shared/categories';
import type { Snapshot } from '../../src/lib/shared/changes';
import { expandSections } from '../../src/lib/shared/dashboard';
import { MINUTE_MS } from '../../src/lib/shared/durations';
import {
	MAX_SOURCE_COUNT_SEARCHES,
	searchKinds,
	sectionsFor,
	type SourceCount
} from '../../src/lib/shared/item-views';
import { MENUS_VERSION } from '../../src/lib/shared/menus';
import { boardQueryOf, projectAccessOf } from '../../src/lib/shared/projects';
import {
	isPresence,
	leaseOf,
	longestLease,
	NOT_PRESENT,
	type PresenceLease
} from '../../src/lib/shared/presence';
import { MAX_PUSH_DEVICES } from '../../src/lib/shared/push-policy';
import { SESSION_ENDED_CODE } from '../../src/lib/shared/session';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/lib/shared/settings';
import { mergeSettings, validateSettings } from '../../src/lib/shared/settings-schema';
import type { SnoozeChoice } from '../../src/lib/shared/item-snooze';
import { SNOOZE_EVENT_MAX_MS } from '../../src/lib/shared/snooze';
import type {
	AlertDTO,
	DashKind,
	ItemView,
	LiveMessage,
	Settings,
	TeamDTO
} from '../../src/lib/shared/types';
import { authorizationJson, settingsAuthorization } from '../../src/lib/shared/view-authorization';
import { compileViews } from '../../src/lib/model/compile';
import { createEvaluator } from '../../src/lib/model/evaluate';
import { presentItems, type ItemsResponse, type ViewRow } from '../../src/lib/model/present';
import { changesNothing, itemsPatch } from '../../src/lib/model/patch';
import type { SubjectFacts } from '../../src/lib/shared/subject';
import { parseCategoryFeed, parseViewFeed } from '../../src/lib/shared/views';
import { itemFeedEntry, type FeedEntry } from '../feed-entries';
import {
	SnapshotUnavailable,
	type SavedViewsSnapshot,
	type SnapshotPrincipal
} from '../assistant/snapshot';
import type { ItemId, Snooze } from '../../src/lib/model/types';
import { getUser, scopesOf, userToken, type Env } from '../db';
import { dailyTokenBudget } from '../decide';
import { searchCounts } from '../github';
import { boardCount } from '../projects';
import { sendSlackAlerts } from '../slack-alerts';
import { slackConnection } from '../slack-store';
import { slackIsConfigured } from '../slack';
import { sendPush, vapidFromEnv, type PushMessage } from '../webpush';
import { historyEntryOf } from './deliver';
import { evaluationOf, type Command, type Config, type WorkspaceData } from './commit';
import {
	SLACK_REQUESTS_PER_MESSAGE,
	SYNC_KEY,
	WorkspaceEngine,
	type Channel,
	type Sender,
	type WorkspaceDeps,
	type WorkspaceMoment
} from './engine';
import { nextPulse, type Sync } from './work';
import { githubReaders, modelAnalyzer, type Credential } from './readers';
import { d1RouteTable } from './routes';
import { sessionOf } from './socket';
import { webhooksEnabled } from '../webhooks';
import { WorkspaceStore, type ChannelOutcome, type SqlStorage } from './store';

export const ANALYSIS_VERSION = 'questions-v1';
const ACCOUNT_KEY = 'account';
const DEVICES_KEY = 'pushDevices';
const ACCESS_VERSION_KEY = 'mcpAccessVersion';
const ALERT_HISTORY_SHOWN = 100;
const MAX_MARKS = 50;
const FEED_ENTRIES = 50;
const SOON_MS = 1000;
const FAILED_RUN_RETRY_MS = MINUTE_MS;

export interface PollStatus {
	lastPollAt: number | null;
	lastError: string | null;
	nextPollAt: number | null;
	lastWebhookAt: number | null;
	smartDecisionsPaused: boolean;
	smartDecisionsChecking: boolean;
}

export interface PushDevice {
	endpoint: string;
	p256dh: string;
	auth: string;
	label: string | null;
	createdAt: number;
}

export interface SeenMark {
	itemId: ItemId;
	revision: number;
	baseline: Snapshot;
}

export type Refusal = { error: string; status: 400 | 404 | 500 };

interface Account {
	userId: number;
}

interface SocketState extends PresenceLease {
	endsAt: number;
}

const stateOf = (socket: WebSocket) => socket.deserializeAttachment() as SocketState;

const endSocket = (socket: WebSocket) => socket.close(SESSION_ENDED_CODE, 'The session ended.');

const snoozeOf = (choice: SnoozeChoice, now: number, activityAt: string): Snooze => {
	const id = crypto.randomUUID();
	if (choice.event)
		return { kind: 'event', id, at: now, event: choice.event, until: now + SNOOZE_EVENT_MAX_MS };
	if (choice.until !== undefined) return { kind: 'time', id, at: now, until: choice.until };
	return { kind: 'activity', id, at: now, activityAt };
};

export class Workspace extends DurableObject<Env> {
	private engine: WorkspaceEngine | null = null;
	private running: Promise<void> | null = null;
	private wantedAlarm: number | null | undefined;
	private creating: Promise<WorkspaceEngine> | null = null;
	private settingsWrites: Promise<unknown> = Promise.resolve();
	private readonly store: WorkspaceStore;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.store = new WorkspaceStore(ctx.storage as unknown as SqlStorage);
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	private account(): Account | null {
		try {
			return this.store.readState<Account>(ACCOUNT_KEY);
		} catch {
			return null;
		}
	}

	private async credential(): Promise<Credential> {
		const account = this.account();
		const user = account ? await getUser(this.env, account.userId) : null;
		if (!user) throw new Error('Not signed in.');
		return { token: await userToken(this.env, user), me: user.login };
	}

	private devices(): PushDevice[] {
		return this.store.readState<PushDevice[]>(DEVICES_KEY) ?? [];
	}

	private sender(): Sender {
		return {
			requestsPerMessage: (channels) =>
				(channels.includes('push') ? this.devices().length : 0) +
				(channels.includes('slack') ? SLACK_REQUESTS_PER_MESSAGE : 0),
			channels: async () => {
				const settings = this.engine?.snapshot.config.settings;
				const userId = this.account()?.userId;
				const channels: Channel[] = [];
				if (settings?.alertChannels.push && this.devices().length && this.env.VAPID_PRIVATE_KEY)
					channels.push('push');
				if (
					settings?.alertChannels.slack &&
					userId &&
					slackIsConfigured(this.env) &&
					(await slackConnection(this.env, userId))
				)
					channels.push('slack');
				return channels;
			},
			send: async (message, channels) => {
				const outcomes = {} as Record<Channel, ChannelOutcome>;
				if (channels.includes('push'))
					outcomes.push = (await this.sendPush(message)) ? 'sent' : 'failed';
				if (channels.includes('slack')) {
					const userId = this.account()?.userId;
					const sent = userId
						? await sendSlackAlerts(this.env, userId, [message], this.env.APP_URL)
						: false;
					outcomes.slack = sent ? 'sent' : 'failed';
				}
				return outcomes;
			}
		};
	}

	private async sendPush(message: PushMessage): Promise<boolean> {
		const devices = this.devices();
		if (!devices.length || !this.env.VAPID_PRIVATE_KEY) return false;
		const vapid = vapidFromEnv(this.env, this.env.APP_URL);
		const gone = new Set<string>();
		let accepted = 0;
		for (const device of devices) {
			const status = await sendPush(device, message, vapid, 'high').catch(() => 0);
			if (status >= 200 && status < 300) accepted++;
			if (status === 404 || status === 410) gone.add(device.endpoint);
		}
		if (gone.size) {
			this.store.writeState(
				DEVICES_KEY,
				devices.filter((device) => !gone.has(device.endpoint))
			);
			await this.refreshPush();
		}
		return accepted > 0;
	}

	private routeTable() {
		const userId = this.account()?.userId;
		return userId && webhooksEnabled(this.env) ? d1RouteTable(this.env.DB, userId) : undefined;
	}

	private deps(): WorkspaceDeps {
		return {
			routes: this.routeTable(),
			store: this.store,
			readers: { ...githubReaders(() => this.credential()), analyze: modelAnalyzer(this.env) },
			sender: this.sender(),
			origin: this.env.APP_URL,
			analysisBudget: dailyTokenBudget(this.env),
			now: Date.now,
			setAlarm: (at) => {
				this.wantedAlarm = at;
			},
			announce: (before, after) => this.announceItems(before, after),
			announceAlerts: () => this.broadcast({ type: 'alerts' }),
			credentialRejected: () => this.ctx.waitUntil(this.signOutEverywhere())
		};
	}

	private async signOutEverywhere() {
		const userId = this.account()?.userId;
		if (!userId) return;
		await this.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
		this.ctx.getWebSockets().forEach(endSocket);
		const sender = this.sender();
		await sender.send(
			{
				title: 'Hush stopped',
				body: 'GitHub no longer accepts your sign-in. Sign in again to get alerts.',
				url: `${this.env.APP_URL}/login`,
				tag: 'signed-out'
			},
			await sender.channels()
		);
	}

	async sessionsEnded(sessions: string[]): Promise<void> {
		for (const session of sessions) this.ctx.getWebSockets(session).forEach(endSocket);
	}

	private announceItems(before: WorkspaceMoment, after: WorkspaceMoment) {
		if (!this.ctx.getWebSockets().length) return;
		const shown = ({ data, at }: WorkspaceMoment) => this.present(data, at);
		const patch = before.at > 0 ? itemsPatch(shown(before), shown(after)) : null;
		if (!patch || !changesNothing(patch)) this.broadcast({ type: 'items', patch });
	}

	private open(): WorkspaceEngine | null {
		if (this.engine && !this.engine.broken) return this.engine;
		if (!this.store.exists()) return null;
		this.store.migrate();
		this.engine = WorkspaceEngine.open(this.deps(), Date.now());
		return this.engine;
	}

	private async active(): Promise<WorkspaceEngine> {
		const engine = this.open();
		if (engine) return engine;
		const userId = Number(this.ctx.id.name);
		if (!Number.isInteger(userId)) throw new Error('Not signed in.');
		return this.created(userId);
	}

	private created(userId: number): Promise<WorkspaceEngine> {
		this.creating ??= this.create(userId).finally(() => {
			this.creating = null;
		});
		return this.creating;
	}

	private legacy(userId: number) {
		return this.env.POLLER.get(this.env.POLLER.idFromName(String(userId)));
	}

	private async create(userId: number): Promise<WorkspaceEngine> {
		const user = await getUser(this.env, userId);
		if (!user) throw new Error('Not signed in.');
		const legacy = await this.legacy(userId).exportLegacy();
		this.store.migrate();
		this.store.writeState(ACCOUNT_KEY, { userId } satisfies Account);
		this.store.writeState(DEVICES_KEY, legacy.devices.slice(0, MAX_PUSH_DEVICES));
		const config: Config = {
			me: user.login,
			settings: legacy.settings
				? parseSettings(legacy.settings)
				: structuredClone(DEFAULT_SETTINGS),
			teams: [],
			projectAccess: projectAccessOf(scopesOf(user)),
			analysisVersion: ANALYSIS_VERSION,
			projects: []
		};
		const engine = WorkspaceEngine.create(this.deps(), config, Date.now());
		this.engine = engine;
		engine.touch(Date.now());
		this.ctx.waitUntil(this.legacy(userId).forget());
		await this.refreshPush();
		await this.settle();
		return engine;
	}

	private async refreshPush() {
		const engine = this.engine;
		if (engine) engine.pushAvailable((await this.sender().channels()).length > 0);
	}

	private async settle() {
		const at = this.wantedAlarm;
		if (at === undefined) return;
		this.wantedAlarm = undefined;
		if (at === null) return this.ctx.storage.deleteAlarm();
		const wakeAt = Math.max(at, Date.now() + SOON_MS);
		const current = await this.ctx.storage.getAlarm();
		if (current === null || current > wakeAt || current < Date.now())
			await this.ctx.storage.setAlarm(wakeAt);
	}

	private broadcast(message: LiveMessage) {
		const text = JSON.stringify(message);
		const now = Date.now();
		for (const socket of this.ctx.getWebSockets())
			try {
				if (now < stateOf(socket).endsAt) socket.send(text);
				else endSocket(socket);
			} catch {
				continue;
			}
	}

	private runNow(): Promise<void> {
		this.running ??= (async () => {
			try {
				this.broadcast({ type: 'syncing', on: true });
				await (await this.active()).run(Date.now);
			} catch (error) {
				console.error('workspace run failed', (error as Error).message);
				if (this.account()) this.wantedAlarm ??= Date.now() + FAILED_RUN_RETRY_MS;
			} finally {
				this.running = null;
				this.broadcast({ type: 'syncing', on: false });
				this.broadcastStatus();
				await this.settle();
			}
		})();
		return this.running;
	}

	private broadcastStatus() {
		if (!this.ctx.getWebSockets().length || !this.engine) return;
		const status = this.statusOf(this.engine);
		this.broadcast({
			type: 'status',
			lastPollAt: status.lastPollAt,
			nextPollAt: status.nextPollAt,
			lastPollError: status.lastError
		});
	}

	async start(userId: number): Promise<void> {
		const user = await getUser(this.env, userId);
		if (!user) throw new Error('Not signed in.');
		const engine = this.open() ?? (await this.created(userId));
		const now = Date.now();
		engine.apply(
			{ kind: 'account', me: user.login, projectAccess: projectAccessOf(scopesOf(user)) },
			now
		);
		engine.restart(now);
		await this.settle();
	}

	async stop(): Promise<void> {
		const userId = this.account()?.userId ?? Number(this.ctx.id.name);
		this.engine?.close();
		this.engine = null;
		this.ctx.getWebSockets().forEach(endSocket);
		await this.routeTable()
			?.clear()
			.catch((error: Error) => console.error('route delete failed', error.message));
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		if (Number.isInteger(userId)) await this.legacy(userId).forget();
	}

	async invalidate(routes: string[]): Promise<void> {
		this.open()?.invalidate(routes, Date.now());
		await this.settle();
	}

	async alarm(): Promise<void> {
		if (this.open()) await this.runNow();
	}

	async pollNow(): Promise<PollStatus> {
		const engine = await this.active();
		engine.touch(Date.now());
		engine.refreshEverything(Date.now());
		await this.runNow();
		return this.statusOf(await this.active());
	}

	private statusOf(engine: WorkspaceEngine): PollStatus {
		const sync = engine.schedule;
		const now = Date.now();
		return {
			lastPollAt: sync.checkedAt,
			lastError: sync.lastError,
			nextPollAt: sync.lifecycle === 'active' ? nextPulse(sync, now) : null,
			lastWebhookAt: sync.lastWebhookAt ?? null,
			smartDecisionsPaused:
				sync.retryAt.ai > now && sync.analysisUsage.tokens >= dailyTokenBudget(this.env),
			smartDecisionsChecking: sync.analysis.length > 0
		};
	}

	async me(): Promise<{ settings: Settings; status: PollStatus }> {
		const engine = await this.active();
		engine.touch(Date.now());
		await this.settle();
		return { settings: engine.snapshot.config.settings, status: this.statusOf(engine) };
	}

	async items(): Promise<ItemsResponse> {
		return this.present((await this.active()).snapshot, Date.now());
	}

	private present(data: WorkspaceData, now: number): ItemsResponse {
		const ctx = evaluationOf(data.config, data.items, data.sources, now);
		return presentItems({
			revision: data.revision,
			now,
			views: compileViews(data.config.settings.views, ctx).views,
			states: data.views,
			evaluator: createEvaluator(ctx),
			projects: data.config.projects,
			teams: data.config.teams
		});
	}

	private async command(command: Command): Promise<{ ok: true }> {
		(await this.active()).apply(command, Date.now());
		await this.settle();
		return { ok: true };
	}

	async snooze(itemIds: ItemId[], choice: SnoozeChoice): Promise<{ ok: true }> {
		const engine = await this.active();
		const now = Date.now();
		const commands = itemIds.flatMap((id) => {
			const item = engine.snapshot.items.get(id);
			return item
				? [
						{
							kind: 'snooze' as const,
							itemIds: [id],
							snooze: snoozeOf(choice, now, item.facts.updatedAt)
						}
					]
				: [];
		});
		engine.apply(commands, now);
		return this.settle().then(() => ({ ok: true as const }));
	}

	unsnooze(itemIds: ItemId[]) {
		return this.command({ kind: 'wake', itemIds });
	}

	mute(itemIds: ItemId[]) {
		return this.command({ kind: 'mute', itemIds });
	}

	async pin(itemIds: ItemId[], pin: CategoryPin): Promise<Refusal | { ok: true }> {
		const groups = (await this.active()).snapshot.config.settings.categoryGroups;
		if (!pinsAfter([], pin, groups)) return { error: 'Unknown category', status: 400 };
		return this.command({ kind: 'pin', itemIds, pin });
	}

	async markSeen(marks: SeenMark[]) {
		const engine = await this.active();
		const commands: Command[] = marks
			.slice(0, MAX_MARKS)
			.filter((mark) => mark.revision <= (engine.snapshot.items.get(mark.itemId)?.revision ?? -1))
			.map((mark) => ({
				kind: 'seen',
				itemId: mark.itemId,
				revision: mark.revision,
				snapshot: mark.baseline
			}));
		engine.apply(commands, Date.now());
		return this.settle().then(() => ({ ok: true as const }));
	}

	markUnseen(itemIds: ItemId[]) {
		return this.command({ kind: 'unread', itemIds: itemIds.slice(0, MAX_MARKS) });
	}

	async reevaluate(): Promise<{ items: number }> {
		const engine = await this.active();
		engine.apply({ kind: 'forget-analysis' }, Date.now());
		await this.settle();
		return { items: engine.schedule.analysis.length };
	}

	async observe(facts: SubjectFacts, startedAt: number): Promise<void> {
		(await this.active()).observe(facts, startedAt, Date.now());
		await this.settle();
	}

	async recheck(repo: string, number: number): Promise<{ ok: true }> {
		const engine = await this.active();
		const id = engine.itemAt(repo, number);
		if (id) await engine.recheck(id, Date.now);
		await this.settle();
		return { ok: true };
	}

	async rebuildBoards(): Promise<void> {
		(await this.active()).refreshBoards(Date.now());
		await this.runNow();
	}

	async teams(refresh = false): Promise<{ teams: TeamDTO[]; error?: string }> {
		const engine = await this.active();
		if (refresh) {
			engine.refreshTeamsSoon(Date.now());
			await this.runNow();
		}
		return { teams: engine.snapshot.config.teams };
	}

	async countSource(query: string): Promise<SourceCount> {
		const { token } = await this.credential();
		const { config } = (await this.active()).snapshot;
		const view: ItemView = { id: 'count', name: '', searches: [query], groupBy: 'none' };
		const searches = searchKinds(query).flatMap((kind: DashKind) =>
			expandSections(sectionsFor(kind, [view]), config.settings.dash, config.teams).queries.map(
				(q) => ({ kind, q: q.q })
			)
		);
		const asked = searches.slice(0, MAX_SOURCE_COUNT_SEARCHES);
		const onBoards = asked.filter((s) => boardQueryOf(s.q));
		const boardCounts = new Map(
			await Promise.all(onBoards.map(async (s) => [s, await boardCount(token, s.q)] as const))
		);
		const searched = await searchCounts(
			token,
			asked.filter((s) => !boardCounts.has(s)).map((s) => s.q)
		);
		const counts = asked.map((s) =>
			boardCounts.has(s) ? boardCounts.get(s)! : (searched.shift() ?? null)
		);
		const out: SourceCount = { pr: null, issue: null };
		asked.forEach((s, k) => (out[s.kind] = (out[s.kind] ?? 0) + (counts[k] ?? 0)));
		return out;
	}

	updateSettings(
		body: Partial<Settings>,
		replace = false
	): Promise<Refusal | { settings: Settings }> {
		const update = this.settingsWrites.then(() => this.applySettings(body, replace));
		this.settingsWrites = update.catch(() => undefined);
		return update;
	}

	private async applySettings(
		body: Partial<Settings>,
		replace: boolean
	): Promise<Refusal | { settings: Settings }> {
		if (typeof body !== 'object' || body === null || Array.isArray(body))
			return { error: 'Settings must be an object.', status: 400 };
		const engine = await this.active();
		const old = engine.snapshot.config.settings;
		const next = mergeSettings(replace ? structuredClone(DEFAULT_SETTINGS) : old, body);
		if (next.menus) next.menus = { ...next.menus, v: MENUS_VERSION };
		const error = validateSettings(next, Object.keys(body));
		if (error) return { error, status: 400 };
		await this.versionAccess(old, next);
		const dropAnswers = old.smartDecisions && !next.smartDecisions;
		engine.apply(
			[
				{ kind: 'settings', settings: next },
				...(dropAnswers ? [{ kind: 'forget-analysis' as const }] : [])
			],
			Date.now()
		);
		this.broadcast({ type: 'settings' });
		await this.refreshPush();
		await this.settle();
		return { settings: engine.snapshot.config.settings };
	}

	private async versionAccess(old: Settings, next: Settings) {
		const changed =
			authorizationJson(settingsAuthorization(old)) !==
			authorizationJson(settingsAuthorization(next));
		if (changed || !(await this.ctx.storage.get(ACCESS_VERSION_KEY)))
			await this.ctx.storage.put(ACCESS_VERSION_KEY, crypto.randomUUID());
	}

	async savedViewsSnapshot(principal: SnapshotPrincipal): Promise<SavedViewsSnapshot> {
		if (this.account()?.userId !== principal.userId)
			throw new SnapshotUnavailable('scope_mismatch');
		let data: WorkspaceData | null;
		try {
			data = this.store.load();
		} catch {
			data = null;
		}
		if (!data) throw new SnapshotUnavailable('schema_not_ready');
		const sync = this.store.readState<Sync>(SYNC_KEY);
		return {
			principal: { ...principal },
			accessVersion: (await this.ctx.storage.get<string>(ACCESS_VERSION_KEY)) ?? 'initial',
			views: data.config.settings.views,
			categoryGroups: data.config.settings.categoryGroups,
			items: this.present(data, Date.now()),
			status: {
				lifecycle: sync?.lifecycle ?? 'active',
				lastPollAt: sync?.checkedAt ?? null
			}
		};
	}

	async feedEntries(feedView: string): Promise<{ name: string; entries: FeedEntry[] } | null> {
		const engine = await this.active();
		engine.used(Date.now());
		await this.settle();
		const { settings } = engine.snapshot.config;
		const rows = this.present(engine.snapshot, Date.now()).rows.filter(
			(row) => row.state === 'open' && !row.dismissed && row.views.length > 0
		);
		const entries = (keep: (row: ViewRow) => boolean) =>
			rows
				.filter(keep)
				.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
				.slice(0, FEED_ENTRIES)
				.map(itemFeedEntry);
		const categoryId = parseCategoryFeed(feedView);
		if (categoryId) {
			const category = allCategories(settings.categoryGroups).find((c) => c.id === categoryId);
			return category
				? { name: category.name, entries: entries((row) => !!row.categories?.includes(categoryId)) }
				: null;
		}
		const viewId = parseViewFeed(feedView);
		const view = settings.views.find((v) => v.id === viewId);
		return view
			? { name: view.name, entries: entries((row) => row.views.includes(view.id)) }
			: null;
	}

	async alerts(): Promise<AlertDTO[]> {
		const engine = await this.active();
		return this.store
			.alertHistory(ALERT_HISTORY_SHOWN)
			.filter((alert) => alert.delivery.status !== 'superseded')
			.map((alert) => historyEntryOf(alert, engine.snapshot.items.get(alert.itemId)?.facts));
	}

	async alertChannelsChanged(): Promise<void> {
		(await this.active()).deliverSoon(Date.now());
		await this.refreshPush();
		await this.settle();
	}

	pushDevices() {
		return this.devices().map((device) => ({
			id: device.endpoint,
			endpoint: device.endpoint,
			label: device.label,
			createdAt: device.createdAt
		}));
	}

	async subscribe(sub: {
		endpoint?: string;
		keys?: { p256dh?: string; auth?: string };
		label?: string;
	}): Promise<Refusal | { ok: true }> {
		const endpoint = sub.endpoint;
		if (!endpoint?.startsWith('https://') || !sub.keys?.p256dh || !sub.keys.auth)
			return { error: 'Invalid push subscription', status: 400 };
		const others = this.devices().filter((device) => device.endpoint !== endpoint);
		if (others.length >= MAX_PUSH_DEVICES)
			return {
				error: `Up to ${MAX_PUSH_DEVICES} devices can get push. Remove one in Settings first.`,
				status: 400
			};
		this.store.writeState(DEVICES_KEY, [
			...others,
			{
				endpoint,
				p256dh: sub.keys.p256dh,
				auth: sub.keys.auth,
				label: sub.label?.slice(0, 80) ?? null,
				createdAt: Date.now()
			}
		]);
		await this.alertChannelsChanged();
		return { ok: true };
	}

	async unsubscribe(endpoint: string): Promise<{ ok: true }> {
		this.store.writeState(
			DEVICES_KEY,
			this.devices().filter((device) => device.endpoint !== endpoint)
		);
		await this.alertChannelsChanged();
		return { ok: true };
	}

	async testPush(): Promise<Refusal | { sent: number; statuses: number[] }> {
		if (!this.env.VAPID_PRIVATE_KEY)
			return { error: 'VAPID keys are not configured on the server.', status: 500 };
		const devices = this.devices();
		if (!devices.length) return { error: 'No devices are subscribed.', status: 400 };
		const vapid = vapidFromEnv(this.env, this.env.APP_URL);
		const statuses = await Promise.all(
			devices.map((device) =>
				sendPush(
					device,
					{
						title: 'Hush is connected',
						body: 'Push notifications work on this device.',
						url: `${this.env.APP_URL}/`,
						tag: 'test'
					},
					vapid
				).catch(() => 0)
			)
		);
		return { sent: statuses.filter((s) => s >= 200 && s < 300).length, statuses };
	}

	async fetch(request: Request): Promise<Response> {
		if (request.headers.get('Upgrade') !== 'websocket')
			return new Response('Expected a WebSocket', { status: 426 });
		const session = sessionOf(request.url);
		const [client, server] = Object.values(new WebSocketPair());
		this.ctx.acceptWebSocket(server, [session.id]);
		server.serializeAttachment({
			endsAt: session.endsAt,
			...NOT_PRESENT
		} satisfies SocketState);
		return new Response(null, { status: 101, webSocket: client });
	}

	private async presenceChanged(closing: WebSocket | null) {
		const engine = this.open();
		if (!engine) return;
		const open = this.ctx.getWebSockets().filter((socket) => socket !== closing);
		engine.appPresent(longestLease(open.map(stateOf)), Date.now());
		await this.settle();
	}

	async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (!isPresence(message)) return;
		socket.serializeAttachment({
			...stateOf(socket),
			...leaseOf(message, Date.now())
		} satisfies SocketState);
		await this.presenceChanged(null);
	}

	async webSocketClose(socket: WebSocket, code: number): Promise<void> {
		const sendable = code === 1000 || (code >= 3000 && code < 5000);
		socket.close(sendable ? code : 1000);
		await this.presenceChanged(socket);
	}

	async webSocketError(socket: WebSocket): Promise<void> {
		await this.presenceChanged(socket);
	}
}
