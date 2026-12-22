<script lang="ts" module>
	import type { Tone } from '$lib/tones';

	export interface Person {
		name: string;
		avatar: string | null;
		team?: boolean;
		verdict?: Extract<Tone, 'good' | 'bad'> | null;
	}
</script>

<script lang="ts">
	import { TONE_DOT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import Face from './face.svelte';

	let {
		people,
		max = 3,
		class: className
	}: { people: Person[]; max?: number; class?: string } = $props();

	const more = $derived(people.length - max);
</script>

<span class={cn('flex shrink-0 items-center -space-x-1.5', className)}>
	{#each people.slice(0, max) as person (person.name)}
		<span class="relative">
			<Face
				src={person.avatar}
				name={person.name}
				square={person.team}
				class="size-5 ring-2 ring-surface"
			/>
			{#if person.verdict}
				<span
					class={cn(
						'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-[1.5px] ring-surface',
						TONE_DOT[person.verdict]
					)}
				></span>
			{/if}
		</span>
	{/each}
	{#if more > 0}<span class="pl-2.5 text-xs text-muted-foreground tabular-nums">+{more}</span>{/if}
</span>
