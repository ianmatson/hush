import { describe, expect, it } from 'vitest';
import {
	DEFAULT_VIEWS,
	MAX_VIEW_SEARCHES,
	MAX_VIEWS,
	newestFirst,
	searchIsUnscoped,
	searchKinds,
	validateViews,
	viewKinds
} from './item-views';
import { searchChoices } from './query';
import type { ItemView } from './types';

const view = (over: Partial<ItemView> = {}): ItemView => ({
	id: 'web',
	name: 'Web',
	searches: ['repo:acme/web is:open'],
	groupBy: 'status',
	...over
});

const kindsOf = (search: string) => searchChoices(search).choices.flatMap(searchKinds);
const isUnscoped = (search: string) => searchChoices(search).choices.some(searchIsUnscoped);

describe('searchKinds', () => {
	it('finds both kinds unless the search names one', () => {
		expect(kindsOf('is:open author:@me')).toEqual(['pr', 'issue']);
		expect(kindsOf('is:pr is:open')).toEqual(['pr']);
		expect(kindsOf('is:issue label:bug')).toEqual(['issue']);
	});
	it('treats PR-only words as pull requests', () => {
		expect(kindsOf('is:open review-requested:@me')).toEqual(['pr']);
		expect(kindsOf('reviewed-by:@me')).toEqual(['pr']);
		expect(kindsOf('is:open draft:false')).toEqual(['pr']);
	});
	it('does not take a private repository for a pull request', () => {
		expect(kindsOf('org:acme is:private')).toEqual(['pr', 'issue']);
		expect(kindsOf('org:acme NOT is:public')).toEqual(['pr', 'issue']);
	});
});

describe('viewKinds', () => {
	it('has the kinds that its searches can find', () => {
		expect(viewKinds(view({ searches: ['is:pr is:open'] }))).toEqual(['pr']);
		expect(viewKinds(view({ searches: ['is:issue', 'is:pr'] }))).toEqual(['pr', 'issue']);
		expect(viewKinds(DEFAULT_VIEWS[0])).toEqual(['pr', 'issue']);
		expect(viewKinds(view({ searches: ['is:pr author:@me OR is:issue assignee:@me'] }))).toEqual([
			'pr',
			'issue'
		]);
	});
});

describe('searchIsUnscoped', () => {
	it('is true for a search that looks at all of GitHub', () => {
		expect(isUnscoped('is:open is:issue')).toBe(true);
		expect(isUnscoped('is:open label:bug archived:false')).toBe(true);
	});
	it('is false when a person, team, repository, or organization narrows it', () => {
		for (const q of DEFAULT_VIEWS[0].searches) expect(isUnscoped(q)).toBe(false);
		expect(isUnscoped('is:open is:issue org:acme')).toBe(false);
		expect(isUnscoped('is:open repo:acme/web')).toBe(false);
		expect(isUnscoped('is:open project:acme/7')).toBe(false);
	});
	it('is true when one side of an OR looks at all of GitHub', () => {
		expect(isUnscoped('repo:acme/web label:bug OR label:crash')).toBe(true);
		expect(isUnscoped('repo:acme/web (label:bug OR label:crash)')).toBe(false);
	});
});

describe('newestFirst', () => {
	it('sorts by update time unless the search sorts', () => {
		expect(newestFirst('is:open')).toBe('is:open sort:updated-desc');
		expect(newestFirst('is:open sort:created-asc')).toBe('is:open sort:created-asc');
	});
});

describe('validateViews', () => {
	it('accepts the defaults', () => {
		expect(validateViews(DEFAULT_VIEWS)).toBeNull();
	});
	it('accepts a view sort, and refuses a bad one', () => {
		expect(
			validateViews([view({ sort: { by: 'updated', dir: 'desc', turnFirst: true } })])
		).toBeNull();
		const bad = (sort: unknown) => validateViews([view({ sort } as Partial<ItemView>)]);
		expect(bad({ by: 'stars', dir: 'asc', turnFirst: false })).toMatch(/sort\.by/);
		expect(bad({ by: 'size', dir: 'up', turnFirst: false })).toMatch(/sort\.dir/);
		expect(bad({ by: 'size', dir: 'asc' })).toMatch(/sort\.turnFirst/);
		expect(bad('size')).toMatch(/"sort" must be an object/);
	});
	it('accepts what a view can hide, and nothing else', () => {
		const withHide = (hide: unknown) => validateViews([view({ hide } as Partial<ItemView>)]);
		expect(withHide([])).toBeNull();
		expect(withHide(['closed', 'bots', 'drafts'])).toBeNull();
		for (const bad of [['people'], 'bots', true])
			expect(withHide(bad)).toMatch(/"hide" must be a list of "closed", "bots", "drafts"/);
	});
	it('refuses bad views', () => {
		expect(validateViews([])).toMatch(/at least one/);
		expect(validateViews([view(), view()])).toMatch(/Two views/);
		expect(validateViews([view({ name: ' ' })])).toMatch(/name/);
		expect(validateViews([view({ searches: [' '] })])).toMatch(/search/);
		expect(validateViews([view({ searches: [] })])).toMatch(/add a search/);
		expect(
			validateViews([view({ searches: Array(MAX_VIEW_SEARCHES + 1).fill('is:open') })])
		).toMatch(/Up to|up to/);
		expect(
			validateViews(Array.from({ length: MAX_VIEWS + 1 }, (_, i) => view({ id: `v${i}` })))
		).toMatch(/Up to/);
		const sixPeople = 'mentions:a,b,c,d,e,f';
		expect(validateViews([view({ searches: [sixPeople] })])).toBeNull();
		expect(validateViews([view({ searches: [sixPeople, `is:pr ${sixPeople}`] })])).toMatch(
			/12 choices together, and up to 10/
		);
	});
});

describe('view sections', () => {
	const withSections = (over: Partial<ItemView>) => validateViews([view(over)]);
	it('needs at least one section to group by custom sections', () => {
		expect(withSections({ groupBy: 'custom' })).toMatch(/add a section/);
		expect(withSections({ groupBy: 'custom', sections: [] })).toMatch(/add a section/);
		expect(
			withSections({ groupBy: 'custom', sections: [{ name: 'Small', rule: 'size:<50' }] })
		).toBeNull();
	});
	it('keeps sections when the view groups another way', () => {
		expect(withSections({ sections: [{ name: 'Small', rule: 'size:<50' }] })).toBeNull();
	});
	it('refuses sections that cannot work', () => {
		const one = (name: string, rule: string) => withSections({ sections: [{ name, rule }] });
		expect(one('', 'size:<50')).toMatch(/needs a name/);
		expect(one('Everything else', 'size:<50')).toMatch(/always the last section/);
		expect(one('Small', '')).toMatch(/needs a rule/);
		expect(one('Small', 'about:"x"')).toMatch(/Sections cannot use about:/);
		expect(one('Small', 'mentions:@me')).toMatch(/works only in a view's search/);
		expect(
			withSections({
				sections: [
					{ name: 'Small', rule: 'size:<50' },
					{ name: 'small', rule: 'size:<10' }
				]
			})
		).toMatch(/two sections are named/);
		expect(
			withSections({
				sections: Array.from({ length: 11 }, (_, k) => ({ name: `S${k}`, rule: 'is:pr' }))
			})
		).toMatch(/up to 10 sections/);
	});
});
