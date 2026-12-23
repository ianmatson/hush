import { CUSTOM_GROUP_BY, EVERYTHING_ELSE_SECTION, groupByOk } from './grouping';
import {
	compileExpr,
	MAX_SEARCH_CHOICES,
	queryError,
	searchChoices,
	usesCategories,
	type SearchChoice
} from './query';
import { viewSortError } from './sorting';
import { MAX_NAME_CHARS } from './text';
import type { DashKind, HiddenKind, Hideable, ItemView } from './types';

export const MAX_VIEWS = 12;
export const MAX_VIEW_SEARCHES = 5;
export const MAX_SEARCH_CHARS = 256;
export const MAX_SOURCE_COUNT_SEARCHES = 10;
export const MAX_VIEW_SECTIONS = 10;
export const SOURCE_RESULTS_MAX = 100;
export const SEARCH_VIEW_ID = '?search';
const SORTS = /(?:^|\s)sort:/i;
export const newestFirst = (query: string) =>
	SORTS.test(query) ? query : `${query} sort:updated-desc`;

export interface SourceCount {
	pr: number | null;
	issue: number | null;
}

const SCOPING =
	/(?:^|\s)(?:author|assignee|mentions|commenter|involves|reviewed-by|review-requested|user-review-requested|team-review-requested|team|repo|org|user|project):\S/i;

export const viewChoices = (view: Pick<ItemView, 'searches'>): SearchChoice[] =>
	view.searches.flatMap((search) => searchChoices(search).choices);

export const searchesUseCategories = (view: Pick<ItemView, 'searches'>) =>
	viewChoices(view).some(({ hush }) => usesCategories(compileExpr(hush)));

export const searchIsUnscoped = ({ github }: SearchChoice) => !SCOPING.test(github);

export const unsavedView = (search: string): ItemView => ({
	id: SEARCH_VIEW_ID,
	name: '',
	searches: [search],
	groupBy: 'none'
});

export const isSavedView = ({ id }: Pick<ItemView, 'id'>) => id !== SEARCH_VIEW_ID;

export const DEFAULT_VIEWS: ItemView[] = [
	{
		id: 'mine',
		name: 'Mine',
		searches: [
			'is:pr is:open review-requested:@me',
			'is:open involves:@me',
			'is:pr is:open reviewed-by:@me -author:@me'
		],
		groupBy: 'role',
		hide: ['bots', 'drafts']
	}
];

const ONLY_PRS =
	/(?:^|\s)(?:(?:is:(?:pr|merged|unmerged)|type:pr)(?!\S)|(?:draft|review|reviewed-by|review-requested|user-review-requested|team-review-requested|base|head|size):)/i;
const ONLY_ISSUES = /(?:^|\s)(?:is:issue|type:issue)(?:\s|$)/i;
const NAMES_A_KIND = /(?:^|\s)(?:is:pr|is:issue|type:pr|type:issue)(?:\s|$)/i;
const DASH_KINDS: DashKind[] = ['pr', 'issue'];
export const HIDDEN_KINDS: readonly HiddenKind[] = ['bots', 'drafts'];
export const HIDEABLE: readonly Hideable[] = ['closed', ...HIDDEN_KINDS];

export function searchKinds({ text }: SearchChoice): DashKind[] {
	if (ONLY_ISSUES.test(text)) return ['issue'];
	if (ONLY_PRS.test(text)) return ['pr'];
	return DASH_KINDS;
}

export function viewKinds(view: Pick<ItemView, 'searches'>): DashKind[] {
	const kinds = new Set(viewChoices(view).flatMap(searchKinds));
	return DASH_KINDS.filter((kind) => kinds.has(kind));
}

export const withKind = (kind: DashKind, query: string) =>
	NAMES_A_KIND.test(query) ? query : `is:${kind} ${query}`.trim();

export const searchError = (search: string) =>
	search.trim() && search.length <= MAX_SEARCH_CHARS
		? queryError(search, 'search')
		: `The search must have 1–${MAX_SEARCH_CHARS} characters.`;

function sectionsError(v: Partial<ItemView>, checkRules: boolean): string | null {
	const needsSections = v.groupBy === CUSTOM_GROUP_BY;
	if (v.sections === undefined)
		return needsSections ? `"${v.name}": add a section, or choose another Group by.` : null;
	if (!Array.isArray(v.sections)) return `"${v.name}": "sections" must be a list.`;
	if (needsSections && !v.sections.length)
		return `"${v.name}": add a section, or choose another Group by.`;
	if (v.sections.length > MAX_VIEW_SECTIONS)
		return `"${v.name}": up to ${MAX_VIEW_SECTIONS} sections are allowed.`;
	const names = new Set<string>();
	for (const s of v.sections) {
		if (typeof s?.name !== 'string' || !s.name.trim() || s.name.length > MAX_NAME_CHARS)
			return `"${v.name}": each section needs a name (${MAX_NAME_CHARS} characters or fewer).`;
		const name = s.name.trim().toLowerCase();
		if (name === EVERYTHING_ELSE_SECTION.toLowerCase())
			return `"${v.name}": "${EVERYTHING_ELSE_SECTION}" is always the last section. Give this one another name.`;
		if (names.has(name)) return `"${v.name}": two sections are named "${s.name}".`;
		names.add(name);
		if (typeof s.rule !== 'string' || !s.rule.trim())
			return `"${v.name}": the section "${s.name}" needs a rule.`;
		const err = checkRules ? queryError(s.rule, 'section') : null;
		if (err) return `"${v.name}", section "${s.name}": ${err}`;
	}
	return null;
}

function searchesError({ name, searches }: Pick<ItemView, 'name' | 'searches'>): string | null {
	for (const search of searches) {
		const err = queryError(search, 'search');
		if (err) return `"${name}": ${err}`;
	}
	const choices = viewChoices({ searches }).length;
	return choices > MAX_SEARCH_CHOICES
		? `"${name}": its searches have ${choices} choices together, and up to ${MAX_SEARCH_CHOICES} are allowed.`
		: null;
}

const hideOk = (hide: unknown) =>
	Array.isArray(hide) && hide.every((kind) => HIDEABLE.includes(kind));

function validateView(
	v: Partial<ItemView> | null,
	ids: Set<string>,
	checkSearches: boolean
): string | null {
	if (typeof v?.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(v.id))
		return 'Each view needs a short id.';
	if (ids.has(v.id)) return `Two views use the id "${v.id}".`;
	ids.add(v.id);
	if (typeof v.name !== 'string' || !v.name.trim() || v.name.length > MAX_NAME_CHARS)
		return `Each view needs a name (${MAX_NAME_CHARS} characters or fewer).`;
	if (!Array.isArray(v.searches) || !v.searches.length) return `"${v.name}": add a search.`;
	if (v.searches.length > MAX_VIEW_SEARCHES)
		return `"${v.name}": up to ${MAX_VIEW_SEARCHES} searches are allowed.`;
	if (v.searches.some((q) => typeof q !== 'string' || !q.trim() || q.length > MAX_SEARCH_CHARS))
		return `"${v.name}": each search must have 1–${MAX_SEARCH_CHARS} characters.`;
	const searchesErr = checkSearches ? searchesError({ name: v.name, searches: v.searches }) : null;
	if (searchesErr) return searchesErr;
	if (!groupByOk(v.groupBy))
		return `"${v.name}": "groupBy" must be none, role, status, repo, author, label, assignee, custom, category:<group id>, or project:<owner>/<number>.`;
	const sectionsErr = sectionsError(v, checkSearches);
	if (sectionsErr) return sectionsErr;
	const sortErr = v.sort === undefined ? null : viewSortError(v.sort);
	if (sortErr) return `"${v.name}": ${sortErr}`;
	if (v.pushNew !== undefined && typeof v.pushNew !== 'boolean')
		return `"${v.name}": "pushNew" must be true or false.`;
	if (v.hide !== undefined && !hideOk(v.hide))
		return `"${v.name}": "hide" must be a list of ${HIDEABLE.map((kind) => `"${kind}"`).join(', ')}.`;
	return null;
}

export function validateViews(views: unknown, checkSearches = true): string | null {
	if (!Array.isArray(views)) return 'Views must be a list.';
	if (!views.length) return 'Keep at least one view.';
	if (views.length > MAX_VIEWS) return `Up to ${MAX_VIEWS} views are allowed.`;
	const ids = new Set<string>();
	for (const v of views as ItemView[]) {
		const err = validateView(v, ids, checkSearches);
		if (err) return err;
	}
	return null;
}
