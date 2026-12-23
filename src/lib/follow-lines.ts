import { align } from '$lib/shared/align';
import { parsePatch, type LineRange } from '$lib/shared/diff';

const rowsOf = (patch: string) =>
	parsePatch(patch).flatMap(({ lines }, hunk) =>
		lines.map(({ kind, text }, at) => ({ hunk, at, text: `${kind} ${text}` }))
	);

export function followLines(
	before: string,
	after: string,
	{ hunk, from, to }: LineRange
): LineRange | null {
	const old = rowsOf(before);
	const now = rowsOf(after);
	const kept = align(
		old.map((row) => row.text),
		now.map((row) => row.text)
	);
	const follow = (at: number) => {
		const index = old.findIndex((row) => row.hunk === hunk && row.at === at);
		const [oldAbove, newAbove] = kept.findLast(([i]) => i <= index) ?? [0, 0];
		return now[Math.min(newAbove + index - oldAbove, now.length - 1)];
	};
	const start = follow(from);
	const end = follow(to);
	if (!start || !end) return null;
	return { hunk: end.hunk, from: start.hunk === end.hunk ? start.at : end.at, to: end.at };
}
