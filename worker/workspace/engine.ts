import type { DecisionAnswers, DecisionRequest } from '../../src/lib/shared/decisions';
import { DAY_MS, MINUTE_MS } from '../../src/lib/shared/durations';
import { projectKeyOf } from '../../src/lib/shared/grouping';
import { viewChoices } from '../../src/lib/shared/item-views';
import { readsBoard } from '../../src/lib/shared/projects';
import type { PresenceLease } from '../../src/lib/shared/presence';
import { keptSends, MAX_PUSH_DEVICES } from '../../src/lib/shared/push-policy';
import { subjectKey, type SubjectFacts } from '../../src/lib/shared/subject';
import type { DashProject, TeamDTO } from '../../src/lib/shared/types';
import {
	analysisRequests,
	analysisView,
	currentInputOf,
	mergeAnalysis,
	type AnalysisRequest
} from '../../src/lib/model/analysis';
import { holdsAlerts } from '../../src/lib/model/evaluate';
import { changedSince, type Fingerprint, type SourceRead } from '../../src/lib/model/sources';
import type { ItemsResponse } from '../../src/lib/model/present';
import type { ItemId, ProjectFacet, SourceSpec } from '../../src/lib/model/types';
import { CallBudget, type SightingDetail } from '../github';
import type { PushMessage } from '../webpush';
import { commit, type CommitResult, type Config, type Input, type WorkspaceData } from './commit';
import { planDelivery, type Outgoing } from './deliver';
import { personRoute, routesOf, teamRoute, type RouteTable } from './routes';
import { compileSearch, itemsToFetch, searchAnswer, tryAgainAfter } from './search';
import type { AlertDelivery, ChannelOutcome, StoredAlert, WorkspaceStore } from './store';
import {
	analysisSpent,
	analysisUsed,
	ALERT_HISTORY_MS,
	ANALYSIS_RETRY_MS,
	cleanedUp,
	discoverSoon,
	forgetReads,
	githubOpen,
	githubUnavailable,
	initialSync,
	isDue,
	itemsToAnalyze,
	itemsToRead,
	MAX_ANALYSIS_QUEUE,
	nextUtcDay,
	nextWake,
	pausedIfIdle,
	pausedUntil,
	PROJECTS_EVERY_MS,
	readAgainNow,
	readsDone,
	readsFailed,
	requestReads,
	restarted,
	restoredSync,
	ROUTES_RETRY_MS,
	seenBy,
	sourcesRead,
	sourcesToRead,
	stopped,
	TEAMS_EVERY_MS,
	TEAMS_RETRY_MS,
	tokenRefused,
	touched,
	UNREADABLE_RETRY_MS,
	USED_WRITE_GAP_MS,
	withSources,
	type Sync
} from './work';

export const SYNC_KEY = 'sync';
export const ROUTES_KEY = 'webhookRoutes';
export const FORGET_AFTER_MS = 30 * DAY_MS;
export const MAX_DEPARTURE_READS = 50;
export const MAX_PROJECT_READS = 200;
export const WORKER_SUBREQUEST_LIMIT = 50;
export const SLACK_REQUESTS_PER_MESSAGE = 2;
export const RUN_SEND_BUDGET = MAX_PUSH_DEVICES + SLACK_REQUESTS_PER_MESSAGE;
export const RUN_CALL_BUDGET = WORKER_SUBREQUEST_LIMIT - RUN_SEND_BUDGET;
export const MAX_DELIVERY_ATTEMPTS = 3;
export const DELIVERY_RETRY_MS = 5 * MINUTE_MS;

export interface ItemsResult {
	read: SubjectFacts[];
	inaccessible: ItemId[];
	failed: ItemId[];
}

export interface Analyzed {
	answers: DecisionAnswers;
	tokens: number;
}

export interface ProjectStatuses {
	statusOf: Map<ItemId, Record<string, string | null>>;
	incomplete: Set<ItemId>;
	definitions: DashProject[];
}

export interface Readers {
	sources(
		specs: SourceSpec[],
		budget: CallBudget,
		detail?: SightingDetail
	): Promise<Map<string, SourceRead>>;
	items(ids: ItemId[], budget: CallBudget): Promise<ItemsResult>;
	teams(budget: CallBudget): Promise<TeamDTO[] | null>;
	projects(ids: ItemId[], budget: CallBudget): Promise<ProjectStatuses>;
	analyze?(request: DecisionRequest): Promise<Analyzed | null>;
}

interface Run {
	generation: number;
	clock: () => number;
	budget: CallBudget;
	sends: CallBudget;
}

export interface WorkspaceMoment {
	data: WorkspaceData;
	at: number;
}

export type Channel = 'push' | 'slack';

export interface Sender {
	channels(): Promise<Channel[]>;
	requestsPerMessage(channels: Channel[]): number;
	send(message: PushMessage, channels: Channel[]): Promise<Record<Channel, ChannelOutcome>>;
}

export interface WorkspaceDeps {
	store: WorkspaceStore;
	readers: Readers;
	sender: Sender;
	origin: string;
	analysisBudget: number;
	now(): number;
	setAlarm(at: number | null): void;
	announce(before: WorkspaceMoment, after: WorkspaceMoment): void;
	announceAlerts(): void;
	credentialRejected(): void;
	routes?: RouteTable;
}

const locatorOf = (repo: string, number: number) => `${repo.toLowerCase()}#${number}`;

function retriedDelivery(
	before: Extract<AlertDelivery, { status: 'pending' }>,
	channels: Record<string, ChannelOutcome>,
	at: number
): AlertDelivery {
	const attempts = (before.attempts ?? 0) + 1;
	return attempts >= MAX_DELIVERY_ATTEMPTS
		? { status: 'failed', at, channels }
		: { status: 'pending', attempts, retryAt: at + DELIVERY_RETRY_MS * attempts };
}

export class WorkspaceEngine {
	private interest: ReadonlySet<ItemId> = new Set();
	private unusable: string | null = null;
	private routesSent: Set<string>;

	private constructor(
		private readonly deps: WorkspaceDeps,
		private data: WorkspaceData,
		private sync: Sync
	) {
		this.routesSent = new Set(deps.store.readState<string[]>(ROUTES_KEY) ?? []);
	}

	static open(deps: WorkspaceDeps, now: number): WorkspaceEngine | null {
		const data = deps.store.load();
		if (!data) return null;
		const sync = restoredSync(deps.store.readState<Sync>(SYNC_KEY), now);
		const workspace = new WorkspaceEngine(deps, data, sync);
		workspace.apply(isDue(sync.boundaryAt, now) ? { kind: 'time' } : [], now);
		return workspace;
	}

	static create(deps: WorkspaceDeps, config: Config, now: number): WorkspaceEngine {
		const workspace = new WorkspaceEngine(deps, deps.store.create(config), initialSync(now));
		workspace.apply({ kind: 'settings', settings: config.settings }, now);
		return workspace;
	}

	get snapshot(): WorkspaceData {
		return this.data;
	}

	get schedule(): Sync {
		return this.sync;
	}

	get broken(): boolean {
		return this.unusable !== null;
	}

	close() {
		this.unusable ??= 'This workspace was closed.';
	}

	private persist(write: () => void) {
		if (this.unusable) throw new Error(this.unusable);
		try {
			write();
		} catch (error) {
			this.unusable = 'This workspace failed to save. Open it again.';
			throw error;
		}
	}

	apply(input: Input | Input[], now: number): CommitResult {
		const result = commit(this.data, input, now);
		const { interest } = result;
		const remembered = new Set([
			...result.data.items.keys(),
			...interest,
			...Object.keys(this.sync.pendingReads)
		]);
		const sync: Sync = {
			...forgetReads(withSources(this.sync, result.data.sources.keys()), remembered),
			boundaryAt: result.nextBoundary,
			analysis: this.analysisQueue(result.data, interest, now),
			deliveryDue: result.alerts.length ? now : this.sync.deliveryDue,
			routesDue: this.routesDueAfter(result.data, interest, now),
			committedAt: now
		};
		this.persist(() => this.deps.store.save(result, now, { [SYNC_KEY]: sync }));
		const before = { data: this.data, at: this.sync.committedAt };
		this.data = result.data;
		this.interest = interest;
		this.sync = sync;
		this.deps.announce(before, { data: this.data, at: now });
		this.reschedule();
		return result;
	}

	private ownRoutes({ config }: WorkspaceData): string[] {
		const { routes } = this.deps;
		return routes
			? [personRoute(routes.userId), ...config.teams.map((team) => teamRoute(team.slug))]
			: [];
	}

	private wantedRoutes(data = this.data, interest = this.interest) {
		return new Set([...routesOf(data.items, interest).keys(), ...this.ownRoutes(data)]);
	}

	private routesDueAfter(
		data: WorkspaceData,
		interest: ReadonlySet<ItemId>,
		now: number,
		pending = this.sync.routesDue
	) {
		if (!this.deps.routes || pending !== null) return pending;
		const wanted = this.wantedRoutes(data, interest);
		const same =
			wanted.size === this.routesSent.size && [...wanted].every((r) => this.routesSent.has(r));
		return same ? null : now;
	}

	invalidate(routes: string[], now: number) {
		if (this.sync.lifecycle !== 'active') return;
		const byRoute = routesOf(this.data.items, this.interest);
		const changed = routes.flatMap((route) => byRoute.get(route) ?? []);
		const own = new Set(this.ownRoutes(this.data));
		const mayJoinView = routes.some((route) => own.has(route));
		if (!changed.length && !mayJoinView) return;
		const sync = requestReads(this.sync, changed, now);
		this.saveSync({ ...(mayJoinView ? discoverSoon(sync, now) : sync), lastWebhookAt: now });
	}

	private async syncRoutes(run: Run, repair: boolean) {
		const table = this.deps.routes!;
		const wanted = this.wantedRoutes();
		try {
			const sent = repair ? new Set(await table.list()) : this.routesSent;
			if (!this.stillCurrent(run.generation)) return;
			const now = run.clock();
			await table.apply(
				[...wanted].filter((route) => !sent.has(route)),
				[...sent].filter((route) => !wanted.has(route)),
				now
			);
			if (!this.stillCurrent(run.generation)) return;
			this.persist(() => this.deps.store.writeState(ROUTES_KEY, [...wanted]));
			this.routesSent = wanted;
			this.sync = {
				...this.sync,
				routesDue: this.routesDueAfter(this.data, this.interest, now, null)
			};
		} catch (error) {
			console.error('route sync failed', (error as Error).message);
			const retryAt = run.clock() + ROUTES_RETRY_MS;
			this.sync = {
				...this.sync,
				routesDue: retryAt,
				cleanupAt: repair ? retryAt : this.sync.cleanupAt
			};
		}
	}

	private async dropRoutes() {
		if (!this.deps.routes || (!this.routesSent.size && this.sync.routesDue === null)) return;
		this.persist(() => this.deps.store.writeState(ROUTES_KEY, []));
		this.routesSent = new Set();
		this.sync = { ...this.sync, routesDue: null };
		await this.deps.routes
			.clear()
			.catch((error: Error) => console.error('route delete failed', error.message));
	}

	private requestsFor(id: ItemId, now: number, data = this.data) {
		const item = data.items.get(id);
		if (!item) return [];
		const { me, settings, analysisVersion } = data.config;
		return analysisRequests(
			item.analysis,
			item.facts,
			me,
			settings.categoryGroups,
			analysisVersion,
			now
		);
	}

	private analysisQueue(data: WorkspaceData, interest: ReadonlySet<ItemId>, now: number): ItemId[] {
		if (!data.config.settings.smartDecisions || !this.deps.readers.analyze) return [];
		return [...interest]
			.filter((id) => this.requestsFor(id, now, data).length > 0)
			.slice(0, MAX_ANALYSIS_QUEUE);
	}

	private saveSync(sync = this.sync) {
		this.persist(() => this.deps.store.writeState(SYNC_KEY, sync));
		this.sync = sync;
		this.reschedule();
	}

	private reschedule() {
		this.deps.setAlarm(nextWake(this.sync, this.interest, this.deps.now()));
	}

	touch(now: number) {
		const resumed = this.sync.lifecycle === 'paused';
		const next = touched(this.sync, now);
		this.saveSync(resumed ? { ...next, quietReads: [...this.interest] } : next);
		if (resumed) this.apply({ kind: 'reseed' }, now);
	}

	used(now: number) {
		if (this.sync.lifecycle === 'paused' || now - this.sync.lastActive >= USED_WRITE_GAP_MS)
			this.touch(now);
	}

	async recheck(id: ItemId, clock: () => number) {
		const run = this.newRun(clock);
		if (this.mayCallGithub(run)) await this.readItems([id], run);
	}

	async sighted(seen: Fingerprint, clock: () => number) {
		if (this.interest.has(seen.id) && this.needsRead(seen, clock()))
			await this.recheck(seen.id, clock);
	}

	async search(search: string, clock: () => number): Promise<ItemsResponse> {
		const run = this.newRun(clock);
		if (!this.mayCallGithub(run)) throw new Error(tryAgainAfter(this.sync.retryAt.github, clock()));
		const { readers } = this.deps;
		const asked = compileSearch(search, this.data, clock());
		const reads = await readers.sources(asked.sources, run.budget, 'id');
		const wanted = this.settled(run) ? itemsToFetch(reads, this.data, this.interest) : [];
		const found = await readers.items(wanted, run.budget);
		const settled = this.settled(run);
		this.saveSync();
		if (!settled) throw new Error(this.sync.lastError ?? 'Hush stopped this search. Try again.');
		return searchAnswer(asked, reads, found, this.data, this.interest, clock());
	}

	stop(reason: string) {
		this.saveSync(stopped(this.sync, reason));
	}

	restart(now: number) {
		this.saveSync({
			...restarted(this.sync),
			routesDue: this.routesDueAfter(this.data, this.interest, now, null)
		});
		this.touch(now);
	}

	pushAvailable(hasPush: boolean) {
		if (this.sync.hasPush !== hasPush) this.saveSync({ ...this.sync, hasPush });
	}

	refreshBoards(now: number) {
		const boards = [...this.data.sources.values()].filter((s) => s.spec.adapter === 'board');
		const ids = boards.map((board) => board.spec.id);
		this.saveSync(readAgainNow(this.sync, ids, now));
	}

	refreshEverything(now: number) {
		this.saveSync(readAgainNow(this.sync, this.data.sources.keys(), now));
	}

	refreshTeamsSoon(now: number) {
		this.saveSync({ ...this.sync, teamsDue: now });
	}

	deliverSoon(now: number) {
		this.saveSync({ ...this.sync, deliveryDue: now });
	}

	appPresent(lease: PresenceLease, now: number) {
		this.saveSync(seenBy(this.sync, lease, now));
	}

	private stillCurrent(generation: number) {
		return (
			!this.unusable && this.sync.generation === generation && this.sync.lifecycle === 'active'
		);
	}

	private mayCallGithub(run: Run) {
		return (
			this.stillCurrent(run.generation) && run.budget.open && githubOpen(this.sync, run.clock())
		);
	}

	private settled(run: Run): boolean {
		if (!this.stillCurrent(run.generation)) return false;
		const { retryAt, quota, unauthorized } = run.budget;
		if (unauthorized) {
			this.sync = tokenRefused(this.sync, run.clock());
			if (this.sync.lifecycle === 'stopped') this.deps.credentialRejected();
			return false;
		}
		if (quota) this.sync = { ...this.sync, quota, refusedSince: null };
		if (retryAt !== null)
			this.sync = githubUnavailable(this.sync, retryAt, 'GitHub asked Hush to wait.');
		return true;
	}

	private newRun(clock: () => number): Run {
		return {
			generation: this.sync.generation,
			clock,
			budget: new CallBudget(RUN_CALL_BUDGET),
			sends: new CallBudget(RUN_SEND_BUDGET)
		};
	}

	async run(clock: () => number): Promise<void> {
		this.sync = pausedIfIdle(this.sync, clock());
		const run = this.newRun(clock);
		await this.readGithub(run);
		if (this.stillCurrent(run.generation)) await this.runAnalysis(run);
		if (this.stillCurrent(run.generation) && isDue(this.sync.boundaryAt, clock()))
			this.apply({ kind: 'time' }, clock());
		if (this.stillCurrent(run.generation)) await this.deliver(run);
		if (this.stillCurrent(run.generation)) await this.cleanUp(run);
		if (!this.unusable && this.sync.lifecycle !== 'active') await this.dropRoutes();
		if (!this.unusable) this.saveSync();
	}

	private async readGithub(run: Run) {
		const { clock } = run;
		if (this.mayCallGithub(run) && isDue(this.sync.teamsDue, clock())) await this.refreshTeams(run);
		if (this.mayCallGithub(run)) await this.refreshSources(sourcesToRead(this.sync, clock()), run);
		if (this.mayCallGithub(run))
			await this.readItems(itemsToRead(this.sync, this.interest, clock()), run);
		if (this.mayCallGithub(run) && isDue(this.sync.projectsDue, clock()))
			await this.refreshProjects(run);
	}

	private async cleanUp(run: Run) {
		const cleanupDue = isDue(this.sync.cleanupAt, run.clock());
		if (cleanupDue) this.forgetOld(run.clock());
		if (this.deps.routes && (cleanupDue || isDue(this.sync.routesDue, run.clock())))
			await this.syncRoutes(run, cleanupDue);
	}

	itemAt(repo: string, number: number): ItemId | null {
		const wanted = locatorOf(repo, number);
		for (const item of this.data.items.values())
			if (locatorOf(item.facts.repo, item.facts.number) === wanted) return item.id;
		return null;
	}

	private departedOpenMembers(reads: Map<string, SourceRead>): Map<string, ItemId[]> {
		const members = new Set([...this.data.views.values()].flatMap((state) => state.members));
		const isOpenMember = (id: ItemId) =>
			members.has(id) && this.data.items.get(id)?.facts.state === 'open';
		return new Map(
			[...reads].map(([sourceId, read]) => {
				if (read.outcome !== 'ok') return [sourceId, []];
				const found = new Set(read.window.candidates.map(({ id }) => id));
				const before = this.data.sources.get(sourceId)?.window?.candidates ?? [];
				const departed = before.filter(({ id }) => !found.has(id) && isOpenMember(id));
				return [sourceId, departed.map(({ id }) => id)];
			})
		);
	}

	private keeping(ids: ItemId[], read: SourceRead): SourceRead {
		if (read.outcome !== 'ok') return read;
		const kept = ids.flatMap((id) => this.data.items.get(id)?.facts ?? []);
		return {
			...read,
			window: { ...read.window, candidates: [...read.window.candidates, ...kept] }
		};
	}

	private needsRead(seen: Fingerprint, now: number) {
		const stored = this.data.items.get(seen.id);
		if (stored) return changedSince(stored.facts, seen);
		return now - (this.sync.readAt[seen.id] ?? 0) >= UNREADABLE_RETRY_MS;
	}

	private async refreshSources(ids: string[], run: Run) {
		if (!ids.length) return;
		const startedAt = run.clock();
		const specs = ids.flatMap((id) => this.data.sources.get(id)?.spec ?? []);
		const answers = await this.deps.readers.sources(specs, run.budget);
		if (!this.settled(run)) return;
		const limited = run.budget.retryAt !== null;
		const reads = new Map([...answers].filter(([, read]) => !limited || read.outcome !== 'failed'));
		const departedBySource = this.departedOpenMembers(reads);
		const departed = [...new Set([...departedBySource.values()].flat())];
		const probedAt = run.clock();
		const probe =
			departed.length && this.mayCallGithub(run)
				? await this.deps.readers.items(departed.slice(0, MAX_DEPARTURE_READS), run.budget)
				: null;
		if (!this.settled(run)) return;
		const now = run.clock();
		const justRead = new Set(probe?.read.map((facts) => facts.id));
		const explained = new Set([...justRead, ...(probe?.inaccessible ?? [])]);
		const unexplainedIn = (sourceId: string) =>
			(departedBySource.get(sourceId) ?? []).filter((id) => !explained.has(id));
		const inputs: Input[] = [...reads].map(([sourceId, read]) => ({
			kind: 'source',
			sourceId,
			read: this.keeping(unexplainedIn(sourceId), read)
		}));
		this.sync = this.afterSourceReads(reads, startedAt, now);
		if (probe) inputs.push(this.acceptItems(probe, probedAt, now));
		const changed = [...reads.values()]
			.flatMap((read) => (read.outcome === 'ok' ? read.window.candidates : []))
			.filter((seen) => !justRead.has(seen.id) && this.needsRead(seen, now))
			.map(({ id }) => id);
		this.sync = requestReads(this.sync, changed, now);
		this.apply(inputs, now);
	}

	private afterSourceReads(reads: Map<string, SourceRead>, startedAt: number, now: number): Sync {
		const sync = sourcesRead(this.sync, reads.keys(), startedAt);
		const outcomes = [...reads.values()];
		if (outcomes.some((read) => read.outcome === 'ok'))
			return { ...sync, checkedAt: now, lastError: null };
		const failure = outcomes.find((read) => read.outcome === 'failed');
		return failure ? { ...sync, lastError: failure.error } : sync;
	}

	private acceptItems(result: ItemsResult, startedAt: number, now: number): Input {
		const upToDate = (id: ItemId) => startedAt >= (this.sync.readAt[id] ?? 0);
		const read = result.read.filter((facts) => upToDate(facts.id));
		const inaccessible = result.inaccessible.filter(upToDate);
		const quiet = new Set(this.sync.quietReads);
		const readIds = read.map((facts) => facts.id);
		this.sync = readsFailed(
			readsDone(this.sync, [...readIds, ...inaccessible], startedAt),
			result.failed,
			startedAt,
			now
		);
		return {
			kind: 'items',
			read,
			inaccessible,
			quietIds: readIds.filter((id) => quiet.has(id))
		};
	}

	private async readItems(ids: ItemId[], run: Run) {
		if (!ids.length) return;
		const startedAt = run.clock();
		const result = await this.deps.readers.items(ids, run.budget);
		if (!this.settled(run)) return;
		const now = run.clock();
		this.apply(this.acceptItems(result, startedAt, now), now);
	}

	private urgent(id: ItemId) {
		const item = this.data.items.get(id);
		if (!item) return false;
		const { me, settings, analysisVersion } = this.data.config;
		return analysisView(item.analysis, item.facts, me, settings.smartDecisions, analysisVersion)
			.decisions.urgent;
	}

	private deliveryPlan(pending: StoredAlert[], channels: Channel[], now: number) {
		return planDelivery(pending, {
			settings: this.data.config.settings,
			now,
			origin: this.deps.origin,
			hasChannel: channels.length > 0,
			appInFocus: now < this.sync.focusedUntil,
			appSeenAt: this.sync.appSeenAt,
			state: this.sync.delivery,
			lastPushOf: (id) => this.deps.store.lastPushOf(id),
			heldByAttention: (id) => {
				const item = this.data.items.get(id);
				return !item || holdsAlerts(item, this.data.config.me, now);
			},
			urgent: (id) => this.urgent(id),
			tagOf: (id) => {
				const facts = this.data.items.get(id)?.facts;
				return facts ? subjectKey(facts.repo, facts.number) : id;
			}
		});
	}

	private delivered(outgoing: Outgoing, outcomes: Record<Channel, ChannelOutcome>, at: number) {
		const sent = Object.values(outcomes).includes('sent');
		const { settings } = this.data.config;
		const delivery = sent
			? {
					recentSends: keptSends([...this.sync.delivery.recentSends, at], at, settings.pushLimit),
					lastDigestAt: outgoing.digest ? at : this.sync.delivery.lastDigestAt
				}
			: this.sync.delivery;
		this.persist(() => {
			for (const alertId of outgoing.alertIds) {
				const before = this.deps.store.deliveryOf(alertId);
				if (sent) this.deps.store.setDelivery(alertId, { status: 'sent', at, channels: outcomes });
				else if (before?.status === 'pending')
					this.deps.store.setDelivery(alertId, retriedDelivery(before, outcomes, at));
			}
		});
		this.saveSync({ ...this.sync, delivery });
	}

	private async deliver(run: Run) {
		while (this.sync.deliveryDue !== null) {
			if (!this.deps.store.pendingAlerts().length) {
				this.sync = { ...this.sync, deliveryDue: null };
				return;
			}
			const channels = await this.deps.sender.channels();
			if (!this.stillCurrent(run.generation)) return;
			const now = run.clock();
			const plan = this.deliveryPlan(this.deps.store.pendingAlerts(), channels, now);
			this.persist(() => {
				for (const { alertId, reason } of plan.skip)
					this.deps.store.setDelivery(alertId, { status: 'skipped', reason });
			});
			if (plan.skip.length) this.deps.announceAlerts();
			const { next, waitUntil } = plan;
			if (!next || !run.sends.take(this.deps.sender.requestsPerMessage(channels))) {
				this.sync = { ...this.sync, deliveryDue: next ? now : waitUntil };
				return;
			}
			const outcomes = await this.deps.sender.send(next.message, channels);
			if (this.unusable) return;
			this.delivered(next, outcomes, run.clock());
			this.deps.announceAlerts();
		}
	}

	private async refreshTeams(run: Run) {
		const teams = await this.deps.readers.teams(run.budget);
		if (!this.settled(run)) return;
		const now = run.clock();
		this.sync = { ...this.sync, teamsDue: now + (teams ? TEAMS_EVERY_MS : TEAMS_RETRY_MS) };
		if (teams) this.apply({ kind: 'teams', teams }, now);
	}

	private projectItemIds(): ItemId[] {
		const { settings, projectAccess } = this.data.config;
		if (projectAccess === 'none') return [];
		const wanted = settings.views.filter(
			(view) => projectKeyOf(view.groupBy) || viewChoices(view).some(({ text }) => readsBoard(text))
		);
		const ids = new Set(
			wanted.flatMap((view) => {
				const state = this.data.views.get(view.id);
				return state ? [...state.members, ...state.retained] : [];
			})
		);
		const readAt = (id: ItemId) => this.sync.projectReadAt[id] ?? 0;
		return [...ids].sort((a, b) => readAt(a) - readAt(b)).slice(0, MAX_PROJECT_READS);
	}

	private facetAfter(id: ItemId, statuses: ProjectStatuses): ProjectFacet {
		const fresh = statuses.statusOf.get(id);
		if (fresh && !statuses.incomplete.has(id))
			return { state: 'known', statuses: fresh, stale: false };
		const previous = this.data.items.get(id)?.project;
		return previous?.state === 'known' ? { ...previous, stale: true } : { state: 'unknown' };
	}

	private async refreshProjects(run: Run) {
		const ids = this.projectItemIds();
		const startedAt = run.clock();
		this.sync = { ...this.sync, projectsDue: startedAt + PROJECTS_EVERY_MS };
		if (!ids.length) return;
		const statuses = await this.deps.readers.projects(ids, run.budget);
		if (!this.settled(run)) return;
		const projectReadAt = Object.fromEntries(
			Object.entries(this.sync.projectReadAt).filter(([id]) => this.data.items.has(id))
		);
		for (const id of ids) projectReadAt[id] = startedAt;
		this.sync = { ...this.sync, projectReadAt };
		this.apply(
			{
				kind: 'projects',
				facets: ids.map((id) => [id, this.facetAfter(id, statuses)]),
				definitions: statuses.definitions
			},
			run.clock()
		);
	}

	private analysisPaused(now: number) {
		if (now < this.sync.retryAt.ai) return true;
		if (analysisSpent(this.sync, now) < this.deps.analysisBudget) return false;
		this.sync = pausedUntil(this.sync, 'ai', nextUtcDay(now));
		return true;
	}

	private acceptAnswer(id: ItemId, asked: AnalysisRequest, answers: DecisionAnswers, now: number) {
		const item = this.data.items.get(id);
		const { me, analysisVersion } = this.data.config;
		if (!item || currentInputOf(asked.family, item.facts, me) !== asked.input) return;
		const analysis = mergeAnalysis(item.analysis, analysisVersion, asked, answers);
		if (!analysis) {
			this.sync = pausedUntil(this.sync, 'ai', now + ANALYSIS_RETRY_MS);
			return;
		}
		this.apply({ kind: 'analysis', itemId: id, analysis }, now);
	}

	private async runAnalysis(run: Run) {
		const analyze = this.deps.readers.analyze;
		if (!analyze) return;
		for (const id of itemsToAnalyze(this.sync, run.clock()))
			for (const asked of this.requestsFor(id, run.clock())) {
				if (this.analysisPaused(run.clock())) return;
				const analyzed = await analyze(asked.request);
				if (!this.stillCurrent(run.generation)) return;
				const now = run.clock();
				if (!analyzed) {
					this.sync = pausedUntil(this.sync, 'ai', now + ANALYSIS_RETRY_MS);
					return;
				}
				this.sync = analysisUsed(this.sync, analyzed.tokens, now);
				this.acceptAnswer(id, asked, analyzed.answers, now);
			}
	}

	private forgetOld(now: number) {
		const keep = (id: ItemId) => {
			const item = this.data.items.get(id)!;
			const { attention } = item;
			const lastRead = this.sync.readAt[id] ?? 0;
			return (
				this.interest.has(id) ||
				id in this.sync.pendingReads ||
				attention.muted ||
				attention.snooze !== null ||
				attention.pins.length > 0 ||
				now - lastRead < FORGET_AFTER_MS
			);
		};
		const forget = [...this.data.items.keys()].filter((id) => !keep(id));
		if (forget.length) this.apply({ kind: 'forget', itemIds: forget }, now);
		this.deps.store.forgetAlertsBefore(now - ALERT_HISTORY_MS);
		this.sync = cleanedUp(this.sync, now);
	}
}
