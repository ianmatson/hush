<script lang="ts">
	import { rise } from '$lib/motion';
	import { matchesOf } from '$lib/rule-preview';
	import type { ItemCategory } from '$lib/shared/types';
	import Face from '$lib/components/app/face.svelte';
	import MarkIcon from '$lib/components/app/marks/mark-icon.svelte';
	import { ALERT_NUMBER, DEMO_AREAS, DEMO_BUMPS, DEMO_ME, demoSubject } from './demo-data';
	import { itemOf } from './demo-subject';
	import { playOnce, typing } from './scene';

	const [DEPENDENCIES, DOCS] = DEMO_AREAS;
	const TYPES_AFTER_MS = 500;
	const JEV_DECIDES_MS = 2200;

	const items = [DEMO_BUMPS[0], demoSubject(ALERT_NUMBER), DEMO_BUMPS[1], demoSubject(19783)].map(
		itemOf
	);

	let rule = $state('');
	let jevDecided = $state(false);

	const caught = $derived(
		rule === DEPENDENCIES.rule
			? matchesOf(rule, DEMO_ME.login, { categoryGroups: [] }, items)?.items
			: []
	);
</script>

{#snippet category({ name, color, icon }: ItemCategory, decides: string, given: string)}
	<div class="flex items-center gap-3 px-5 py-3.5 max-sm:flex-wrap">
		<MarkIcon {color} {icon} class="size-4" />
		<p class="grid w-28">
			<span class="font-medium">{name}</span>
			<span class="text-xs text-muted-foreground">{decides}</span>
		</p>
		<p
			class={[
				'flex h-9 min-w-0 flex-1 items-center rounded-lg bg-background px-3 shadow-raised max-sm:basis-full',
				decides === 'By rule' && 'font-mono text-xs ring-3 ring-ring/35'
			]}
		>
			<span class="truncate">{given}</span>
			{#if decides === 'By rule'}<span class="h-4 w-px shrink-0 bg-foreground"></span>{/if}
		</p>
	</div>
{/snippet}

<div
	class="w-full max-w-136 divide-y divide-hairline justify-self-end rounded-2xl bg-surface text-left text-sm shadow-float max-lg:justify-self-start"
	inert
	{@attach playOnce([
		...typing(DEPENDENCIES.rule, TYPES_AFTER_MS, (typed) => (rule = typed)),
		[JEV_DECIDES_MS, () => (jevDecided = true)]
	])}
>
	{@render category(DEPENDENCIES, 'By rule', rule)}
	{@render category(DOCS, 'By Jev', DOCS.description)}
	<ul class="px-5 py-2">
		{#each items as item (item.id)}
			{@const byRule = caught?.includes(item)}
			{@const found = byRule ? DEPENDENCIES : jevDecided ? DOCS : null}
			<li class="flex h-10 items-center gap-2.5">
				<Face src={item.authorAvatar} name={item.author} class="size-5" />
				<span class="min-w-0 flex-1 truncate text-ui">{item.title}</span>
				{#if found}
					<span class="flex items-center gap-1.5 text-xs text-muted-foreground" in:rise={{ y: 4 }}>
						<MarkIcon color={found.color} icon={found.icon} class="size-3.5" />{found.name}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
</div>
