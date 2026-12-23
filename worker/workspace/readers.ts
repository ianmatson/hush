import type { ExpandedQuery } from '../../src/lib/shared/dashboard';
import { SOURCE_RESULTS_MAX } from '../../src/lib/shared/item-views';
import type { Fingerprint, SourceRead } from '../../src/lib/model/sources';
import type { SourceSpec } from '../../src/lib/model/types';
import { fetchItems, fetchTeams, searchShort, type CallBudget, type SearchHit } from '../github';
import { decide, decisionsAvailable, type DecisionEnv } from '../decide';
import { boardShort, itemStatuses } from '../projects';
import type { Readers } from './engine';

export interface Credential {
	token: string;
	me: string;
}

interface ShortResult {
	hits: SearchHit[];
	errors: string[];
	failedSections: Set<string>;
	failedQueries: ExpandedQuery[];
	truncatedSections?: Set<string>;
}

type ShortReader = (
	token: string,
	queries: ExpandedQuery[],
	budget?: CallBudget
) => Promise<ShortResult>;

export async function readSources(
	token: string,
	specs: SourceSpec[],
	budget: CallBudget,
	run: { search: ShortReader; board: ShortReader }
): Promise<Map<string, SourceRead>> {
	const queries = (adapter: SourceSpec['adapter']): ExpandedQuery[] =>
		specs
			.filter((spec) => spec.adapter === adapter)
			.map((spec) => ({ section: spec.id, q: spec.query }));
	const [searched, boards] = await Promise.all([
		run.search(token, queries('search'), budget),
		run.board(token, queries('board'), budget)
	]);
	const failed = new Set([...searched.failedSections, ...boards.failedSections]);
	const retryable = new Set(
		[...searched.failedQueries, ...boards.failedQueries].map((query) => query.section)
	);
	const truncated = new Set([...(boards.truncatedSections ?? [])]);
	const errors = [...searched.errors, ...boards.errors];
	const candidates = new Map<string, Map<string, Fingerprint>>();
	for (const { query, ...seen } of [...searched.hits, ...boards.hits]) {
		const found = candidates.get(query.section) ?? new Map<string, Fingerprint>();
		const known = found.get(seen.id);
		if (!known || seen.updatedAt > known.updatedAt) found.set(seen.id, seen);
		candidates.set(query.section, found);
	}
	return new Map<string, SourceRead>(
		specs.map((spec): [string, SourceRead] => {
			const error = errors[0] ?? 'GitHub did not return this search.';
			if (failed.has(spec.id))
				return [
					spec.id,
					spec.adapter === 'board' && !retryable.has(spec.id)
						? { outcome: 'gone', error }
						: { outcome: 'failed', error }
				];
			const found = [...(candidates.get(spec.id)?.values() ?? [])];
			return [
				spec.id,
				{
					outcome: 'ok',
					window: {
						candidates: found,
						truncated: truncated.has(spec.id) || found.length >= SOURCE_RESULTS_MAX
					}
				}
			];
		})
	);
}

export function githubReaders(credential: () => Promise<Credential>): Readers {
	return {
		async sources(specs, budget) {
			const { token } = await credential();
			return readSources(token, specs, budget, { search: searchShort, board: boardShort });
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
