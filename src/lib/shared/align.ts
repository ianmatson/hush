export type Pair = [old: number, new: number];

const MAX_PAIRS = 250_000;

function sharedStart(a: string[], b: string[]): number {
	let count = 0;
	while (count < a.length && count < b.length && a[count] === b[count]) count++;
	return count;
}

function longestShared(a: string[], b: string[]): Pair[] {
	if (a.length * b.length > MAX_PAIRS) return [];
	const width = b.length + 1;
	const sharedLength = new Uint32Array((a.length + 1) * width);
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			sharedLength[i * width + j] =
				a[i] === b[j]
					? sharedLength[(i + 1) * width + j + 1] + a[i].length
					: Math.max(sharedLength[(i + 1) * width + j], sharedLength[i * width + j + 1]);
	const pairs: Pair[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) pairs.push([i++, j++]);
		else if (sharedLength[(i + 1) * width + j] >= sharedLength[i * width + j + 1]) i++;
		else j++;
	}
	return pairs;
}

const pairsFrom = (i: number, j: number, count: number) =>
	Array.from({ length: count }, (_, n): Pair => [i + n, j + n]);

export function align(a: string[], b: string[]): Pair[] {
	const start = sharedStart(a, b);
	const end = sharedStart(a.slice(start).reverse(), b.slice(start).reverse());
	const middle = longestShared(a.slice(start, a.length - end), b.slice(start, b.length - end));
	return [
		...pairsFrom(0, 0, start),
		...middle.map(([i, j]): Pair => [start + i, start + j]),
		...pairsFrom(a.length - end, b.length - end, end)
	];
}
