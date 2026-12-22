<script lang="ts">
	import type { Component } from 'svelte';
	import { MARK_DOT } from '$lib/marks';
	import { categoryGroupBy, groupByLabel, projectGroupBy } from '$lib/shared/grouping';
	import { statusColor } from '$lib/shared/projects';
	import type { DashItem, DashKind, GroupBy } from '$lib/shared/types';
	import Faces from '$lib/components/app/faces.svelte';
	import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
	import Kanban from '@lucide/svelte/icons/kanban';
	import ListFilter from '@lucide/svelte/icons/list-filter';
	import Shapes from '@lucide/svelte/icons/shapes';
	import UserRound from '@lucide/svelte/icons/user-round';
	import Users from '@lucide/svelte/icons/users';
	import {
		DEMO_CATEGORY_GROUPS,
		DEMO_PROJECT,
		DEMO_SECTIONS,
		DEMO_SUBJECTS,
		DEMO_VIEWS
	} from './demo-data';
	import { itemOf } from './demo-subject';
	import { sectionsOf } from './demo.svelte';

	const KINDS: DashKind[] = ['pr', 'issue'];
	const GROUPINGS: { by: GroupBy; icon: Component; note: string }[] = [
		{ by: 'role', icon: Users, note: 'What you have to do with it' },
		{ by: 'status', icon: GitPullRequest, note: 'Where the review stands' },
		{ by: 'custom', icon: ListFilter, note: 'Your rules, first match wins' },
		{
			by: categoryGroupBy(DEMO_CATEGORY_GROUPS[0].id),
			icon: Shapes,
			note: 'Your categories, by rule or by Jev'
		},
		{
			by: projectGroupBy(DEMO_PROJECT.key),
			icon: Kanban,
			note: 'The columns of a GitHub project'
		},
		{ by: 'author', icon: UserRound, note: 'Or repository, label, or assignee' }
	];

	const items = DEMO_SUBJECTS.map(itemOf);
	const cards = GROUPINGS.map((grouping) => ({
		...grouping,
		name: groupByLabel(grouping.by, DEMO_CATEGORY_GROUPS, [DEMO_PROJECT]),
		sections: sectionsOf(items, { ...DEMO_VIEWS[0], groupBy: grouping.by }, KINDS)
	}));

	const ruleOf = (name: string) => DEMO_SECTIONS.find((section) => section.name === name)?.rule;

	const authorsOf = (list: DashItem[]) => [
		...new Map(list.map((i) => [i.author, { name: i.author, avatar: i.authorAvatar }])).values()
	];
</script>

<figure class="grid gap-6">
	<div
		class="grid grid-cols-3 gap-4 text-left max-lg:grid-cols-2 max-sm:-mx-6 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-6 max-sm:[scrollbar-width:none] max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-6 max-sm:pt-1 max-sm:pb-8"
	>
		{#each cards as { by, icon: Icon, name, note, sections } (by)}
			<section
				class="grid content-start rounded-2xl bg-surface p-4 pb-2 shadow-float max-sm:w-4/5 max-sm:shrink-0 max-sm:snap-start"
			>
				<h3 class="flex items-center gap-2 text-sm font-semibold tracking-normal">
					<Icon class="size-4 text-muted-foreground" />{name}
				</h3>
				<p class="mt-0.5 mb-3 text-xs text-muted-foreground">{note}</p>
				<ul>
					{#each sections as { key, label, color, items: list } (key)}
						<li class="flex h-9 items-center gap-2 border-t border-hairline text-ui">
							{#if color}
								<span class={['size-2 shrink-0 rounded-full', MARK_DOT[statusColor(color)]]}></span>
							{/if}
							<span class="truncate font-medium">{label}</span>
							<span class="text-xs text-muted-foreground tabular-nums">{list.length}</span>
							<span class="ml-auto shrink-0">
								{#if by === 'custom'}
									<code class="font-mono text-2xs text-muted-foreground">{ruleOf(label)}</code>
								{:else}
									<Faces people={authorsOf(list)} max={4} />
								{/if}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
	<figcaption class="text-center text-ui text-muted-foreground">
		The same {items.length} items, {cards.length} ways.
	</figcaption>
</figure>
