import { describe, expect, it } from 'vitest';
import { searchError } from './shared/item-views';
import { searchChoices } from './shared/query';
import { exampleSearches, searchNearYou, searchPath, searchUrlOnGitHub } from './search-page';

const rows = ['acme/web', 'acme/api', 'acme/web', 'octo/cli', 'zed/a', 'zed/b', 'one/x'].map(
	(repo) => ({ repo })
);

describe('searchNearYou', () => {
	it('keeps words that name no place to the owners that you see most', () => {
		expect(searchNearYou('hydration', rows)).toEqual({
			search: 'hydration org:acme,zed,octo',
			owners: ['acme', 'zed', 'octo']
		});
	});

	it('applies the owners to each side of an OR', () => {
		const { search } = searchNearYou('is:draft OR label:bug', rows);
		expect(search).toBe('(is:draft OR label:bug) org:acme,zed,octo');
		expect(searchChoices(search).choices.map(({ github }) => github)).toEqual([
			expect.stringContaining('org:acme'),
			expect.stringContaining('org:acme')
		]);
	});

	it.each(['author:@me hydration', 'repo:acme/web crash', 'is:open ('])(
		'leaves “%s” as it is',
		(text) => expect(searchNearYou(text, rows)).toEqual({ search: text, owners: [] })
	);

	it('adds nothing before the first items arrive', () => {
		expect(searchNearYou('hydration', [])).toEqual({ search: 'hydration', owners: [] });
	});
});

describe('exampleSearches', () => {
	it('are searches that Hush can run, with two about your busiest repository', () => {
		const examples = exampleSearches(rows);
		expect(examples.map(({ search }) => searchError(search))).toEqual(examples.map(() => null));
		expect(examples.filter(({ search }) => search.includes('repo:acme/web'))).toHaveLength(2);
		expect(exampleSearches([]).some(({ search }) => search.includes('repo:'))).toBe(false);
	});
});

describe('links', () => {
	it('keep the search in the address', () => {
		const url = new URL(searchPath('is:pr label:"good first issue"'), 'https://hush.test');
		expect(url.pathname).toBe('/search');
		expect(url.searchParams.get('q')).toBe('is:pr label:"good first issue"');
	});

	it('open the same search on GitHub', () => {
		const linkTo = (search: string, team?: string) =>
			new URL(searchUrlOnGitHub(searchChoices(search).choices[0], team)).searchParams;
		expect(linkTo('is:pr repo:acme/web').get('type')).toBe('pullrequests');
		expect(linkTo('is:issue repo:acme/web').get('type')).toBe('issues');
		expect(linkTo('is:pr team-review-requested:@team', 'acme/web').get('q')).toBe(
			'is:pr team-review-requested:acme/web'
		);
	});
});
