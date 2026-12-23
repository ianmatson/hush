import type { SourceCount } from '../../src/lib/shared/item-views';
import type { SourceRead } from '../../src/lib/model/sources';
import type { SourceSpec } from '../../src/lib/model/types';
import { fetchItems, fetchTeams, readSearches, searchCounts, type CallBudget } from '../github';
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
	budget: CallBudget
): Promise<Map<string, SourceRead>> {
	const [searches, boards] = await Promise.all([
		readSearches(token, readBy(specs, 'search'), budget),
		readBoards(token, readBy(specs, 'board'), budget)
	]);
	return new Map([...searches, ...boards]);
}

export async function countSources(token: string, specs: SourceSpec[]): Promise<SourceCount> {
	const [searches, boards] = [readBy(specs, 'search'), readBy(specs, 'board')];
	const [searched, onBoards] = await Promise.all([
		searchCounts(
			token,
			searches.map((spec) => spec.query)
		),
		Promise.all(boards.map((spec) => boardCount(token, spec.query)))
	]);
	const counts = [...searched, ...onBoards];
	const total: SourceCount = { pr: null, issue: null };
	[...searches, ...boards].forEach(({ kind }, k) => {
		total[kind] = (total[kind] ?? 0) + (counts[k] ?? 0);
	});
	return total;
}

export function githubReaders(credential: () => Promise<Credential>): Readers {
	return {
		async sources(specs, budget) {
			const { token } = await credential();
			return readSources(token, specs, budget);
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
