<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { projectsQuery } from '$lib/queries';
	import { canEditFields, itemFieldEditor } from '$lib/item-field-editor.svelte';
	import { shownFields } from '$lib/item-field-sync';
	import { MAX_ASSIGNEES } from '$lib/shared/item-fields';
	import { profileUrl } from '$lib/shared/github-links';
	import { slideChildren } from '$lib/slide-children';
	import type { PeekDTO } from '$lib/shared/types';
	import { MENU_LABEL } from '$lib/components/ui/menu-styles';
	import * as Popover from '$lib/components/ui/popover';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import Face from './face.svelte';
	import Faces from './faces.svelte';
	import { EMPTY_FIELD_BADGE, FIELD_BADGE } from './field-badge';
	import GhLink from './gh-link.svelte';
	import ItemFieldPicker from './item-field-picker.svelte';
	import PeekLabels from './peek-labels.svelte';
	import PeekLinked from './peek-linked.svelte';
	import PeekProjects from './peek-projects.svelte';

	let { p }: { p: PeekDTO } = $props();

	const projects = createQuery(() => projectsQuery(p.repo, p.number));
	const editor = itemFieldEditor(() => p, 'assignees');
	const editable = $derived(canEditFields(p));
	const assignees = $derived(shownFields(p).assignees);
	const labels = $derived(shownFields(p).labels);
	const summary = $derived(
		assignees.length ? `Assignees: ${assignees.map((a) => a.login).join(', ')}` : 'No assignees'
	);
	const showsProjects = $derived(
		projects.isPending ||
			projects.isError ||
			!!projects.data?.items.length ||
			projects.data?.access === 'edit'
	);
	const showsAssignees = $derived((editable && p.kind === 'issue') || assignees.length > 0);
	const showsLabels = $derived(editable || labels.length > 0);
	const PEOPLE_BADGE = `${FIELD_BADGE} pl-0.5`;
</script>

{#snippet people()}
	{#if assignees.length}
		<Faces people={assignees.map((a) => ({ name: a.login, avatar: a.avatar }))} />
		{#if assignees.length === 1}
			<span class="max-w-32 truncate max-sm:hidden">{assignees[0].login}</span>
		{/if}
	{:else}
		<UserPlus class="size-3.5" />Assignee
	{/if}
{/snippet}

{#if showsProjects || showsAssignees || p.linked.length || showsLabels}
	<div
		class="flex h-6 items-center gap-1.5"
		role="group"
		aria-label="Project status, assignees, linked items, and labels"
		{@attach slideChildren}
	>
		{#if showsProjects}
			<div class="flex min-w-0 shrink">
				<PeekProjects repo={p.repo} number={p.number} />
			</div>
		{/if}
		{#if showsAssignees}
			<div class="flex shrink-0">
				{#if editable}
					<ItemFieldPicker
						label="Assignees"
						tip={assignees.length ? 'Assignees' : 'Assign someone'}
						options={editor.options}
						selected={editor.chosen}
						loading={editor.loading}
						error={editor.error}
						full={assignees.length >= MAX_ASSIGNEES}
						fullReason="GitHub allows up to {MAX_ASSIGNEES} assignees."
						bind:search={editor.search}
						bind:open={editor.open}
						ontoggle={editor.toggle}
						triggerClass={assignees.length ? PEOPLE_BADGE : EMPTY_FIELD_BADGE}
						triggerLabel={summary}
						trigger={people}
					/>
				{:else}
					<Popover.Root>
						<Popover.Trigger class={PEOPLE_BADGE} aria-label={summary}
							>{@render people()}</Popover.Trigger
						>
						<Popover.Content align="start" class="grid w-60 gap-0 p-1 text-ui">
							<p class={MENU_LABEL}>Assignees</p>
							{#each assignees as a (a.login)}
								<GhLink
									href={profileUrl(a.login, a.bot)}
									class="flex items-center gap-2 rounded-lg px-2 py-1.5 no-underline! hover:bg-accent"
								>
									<Face src={a.avatar} name={a.login} class="size-5" />
									<span class="truncate">{a.login}</span>
								</GhLink>
							{/each}
						</Popover.Content>
					</Popover.Root>
				{/if}
			</div>
		{/if}
		{#if p.linked.length}
			<div class="flex shrink-0"><PeekLinked repo={p.repo} linked={p.linked} /></div>
		{/if}
		{#if showsLabels}
			<div class="min-w-20 flex-1"><PeekLabels {p} /></div>
		{/if}
	</div>
{/if}
