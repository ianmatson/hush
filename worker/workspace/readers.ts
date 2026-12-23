import type { SourceCount } from '../../src/lib/shared/item-views';
import type { SourceRead } from '../../src/lib/model/sources';
import type { SourceSpec } from '../../src/lib/model/types';
import {
	fetchItems,
	fetchTeams,
	readSearches,
	searchCounts,
	type CallBudget,
	type SightingDetail
} from '../github';
import { decide, decisionsAvailable, type DecisionEnv } from '../decide';
import { boardCount, itemStatuses, readBoards } from '../projects';
import type { Readers } from './engine';

export interface Credential {
	token: string;
	me: string;
}

const readBy = (specs: SourceSpec[], adapter: SourceSpec['adapter']) =>
	specs.filter((spec) => spec.adapter === adapter);

export async function readSources(
	token: string,
	specs: SourceSpec[],
	budget: CallBudget,
	detail?: SightingDetail
): Promise<Map<string, SourceRead>> {
	const [searches, boards] = await Promise.all([
		readSearches(token, readBy(specs, 'search'), budget, detail),
		readBoards(token, readBy(specs, 'board'), budget, detail)
	]);
	return new Map([...searches, ...boards]);
}

function totalOf(specs: SourceSpec[], counts: Map<string, number | null>): SourceCount | null {
	const total: SourceCount = { pr: null, issue: null };
	for (const { id, kind } of specs) {
		const count = counts.get(id) ?? null;
		if (count === null) return null;
		total[kind] = (total[kind] ?? 0) + count;
	}
	return total;
}

export async function countSources(
	token: string,
	groups: SourceSpec[][]
): Promise<(SourceCount | null)[]> {
	const specs = groups.flat();
	const [searches, boards] = [readBy(specs, 'search'), readBy(specs, 'board')];
	const [searched, onBoards] = await Promise.all([
		searchCounts(
			token,
			searches.map((spec) => spec.query)
		),
		Promise.all(boards.map((spec) => boardCount(token, spec.query).catch(() => null)))
	]);
	const counts = [...searched, ...onBoards];
	const byId = new Map([...searches, ...boards].map(({ id }, k) => [id, counts[k]]));
	return groups.map((group) => totalOf(group, byId));
}

export function githubReaders(credential: () => Promise<Credential>): Readers {
	return {
		async sources(specs, budget, detail) {
			const { token } = await credential();
			return readSources(token, specs, budget, detail);
		},
		async items(ids, budget) {
			const { token, me } = await credential();
			return fetchItems(token, me, ids, budget).catch(() => ({
				read: [],
				inaccessible: [],
				failed: ids
			}));
		},
		async teams(budget) {
			const { token, me } = await credential();
			const result = await fetchTeams(token, me, budget).catch(() => null);
			return result && !result.error ? result.teams : null;
		},
		async projects(ids, budget) {
			const { token } = await credential();
			const result = await itemStatuses(token, ids, budget).catch(() => null);
			if (!result) return { statusOf: new Map(), incomplete: new Set(ids), definitions: [] };
			const missing = ids.filter((id) => !result.statusOf.has(id));
			return {
				statusOf: result.statusOf,
				incomplete: new Set([...(result.incomplete ?? []), ...missing]),
				definitions: result.projects
			};
		}
	};
}

export function modelAnalyzer(env: DecisionEnv): Readers['analyze'] {
	if (!decisionsAvailable(env)) return undefined;
	return async (request) => {
		const decided = await decide(env, request);
		return decided ? { answers: decided.answers, tokens: decided.tokens } : null;
	};
}
