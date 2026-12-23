import { createQuery } from '@tanstack/svelte-query';
import type { SourceTrigger, SuggestSource } from '$lib/comment-suggest.svelte';
import { meQuery, peekQuery, queryClient, suggestQuery } from '$lib/queries';
import type { UserSuggestion } from '$lib/shared/suggest';
import type { PeekDTO } from '$lib/shared/types';

const DELETED_USER = 'ghost';

function participantsOf(p: PeekDTO): UserSuggestion[] {
	const people = [
		p.author,
		...[...p.timeline.items].reverse().map((entry) => entry.author),
		...(p.pr?.reviews ?? []).map((review) => review.who),
		...(p.pr?.requested ?? [])
			.filter((r) => !r.team)
			.map((r) => ({ login: r.name, avatar: r.avatar })),
		...p.assignees
	];
	return people
		.filter(({ login }) => login !== DELETED_USER)
		.map(({ login, avatar }) => ({ kind: 'user', login, name: null, avatar, team: false }));
}

export function suggestionsFromGitHub(
	subject: () => { repo: string; number: number }
): SuggestSource {
	const me = createQuery(meQuery);
	const peek = createQuery(() => {
		const { repo, number } = subject();
		return { ...peekQuery(repo, number), enabled: false };
	});
	const participants = $derived(peek.data ? participantsOf(peek.data) : []);
	const queryFor = (t: SourceTrigger) => {
		const { repo } = subject();
		return suggestQuery(t.kind === 'ref' && t.repo ? t.repo : repo, t.kind, t.query, repo);
	};
	return {
		get me() {
			return me.data?.login ?? '';
		},
		get participants() {
			return participants;
		},
		known: (t) => queryClient.getQueryData(queryFor(t).queryKey),
		find: (t) => queryClient.fetchQuery(queryFor(t))
	};
}
