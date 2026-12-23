<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { createQuery } from '@tanstack/svelte-query';
	import { newCategory, newCategoryGroup } from '$lib/category-drafts';
	import { moveItem } from '$lib/draft-edits';
	import { BASE_MS, easeOut, fold, unlessCalm } from '$lib/motion';
	import { meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { createSettingsDraft } from '$lib/settings-draft.svelte';
	import {
		DEFAULT_CATEGORY_GROUPS,
		MAX_CATEGORIES,
		MAX_CATEGORY_GROUPS,
		validateCategoryGroups
	} from '$lib/shared/categories';
	import { queryInWords } from '$lib/shared/conditions';
	import { validateAboutConditions } from '$lib/shared/settings-schema';
	import { MAX_NAME_CHARS } from '$lib/shared/text';
	import type { CategoryGroup, ItemCategory } from '$lib/shared/types';
	import { Button } from '$lib/components/ui/button';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import IconPicker from '$lib/components/app/marks/icon-picker.svelte';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash from '@lucide/svelte/icons/trash';
	import CategoryEditor from './category-editor.svelte';
	import EditList from './edit-list.svelte';
	import ResetButton from './reset-button.svelte';
	import SettingsSection from './settings-section.svelte';
	import SmartSettings from './smart-settings.svelte';
	import UnsavedChanges from './unsaved-changes.svelte';

	const me = createQuery(meQuery);
	const saved = $derived(me.data?.settings.categoryGroups);
	const savedIds = $derived(
		new Set(saved?.flatMap((group) => group.categories.map((category) => category.id)))
	);

	const editor = createSettingsDraft<CategoryGroup[]>({
		saved: () => saved,
		save: (categoryGroups) => saveSettings({ categoryGroups }, 'Categories saved')
	});
	const changed = $derived(
		JSON.stringify(editor.draft) !== JSON.stringify(DEFAULT_CATEGORY_GROUPS)
	);
	const error = $derived(
		editor.draft
			? (validateCategoryGroups(editor.draft) ??
					validateAboutConditions({ categoryGroups: editor.draft }))
			: null
	);

	async function addGroup() {
		const group = newCategoryGroup(editor.draft ?? []);
		editor.draft = [...(editor.draft ?? []), group];
		await tick();
		document.querySelector<HTMLInputElement>(`#group-${group.id} [data-name]`)?.select();
	}

	function summary({ rule, description }: ItemCategory): string {
		const parts = [queryInWords(rule), description.trim() && `Jev: ${description.trim()}`];
		return parts.filter(Boolean).join(' · ') || 'Only what you put here';
	}

	function setIcon(category: ItemCategory, icon: string | undefined) {
		if (icon) category.icon = icon;
		else delete category.icon;
	}
</script>

{#if editor.draft}
	{@const groups = editor.draft}
	<div>
		{#each groups as group, index (group.id)}
			<div
				animate:flip={{ duration: unlessCalm(BASE_MS), easing: easeOut }}
				transition:fold
				class="pb-10"
			>
				<SettingsSection id="group-{group.id}">
					{#snippet title()}
						<input
							type="text"
							data-name
							aria-label="Name of the group"
							maxlength={MAX_NAME_CHARS}
							class="-mx-1.5 field-sizing-content max-w-full min-w-16 rounded-md bg-transparent px-1.5 outline-none hover:bg-foreground/6 focus:bg-foreground/6 pointer-coarse:text-base"
							bind:value={group.name}
						/>
					{/snippet}
					{#snippet action()}
						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}
									<IconButton {...props} icon={Ellipsis} label="Change {group.name}" tip="More" />
								{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end">
								{#if index > 0}
									<DropdownMenu.Item onclick={() => (editor.draft = moveItem(groups, index, -1))}
										><ArrowUp />Move up</DropdownMenu.Item
									>
								{/if}
								{#if index < groups.length - 1}
									<DropdownMenu.Item onclick={() => (editor.draft = moveItem(groups, index, 1))}
										><ArrowDown />Move down</DropdownMenu.Item
									>
								{/if}
								<DropdownMenu.Item
									variant="destructive"
									onclick={() => (editor.draft = groups.filter((other) => other !== group))}
									><Trash />Delete the group</DropdownMenu.Item
								>
							</DropdownMenu.Content>
						</DropdownMenu.Root>
					{/snippet}
					<EditList
						bind:items={group.categories}
						label="{group.name}, in order"
						{summary}
						addLabel="Add a category"
						max={MAX_CATEGORIES}
						create={() => newCategory(group)}
					>
						{#snippet media(category)}
							<IconPicker
								icon={category.icon}
								color={category.color}
								label={category.name}
								onpick={(icon) => setIcon(category, icon)}
								oncolor={(color) => (category.color = color)}
							/>
						{/snippet}
						{#snippet editor(category, place)}
							<CategoryEditor
								bind:category={group.categories[place]}
								saved={savedIds.has(category.id)}
							/>
						{/snippet}
					</EditList>
				</SettingsSection>
			</div>
		{/each}

		<div class="flex flex-wrap items-center gap-1">
			{#if groups.length < MAX_CATEGORY_GROUPS}
				<Button variant="outline" size="sm" onclick={addGroup}><Plus />Add a group</Button>
			{/if}
			<ResetButton
				{changed}
				label="Reset to the defaults"
				onreset={() => (editor.draft = structuredClone(DEFAULT_CATEGORY_GROUPS))}
			/>
		</div>
		<p class="mt-3 text-xs text-pretty text-muted-foreground">
			An item gets one category from each group: the first whose rule matches, or else the one that
			Jev chooses. <DocsLink page="categories">How categories work</DocsLink>
		</p>
	</div>
{/if}

<SmartSettings unsaved={editor.dirty} />
<UnsavedChanges draft={editor} {error} />
