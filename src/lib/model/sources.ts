import { HOUR_MS } from '../shared/durations';
import type { SubjectFacts } from '../shared/subject';
import type { Source, SourceHealth, SourceSpec, SourceWindow } from './types';

export const STALE_SOURCE_LIMIT_MS = HOUR_MS;

export type Fingerprint = Pick<
	SubjectFacts,
	'id' | 'updatedAt' | 'ci' | 'reviewDecision' | 'mergeable'
>;

export interface SourceSighting {
	candidates: Fingerprint[];
	truncated: boolean;
}

export type SourceRead =
	| { outcome: 'ok'; window: SourceSighting; error?: string }
	| { outcome: 'failed'; error: string }
	| { outcome: 'gone'; error: string };

type Version = Omit<Fingerprint, 'id'>;

export function changedSince(known: Version, seen: Version): boolean {
	const newerBy = Date.parse(seen.updatedAt) - Date.parse(known.updatedAt);
	if (newerBy !== 0) return newerBy > 0;
	return (
		seen.ci !== known.ci ||
		seen.reviewDecision !== known.reviewDecision ||
		(seen.mergeable !== 'UNKNOWN' &&
			(seen.mergeable === 'CONFLICTING') !== (known.mergeable === 'CONFLICTING'))
	);
}

const membersOf = ({ candidates, truncated }: SourceSighting): SourceWindow => ({
	candidates: candidates.map(({ id }) => ({ id })).sort((a, b) => (a.id < b.id ? -1 : 1)),
	truncated
});

export const newSource = (spec: SourceSpec): Source => ({
	spec,
	window: null,
	failedSince: null,
	error: null
});

export function applySourceRead(source: Source, read: SourceRead, now: number): Source {
	if (read.outcome === 'ok')
		return {
			...source,
			window: membersOf(read.window),
			failedSince: null,
			error: read.error ?? null
		};
	if (read.outcome === 'gone')
		return { ...source, window: null, failedSince: null, error: read.error };
	return { ...source, failedSince: source.failedSince ?? now, error: read.error };
}

export const staleUntil = (source: Source) =>
	source.failedSince === null ? null : source.failedSince + STALE_SOURCE_LIMIT_MS;

export function usableWindow(source: Source | undefined, now: number): SourceWindow | null {
	if (!source?.window) return null;
	const until = staleUntil(source);
	return until === null || now < until ? source.window : null;
}

export function sourceHealth(
	source: Source | undefined,
	sourceId: string,
	now: number
): SourceHealth {
	const window = usableWindow(source, now);
	return {
		sourceId,
		stale: !!window && source?.failedSince !== null,
		unknown: !window,
		truncated: !!window?.truncated,
		error: source?.error ?? null
	};
}

export const withSpec = (source: Source | undefined, spec: SourceSpec): Source =>
	source ? { ...source, spec } : newSource(spec);
