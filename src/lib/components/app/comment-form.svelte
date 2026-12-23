<script lang="ts">
	import { tick } from 'svelte';
	import { compose } from '$lib/compose.svelte';
	import { GH_ACTIONS, ghActions, type ComposeIntent, type GhActionId } from '$lib/shared/actions';
	import type { PeekDTO } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Composer from './composer.svelte';

	let {
		p,
		text = $bindable(),
		running,
		onsubmit
	}: {
		p: PeekDTO;
		text: string;
		running: GhActionId | null;
		onsubmit: (intent: ComposeIntent) => Promise<boolean>;
	} = $props();

	const INTENTS: ComposeIntent[] = ['request_changes', 'approve', 'comment'];
	const PLACEHOLDER: Record<ComposeIntent, string> = {
		request_changes: 'What should change?',
		approve: 'Add a comment to your approval (optional)',
		comment: 'Leave a comment'
	};
	const WITHIN_ITS_SCROLLER = {
		block: 'center',
		behavior: 'smooth',
		container: 'nearest'
	} as const;

	let box = $state<HTMLTextAreaElement | null>(null);
	let intent = $state<ComposeIntent>('comment');
	let requestsSeen = compose.requests;
	$effect(() => {
		const { requests, intent: asked } = compose;
		if (requests === requestsSeen) return;
		requestsSeen = requests;
		intent = asked;
		tick().then(() => {
			box?.scrollIntoView(WITHIN_ITS_SCROLLER);
			box?.focus({ preventScroll: true });
		});
	});

	const allowed = $derived(new Set(ghActions(p).flatMap((s) => (s.blocked ? [] : [s.id]))));
	const intents = $derived(INTENTS.filter((id) => allowed.has(id)));
	const main = $derived(intents.includes(intent) ? intent : 'comment');

	function forgetIntentIfUnused() {
		if (!text.trim()) intent = 'comment';
	}

	async function submit(asked: ComposeIntent) {
		if (running || !(await onsubmit(asked))) return;
		intent = 'comment';
		const nothingLeftToWrite = !text && document.activeElement === box;
		if (nothingLeftToWrite) box?.blur();
	}
</script>

{#if p.can.comment}
	<Composer
		bind:text
		bind:box
		label="Comment"
		placeholder={PLACEHOLDER[main]}
		send={GH_ACTIONS[main].label}
		sending={running === main}
		busy={!!running}
		mayBeEmpty={main === 'approve'}
		onsend={() => submit(main)}
		onleave={forgetIntentIfUnused}
	>
		{#snippet actions(blocked)}
			{#each intents.filter((id) => id !== main) as other (other)}
				<Button
					size="sm"
					variant="ghost"
					disabled={blocked || (other !== 'approve' && !text.trim())}
					onclick={() => submit(other)}
				>
					{#if running === other}<LoaderCircle class="animate-spin" />{/if}
					{GH_ACTIONS[other].label}
				</Button>
			{/each}
		{/snippet}
	</Composer>
{/if}
