import { lowerFirstWord } from '$lib/shared/text';
import type { MenuEntry } from './menu';
import { matchScore } from './option-search';
import type { PaletteCommand, PaletteGroup } from './palette.svelte';

const MAX_MATCHES_PER_GROUP = 30;

export function menuCommands(entries: MenuEntry[]): PaletteCommand[] {
	return entries.flatMap((entry): PaletteCommand[] => {
		if (entry.type === 'sep') return [];
		if (entry.type === 'item') return entry.disabled ? [] : [entry];
		return menuCommands(entry.items).map((choice) => ({
			...choice,
			label: entry.sentence
				? `${entry.label} ${lowerFirstWord(choice.label)}`
				: `${entry.label}: ${choice.label}`,
			icon: choice.icon ?? entry.icon,
			whenSearched: !choice.command
		}));
	});
}

function score({ label, keywords = [] }: PaletteCommand, words: string[]): number {
	const text = [label, ...keywords].join(' ').toLowerCase();
	const scores = words.map((word) => matchScore(text, word));
	return scores.includes(0) ? 0 : scores.reduce((sum, n) => sum + n, 0);
}

export function searchGroups(groups: PaletteGroup[], query: string): PaletteGroup[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return groups
		.map(({ heading, commands }) => {
			const matches = commands
				.map((command) => ({ command, score: score(command, words) }))
				.filter((match) => match.score > 0)
				.sort((a, b) => b.score - a.score);
			return { heading, matches, best: matches[0]?.score ?? 0 };
		})
		.filter(({ matches }) => matches.length)
		.sort((a, b) => b.best - a.best)
		.map(({ heading, matches }) => ({
			heading,
			commands: matches.slice(0, MAX_MATCHES_PER_GROUP).map((match) => match.command)
		}));
}

export const browseGroups = (groups: PaletteGroup[]): PaletteGroup[] =>
	groups
		.map(({ heading, commands }) => ({
			heading,
			commands: commands.filter((command) => !command.whenSearched)
		}))
		.filter(({ commands }) => commands.length);
