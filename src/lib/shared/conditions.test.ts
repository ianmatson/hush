import { describe, expect, it } from 'vitest';
import { parseExpr, searchChoices } from './query';
import {
	conditionInWords,
	emptyCondition,
	fieldsFor,
	numberDraftOf,
	numberValue,
	queryInWords,
	readConditions,
	withValues,
	writeConditions,
	type Conditions
} from './conditions';

const roundTrip = (query: string) => {
	const state = readConditions(query);
	expect(state).not.toBeNull();
	return writeConditions(state!);
};

describe('the conditions of a query', () => {
	it.each([
		'repo:acme/*',
		'repo:acme/* author:bots',
		'repo:acme/web OR label:bug',
		'repo:acme/* (label:bug OR label:crash)',
		'-author:bots label:docs',
		'is:draft size:<50',
		'about:"database migrations"',
		'type:pr label:bug',
		'label:bug,crash',
		'login flow',
		'-login',
		'author:alice,bots',
		'from:bob author:bots',
		'(label:bug) (label:urgent)',
		'label:x OR (label:a (label:b))',
		'is:pr is:draft',
		'is:open,merged label:bug'
	])('keeps the meaning of %s', (query) => {
		const back = roundTrip(query);
		expect(parseExpr(back).errors).toEqual([]);
		expect(parseExpr(back).expr).toEqual(parseExpr(query).expr);
	});

	it('reads groups at one level', () => {
		expect(readConditions('repo:acme/* (label:bug OR label:crash)')).toEqual({
			mode: 'all',
			items: [
				{ word: 'repo', negate: false, values: ['acme/*'] },
				{
					mode: 'any',
					conditions: [
						{ word: 'label', negate: false, values: ['bug'] },
						{ word: 'label', negate: false, values: ['crash'] }
					]
				}
			]
		});
	});

	it('leaves queries it cannot show to the text editor', () => {
		expect(readConditions('repo:a (label:b OR (label:c author:d))')).toBeNull();
		expect(readConditions('nope:1')).toBeNull();
	});

	it('leaves a negated group of words to the text editor, which keeps its meaning', () => {
		expect(readConditions('-(foo bar)')).toBeNull();
		expect(readConditions('-"foo bar"')).toBeNull();
		expect(readConditions('label:x -(foo bar)')).toBeNull();
	});

	it('shows bots among other values as one condition', () => {
		expect(readConditions('author:alice,bots')?.items).toEqual([
			{ word: 'author', negate: false, values: ['alice', 'bots'] }
		]);
		expect(queryInWords('author:alice,bots')).toBe('By alice or a bot');
	});

	it('writes nothing for empty conditions', () => {
		const state: Conditions = {
			mode: 'all',
			items: [emptyCondition('repo'), emptyCondition('label')]
		};
		expect(writeConditions(state)).toBe('');
	});

	it('asks for both when one word is there twice', () => {
		const bothLabels: Conditions = {
			mode: 'all',
			items: [
				{ word: 'label', negate: false, values: ['bug'] },
				{ word: 'label', negate: false, values: ['urgent'] }
			]
		};
		expect(writeConditions(bothLabels)).toBe('label:bug (label:urgent)');
		expect(readConditions('label:bug (label:urgent)')).toEqual(bothLabels);
		expect(writeConditions(bothLabels, 'search')).toBe('label:bug label:urgent');
	});

	it('quotes values with spaces', () => {
		const state: Conditions = {
			mode: 'any',
			items: [
				{ word: 'label', negate: false, values: ['good first issue'] },
				{ word: 'author', negate: true, values: ['bots'] }
			]
		};
		expect(writeConditions(state)).toBe('label:"good first issue" OR -author:bots');
	});

	it.each([
		['repo:acme/* -author:bots', 'In acme/* and not by a bot'],
		['label:bug OR type:pr', 'Labeled bug or pull request'],
		['type:pr size:<50', 'Pull request and under 50 changed lines'],
		['size:10..200', '10 to 200 changed lines'],
		['comments:>10', 'Over 10 comments'],
		['status:failure review:none', 'No review yet and CI failed'],
		['assignee:@me OR review-requested:@me', 'Assigned to you or review requested from you'],
		['updated:<@today-14d', 'Updated over 14 days ago'],
		['updated:>@today-7d', 'Updated in the last 7 days'],
		['created:<2026-01-01', 'Opened before 2026-01-01'],
		['created:2026-01-01..@today', 'Opened between 2026-01-01 and today'],
		['label:blocked OR about:"It waits"', 'Labeled blocked or about “It waits”'],
		['repo:acme/* (label:bug OR login)', 'In acme/* and (labeled bug or with “login”)'],
		['label:bots', 'Labeled bots'],
		['', '']
	])('says %s in words', (query, words) => {
		expect(queryInWords(query)).toBe(words);
	});

	it('says a query that it cannot take apart as written', () => {
		expect(queryInWords(' -(foo bar) ')).toBe('-(foo bar)');
	});

	it('reads the words that only GitHub knows in a search', () => {
		const search = 'is:pr is:public team-review-requested:@team -label:wip';
		const conditions = readConditions(search, 'search')!;
		expect(conditions.items.map((c) => conditionInWords(c as never))).toEqual([
			'pull request',
			'in a public repository',
			'review requested from your team',
			'not labeled wip'
		]);
		expect(writeConditions(conditions)).toBe(search);
	});

	it.each([
		'is:pr (repo:acme/web OR repo:acme/api)',
		'review-requested:@me OR (is:issue assignee:@me)',
		'is:open -login -timeout mentions:@me',
		'is:open (label:bug OR -label:wip) size:<50'
	])('shows the search %s, and keeps its meaning', (search) => {
		const conditions = readConditions(search, 'search');
		expect(conditions).not.toBeNull();
		expect(searchChoices(writeConditions(conditions!, 'search')).choices).toEqual(
			searchChoices(search).choices
		);
	});

	it('leaves a search with a phrase or an unknown word to the text editor', () => {
		expect(readConditions('is:pr "exact phrase"', 'search')).toBeNull();
		expect(readConditions('is:pr language:go', 'search')).toBeNull();
		expect(readConditions('label:"good first issue" login', 'search')?.items).toHaveLength(2);
	});

	it('offers one way to ask for a pull request or a draft', () => {
		const words = fieldsFor('rule').map((field) => field.word);
		expect(words).toContain('is');
		expect(words).not.toContain('type');
		expect(words).not.toContain('draft');
	});

	it.each(['<50', '<=50', '50', '>=50', '>50', '10..200'])(
		'keeps the meaning of size:%s as a number draft',
		(value) => {
			expect(numberValue(numberDraftOf(value))).toBe(value);
		}
	);

	it('keeps a range that has only one bound as a draft, with no value yet', () => {
		expect(numberDraftOf('')).toEqual({ op: '<', from: '', to: '' });
		expect(numberValue({ op: '..', from: '10', to: '' })).toBe('');
		expect(numberValue({ op: '..', from: '', to: '50' })).toBe('');
		expect(numberValue({ op: '>=', from: '', to: '' })).toBe('');
	});

	it('adds pasted values once each, trimmed, in the order they came', () => {
		expect(withValues([], 'bug,bug')).toEqual(['bug']);
		expect(withValues(['docs'], ' bug \ncrash, docs,bug,')).toEqual(['docs', 'bug', 'crash']);
		expect(withValues(['bug'], 'Bug')).toEqual(['bug', 'Bug']);
	});
});
