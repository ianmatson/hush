import { describe, expect, it } from 'vitest';
import { queryMatches } from './rules';
import { dateMatches, queryError, resolveToday, searchChoices, suggest } from './query';
import { validateViews } from './item-views';
import { parseSettings } from './settings';
import type { Enrichment, ItemView, RuleFacts } from './types';

const NOW = Date.parse('2026-10-10T15:00:00Z');

function item(enrichment: Partial<Enrichment> = {}, over: Partial<RuleFacts> = {}): RuleFacts {
	return {
		repo: 'acme/web',
		subjectType: 'PullRequest',
		title: 'Fix the login timeout',
		me: 'ian',
		now: NOW,
		enrichment: {
			kind: 'pr',
			author: 'alice',
			labels: ['bug'],
			assignees: [],
			reviewRequests: [],
			additions: 20,
			deletions: 10,
			comments: 3,
			createdAt: '2026-09-01T10:00:00Z',
			updatedAt: '2026-10-08T10:00:00Z',
			...enrichment
		},
		...over
	};
}

const choicesOf = (search: string) => {
	const { choices, errors } = searchChoices(search);
	expect(errors).toEqual([]);
	return choices;
};
const onGithub = (search: string) => choicesOf(search).map((choice) => choice.github);
const errorOf = (search: string) => searchChoices(search).errors[0];

describe('searchChoices', () => {
	it('sends GitHub words to GitHub and keeps Hush words for Hush', () => {
		expect(choicesOf('is:pr review-requested:@me size:<50 category:effort/low')).toEqual([
			{
				text: 'is:pr review-requested:@me size:<50 category:effort/low',
				github: 'is:pr review-requested:@me',
				hush: 'size:<50 category:effort/low'
			}
		]);
	});
	it('keeps words that GitHub cannot read for Hush: bots and wildcards', () => {
		const [choice] = choicesOf('-author:bots assignee:al* label:bug');
		expect(choice.hush).toBe('-author:bots assignee:al*');
		expect(choice.github).toBe('label:bug');
	});
	it('asks GitHub for the owners of a repository wildcard, and checks the wildcard in Hush', () => {
		expect(choicesOf('repo:acme/web-*,acme/api-*,globex/site is:open')).toEqual([
			{
				text: 'repo:acme/web-*,acme/api-*,globex/site is:open',
				github: 'org:acme repo:globex/site is:open',
				hush: 'repo:acme/web-*,acme/api-*,globex/site'
			}
		]);
		expect(onGithub('repo:*/web is:open')).toEqual(['is:open']);
		expect(onGithub('repo:acme/*,*/web is:open')).toEqual(['is:open']);
		expect(onGithub('-repo:acme/* is:open')).toEqual(['is:open']);
	});
	it('means both when a Hush word is there twice, except for places and people', () => {
		const accepts = (search: string, lines: number) => {
			const change = item({ additions: lines, deletions: 0 });
			return choicesOf(search).some(({ hush }) => queryMatches(hush, change));
		};
		for (const search of ['size:>10 size:<100', 'size:>10 AND size:<100'])
			expect([5, 50, 200].map((lines) => accepts(search, lines))).toEqual([false, true, false]);
		expect(choicesOf('author:al* author:bots').map(({ hush }) => hush)).toEqual([
			'author:al* author:bots'
		]);
	});
	it('sends unknown words and free text to GitHub as written', () => {
		expect(onGithub('in:title login is:locked "exact phrase"')).toEqual([
			'in:title login is:locked "exact phrase"'
		]);
	});

	it('runs one search for each side of an OR, with the words around the group', () => {
		expect(onGithub('repo:acme/web (label:bug OR label:crash) is:open')).toEqual([
			'repo:acme/web label:bug is:open',
			'repo:acme/web label:crash is:open'
		]);
		expect(onGithub('is:pr author:alice OR is:issue author:bob')).toEqual([
			'is:pr author:alice',
			'is:issue author:bob'
		]);
	});
	it('combines groups, and keeps the Hush words of each choice apart', () => {
		expect(choicesOf('(repo:acme/web OR repo:acme/api) (size:<50 OR label:quick)')).toEqual([
			{ text: 'repo:acme/web size:<50', github: 'repo:acme/web', hush: 'size:<50' },
			{ text: 'repo:acme/web label:quick', github: 'repo:acme/web label:quick', hush: '' },
			{ text: 'repo:acme/api size:<50', github: 'repo:acme/api', hush: 'size:<50' },
			{ text: 'repo:acme/api label:quick', github: 'repo:acme/api label:quick', hush: '' }
		]);
	});
	it('turns a group that is not wanted into the opposite of each part', () => {
		expect(onGithub('org:acme -(label:wip OR author:alice)')).toEqual([
			'org:acme -label:wip -author:alice'
		]);
		expect(onGithub('org:acme -(label:wip author:alice)')).toEqual([
			'org:acme -label:wip',
			'org:acme -author:alice'
		]);
		expect(onGithub('org:acme -(-label:wip)')).toEqual(['org:acme label:wip']);
	});
	it('reads AND and NOT too', () => {
		expect(onGithub('is:open AND NOT label:wip')).toEqual(['is:open -label:wip']);
		expect(onGithub('is:open NOT (label:wip OR label:hold)')).toEqual([
			'is:open -label:wip -label:hold'
		]);
	});
	it('puts all values in one search where GitHub reads a repeated word as either', () => {
		expect(onGithub('is:pr author:alice,bob')).toEqual(['is:pr author:alice author:bob']);
		expect(onGithub('repo:acme/web,acme/api is:open')).toEqual([
			'repo:acme/web repo:acme/api is:open'
		]);
		expect(onGithub('is:pr -author:alice,bob')).toEqual(['is:pr -author:alice -author:bob']);
	});
	it('runs one search for each value of a word that GitHub reads with one value only', () => {
		expect(onGithub('is:pr mentions:alice,bob')).toEqual([
			'is:pr mentions:alice',
			'is:pr mentions:bob'
		]);
		expect(onGithub('milestone:"v2, beta","v3"')).toEqual(['milestone:"v2, beta"', 'milestone:v3']);
		expect(onGithub('label:bug,docs in:title,body')).toEqual(['label:bug,docs in:title,body']);
		expect(choicesOf('is:pr author:alice,bots').map((choice) => choice.hush)).toEqual([
			'author:alice,bots'
		]);
	});
	it('says “not” in a way that GitHub reads, where it ignores the minus', () => {
		expect(onGithub('org:acme -timeout -"exact phrase"')).toEqual([
			'org:acme NOT timeout NOT "exact phrase"'
		]);
		expect(onGithub('org:acme -is:open -is:pr')).toEqual(['org:acme is:closed is:issue']);
		expect(onGithub('org:acme -is:draft -label:wip')).toEqual(['org:acme -is:draft -label:wip']);
		expect(choicesOf('org:acme -no:label')).toEqual([
			{ text: 'org:acme -no:label', github: 'org:acme', hush: '-no:label' }
		]);
		expect(onGithub('org:acme --force')).toEqual(['org:acme --force']);
	});
	it('gives the same choice again for the text of a choice', () => {
		for (const search of ['-is:open -login author:bots', 'label:"good first issue" no:label'])
			for (const choice of choicesOf(search)) expect(choicesOf(choice.text)).toEqual([choice]);
	});
	it('runs two equal choices once', () => {
		expect(onGithub('repo:acme/web OR repo:acme/web')).toEqual(['repo:acme/web']);
	});

	it('reads a project board as written, also as one side of an OR', () => {
		const board = 'project:acme/5 status:"In progress","Todo" is:open,closed';
		expect(choicesOf(board)).toEqual([{ text: board, github: board, hush: '' }]);
		expect(onGithub(`(${board}) OR assignee:alice,bob`)).toEqual([
			board,
			'assignee:alice assignee:bob'
		]);
	});

	it('refuses more searches than a view may run, however long the query is', () => {
		const people = (count: number) => Array.from({ length: count }, (_, k) => `p${k}`).join(',');
		expect(errorOf(`author:${people(40)}`)).toBeUndefined();
		expect(errorOf(`mentions:${people(10)}`)).toBeUndefined();
		expect(errorOf(`mentions:${people(11)}`)).toMatch(/more than 10 GitHub searches/);
		expect(errorOf('(a OR b) '.repeat(28))).toMatch(/more than 10 GitHub searches/);
	});
	it('refuses what it cannot read', () => {
		expect(errorOf('(is:pr')).toMatch(/no matching/);
		expect(errorOf('is:pr OR')).toMatch(/needs a condition on both sides/);
		expect(errorOf('is:pr NOT')).toMatch(/needs a condition after it/);
		expect(errorOf('about:"migrations"')).toMatch(/cannot use about:/);
		expect(errorOf('is:pr author:')).toMatch(/“author:” needs a value/);
		expect(errorOf('size:big')).toMatch(/size:big/);
	});
	it('refuses an is: value that GitHub does not know, instead of finding nothing', () => {
		expect(errorOf('repo:acme/web is:banana')).toMatch(/Unknown “is:banana”/);
		expect(errorOf('is:pr,banana')).toMatch(/Unknown “is:banana”/);
		expect(errorOf('is:unmerged -is:draft is:Open')).toBeUndefined();
	});
});

describe('dates', () => {
	it('turns @today into a date for GitHub', () => {
		expect(resolveToday('updated:<@today-7d created:>@today-2w closed:@today', NOW)).toBe(
			'updated:<2026-10-03 created:>2026-09-26 closed:2026-10-10'
		);
	});
	it('compares by whole days, like GitHub', () => {
		const at = '2026-10-03T12:00:00Z';
		expect(dateMatches('2026-10-03', at, NOW)).toBe(true);
		expect(dateMatches('<2026-10-03', at, NOW)).toBe(false);
		expect(dateMatches('<=2026-10-03', at, NOW)).toBe(true);
		expect(dateMatches('>2026-10-02', at, NOW)).toBe(true);
		expect(dateMatches('>2026-10-03', at, NOW)).toBe(false);
		expect(dateMatches('>=2026-10-03', at, NOW)).toBe(true);
		expect(dateMatches('2026-10-01..2026-10-03', at, NOW)).toBe(true);
		expect(dateMatches('2026-10-04..*', at, NOW)).toBe(false);
		expect(dateMatches('<@today-6d', at, NOW)).toBe(true);
		expect(dateMatches('>=@today-1w', at, NOW)).toBe(true);
		expect(dateMatches('<2026-10-03', null, NOW)).toBe(false);
	});
});

describe('the words that GitHub and Hush share', () => {
	it('match the facts of the item', () => {
		const t = item({ reviewDecision: 'APPROVED', reviewed: true, ci: 'FAILURE' });
		expect(queryMatches('org:acme review:approved status:failure', t)).toBe(true);
		expect(queryMatches('review:none', t)).toBe(false);
		expect(queryMatches('review:none', item())).toBe(true);
		expect(queryMatches('status:pending', item({ ci: 'EXPECTED' }))).toBe(true);
		expect(queryMatches('comments:>2 comments:<5', t)).toBe(true);
		expect(queryMatches('created:<@today-30d updated:>@today-7d', t)).toBe(true);
		expect(queryMatches('no:assignee -no:label', t)).toBe(true);
		expect(queryMatches('is:pr', t)).toBe(true);
		expect(queryMatches('is:issue', t)).toBe(false);
		expect(queryMatches('draft:true', item({ draft: true }))).toBe(true);
		expect(queryMatches('draft:false', item({ draft: true }))).toBe(false);
	});
	it('match categories by group and name', () => {
		const t = item({}, { categories: ['Effort/Low', 'Review effort/High'] });
		expect(queryMatches('category:effort/low', t)).toBe(true);
		expect(queryMatches('category:"Review effort/High"', t)).toBe(true);
		expect(queryMatches('category:impact/low', t)).toBe(false);
		expect(queryMatches('category:*/low', t)).toBe(true);
		expect(queryMatches('-category:effort/high', t)).toBe(true);
	});
});

describe('queryError by place', () => {
	it('lets each place use only the words that work there', () => {
		expect(queryError('category:effort/low', 'rule')).toMatch(/cannot use category:/);
		expect(queryError('category:effort/low', 'section')).toBeNull();
		expect(queryError('category:low', 'section')).toMatch(/must name its group too/);
		expect(queryError('about:"x"', 'section')).toMatch(/Sections cannot use about:/);
		expect(queryError('mentions:@me', 'rule')).toMatch(/works only in a view's search/);
		expect(queryError('mentions:@me size:<50', 'search')).toBeNull();
		expect(queryError('is:pr OR (is:issue size:<50)', 'search')).toBeNull();
	});
	it('suggests only the words that work in the place', () => {
		const keys = (place: 'rule' | 'search') => suggest('m', 1, place).items.map((i) => i.label);
		expect(keys('search')).toContain('mentions:');
		expect(keys('rule')).not.toContain('mentions:');
	});
	it('suggests words inside a group, and nothing inside a quoted value', () => {
		const at = (query: string) => suggest(query, query.length, 'rule');
		expect(at('is:pr (lab').items.map((i) => i.label)).toEqual(['label:']);
		expect(at('is:pr (lab')).toMatchObject({ from: 7, to: 10 });
		expect(at('about:"migrations in').items).toEqual([]);
	});
});

describe('views with Hush words', () => {
	const view: ItemView = {
		id: 'quick',
		name: 'Quick',
		searches: ['is:open review-requested:@me size:<50 updated:>@today-7d'],
		groupBy: 'none'
	};
	it('keep an item that a bot or the named author opened, for author:name,bots', () => {
		const [{ github, hush }] = choicesOf('is:pr author:alice,bots');
		expect(github).toBe('is:pr');
		expect(queryMatches(hush, item())).toBe(true);
		expect(queryMatches(hush, item({ author: 'renovate[bot]', authorIsBot: true }))).toBe(true);
		expect(queryMatches(hush, item({ author: 'bob' }))).toBe(false);
	});
	it('keep saved views whose search has an error, so the settings page can show it', () => {
		const saved = JSON.stringify({ views: [{ ...view, searches: ['is:pr OR'] }] });
		expect(parseSettings(saved).views[0].id).toBe('quick');
	});
	it('refuse a search that Hush cannot run', () => {
		expect(validateViews([{ ...view, searches: ['is:pr OR'] }])).toMatch(
			/"Quick": “OR” needs a condition on both sides/
		);
	});
});
