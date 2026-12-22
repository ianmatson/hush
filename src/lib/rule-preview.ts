import { categoryQueryName, itemQueryFacts } from './shared/categories';
import type { FieldOption, FieldSuggestions } from './shared/conditions';
import { ruleMatches } from './shared/rules';
import { BOTS_VALUE, compileExpr, exprMatches, ME, parseExpr, usesAbout } from './shared/query';
import type { DashItem, RuleMatch, Settings } from './shared/types';

export interface RuleMatches {
	items: DashItem[];
	total: number;
	jevDecides: boolean;
}

function withoutAbout(when: RuleMatch): RuleMatch {
	const { about: _about, ...rest } = when;
	return rest;
}

export function matchesOf(
	query: string,
	me: string,
	settings: Pick<Settings, 'categoryGroups'>,
	items: DashItem[]
): RuleMatches | null {
	if (!query.trim() || parseExpr(query).errors.length || !items.length) return null;
	const expr = compileExpr(query);
	return {
		items: items.filter((i) => {
			const facts = itemQueryFacts(i, me, settings);
			return exprMatches(expr, (when) => ruleMatches(withoutAbout(when), facts));
		}),
		total: items.length,
		jevDecides: usesAbout(expr)
	};
}

const uniq = (xs: (string | null | undefined)[]) =>
	[...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));

const asWritten = (values: string[]): FieldOption[] =>
	values.map((value) => ({ value, label: value }));

export function ruleSuggestions(
	settings: Pick<Settings, 'categoryGroups'> | undefined,
	items: DashItem[]
): FieldSuggestions {
	const repos = uniq(items.map((i) => i.repo));
	return {
		repo: asWritten([...uniq(repos.map((r) => `${r.split('/')[0]}/*`)), ...repos]),
		person: [
			{ value: ME, label: 'You' },
			{ value: BOTS_VALUE, label: 'Any bot' },
			...asWritten(uniq(items.map((i) => i.author)))
		],
		team: [{ value: '@team', label: 'Your teams' }],
		label: asWritten(uniq(items.flatMap((i) => i.labels.map((l) => l.name)))),
		category: (settings?.categoryGroups ?? []).flatMap((g) =>
			g.categories.map((c) => ({ value: categoryQueryName(g, c), label: c.name, group: g.name }))
		)
	};
}
