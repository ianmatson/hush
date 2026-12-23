import { groupedBy } from './shared/grouped-by';
import { searchIsUnscoped, searchKinds } from './shared/item-views';
import { resolveToday, searchChoices, type SearchChoice } from './shared/query';
import type { DashItem } from './shared/types';

export const SEARCH_PATH = '/search';
const MAX_OWNERS = 3;

export interface ExampleSearch {
	name: string;
	search: string;
}

export const searchPath = (search: string) =>
	`${SEARCH_PATH}?${new URLSearchParams({ q: search })}`;

export function searchUrlOnGitHub(choice: SearchChoice, team = '') {
	const type = searchKinds(choice).includes('issue') ? 'issues' : 'pullrequests';
	const q = resolveToday(choice.github, Date.now()).replaceAll('@team', team);
	return `https://github.com/search?${new URLSearchParams({ type, q })}`;
}

const mostCommon = (names: string[]) =>
	[...groupedBy(names, (name) => name)]
		.sort(([, a], [, b]) => b.length - a.length)
		.map(([name]) => name);

export function searchNearYou(
	text: string,
	rows: Pick<DashItem, 'repo'>[]
): { search: string; owners: string[] } {
	const { choices, errors } = searchChoices(text);
	const owners = mostCommon(rows.map(({ repo }) => repo.split('/')[0])).slice(0, MAX_OWNERS);
	if (errors.length || !owners.length || !choices.every(searchIsUnscoped))
		return { search: text, owners: [] };
	const asOneCondition = choices.length > 1 ? `(${text})` : text;
	return { search: `${asOneCondition} org:${owners.join(',')}`, owners };
}

export function exampleSearches(rows: Pick<DashItem, 'repo'>[]): ExampleSearch[] {
	const [repo] = mostCommon(rows.map((row) => row.repo));
	const inRepo = repo && [
		{
			name: `Merged in ${repo.split('/')[1]} this week`,
			search: `is:pr repo:${repo} merged:>=@today-7d`
		},
		{
			name: `Nobody took these in ${repo.split('/')[1]}`,
			search: `is:issue is:open repo:${repo} no:assignee`
		}
	];
	return [
		{ name: 'Waiting for my review', search: 'is:pr is:open review-requested:@me' },
		{ name: 'My pull requests that fail CI', search: 'is:pr is:open author:@me status:failure' },
		{ name: 'Assigned to me, or mentions me', search: 'is:open (assignee:@me OR mentions:@me)' },
		{ name: 'Reviewed by me this week', search: 'is:pr reviewed-by:@me updated:>=@today-7d' },
		...(inRepo || [])
	];
}
