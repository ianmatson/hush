import { SITE_URL } from '$lib/site';
import { groupedBy } from '$lib/shared/grouped-by';
import { SITE_PAGES } from '$lib/site-pages';

// The docs for agents, as https://llmstxt.org describes: what Hush is, then every page in
// Markdown. /llms-full.txt has the pages themselves.
export const prerender = true;

const TEXT_HEADERS = { 'Content-Type': 'text/plain; charset=utf-8' };

export function GET() {
	const groups = [...groupedBy(SITE_PAGES, (p) => p.group)].map(([group, pages]) => {
		const lines = pages.map(
			(p) => `- [${p.navTitle}](${SITE_URL}${p.markdownPath}): ${p.description}`
		);
		return `## ${group}\n\n${lines.join('\n')}`;
	});
	const text = `# Hush

> Hush shows the pull requests and issues that you work on as views: GitHub searches that stay live, with Hush-only words such as size: and category:, grouped by your role, status, a project board, or your own sections. It shows whose turn it is on each item, pushes only the facts that you choose, and never changes your GitHub notifications. The app is at https://app.hush-gh.com. Every setting is one JSON object (settings.json); the settings page documents all of it.

All pages in one file: ${SITE_URL}/llms-full.txt

${groups.join('\n\n')}
`;
	return new Response(text, { headers: TEXT_HEADERS });
}
