import { searchFindsOnlyOpen } from '../shared/closed-items';
import { expandTeams, type HiddenByDefault } from '../shared/dashboard';
import { cyrb53 } from '../shared/decisions';
import { searchKinds, viewChoices, withKind } from '../shared/item-views';
import { readsBoard } from '../shared/projects';
import { resolveToday, type SearchChoice } from '../shared/query';
import type { CategoryGroup, DashSettings, ItemView, TeamDTO } from '../shared/types';
import type { Clause, CompiledView, SourceSpec } from './types';

const CATEGORY_WORD = /(?:^|\s)-?category:/i;
const NAMES_AUTHORS = /(?:^|\s)author:/i;
const NAMES_DRAFTS = /(?:^|\s)-?(?:is:draft|draft:)/i;
const NAMES_ARCHIVED = /(?:^|\s)-?archived:/i;

export interface CompileContext {
	dash: DashSettings;
	categoryGroups: CategoryGroup[];
	smartDecisions: boolean;
	teams: TeamDTO[];
	analysisVersion: string;
	now: number;
}

export interface Compiled {
	views: CompiledView[];
	sources: SourceSpec[];
}

export const filtersByCategory = (local: string) => CATEGORY_WORD.test(local);

export const usesCategories = (view: Pick<ItemView, 'searches'>) =>
	viewChoices(view).some(({ hush }) => filtersByCategory(hush));

export function viewScope(view: ItemView, ctx: Omit<CompileContext, 'teams' | 'now'>): string {
	const { hideBots, hideOthersDrafts, excludedTeams } = ctx.dash;
	return cyrb53(
		JSON.stringify([
			view.searches,
			hideBots,
			hideOthersDrafts,
			[...excludedTeams].sort(),
			usesCategories(view) ? [ctx.categoryGroups, ctx.smartDecisions, ctx.analysisVersion] : null
		])
	);
}

function sourceSpecOf(kind: SourceSpec['kind'], template: string, now: number): SourceSpec {
	const adapter = readsBoard(template) ? 'board' : 'search';
	return {
		id: cyrb53(JSON.stringify([adapter, kind, template])),
		adapter,
		kind,
		query: resolveToday(template, now)
	};
}

const withoutArchivedRepos = (query: string) =>
	readsBoard(query) || NAMES_ARCHIVED.test(query) ? query : `${query} archived:false`;

const hiddenFrom = ({ text }: SearchChoice, dash: DashSettings): HiddenByDefault => ({
	hideBots: dash.hideBots && !readsBoard(text) && !NAMES_AUTHORS.test(text),
	hideOthersDrafts: dash.hideOthersDrafts && !readsBoard(text) && !NAMES_DRAFTS.test(text)
});

function compileView(view: ItemView, ctx: CompileContext, sources: Map<string, SourceSpec>) {
	const clauses: Clause[] = [];
	const skipped = new Set<string>();
	for (const choice of viewChoices(view)) {
		for (const kind of searchKinds(choice)) {
			const query = withoutArchivedRepos(withKind(kind, choice.github));
			const found = expandTeams(query, ctx.dash.excludedTeams, ctx.teams);
			if (found.skipped) skipped.add(found.skipped);
			for (const { q, team = '', teams = null, orDirect = false } of found.searches) {
				const spec = sourceSpecOf(kind, q, ctx.now);
				sources.set(spec.id, spec);
				clauses.push({
					binding: [view.id, cyrb53(choice.text), kind, team].join('|'),
					sourceId: spec.id,
					kind,
					local: choice.hush,
					hidden: hiddenFrom(choice, ctx.dash),
					openOnly: searchFindsOnlyOpen(q),
					teams,
					orDirect
				});
			}
		}
	}
	return {
		view,
		scope: viewScope(view, ctx),
		clauses,
		skipped: skipped.size ? [...skipped].join(' ') : null
	} satisfies CompiledView;
}

export function compileViews(views: ItemView[], ctx: CompileContext): Compiled {
	const sources = new Map<string, SourceSpec>();
	const compiled = views.map((view) => compileView(view, ctx, sources));
	return { views: compiled, sources: [...sources.values()] };
}
