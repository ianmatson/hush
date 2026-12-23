import type { SourceTrigger, SuggestSource } from '$lib/comment-suggest.svelte';
import type { RefSuggestion, UserSuggestion } from '$lib/shared/suggest';
import { DEMO_GH, DEMO_ME, DEMO_SUBJECTS } from './demo-data';

const PEOPLE = Object.values(DEMO_GH)
	.filter(({ bot }) => !bot)
	.map(({ login, avatar }): UserSuggestion => ({
		kind: 'user',
		login,
		name: null,
		avatar,
		team: false
	}));

const ITEMS = DEMO_SUBJECTS.map(({ kind, number, title }): RefSuggestion => ({
	kind: 'ref',
	number,
	title,
	type: kind,
	state: 'open',
	repo: null
}));

const suggest = ({ kind, query }: SourceTrigger) =>
	kind === 'user'
		? PEOPLE
		: ITEMS.filter(({ number, title }) =>
				`${number} ${title}`.toLowerCase().includes(query.toLowerCase())
			);

export const DEMO_SUGGESTIONS: SuggestSource = {
	me: DEMO_ME.login,
	participants: [],
	known: suggest,
	find: async (trigger) => suggest(trigger)
};
