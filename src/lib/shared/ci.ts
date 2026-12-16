import type { CiState, CiWord } from './types';

const CI_WORD: Record<CiState, CiWord> = {
	SUCCESS: 'success',
	FAILURE: 'failure',
	ERROR: 'failure',
	PENDING: 'pending',
	EXPECTED: 'pending'
};

export const ciWord = (state: CiState | null | undefined): CiWord | null =>
	state ? (CI_WORD[state] ?? null) : null;

export const ciPassing = (state: CiState | null | undefined) => ciWord(state) === 'success';

export const ciFailing = (state: CiState | null | undefined) => ciWord(state) === 'failure';

export const ciRunning = (state: CiState | null | undefined) => ciWord(state) === 'pending';

export const ciFinished = (state: CiState | null | undefined) =>
	ciPassing(state) || ciFailing(state);

export interface CheckRunIdentity {
	check: string;
	source: string;
	attempt: number;
}

export function latestRunOfEachCheck<T>(runs: T[], identityOf: (run: T) => CheckRunIdentity): T[] {
	const latest = new Map<string, { runs: T[]; attempt: number }>();
	for (const run of runs) {
		const { check, source, attempt } = identityOf(run);
		const key = `${source}\n${check}`;
		const known = latest.get(key);
		if (!known || attempt > known.attempt) latest.set(key, { runs: [run], attempt });
		else if (attempt === known.attempt) known.runs.push(run);
	}
	return [...latest.values()].flatMap((entry) => entry.runs);
}
