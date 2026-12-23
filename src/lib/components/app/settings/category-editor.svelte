<script lang="ts">
	import { MAX_DESCRIPTION_CHARS } from '$lib/shared/categories';
	import type { ItemCategory } from '$lib/shared/types';
	import { categoryFeedView } from '$lib/shared/views';
	import { Textarea } from '$lib/components/ui/textarea';
	import RuleEditor from '$lib/components/app/rules/rule-editor.svelte';
	import FeedRow from './feed-row.svelte';
	import SettingRow from './setting-row.svelte';

	let { category = $bindable(), saved }: { category: ItemCategory; saved: boolean } = $props();
</script>

<SettingRow label="Rule" description="What it finds goes here.">
	{#snippet extra()}
		<RuleEditor bind:value={category.rule} />
	{/snippet}
</SettingRow>
<SettingRow label="In words" description="What Jev puts here when no rule finds a place.">
	{#snippet extra()}
		<Textarea
			bind:value={category.description}
			aria-label="What belongs here, in words"
			maxlength={MAX_DESCRIPTION_CHARS}
			rows={1}
			class="min-h-8 py-1.5"
			placeholder="A change that takes a few minutes to review"
		/>
	{/snippet}
</SettingRow>
<FeedRow feed={categoryFeedView(category.id)} {saved} />
