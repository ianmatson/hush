import { describe, expect, it } from 'vitest';
import { changedWords, changedWordsIn, markedParts, type TextRange } from './changed-words';
import type { DiffLine } from './shared/diff';

const textIn = (text: string, ranges: TextRange[]) =>
	ranges.map(({ from, to }) => text.slice(from, to));

function changes(oldText: string, newText: string) {
	const changed = changedWords(oldText, newText);
	return changed && [textIn(oldText, changed.old), textIn(newText, changed.new)];
}

const line = (kind: DiffLine['kind'], text: string): DiffLine => ({
	kind,
	text,
	oldLine: null,
	newLine: null
});

describe('changedWords', () => {
	it('finds the words that changed, and nothing around them', () => {
		expect(changes('const total = price * count;', 'const total = price * quantity;')).toEqual([
			['count'],
			['quantity']
		]);
	});

	it('marks only the side that has more', () => {
		expect(changes('see /docs/session-replay)', 'see /docs/session-replay/mobile)')).toEqual([
			[],
			['/mobile']
		]);
		expect(changes('| Workflows (email) | 10K |', '| Workflows | 10K |')).toEqual([
			['(email) '],
			[]
		]);
	});

	it('finds separate changes in one line', () => {
		expect(
			changes(
				'Mixpanel Agent, its AI assistant (formerly Spark), helps everyone explore data',
				'Its AI assistant helps everyone explore data'
			)
		).toEqual([['Mixpanel Agent, its', ' (formerly Spark),'], ['Its']]);
	});

	it('reads neighboring changed words as one change', () => {
		expect(
			changes(
				'It is a very fast tool for teams of all sizes',
				'It is an honest tool for teams of all sizes'
			)
		).toEqual([['a very fast'], ['an honest']]);
	});

	it('does not stop a long change for a small word that both lines have', () => {
		expect(
			changes(
				'His booking is saved. PostHog checks the email before it sends the email to him.',
				"His booking is saved. Here's his side of it:"
			)
		).toEqual([
			['PostHog checks the email before it sends the email to him.'],
			["Here's his side of it:"]
		]);
	});

	it('keeps close changes apart when the text between them says something', () => {
		expect(
			changes('| 10K messages/channel | $0.003000/email |', '| 10K emails | $0.003/email |')
		).toEqual([
			['messages/channel', '003000'],
			['emails', '003']
		]);
	});

	it('finds a long argument that changed in a short call', () => {
		expect(changes("	.replace(diffAddKeyHash, '')", "	.replace(annotationMarker, '$1')")).toEqual([
			['diffAddKeyHash'],
			['annotationMarker', '$1']
		]);
	});

	it('shows a changed indentation', () => {
		expect(changes('  return value;', '    return value;')).toEqual([['  '], ['    ']]);
	});

	it('knows words of every script', () => {
		expect(changes('Größe und Straße bleiben', 'Größe und Wege bleiben')).toEqual([
			['Straße'],
			['Wege']
		]);
	});

	it('gives nothing for lines that have little in common', () => {
		expect(changes('const a = first();', 'return somethingElse(entirely, new);')).toBeNull();
		expect(changes('', 'a new line')).toBeNull();
	});

	it('marks the whole middle of a line that is too long to compare', () => {
		const words = (word: string) => Array.from({ length: 600 }, (_, i) => `${word}${i}`).join(' ');
		const kept = 'same '.repeat(2000);
		const changed = changedWords(`${kept}${words('old')} end`, `${kept}${words('new')} end`);
		expect(changed?.old).toEqual([{ from: kept.length, to: kept.length + words('old').length }]);
	});
});

describe('changedWordsIn', () => {
	it('compares each deleted line with the added line that stands beside it', () => {
		const changed = changedWordsIn({
			lines: [
				line('context', 'same'),
				line('del', 'first old line'),
				line('del', 'second old line'),
				line('add', 'first new line'),
				line('add', 'second new line'),
				line('add', 'third new line'),
				line('context', 'same')
			]
		});
		expect([...changed.keys()].sort()).toEqual([1, 2, 3, 4]);
		expect(textIn('second old line', changed.get(2)!)).toEqual(['old']);
		expect(textIn('second new line', changed.get(4)!)).toEqual(['new']);
	});
});

describe('markedParts', () => {
	const token = (content: string, color?: string) => ({ content, color, italic: false });

	it('keeps the tokens as they are when nothing changed', () => {
		const tokens = [token('const', 'purple'), token(' a')];
		expect(markedParts(tokens, [])).toEqual([{ changed: false, tokens }]);
	});

	it('splits a token at the edges of a change and keeps its color', () => {
		expect(markedParts([token('session-replay', 'green')], [{ from: 8, to: 14 }])).toEqual([
			{ changed: false, tokens: [token('session-', 'green')] },
			{ changed: true, tokens: [token('replay', 'green')] }
		]);
	});

	it('holds one change together when it covers several tokens', () => {
		const tokens = [token('foo', 'blue'), token('('), token('bar', 'green'), token(')')];
		expect(markedParts(tokens, [{ from: 1, to: 6 }])).toEqual([
			{ changed: false, tokens: [token('f', 'blue')] },
			{ changed: true, tokens: [token('oo', 'blue'), token('('), token('ba', 'green')] },
			{ changed: false, tokens: [token('r', 'green'), token(')')] }
		]);
	});
});
