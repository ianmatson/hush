<script lang="ts">
	import {
		ghActionGroups,
		ghActionLabel,
		ghActionVerb,
		type RunGhAction
	} from '$lib/gh-action-menu';
	import { joinGroups } from '$lib/menu';
	import { foldSideways } from '$lib/motion';
	import { ghActions, mainAction, type GhActionId } from '$lib/shared/actions';
	import type { Ask, MergeMethod, PeekDTO } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import AppMenu from './app-menu.svelte';
	import IconButton from './icon-button.svelte';

	let {
		p,
		ask,
		method,
		running,
		compact = false,
		run
	}: {
		p: PeekDTO;
		ask?: Ask;
		method: MergeMethod;
		running: GhActionId | null;
		compact?: boolean;
		run: RunGhAction;
	} = $props();

	// Comment has no button here: the comment box at the end of the conversation is the one place
	// for it (its key and the palette still go there).
	const states = $derived(ghActions(p).filter((s) => s.id !== 'comment' && !s.outOfReach));
	const main = $derived(mainAction(ask, states));
	const menu = $derived(
		joinGroups(
			ghActionGroups(p, method, run).map((group) =>
				group.filter((entry) => entry.key !== main?.id && entry.key !== 'comment')
			)
		)
	);
</script>

{#if states.length}
	<div
		class="flex items-center gap-controls"
		role="group"
		aria-label="Actions on GitHub"
		transition:foldSideways
	>
		{#if main}
			<Button size="sm" disabled={!!running} onclick={() => run(main.id)}>
				{#if running === main.id}<LoaderCircle class="animate-spin" />{/if}
				{#if compact}<span class="sm:hidden">{ghActionVerb(main.id)}</span>{/if}
				<span class={compact ? 'max-sm:hidden' : undefined}>{ghActionLabel(main.id, method)}</span>
			</Button>
		{/if}
		{#if menu.length}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						{#if compact}
							<IconButton {...props} icon={Ellipsis} label="More actions" disabled={!!running} />
						{:else}
							<Button {...props} size="sm" variant="outline" disabled={!!running}
								>More<ChevronDown class="opacity-60" /></Button
							>
						{/if}
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" side="top" class="w-64">
					<AppMenu entries={menu} kind="dropdown" />
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</div>
{/if}
