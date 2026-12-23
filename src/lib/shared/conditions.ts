import {
	BOTS_VALUE,
	formatQuery,
	isNegated,
	isValuesFor,
	ME,
	parseExpr,
	parseNumberSpec,
	parseQuery,
	parseRangeOrBound,
	parseRelativeDay,
	parseTerm,
	queryParts,
	quote,
	readSearch,
	searchChoices,
	splitValues,
	WORDS,
	wordWorksIn,
	type Comparison,
	type Expr,
	type QueryPlace,
	type QueryWord,
	type WordRuns
} from './query';
import { counted, listed, lowerFirstWord, upperFirst } from './text';

export type MatchMode = 'all' | 'any';

export interface Condition {
	word: string;
	negate: boolean;
	values: string[];
}

export interface ConditionGroup {
	mode: MatchMode;
	conditions: Condition[];
}

export interface Conditions {
	mode: MatchMode;
	items: (Condition | ConditionGroup)[];
}

export const isGroup = (item: Condition | ConditionGroup): item is ConditionGroup =>
	'conditions' in item;

export const otherMode = (mode: MatchMode): MatchMode => (mode === 'all' ? 'any' : 'all');

const TEXT_WORD = 'text';
const IS_WORD = 'is';
const ABOUT_WORD = 'about';
const TEAM = '@team';

export type FieldInput = 'list' | 'choice' | 'number' | 'text';

export interface FieldOption {
	value: string;
	label: string;
	group?: string;
}

export interface ConditionField {
	word: string;
	label: string;
	says: string;
	input: FieldInput;
	runs: WordRuns;
	placeholder?: string;
	help?: string;
	unit?: string;
	quoted?: boolean;
	options?: FieldOption[];
	suggest?: 'repo' | 'person' | 'team' | 'label' | 'category';
}

export type FieldSuggestions = Partial<
	Record<NonNullable<ConditionField['suggest']>, FieldOption[]>
>;

type FieldWords = Pick<
	ConditionField,
	'label' | 'placeholder' | 'suggest' | 'unit' | 'quoted' | 'help'
> & { says?: string; choices?: Record<string, string> };

const DAY_PLACEHOLDER = '>2026-01-01 or <@today-7d';
const PERSON: Pick<FieldWords, 'placeholder' | 'suggest'> = {
	placeholder: 'Username',
	suggest: 'person'
};

const FIELD_WORDS: Record<string, FieldWords> = {
	repo: {
		label: 'Repository',
		says: 'in',
		placeholder: 'acme/web or acme/*',
		suggest: 'repo'
	},
	author: { label: 'Author', says: 'by', ...PERSON },
	from: { label: 'Latest activity by', ...PERSON },
	label: { label: 'Label', says: 'labeled', placeholder: 'Label', suggest: 'label' },
	assignee: { label: 'Assignee', says: 'assigned to', ...PERSON },
	'review-requested': { label: 'Review requested from', ...PERSON },
	org: { label: 'Owner', says: 'in', placeholder: 'Organization or person' },
	type: { label: 'Type' },
	draft: { label: 'Draft' },
	review: { label: 'Review' },
	status: { label: 'CI' },
	comments: { label: 'Comments', unit: 'comments' },
	created: { label: 'Opened', placeholder: DAY_PLACEHOLDER },
	updated: { label: 'Updated', placeholder: DAY_PLACEHOLDER },
	no: { label: 'Missing' },
	size: { label: 'Size', unit: 'changed lines' },
	category: { label: 'Category', says: 'in the category', suggest: 'category' },
	[ABOUT_WORD]: {
		label: 'About',
		placeholder: 'database migrations',
		quoted: true,
		help: 'Jev reads each item, and decides whether this is true.'
	},
	mentions: { label: 'Mentions', says: 'mentioning', ...PERSON },
	commenter: { label: 'Commented by', ...PERSON },
	involves: { label: 'Involves', says: 'involving', ...PERSON },
	'reviewed-by': { label: 'Reviewed by', ...PERSON },
	'user-review-requested': {
		label: 'Review requested by name',
		says: 'review requested by name from',
		...PERSON
	},
	'team-review-requested': {
		label: 'Review requested from a team',
		says: 'review requested from',
		placeholder: 'acme/web',
		suggest: 'team'
	},
	team: { label: 'Mentions a team', says: 'mentioning', placeholder: 'acme/web', suggest: 'team' },
	base: { label: 'Base branch', says: 'into', placeholder: 'Branch' },
	head: { label: 'Head branch', says: 'from the branch', placeholder: 'Branch' },
	milestone: { label: 'Milestone', says: 'in the milestone', placeholder: 'Milestone' },
	project: { label: 'Project', says: 'in the project', placeholder: 'acme/5' },
	archived: {
		label: 'Archived',
		choices: { false: 'Not in an archived repository', true: 'In an archived repository' }
	},
	in: {
		label: 'Where the words are',
		choices: {
			title: 'Words in the title',
			body: 'Words in the description',
			comments: 'Words in a comment'
		}
	},
	linked: {
		label: 'Linked',
		choices: { pr: 'Linked to a pull request', issue: 'Linked to an issue' }
	},
	closed: { label: 'Closed', placeholder: DAY_PLACEHOLDER },
	merged: { label: 'Merged', placeholder: DAY_PLACEHOLDER },
	sort: {
		label: 'GitHub order',
		choices: {
			'updated-desc': 'Last updated first',
			'created-desc': 'Newest first',
			'created-asc': 'Oldest first',
			'comments-desc': 'Most comments first'
		}
	}
};

const optionsOf = (values: Record<string, string>): FieldOption[] =>
	Object.entries(values).map(([value, label]) => ({ value, label }));

const helpOf = (values: NonNullable<QueryWord['values']>) =>
	Object.fromEntries(Object.entries(values).map(([value, { help }]) => [value, help]));

const COMMON_DAYS = ['>@today-7d', '>@today-30d', '<@today-7d', '<@today-14d', '<@today-30d'];

function fieldOf({ key, runs, format, values }: QueryWord): ConditionField {
	const { choices = values && helpOf(values), ...words } = FIELD_WORDS[key] ?? { label: key };
	const field = { word: key, says: words.label.toLowerCase(), runs, ...words };
	if (choices) return { ...field, input: 'choice', options: optionsOf(choices) };
	if (format === 'date')
		return {
			...field,
			input: 'text',
			options: COMMON_DAYS.map((value) => ({ value, label: upperFirst(dateInWords(value)) }))
		};
	if (format === 'number') return { ...field, input: 'number' };
	return { ...field, input: key === ABOUT_WORD ? 'text' : 'list' };
}

const isField = (place: QueryPlace): ConditionField => ({
	word: IS_WORD,
	label: 'Kind or state',
	says: '',
	input: 'choice',
	runs: 'both',
	options: optionsOf(isValuesFor(place))
});

const TEXT_FIELD: ConditionField = {
	word: TEXT_WORD,
	label: 'Words',
	says: 'with',
	input: 'text',
	runs: 'both',
	placeholder: 'login timeout',
	quoted: true
};

const WORD_FIELDS = WORDS.map(fieldOf);
const FIELD = new Map([TEXT_FIELD, ...WORD_FIELDS].map((field) => [field.word, field]));
const SAME_AS_IS = new Set(['type', 'draft']);

export const fieldOfWord = (word: string, place: QueryPlace = 'search') =>
	word === IS_WORD ? isField(place) : FIELD.get(word)!;

export const fieldsFor = (place: QueryPlace) =>
	[isField(place), ...WORD_FIELDS, TEXT_FIELD].filter(
		(f) => !SAME_AS_IS.has(f.word) && wordWorksIn({ key: f.word, runs: f.runs }, place)
	);

export const emptyCondition = (word: string): Condition => ({ word, negate: false, values: [] });

const NO_CONDITIONS: Conditions = { mode: 'all', items: [] };

export const isComplete = (c: Condition) => c.values.some((v) => v.trim());

const textWords = (c: Condition) => c.values.flatMap((v) => v.split(/\s+/)).filter(Boolean);

function writeCondition(c: Condition): string {
	const not = c.negate ? '-' : '';
	if (c.word === TEXT_WORD)
		return textWords(c)
			.map((w) => `${not}${quote(w)}`)
			.join(' ');
	const values = c.values.map((v) => v.trim()).filter(Boolean);
	return `${not}${c.word}:${values.map(quote).join(',')}`;
}

interface Clause {
	text: string;
	fields: string[];
}

function clauseOf(c: Condition): Clause {
	const text = writeCondition(c);
	if (c.negate || c.word === TEXT_WORD) return { text, fields: [] };
	return { text, fields: c.word === IS_WORD ? Object.keys(parseQuery(text).when) : [c.word] };
}

function joinClauses(clauses: Clause[], mode: MatchMode, place: QueryPlace): string {
	if (mode === 'any') return clauses.map(({ text }) => text).join(' OR ');
	const written = new Set<string>();
	return clauses
		.map(({ text, fields }) => {
			const wouldMeanEither = place !== 'search' && fields.some((field) => written.has(field));
			for (const field of fields) written.add(field);
			return wouldMeanEither ? `(${text})` : text;
		})
		.join(' ');
}

export function writeConditions({ mode, items }: Conditions, place: QueryPlace = 'rule'): string {
	const clauses = items.flatMap((item): Clause[] => {
		if (!isGroup(item)) return isComplete(item) ? [clauseOf(item)] : [];
		const inner = item.conditions.filter(isComplete).map(clauseOf);
		if (inner.length < 2) return inner;
		return [{ text: `(${joinClauses(inner, item.mode, place)})`, fields: [] }];
	});
	return joinClauses(clauses, mode, place);
}

function conditionsOfText(text: string, negate: boolean): Condition[] | null {
	const out: Condition[] = [];
	const words: string[] = [];
	for (const part of queryParts(text)) {
		const term = parseTerm(part);
		if (term?.raw) {
			const word = term.key.toLowerCase();
			if (!fieldOfWord(word)) return null;
			out.push({ word, negate: term.negated !== negate, values: splitValues(term.raw) });
			continue;
		}
		const isPhrase = /\s/.test(part);
		if (isPhrase) return null;
		const word = part.replace(/"/g, '');
		if (isNegated(word)) out.push({ word: TEXT_WORD, negate: !negate, values: [word.slice(1)] });
		else words.push(word);
	}
	if (words.length) out.push({ word: TEXT_WORD, negate, values: [words.join(' ')] });
	return out;
}

function textTree<Leaf>(expr: Expr<Leaf>, write: (leaf: Leaf) => string): Expr<string> {
	if (expr.kind === 'match') return { kind: 'match', when: write(expr.when) };
	if (expr.kind === 'not') return { kind: 'not', part: textTree(expr.part, write) };
	return { kind: expr.kind, parts: expr.parts.map((part) => textTree(part, write)) };
}

function readTree(query: string, place: QueryPlace): Expr<string> | null {
	if (place === 'search') {
		const { expr } = readSearch(query);
		if (!expr || searchChoices(query).errors.length) return null;
		return textTree(expr, (words) => words.join(' '));
	}
	const { expr, errors } = parseExpr(query);
	return errors.length ? null : textTree(expr, formatQuery);
}

const negationKeepsItsMeaning = (c: Condition) => c.word !== TEXT_WORD || textWords(c).length === 1;

function leafConditions(expr: Expr<string>): Condition[] | null {
	const negated = expr.kind === 'not';
	const leaf = negated ? expr.part : expr;
	const conditions = leaf.kind === 'match' ? conditionsOfText(leaf.when, negated) : null;
	if (!conditions || !negated) return conditions;
	return conditions.length === 1 && negationKeepsItsMeaning(conditions[0]) ? conditions : null;
}

function groupOf(expr: Expr<string>): ConditionGroup | null {
	if (expr.kind !== 'and' && expr.kind !== 'or') return null;
	const mode = expr.kind === 'and' ? 'all' : 'any';
	const conditions: Condition[] = [];
	for (const part of expr.parts) {
		const leaf = leafConditions(part);
		if (!leaf || (mode === 'any' && leaf.length > 1)) return null;
		conditions.push(...leaf);
	}
	return { mode, conditions };
}

export function readConditions(query: string, place: QueryPlace = 'rule'): Conditions | null {
	if (!query.trim()) return NO_CONDITIONS;
	const expr = readTree(query, place);
	if (!expr) return null;
	const mode: MatchMode = expr.kind === 'or' ? 'any' : 'all';
	const parts = expr.kind === 'and' || expr.kind === 'or' ? expr.parts : [expr];
	const items: Conditions['items'] = [];
	for (const part of parts) {
		const leaf = leafConditions(part);
		const group: ConditionGroup | null = leaf ? { mode: 'all', conditions: leaf } : groupOf(part);
		if (!group) return null;
		const needsNoBrackets =
			group.conditions.length === 1 || (mode === 'all' && group.mode === 'all');
		if (needsNoBrackets) items.push(...group.conditions);
		else items.push(group);
	}
	return { mode, items };
}

const NUMBER_COMPARISON_WORDS: Record<Comparison, string> = {
	'<': 'under',
	'>': 'over',
	'<=': 'at most',
	'>=': 'at least'
};

const VALUE_SEPARATOR = /[,\n]/;

export function withValues(values: string[], raw: string): string[] {
	const next = [...values];
	for (const value of raw.split(VALUE_SEPARATOR).map((v) => v.trim()))
		if (value && !next.includes(value)) next.push(value);
	return next;
}

export type NumberComparison = Comparison | '=' | '..';

export interface NumberDraft {
	op: NumberComparison;
	from: string;
	to: string;
}

export const NUMBER_COMPARISONS: { value: NumberComparison; label: string }[] = [
	{ value: '<', label: NUMBER_COMPARISON_WORDS['<'] },
	{ value: '<=', label: NUMBER_COMPARISON_WORDS['<='] },
	{ value: '=', label: 'exactly' },
	{ value: '>=', label: NUMBER_COMPARISON_WORDS['>='] },
	{ value: '>', label: NUMBER_COMPARISON_WORDS['>'] },
	{ value: '..', label: 'between' }
];

export function numberDraftOf(value: string): NumberDraft {
	const parsed = parseRangeOrBound(value);
	if (!parsed) return { op: '<', from: '', to: '' };
	if (parsed.kind === 'range') return { op: '..', from: parsed.from, to: parsed.to };
	return { op: parsed.op ?? '=', from: parsed.value, to: '' };
}

export function numberValue({ op, from, to }: NumberDraft): string {
	if (op === '..') return from && to ? `${from}..${to}` : '';
	if (!from) return '';
	return op === '=' ? from : `${op}${from}`;
}

const DATE_COMPARISON_WORDS: Record<Comparison, string> = {
	'<': 'before',
	'<=': 'on or before',
	'>': 'after',
	'>=': 'on or after'
};

function numberInWords(spec: string): string {
	const parsed = parseNumberSpec(spec);
	if (!parsed) return spec;
	if (parsed.kind === 'range') return `${parsed.from} to ${parsed.to}`;
	return parsed.op ? `${NUMBER_COMPARISON_WORDS[parsed.op]} ${parsed.value}` : `${parsed.value}`;
}

const DATE_WORDS = new Set(WORDS.filter((w) => w.format === 'date').map((w) => w.key));

function dayInWords(date: string): string {
	const relative = parseRelativeDay(date);
	if (!relative) return date;
	return relative.amount ? `${counted(relative.amount, relative.unit)} ago` : 'today';
}

function dateInWords(spec: string): string {
	const parsed = parseRangeOrBound(spec);
	if (!parsed) return spec;
	if (parsed.kind === 'range')
		return `between ${dayInWords(parsed.from)} and ${dayInWords(parsed.to)}`;
	const past = parseRelativeDay(parsed.value);
	if (past?.amount && parsed.op) {
		const span = counted(past.amount, past.unit);
		return parsed.op.startsWith('<') ? `over ${span} ago` : `in the last ${span}`;
	}
	return `${parsed.op ? DATE_COMPARISON_WORDS[parsed.op] : 'on'} ${dayInWords(parsed.value)}`;
}

const PEOPLE_IN_WORDS: Record<string, string> = {
	[ME]: 'you',
	[TEAM]: 'your team',
	[BOTS_VALUE]: 'a bot'
};
const namesPeople = ({ suggest }: ConditionField) => suggest === 'person' || suggest === 'team';

function valueInWords(field: ConditionField, value: string): string {
	const option = field.options?.find((o) => o.value === value.toLowerCase());
	if (option) return lowerFirstWord(option.label);
	if (field.input === 'choice') return `${field.word}:${value}`;
	if (field.input === 'number') return numberInWords(value);
	if (DATE_WORDS.has(field.word)) return dateInWords(value);
	if (field.quoted) return `“${value}”`;
	return (namesPeople(field) && PEOPLE_IN_WORDS[value.toLowerCase()]) || value;
}

export function conditionInWords({ word, negate, values }: Condition): string {
	const field = fieldOfWord(word);
	const given = values.filter((v) => v.trim()).map((v) => valueInWords(field, v));
	const says = field.input === 'choice' || field.input === 'number' ? '' : field.says;
	return [negate && 'not', says, listed(given, 'or'), field.unit].filter(Boolean).join(' ');
}

function conditionsInWords({ mode, items }: Conditions): string {
	const joiner = (m: MatchMode) => (m === 'all' ? 'and' : 'or');
	const parts = items.map((item) => {
		if (!isGroup(item)) return conditionInWords(item);
		return `(${listed(item.conditions.map(conditionInWords), joiner(item.mode))})`;
	});
	return upperFirst(listed(parts, joiner(mode)));
}

export function queryInWords(query: string): string {
	const conditions = readConditions(query);
	return conditions ? conditionsInWords(conditions) : query.trim();
}
