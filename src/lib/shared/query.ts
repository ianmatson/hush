import { DAY_MS } from './durations';
import { tokens } from './text-match';
import { readsBoard } from './projects';
import type { DashKind, RuleMatch } from './types';

type Field = keyof RuleMatch;

export const SUBJECT_TYPE = { pr: 'PullRequest', issue: 'Issue' } as const satisfies Record<
	DashKind,
	string
>;
export const MAX_CONDITION_CHARS = 200;
export const ME = '@me';
export const BOTS_VALUE = 'bots';
export const CATEGORY_SEPARATOR = '/';
const NUMBER_PATTERN = /^(?:(?:<|>|<=|>=)?\d+|\d+\.\.\d+)$/;
const DATE = String.raw`(?:\d{4}-\d{2}-\d{2}|@today(?:-\d{1,4}[dw])?)`;
const DATE_PATTERN = new RegExp(
	String.raw`^(?:(?:<|>|<=|>=)?${DATE}|(?:${DATE}|\*)\.\.(?:${DATE}|\*))$`
);

export type WordRuns = 'both' | 'github' | 'hush';
export type QueryPlace = 'rule' | 'section' | 'search';

export interface QueryWord {
	key: string;
	field?: Field;
	runs: WordRuns;
	format?: 'number' | 'date';
	/** What the word filters on, for the suggestions. */
	help: string;
	example: string;
	/** Fixed values: the word you type → the stored value, with its description. */
	values?: Record<string, { stored: string; help: string }>;
	/** "bots" is a value too: it sets this yes/no field (author:bots, from:bots). */
	bots?: 'bot' | 'byBot';
}

const v = (stored: string, help: string) => ({ stored, help });

const github = (key: string, help: string, example: string, format?: 'date'): QueryWord => ({
	key,
	runs: 'github',
	help,
	example,
	format
});

export const WORDS: QueryWord[] = [
	{
		key: 'repo',
		field: 'repo',
		runs: 'both',
		help: 'Repository; * matches anything',
		example: 'repo:acme/web'
	},
	{
		key: 'org',
		field: 'org',
		runs: 'both',
		help: 'Owner of the repository: an org or a person',
		example: 'org:acme'
	},
	{
		key: 'author',
		field: 'author',
		runs: 'both',
		help: 'Who opened it; author:bots for any bot',
		example: 'author:dependabot*',
		bots: 'bot'
	},
	{
		key: 'assignee',
		field: 'assignee',
		runs: 'both',
		help: 'Who it is assigned to; @me for you',
		example: 'assignee:@me'
	},
	{
		key: 'label',
		field: 'label',
		runs: 'both',
		help: 'Has this label',
		example: 'label:"good first issue"'
	},
	{
		key: 'review-requested',
		field: 'reviewRequested',
		runs: 'both',
		help: 'Whose review is requested: @me or a login (for a team, use team-review-requested)',
		example: 'review-requested:@me'
	},
	{
		key: 'type',
		field: 'type',
		runs: 'both',
		help: 'What it is',
		example: 'type:pr',
		values: {
			pr: v(SUBJECT_TYPE.pr, 'Pull request'),
			issue: v(SUBJECT_TYPE.issue, 'Issue')
		}
	},
	{
		key: 'draft',
		field: 'draft',
		runs: 'both',
		help: 'A draft pull request, or not',
		example: 'draft:false',
		values: { true: v('true', 'Draft'), false: v('false', 'Not a draft') }
	},
	{
		key: 'review',
		field: 'review',
		runs: 'both',
		help: 'Review state of a pull request',
		example: 'review:approved',
		values: {
			none: v('none', 'No review yet'),
			required: v('required', 'Review required'),
			approved: v('approved', 'Approved'),
			changes_requested: v('changes_requested', 'Changes requested')
		}
	},
	{
		key: 'status',
		field: 'ci',
		runs: 'both',
		help: 'CI of a pull request',
		example: 'status:failure',
		values: {
			success: v('success', 'CI passed'),
			failure: v('failure', 'CI failed'),
			pending: v('pending', 'CI running')
		}
	},
	{
		key: 'comments',
		field: 'comments',
		runs: 'both',
		format: 'number',
		help: 'Number of comments: >10, 0, 5..20',
		example: 'comments:>10'
	},
	{
		key: 'created',
		field: 'created',
		runs: 'both',
		format: 'date',
		help: 'When it was opened: >2026-01-01, <@today-30d',
		example: 'created:>@today-7d'
	},
	{
		key: 'updated',
		field: 'updated',
		runs: 'both',
		format: 'date',
		help: 'When it last changed: <@today-14d, 2026-01-01..2026-02-01',
		example: 'updated:<@today-14d'
	},
	{
		key: 'no',
		field: 'no',
		runs: 'both',
		help: 'Has no labels, or no assignee',
		example: 'no:assignee',
		values: { label: v('label', 'No labels'), assignee: v('assignee', 'No assignee') }
	},
	{
		key: 'from',
		field: 'by',
		runs: 'hush',
		help: 'Who did the latest activity (a comment or a review); from:bots for any bot',
		example: 'from:github-actions',
		bots: 'byBot'
	},
	{
		key: 'size',
		field: 'size',
		runs: 'hush',
		format: 'number',
		help: 'Lines changed in a pull request: <50, >500, 10..200',
		example: 'size:<50'
	},
	{
		key: 'category',
		field: 'category',
		runs: 'hush',
		help: 'Has this category, as group/category',
		example: 'category:effort/low'
	},
	{
		key: 'about',
		field: 'about',
		runs: 'hush',
		help: 'What it is about, in your own words (smart decisions)',
		example: 'about:"database migrations"'
	},
	github('mentions', 'Mentions this person', 'mentions:@me'),
	github('commenter', 'Has a comment by this person', 'commenter:octocat'),
	github('involves', 'Author, assignee, commenter, or mentioned', 'involves:@me'),
	github('reviewed-by', 'Reviewed by this person', 'reviewed-by:@me'),
	github('user-review-requested', 'Review requested from this person', 'user-review-requested:@me'),
	github(
		'team-review-requested',
		'Review requested from this team; @team for each of your teams',
		'team-review-requested:@team'
	),
	github('team', 'Mentions this team', 'team:acme/web'),
	github('base', 'Base branch of a pull request', 'base:main'),
	github('head', 'Head branch of a pull request', 'head:fix-login'),
	github('milestone', 'In this milestone', 'milestone:"v2.0"'),
	github('project', 'In this project; with status:, reads the board', 'project:acme/5'),
	github('archived', 'In an archived repository, or not', 'archived:false'),
	github('in', 'Where the free words must be', 'in:title'),
	github('linked', 'Linked to a pull request or an issue', 'linked:pr'),
	github('closed', 'When it was closed', 'closed:>@today-7d', 'date'),
	github('merged', 'When it was merged', 'merged:>@today-7d', 'date'),
	github('sort', 'Which 100 results GitHub sends first', 'sort:created-desc')
];

/** `is:` (not a field of its own): draft, and the state of a PR or issue. */
export const IS_VALUES: Record<string, string> = {
	pr: 'Pull request',
	issue: 'Issue',
	draft: 'Draft pull request',
	open: 'Open',
	closed: 'Closed',
	merged: 'Merged'
};

const SEARCH_IS_VALUES: Record<string, string> = {
	...IS_VALUES,
	unmerged: 'Not merged',
	public: 'In a public repository',
	private: 'In a private repository',
	locked: 'Locked',
	unlocked: 'Not locked',
	queued: 'In a merge queue',
	blocked: 'Blocked by an issue',
	blocking: 'Blocks an issue'
};

export const isValuesFor = (place: QueryPlace) =>
	place === 'search' ? SEARCH_IS_VALUES : IS_VALUES;

/** Words that were renamed: a clear error, not a silent miss. */
const RENAMED: Record<string, string> = {
	by: 'from'
};

const HUSH_READABLE_KEYS = [...WORDS.filter((w) => w.field).map((w) => w.key), 'is'];
const WORD = new Map(WORDS.map((w) => [w.key, w]));
const ONE_GLOB_FIELDS = new Set<Field>(['repo', 'org', 'author', 'by', 'assignee']);

export const wordWorksIn = (w: Pick<QueryWord, 'key' | 'runs'>, place: QueryPlace) =>
	place === 'search'
		? w.key !== 'about'
		: w.runs !== 'github' &&
			!(place === 'rule' && w.key === 'category') &&
			!(place === 'section' && w.key === 'about');

const wordsFor = (place: QueryPlace) => WORDS.filter((w) => wordWorksIn(w, place));

/** Split `a,b` values; a quoted part keeps its commas. */
export function splitValues(raw: string): string[] {
	const out: string[] = [];
	for (const m of raw.matchAll(/(?:[^,"]+|"[^"]*"?)+/g)) out.push(m[0].replace(/"/g, '').trim());
	return out.filter(Boolean);
}

export const queryParts = (query: string): string[] => query.match(/(?:[^\s"]+|"[^"]*"?)+/g) ?? [];

export interface QueryTerm {
	negated: boolean;
	key: string;
	raw: string;
}

const TERM = /^(-?)([a-z][a-z-]*):(.*)$/i;

export function parseTerm(part: string): QueryTerm | null {
	const m = TERM.exec(part);
	return m ? { negated: m[1] === '-', key: m[2], raw: m[3] } : null;
}

export interface ParsedQuery {
	when: RuleMatch;
	/** One message per part that Hush does not understand; those parts are left out of `when`. */
	errors: string[];
}

export function parseQuery(query: string): ParsedQuery {
	const when: RuleMatch = {};
	const errors: string[] = [];
	const words: string[] = [];
	const lists = new Map<Field, string[]>();
	const states: ('open' | 'closed' | 'merged')[] = [];
	const add = (field: Field, value: string) => {
		const list = lists.get(field) ?? [];
		if (!list.includes(value)) list.push(value);
		lists.set(field, list);
	};
	// Split before removing quotes, so `label:"a b"` stays one part.
	for (const part of queryParts(query)) {
		const term = parseTerm(part);
		if (!term) {
			words.push(...tokens(part));
			continue;
		}
		const { negated: not, key: rawKey, raw } = term;
		const key = rawKey.toLowerCase();
		const vals = splitValues(raw);
		if (RENAMED[key]) {
			errors.push(`Use ${RENAMED[key]}: instead of ${key}:.`);
			continue;
		}
		if (!vals.length) {
			errors.push(`“${part}” needs a value.`);
			continue;
		}
		if (key === 'is') {
			for (const x of vals.map((y) => y.toLowerCase())) {
				if (x === 'bot') errors.push(`Use author:bots instead of is:bot.`);
				else if (!(x in IS_VALUES))
					errors.push(`Unknown “is:${x}”. Use ${Object.keys(IS_VALUES).join(', ')}.`);
				else if (x === 'draft') when.draft = !not;
				else if (not) errors.push(`“-is:${x}” is not supported here.`);
				else if (x === 'pr' || x === 'issue') add('type', SUBJECT_TYPE[x]);
				else if (!states.includes(x as 'open')) states.push(x as 'open');
			}
			continue;
		}
		const w = WORD.get(key);
		if (!w) {
			errors.push(`Unknown “${rawKey}:”. Use ${HUSH_READABLE_KEYS.join(', ')}.`);
			continue;
		}
		if (!w.field) {
			errors.push(`“${key}:” works only in a view's search.`);
			continue;
		}
		const field = w.field;
		for (const x of vals) {
			if (w.bots && x.toLowerCase() === BOTS_VALUE) {
				when[w.bots] = !not;
				continue;
			}
			if (not) {
				errors.push(
					w.bots
						? `“-${key}:${x}” is not supported. Only -${key}:bots.`
						: `“-${key}:” is not supported.`
				);
				continue;
			}
			if (w.format === 'number' && !NUMBER_PATTERN.test(x)) {
				errors.push(`“${key}:${x}” must look like <50, >500, <=10, >=10, or 10..200.`);
				continue;
			}
			if (w.format === 'date' && !DATE_PATTERN.test(x)) {
				errors.push(
					`“${key}:${x}” must be a date such as >2026-01-01, <@today-7d, or 2026-01-01..2026-02-01.`
				);
				continue;
			}
			if (field === 'category' && !x.includes(CATEGORY_SEPARATOR)) {
				errors.push(`“${key}:${x}” must name its group too, such as category:effort/low.`);
				continue;
			}
			if (field === 'about' && x.length > MAX_CONDITION_CHARS) {
				errors.push(`An about: condition must be ${MAX_CONDITION_CHARS} characters or fewer.`);
				continue;
			}
			if (!w.values) {
				add(field, x);
				continue;
			}
			const hit = Object.entries(w.values).find(([word]) => word === x.toLowerCase());
			if (!hit) errors.push(`Unknown “${key}:${x}”. Use ${Object.keys(w.values).join(', ')}.`);
			else if (field === 'draft') when.draft = hit[1].stored === 'true';
			else add(field, hit[1].stored);
		}
	}
	for (const w of WORDS) {
		const list = w.field && lists.get(w.field);
		if (!w.field || !list?.length) continue;
		// Repo, author, and from: one glob is stored as a string (the form people write by hand).
		const one = ONE_GLOB_FIELDS.has(w.field);
		(when as Record<string, unknown>)[w.field] = one && list.length === 1 ? list[0] : list;
	}
	if (states.length) when.state = states;
	if (words.length) when.text = words.join(' ');
	return { when, errors };
}

export const quote = (x: string) => (/[\s,":()]/.test(x) ? `"${x.replace(/"/g, '')}"` : x);
const asList = (x: unknown): string[] =>
	x === undefined ? [] : Array.isArray(x) ? x.map(String) : [String(x)];

/** The longest query that a rule or a view can store. */
const MAX_QUERY = 300;
export const MAX_SEARCH_CHOICES = 10;

const NO_CATEGORY_IN_RULES = 'Category rules cannot use category:.';
const NO_ABOUT_IN_SECTIONS =
	'Sections cannot use about:. Make a category whose rule uses about:, then use category:.';
const NO_ABOUT_IN_SEARCHES =
	"A view's search cannot use about:. Make a category whose rule uses about:, then use category:.";
const TOO_MANY_CHOICES = `This makes more than ${MAX_SEARCH_CHOICES} GitHub searches, one for each combination. Use fewer choices.`;
const HUSH_VALUE = /[*?]/;

/** Why a stored query cannot be saved, or null. */
export function queryError(query: unknown, place: QueryPlace = 'rule'): string | null {
	if (typeof query !== 'string') return 'must be a query (text), such as "repo:acme/*".';
	if (query.length > MAX_QUERY) return `the query must be ${MAX_QUERY} characters or fewer.`;
	if (place === 'search') return searchChoices(query).errors[0] ?? null;
	const { expr, errors } = parseExpr(query);
	if (errors.length) return errors[0];
	if (place === 'rule' && usesCategories(expr)) return NO_CATEGORY_IN_RULES;
	if (place === 'section' && usesAbout(expr)) return NO_ABOUT_IN_SECTIONS;
	return null;
}

const MAX_REMEMBERED = 500;

function remembered<Result>(read: (text: string) => Result): (text: string) => Result {
	const results = new Map<string, Result>();
	return (text) => {
		const known = results.get(text);
		if (known !== undefined) return known;
		const result = read(text);
		if (results.size >= MAX_REMEMBERED) results.clear();
		results.set(text, result);
		return result;
	};
}

export interface SearchChoice {
	text: string;
	github: string;
	hush: string;
}

type Words = string[];

const GITHUB_READS_COMMAS = new Set(['label', 'in']);
const GITHUB_READS_REPEATS_AS_EITHER = new Set(['repo', 'org', 'user', 'author', 'assignee']);
const OWNER_OF_REPO = /^[\w-]+(?=\/)/;
const WITHOUT_MINUS: Record<string, string> = {
	'-is:open': 'is:closed',
	'-is:closed': 'is:open',
	'-is:pr': 'is:issue',
	'-is:issue': 'is:pr',
	'-type:pr': 'is:issue',
	'-type:issue': 'is:pr',
	'-is:locked': 'is:unlocked',
	'-is:unlocked': 'is:locked',
	'-is:public': 'is:private'
};

const opposite = (word: string) => (isNegated(word) ? word.slice(1) : `-${word}`);

const combined = (parts: Words[][]) =>
	parts.reduce<Words[]>(
		(choices, part) =>
			choices
				.flatMap((words) => part.map((more) => [...words, ...more]))
				.slice(0, MAX_SEARCH_CHOICES + 1),
		[[]]
	);

function choicesIn(expr: Expr<Words>, negated = false): Words[] {
	if (expr.kind === 'match') return negated ? expr.when.map((w) => [opposite(w)]) : [expr.when];
	if (expr.kind === 'not') return choicesIn(expr.part, !negated);
	const parts = expr.parts.map((part) => choicesIn(part, negated));
	const eitherOfThem = (expr.kind === 'or') !== negated;
	return eitherOfThem ? parts.flat() : combined(parts);
}

function checkedByHush(word: string): boolean {
	const term = parseTerm(word);
	const w = term && WORD.get(term.key.toLowerCase());
	if (!w || w.runs === 'github') return false;
	if (w.runs === 'hush' || (term.negated && w.key === 'no')) return true;
	return splitValues(term.raw).some(
		(value) => (w.bots && value.toLowerCase() === BOTS_VALUE) || HUSH_VALUE.test(value)
	);
}

function oneValueEach(word: string): Words[] {
	const term = parseTerm(word);
	const values = term ? splitValues(term.raw) : [];
	if (!term || values.length < 2 || checkedByHush(word)) return [[word]];
	const key = term.key.toLowerCase();
	if (GITHUB_READS_COMMAS.has(key)) return [[word]];
	const words = values.map((x) => `${term.negated ? '-' : ''}${term.key}:${quote(x)}`);
	const fitOneSearch = term.negated || GITHUB_READS_REPEATS_AS_EITHER.has(key);
	return fitOneSearch ? [words] : words.map((w) => [w]);
}

function ownersOf(repoWord: string): Words {
	const term = parseTerm(repoWord);
	if (!term || term.negated || term.key.toLowerCase() !== 'repo') return [];
	const repos = splitValues(term.raw);
	const places = repos.flatMap((repo) => {
		if (!HUSH_VALUE.test(repo)) return `repo:${repo}`;
		const owner = OWNER_OF_REPO.exec(repo);
		return owner ? `org:${owner[0]}` : [];
	});
	return places.length === repos.length ? [...new Set(places)] : [];
}

const sayToGithub = (word: string) =>
	isNegated(word) && !parseTerm(word) ? `NOT ${word.slice(1)}` : word;

function allOf(words: Words): string {
	const written = new Set<string>();
	return words
		.map((word) => {
			const key = parseTerm(word)?.key.toLowerCase() ?? '';
			const wouldMeanEither = written.has(key) && !GITHUB_READS_REPEATS_AS_EITHER.has(key);
			written.add(key);
			return wouldMeanEither ? `(${word})` : word;
		})
		.join(' ');
}

function choiceOf(words: Words): SearchChoice {
	const text = words.join(' ');
	if (readsBoard(text)) return { text, github: text, hush: '' };
	const forGithub = words.flatMap((word) =>
		checkedByHush(word) ? ownersOf(word) : sayToGithub(word)
	);
	return {
		text,
		github: forGithub.join(' '),
		hush: allOf(words.filter(checkedByHush))
	};
}

function searchWordError(word: string): string | null {
	const term = parseTerm(word);
	const key = term?.key.toLowerCase();
	if (!term || !key || (key !== 'is' && !WORD.has(key))) return null;
	const values = splitValues(term.raw);
	if (!values.length) return `“${word}” needs a value.`;
	if (key === 'about') return NO_ABOUT_IN_SEARCHES;
	const unknown = values.find((x) => key === 'is' && !(x.toLowerCase() in SEARCH_IS_VALUES));
	return unknown
		? `Unknown “is:${unknown}”. Use ${Object.keys(SEARCH_IS_VALUES).join(', ')}.`
		: null;
}

interface SearchReading {
	expr: Expr<Words> | null;
	choices: SearchChoice[];
	errors: string[];
}

function readSearch(search: string): SearchReading {
	const { expr, errors } = readExpr<Words>(search, (words) => [{ kind: 'match', when: words }]);
	const found: Words[] = [];
	for (const words of expr ? choicesIn(expr) : []) {
		if (readsBoard(words.join(' '))) {
			found.push(words);
			continue;
		}
		errors.push(...words.flatMap((word) => searchWordError(word) ?? []));
		for (const each of combined(words.map(oneValueEach)))
			found.push(each.map((word) => WITHOUT_MINUS[word.toLowerCase()] ?? word));
	}
	if (found.length > MAX_SEARCH_CHOICES) errors.push(TOO_MANY_CHOICES);
	const choices = new Map(
		found.slice(0, MAX_SEARCH_CHOICES).map((words) => [words.join(' '), choiceOf(words)])
	);
	for (const { hush } of choices.values()) errors.push(...parseExpr(hush).errors);
	return { expr, choices: [...choices.values()], errors: [...new Set(errors)] };
}

export const searchChoices = remembered(readSearch);

const TODAY = /@today(?:-(\d{1,4})([dw]))?/g;
const RELATIVE_DAY = /^@today(?:-(\d+)([dw]))?$/;
const DAYS_PER_WEEK = 7;
const OPEN_END = '*';

export interface RelativeDay {
	amount: number;
	unit: 'day' | 'week';
}

export function parseRelativeDay(date: string): RelativeDay | null {
	const m = RELATIVE_DAY.exec(date);
	if (!m) return null;
	return { amount: m[1] ? Number(m[1]) : 0, unit: m[2] === 'w' ? 'week' : 'day' };
}

export type Comparison = '<' | '<=' | '>' | '>=';

export type RangeOrBound<T> =
	{ kind: 'range'; from: T; to: T } | { kind: 'bound'; op: Comparison | null; value: T };

const RANGE = /^(.+)\.\.(.+)$/;
const BOUND = /^(<=|>=|<|>)?(.+)$/;
const DIGITS = /^\d+$/;

export function parseRangeOrBound(spec: string): RangeOrBound<string> | null {
	const range = RANGE.exec(spec);
	if (range) return { kind: 'range', from: range[1], to: range[2] };
	const bound = BOUND.exec(spec);
	if (!bound) return null;
	return { kind: 'bound', op: (bound[1] as Comparison | undefined) ?? null, value: bound[2] };
}

export function parseNumberSpec(spec: string): RangeOrBound<number> | null {
	const parsed = parseRangeOrBound(spec);
	if (parsed?.kind === 'range' && DIGITS.test(parsed.from) && DIGITS.test(parsed.to))
		return { kind: 'range', from: Number(parsed.from), to: Number(parsed.to) };
	if (parsed?.kind === 'bound' && DIGITS.test(parsed.value))
		return { kind: 'bound', op: parsed.op, value: Number(parsed.value) };
	return null;
}

function dayStart(date: string, now: number): number | null {
	const relative = parseRelativeDay(date);
	if (relative) {
		const back = relative.amount * (relative.unit === 'week' ? DAYS_PER_WEEK : 1);
		return Math.floor(now / DAY_MS) * DAY_MS - back * DAY_MS;
	}
	const t = Date.parse(`${date}T00:00:00Z`);
	return Number.isNaN(t) ? null : t;
}

export const resolveToday = (text: string, now: number) =>
	text.replace(TODAY, (date) => new Date(dayStart(date, now)!).toISOString().slice(0, 10));

export function dateMatches(spec: string, iso: string | null | undefined, now: number): boolean {
	const t = iso ? Date.parse(iso) : NaN;
	if (Number.isNaN(t)) return false;
	const parsed = parseRangeOrBound(spec);
	if (parsed?.kind === 'range') {
		const from = parsed.from === OPEN_END ? null : dayStart(parsed.from, now);
		const to = parsed.to === OPEN_END ? null : dayStart(parsed.to, now);
		return (from === null || t >= from) && (to === null || t < to + DAY_MS);
	}
	const day = parsed ? dayStart(parsed.value, now) : null;
	if (!parsed || day === null) return false;
	switch (parsed.op) {
		case '<':
			return t < day;
		case '<=':
			return t < day + DAY_MS;
		case '>':
			return t >= day + DAY_MS;
		case '>=':
			return t >= day;
		default:
			return t >= day && t < day + DAY_MS;
	}
}

export type Expr<Leaf> =
	| { kind: 'match'; when: Leaf }
	| { kind: 'and'; parts: Expr<Leaf>[] }
	| { kind: 'or'; parts: Expr<Leaf>[] }
	| { kind: 'not'; part: Expr<Leaf> };

export type QueryExpr = Expr<RuleMatch>;

type Token =
	| { type: 'open' }
	| { type: 'close' }
	| { type: 'and' }
	| { type: 'or' }
	| { type: 'not' }
	| { type: 'term'; text: string };

const BETWEEN_WORDS = /[\s()]/;
const AND_WORD = 'AND';
const OR_WORD = 'OR';
const NOT_WORD = 'NOT';
const EVERYTHING: QueryExpr = { kind: 'match', when: {} };

function tokenOfWord(text: string): Token {
	if (text === AND_WORD) return { type: 'and' };
	if (text === OR_WORD) return { type: 'or' };
	if (text === NOT_WORD) return { type: 'not' };
	return { type: 'term', text };
}

function tokenize(query: string): Token[] {
	const out: Token[] = [];
	let i = 0;
	while (i < query.length) {
		const ch = query[i];
		if (/\s/.test(ch)) i++;
		else if (ch === '(') (out.push({ type: 'open' }), i++);
		else if (ch === ')') (out.push({ type: 'close' }), i++);
		else if (ch === '-' && query[i + 1] === '(') (out.push({ type: 'not' }), i++);
		else {
			let j = i;
			let quoted = false;
			while (j < query.length && (quoted || !BETWEEN_WORDS.test(query[j]))) {
				if (query[j] === '"') quoted = !quoted;
				j++;
			}
			out.push(tokenOfWord(query.slice(i, j)));
			i = j;
		}
	}
	return out;
}

function joined<Leaf>(kind: 'and' | 'or', parts: (Expr<Leaf> | null)[]): Expr<Leaf> | null {
	const given = parts.filter((part) => part !== null);
	return given.length > 1 ? { kind, parts: given } : (given[0] ?? null);
}

function readExpr<Leaf>(
	query: string,
	readWords: (words: string[], errors: string[]) => Expr<Leaf>[]
): { expr: Expr<Leaf> | null; errors: string[] } {
	const tokens = tokenize(query);
	const errors: string[] = [];
	let pos = 0;
	const group = () => {
		pos++;
		const inner = either();
		if (tokens[pos]?.type === 'close') pos++;
		else errors.push('A “(” has no matching “)”.');
		return inner;
	};
	const all = () => {
		const parts: (Expr<Leaf> | null)[] = [];
		let words: string[] = [];
		const flush = () => {
			if (words.length) parts.push(...readWords(words, errors));
			words = [];
		};
		while (pos < tokens.length && tokens[pos].type !== 'or' && tokens[pos].type !== 'close') {
			const negated = tokens[pos].type === 'not';
			if (negated) pos++;
			const token = tokens[pos];
			if (token?.type === 'open') {
				flush();
				const inner = group();
				parts.push(negated && inner ? { kind: 'not', part: inner } : inner);
			} else if (token?.type === 'term') {
				words.push(negated ? opposite(token.text) : token.text);
				pos++;
			} else if (negated) errors.push('“NOT” needs a condition after it.');
			else {
				flush();
				pos++;
			}
		}
		flush();
		return joined('and', parts);
	};
	const either = (): Expr<Leaf> | null => {
		const parts = [all()];
		while (tokens[pos]?.type === 'or') {
			pos++;
			parts.push(all());
		}
		if (parts.length > 1 && parts.includes(null))
			errors.push('“OR” needs a condition on both sides.');
		return joined('or', parts);
	};
	const expr = either();
	if (pos < tokens.length) errors.push('A “)” has no matching “(”.');
	return { expr, errors };
}

export const isNegated = (word: string) => /^-[^-]/.test(word);
const keepsItsOwnMinus = (term: string) => term.includes(':') && !parseQuery(term).errors.length;

function readRuleWords(words: string[], errors: string[]): QueryExpr[] {
	const parts: QueryExpr[] = [];
	let plain: string[] = [];
	const leaf = (text: string): QueryExpr => {
		const parsed = parseQuery(text);
		errors.push(...parsed.errors);
		return { kind: 'match', when: parsed.when };
	};
	const flush = () => {
		if (plain.length) parts.push(leaf(plain.join(' ')));
		plain = [];
	};
	for (const word of words) {
		if (isNegated(word) && !keepsItsOwnMinus(word)) {
			flush();
			parts.push({ kind: 'not', part: leaf(word.slice(1)) });
		} else plain.push(word);
	}
	flush();
	return parts;
}

export interface ParsedExpr {
	expr: QueryExpr;
	errors: string[];
}

export function parseExpr(query: string): ParsedExpr {
	const { expr, errors } = readExpr(query, readRuleWords);
	return { expr: expr ?? EVERYTHING, errors: [...new Set(errors)] };
}

export const compileExpr = remembered((query) => parseExpr(query).expr);

export function exprMatches(expr: QueryExpr, matchLeaf: (when: RuleMatch) => boolean): boolean {
	switch (expr.kind) {
		case 'match':
			return matchLeaf(expr.when);
		case 'and':
			return expr.parts.every((p) => exprMatches(p, matchLeaf));
		case 'or':
			return expr.parts.some((p) => exprMatches(p, matchLeaf));
		case 'not':
			return !exprMatches(expr.part, matchLeaf);
	}
}

function leavesOf(expr: QueryExpr): RuleMatch[] {
	switch (expr.kind) {
		case 'match':
			return [expr.when];
		case 'and':
		case 'or':
			return expr.parts.flatMap(leavesOf);
		case 'not':
			return leavesOf(expr.part);
	}
}

export function numberMatches(spec: string, lines: number): boolean {
	const parsed = parseNumberSpec(spec);
	if (!parsed) return false;
	if (parsed.kind === 'range') return lines >= parsed.from && lines <= parsed.to;
	const n = parsed.value;
	switch (parsed.op) {
		case '<':
			return lines < n;
		case '>':
			return lines > n;
		case '<=':
			return lines <= n;
		case '>=':
			return lines >= n;
		default:
			return lines === n;
	}
}

export const usesAbout = (expr: QueryExpr) => leavesOf(expr).some((w) => !!w.about?.length);

export const usesCategories = (expr: QueryExpr) => leavesOf(expr).some((w) => !!w.category?.length);

export const aboutTexts = (query: string) =>
	leavesOf(compileExpr(query)).flatMap((when) => when.about ?? []);

/** Write conditions as a query, in the order of WORDS (then is:, then the free words). */
export function formatQuery(when: RuleMatch): string {
	const parts: string[] = [];
	for (const w of WORDS) {
		if (!w.field || w.field === 'draft') continue;
		const list = asList(when[w.field]).map((x) => {
			const word = w.values && Object.entries(w.values).find(([, val]) => val.stored === x)?.[0];
			return quote(word ?? x);
		});
		const anyBot = !!w.bots && when[w.bots] === true;
		const values = anyBot ? [...list, BOTS_VALUE] : list;
		if (values.length) parts.push(`${w.key}:${values.join(',')}`);
		if (w.bots && when[w.bots] === false) parts.push(`-${w.key}:${BOTS_VALUE}`);
	}
	if (when.draft !== undefined) parts.push(`${when.draft ? '' : '-'}is:draft`);
	if (when.state?.length) parts.push(`is:${when.state.join(',')}`);
	// Free words last, as people type them.
	if (when.text) parts.push(...tokens(when.text).map(quote));
	return parts.join(' ');
}

export interface Suggestion {
	/** What the suggestion puts in place of the text from `from` to `to`. */
	insert: string;
	label: string;
	help?: string;
}

/**
 * Suggestions for the word at the caret: the words themselves ("ne" → needs:), or the values of
 * a word ("needs:" → review, fix-ci…). `from`/`to` is the text a pick replaces.
 */
export function suggest(
	query: string,
	caret: number,
	place: QueryPlace = 'rule'
): { from: number; to: number; items: Suggestion[] } {
	const none = { from: caret, to: caret, items: [] as Suggestion[] };
	const insideQuotes = query.slice(0, caret).split('"').length % 2 === 0;
	if (insideQuotes) return none;
	let start = caret;
	while (start > 0 && !BETWEEN_WORDS.test(query[start - 1])) start--;
	let end = caret;
	while (end < query.length && !BETWEEN_WORDS.test(query[end])) end++;
	const token = query.slice(start, caret);
	const colon = token.indexOf(':');
	if (colon < 0) {
		const neg = token.startsWith('-') ? 1 : 0;
		const prefix = token.slice(neg).toLowerCase();
		if (/["]/.test(prefix)) return none;
		const keys = [
			...wordsFor(place).map((w) => ({ key: w.key, help: w.help, example: w.example })),
			{
				key: 'is',
				help: 'Pull request, issue, draft, open, closed, or merged',
				example: 'is:draft'
			}
		].filter((w) => w.key.startsWith(prefix) && w.key !== prefix);
		return {
			from: start + neg,
			to: end,
			items: keys.map((w) => ({
				insert: `${w.key}:`,
				label: `${w.key}:`,
				help: `${w.help} · ${w.example}`
			}))
		};
	}
	const key = token.slice(token.startsWith('-') ? 1 : 0, colon).toLowerCase();
	const valueStart = start + Math.max(colon, token.lastIndexOf(',')) + 1;
	const prefix = query.slice(valueStart, caret).toLowerCase().replace(/"/g, '');
	const w = WORD.get(key);
	const options: Suggestion[] =
		key === 'is'
			? Object.entries(isValuesFor(place)).map(([x, help]) => ({ insert: x, label: x, help }))
			: w?.values
				? Object.entries(w.values).map(([x, val]) => ({ insert: x, label: x, help: val.help }))
				: w?.bots
					? [{ insert: BOTS_VALUE, label: BOTS_VALUE, help: 'Any bot' }]
					: [];
	const items = options
		.filter((o) => o.label.startsWith(prefix) && o.label !== prefix)
		.map((o) => ({ ...o, insert: `${o.insert} ` }));
	return { from: valueStart, to: end, items };
}
