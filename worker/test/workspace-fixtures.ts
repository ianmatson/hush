import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS } from '../../src/lib/shared/settings';
import type { SubjectFacts } from '../../src/lib/shared/subject';
import type { ItemView, Settings, TeamDTO } from '../../src/lib/shared/types';
import { ANALYSIS_VERSION, EFFORT, fingerprint, ME, NOW } from '../../src/lib/model/testing';
import type { ItemId, SourceSpec } from '../../src/lib/model/types';
import type { SourceRead } from '../../src/lib/model/sources';
import type { CallBudget } from '../github';
import type { Config } from '../workspace/commit';
import {
	WorkspaceStore,
	type ChannelOutcome,
	type SqlStorage,
	type SqlValue
} from '../workspace/store';
import type { PushMessage } from '../webpush';
import type {
	ItemsResult,
	ProjectStatuses,
	Readers,
	Channel,
	Sender,
	WorkspaceDeps,
	WorkspaceMoment
} from '../workspace/engine';

export function memoryStorage(): SqlStorage & { db: DatabaseSync } {
	const db = new DatabaseSync(':memory:');
	return {
		db,
		sql: {
			exec(query: string, ...bindings: SqlValue[]) {
				const statements = query.split(';').filter((part) => part.trim());
				if (statements.length > 1) {
					db.exec(query);
					return { toArray: () => [] };
				}
				const rows = db.prepare(query).all(...bindings);
				return { toArray: () => rows as never[] };
			}
		} as SqlStorage['sql'],
		transactionSync<T>(work: () => T): T {
			db.exec('BEGIN');
			try {
				const result = work();
				db.exec('COMMIT');
				return result;
			} catch (error) {
				db.exec('ROLLBACK');
				throw error;
			}
		}
	};
}

export function settingsWith(views: ItemView[], over: Partial<Settings> = {}): Settings {
	return {
		...DEFAULT_SETTINGS,
		categoryGroups: [EFFORT],
		pushFacts: ['review-requested', 'snooze-over', 'ci-failed'],
		views,
		...over
	};
}

export const configWith = (settings: Settings): Config => ({
	me: ME,
	settings,
	teams: [],
	projectAccess: 'none',
	analysisVersion: ANALYSIS_VERSION,
	projects: []
});

export class FakeReaders implements Readers {
	sourceResults: ((specs: SourceSpec[]) => Map<string, SourceRead>)[] = [];
	facts = new Map<ItemId, SubjectFacts>();
	itemCalls: ItemId[][] = [];
	beforeItemsAnswer: (() => void) | null = null;
	analyze?: Readers['analyze'];

	sourceCalls = 0;
	beforeSourcesAnswer: ((budget: CallBudget) => void) | null = null;

	async sources(specs: SourceSpec[], budget: CallBudget): Promise<Map<string, SourceRead>> {
		this.sourceCalls++;
		this.beforeSourcesAnswer?.(budget);
		const next = this.sourceResults.shift() ?? this.lastSourceResult;
		this.lastSourceResult = next;
		return new Map([...(next?.(specs) ?? [])].map(([id, read]) => [id, this.asGithubSeesIt(read)]));
	}

	private lastSourceResult: ((specs: SourceSpec[]) => Map<string, SourceRead>) | undefined;

	private asGithubSeesIt(read: SourceRead): SourceRead {
		if (read.outcome !== 'ok') return read;
		const candidates = read.window.candidates.map((seen) =>
			fingerprint(seen.id, { ...seen, ...this.fingerprintIn(seen.id) })
		);
		return { ...read, window: { ...read.window, candidates } };
	}

	private fingerprintIn(id: ItemId) {
		const facts = this.facts.get(id);
		if (!facts) return {};
		const { updatedAt, ci, reviewDecision, mergeable } = facts;
		return { updatedAt, ci, reviewDecision, mergeable };
	}

	teamsResult: TeamDTO[] | null = [];
	projectStatuses: ProjectStatuses = {
		statusOf: new Map(),
		incomplete: new Set(),
		definitions: []
	};
	projectCalls: ItemId[][] = [];

	async teams(): Promise<TeamDTO[] | null> {
		return this.teamsResult;
	}

	async projects(ids: ItemId[]): Promise<ProjectStatuses> {
		this.projectCalls.push(ids);
		return this.projectStatuses;
	}

	inaccessible = new Set<ItemId>();

	async items(ids: ItemId[]): Promise<ItemsResult> {
		this.itemCalls.push(ids);
		this.beforeItemsAnswer?.();
		return {
			read: ids.flatMap((id) => this.facts.get(id) ?? []),
			inaccessible: ids.filter((id) => this.inaccessible.has(id)),
			failed: ids.filter((id) => !this.facts.has(id) && !this.inaccessible.has(id))
		};
	}
}

export class FakeSender implements Sender {
	open: Channel[] = ['push'];
	sent: PushMessage[] = [];
	outcome: ChannelOutcome = 'sent';

	async channels() {
		return this.open;
	}

	requestsPerMessage(channels: Channel[]) {
		return channels.length;
	}

	async send(message: PushMessage, channels: Channel[]) {
		this.sent.push(message);
		return Object.fromEntries(channels.map((channel) => [channel, this.outcome])) as Record<
			Channel,
			ChannelOutcome
		>;
	}
}

export function harness() {
	const storage = memoryStorage();
	const store = new WorkspaceStore(storage);
	store.migrate();
	const readers = new FakeReaders();
	const alarms: (number | null)[] = [];
	const announced: { before: WorkspaceMoment; after: WorkspaceMoment }[] = [];
	let rejected = 0;
	let alertAnnouncements = 0;
	const sender = new FakeSender();
	let now = NOW;
	const deps: WorkspaceDeps = {
		store,
		readers,
		analysisBudget: 1_000_000,
		now: () => now,
		origin: 'https://app.hush-gh.com',
		sender,
		announceAlerts: () => void alertAnnouncements++,
		setAlarm: (at) => void alarms.push(at),
		announce: (before, after) => void announced.push({ before, after }),
		credentialRejected: () => void rejected++
	};
	return {
		storage,
		store,
		readers,
		deps,
		alarms,
		announced,
		rejectedCount: () => rejected,
		sender,
		alertAnnouncements: () => alertAnnouncements,
		clock: () => now,
		advance: (ms: number) => void (now += ms)
	};
}
