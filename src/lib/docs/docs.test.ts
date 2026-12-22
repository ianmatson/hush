import { describe, expect, it } from 'vitest';
import { parseExpr, queryError } from '$lib/shared/query';
import { DEFAULT_SETTINGS } from '$lib/shared/settings';
import {
	SETTINGS_DOCS,
	SETTINGS_PAGES,
	mergeSettings,
	validateSettings
} from '$lib/shared/settings-schema';
import type { Settings } from '$lib/shared/types';
import { brokenLinks, brokenLinksOf } from '$lib/site-links';
import { SITE_PAGES, pagesOf } from '$lib/site-pages';
import { DOCS } from '.';
import { SETTING_DETAILS } from './reference';

// The docs promise that they match the product: every setting is described, every example is
// valid, and every link goes somewhere.

const blocks = (tag: string) =>
	DOCS.flatMap((d) =>
		[...d.markdown.matchAll(new RegExp('```' + tag + '\\n([\\s\\S]*?)```', 'g'))].map((m) => ({
			page: d.slug || 'index',
			text: m[1]
		}))
	);

const COMPONENTS = import.meta.glob<string>('../components/app/**/*.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
});
const SETTINGS_ROUTES = import.meta.glob<string>('../../routes/*/settings/*/+page.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
});
const GITHUB_SETTINGS = ['Applications', 'Accessibility', 'Code review'];

const partsOf = (source: string): string[] =>
	[...source.matchAll(/\/([\w-]+\.svelte)'/g)]
		.map(([, name]) => COMPONENTS[`../components/app/settings/${name}`])
		.filter(Boolean)
		.flatMap((part) => [part, ...partsOf(part)]);

function isInSettings([label, ...names]: string[]): boolean {
	const page = Object.values(SETTINGS_PAGES).find((p) => p.label === label);
	if (!page) return GITHUB_SETTINGS.includes(label);
	const route = SETTINGS_ROUTES[`../../routes/(app)${page.href}/+page.svelte`];
	return !names.length || partsOf(route).some((part) => names.every((name) => part.includes(name)));
}

describe('docs', () => {
	it('describe every setting, and only real ones', () => {
		const keys = SETTINGS_DOCS.map((d) => d.key);
		expect(Object.keys(SETTING_DETAILS).sort()).toEqual([...keys].sort());
		const groups = ['dash', 'menus', 'swipe', 'rows', 'alertChannels'];
		for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
			if (!groups.includes(k)) expect(keys).toContain(k);
			else
				for (const sub of Object.keys(v as object))
					if (sub !== 'v') expect(keys).toContain(`${k}.${sub}`);
		}
	});

	it('have settings examples that Hush accepts', () => {
		const examples = blocks('json settings');
		expect(examples.length).toBeGreaterThan(10);
		for (const { page, text } of examples) {
			const patch = JSON.parse(text) as Partial<Settings>;
			const error = validateSettings(mergeSettings(DEFAULT_SETTINGS, patch), Object.keys(patch));
			expect(error, `${page}: ${text}`).toBeNull();
		}
	});

	it('have queries that parse with no errors', () => {
		const queries = [
			...blocks('query').map((b) => ({ page: b.page, text: b.text.trim() })),
			// The first column of the example tables ("| Query |" and "| When |").
			...DOCS.flatMap((d) =>
				d.markdown
					.split(/\n\n/)
					.filter((t) => /^\| (Query|When) +\|/.test(t))
					.flatMap((t) => t.split('\n').slice(2))
					.map((row) => ({ page: d.slug, text: /^\| `([^`]+)`/.exec(row)?.[1] ?? '' }))
			)
		];
		expect(queries.length).toBeGreaterThan(10);
		for (const { page, text } of queries) {
			expect(text, page).not.toBe('');
			expect(parseExpr(text).errors, `${page}: ${text}`).toEqual([]);
		}
	});

	it('have view searches that Hush accepts', () => {
		const searches = [
			...blocks('query search').map((b) => ({ page: b.page, text: b.text.trim() })),
			...DOCS.flatMap((d) =>
				d.markdown
					.split(/\n\n/)
					.filter((t) => /^\| Search +\|/.test(t))
					.flatMap((t) => t.split('\n').slice(2))
					.map((row) => ({ page: d.slug, text: /^\| `([^`]+)`/.exec(row)?.[1] ?? '' }))
			)
		];
		expect(searches.length).toBeGreaterThan(3);
		for (const { page, text } of searches) {
			expect(text, page).not.toBe('');
			expect(queryError(text, 'search'), `${page}: ${text}`).toBeNull();
		}
	});

	it('link only to pages and sections that exist', () => {
		for (const page of [...pagesOf('docs'), ...pagesOf('about')])
			expect(brokenLinksOf(page), page.path).toEqual([]);
	});

	it('have every page and section that the app links to', () => {
		const links = Object.values(COMPONENTS).flatMap((source) => [
			...source.matchAll(/<DocsLink\s+page="([^"]+)"/g)
		]);
		expect(links.length).toBeGreaterThan(3);
		const html = links.map(([, page]) => `<a href="/docs/${page}">`).join('');
		expect(brokenLinks('/docs', html)).toEqual([]);
	});

	it('name only places that are in the settings', () => {
		const places = SITE_PAGES.flatMap(({ path, markdown }) =>
			[...markdown.matchAll(/\bSettings → ([^*\n]+?)(?=\s*(?:\*\*|[),.;:|]|$))/gm)].map(
				([, place]) => ({
					path,
					place
				})
			)
		);
		expect(places.length).toBeGreaterThan(20);
		expect(places.filter(({ place }) => !isInSettings(place.split(' → ')))).toEqual([]);
	});
});
