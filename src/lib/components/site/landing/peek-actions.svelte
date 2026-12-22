<script lang="ts">
	import { MENU_ITEM, MENU_SURFACE } from '$lib/components/ui/menu-styles';
	import ActionBar from '$lib/components/app/action-bar.svelte';
	import Face from '$lib/components/app/face.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import ItemHeader from '$lib/components/app/item-header.svelte';
	import MergeForm from '$lib/components/app/merge-form.svelte';
	import SnoozeButton from '$lib/components/app/snooze-button.svelte';
	import Link from '@lucide/svelte/icons/link';
	import { ALERT_NUMBER, DEMO_GH, demoSubject } from './demo-data';
	import { itemOf, peekOf } from './demo-subject';
	import { playOnce, typing } from './scene';

	const READY_NUMBER = 20510;
	const WORDS = 'Thanks for the cross-links, ';
	const REPLY = `${WORDS}@r`;
	const FOUND = [DEMO_GH.rafaeelaudibert, DEMO_GH.rubychilds];
	const TYPES_AFTER_MS = 500;

	const asked = peekOf(demoSubject(ALERT_NUMBER));
	const item = itemOf(demoSubject(ALERT_NUMBER));
	const ready = peekOf(demoSubject(READY_NUMBER));
	const nothing = () => {};
	const actions = { snooze: nothing, unsnooze: nothing };

	let reply = $state('');
</script>

<div
	class="grid grid-cols-1 gap-4 text-left text-sm *:w-108 *:max-w-full *:rounded-2xl *:bg-surface *:shadow-float"
	inert
	{@attach playOnce(typing(REPLY, TYPES_AFTER_MS, (typed) => (reply = typed)))}
>
	<section>
		<div class="p-4"><ItemHeader head={asked} {item} /></div>
		<div class="flex items-center gap-1 border-t border-hairline px-3 py-2">
			<SnoozeButton items={[item]} {actions} />
			<IconButton icon={Link} label="Copy link" />
			<div class="ml-auto">
				<ActionBar p={asked} ask={item.ask} method="SQUASH" running={null} run={nothing} />
			</div>
		</div>
	</section>

	<section
		class="relative z-10 min-h-24 justify-self-center px-4 py-3.5 ring-3 ring-ring/35 max-sm:min-h-32"
	>
		{#if reply}
			<span>{reply.slice(0, WORDS.length)}</span><span class="relative"
				>{reply.slice(WORDS.length)}<span class="absolute top-0.5 -right-0.5 h-4 w-px bg-foreground"
				></span>
				{#if reply === REPLY}
					<span
						class={[
							MENU_SURFACE,
							'absolute top-full left-0 mt-1.5 grid w-56 origin-top-left max-sm:right-0 max-sm:left-auto max-sm:w-48'
						]}
					>
						{#each FOUND as { login, avatar }, n (login)}
							<span class={[MENU_ITEM, n === 0 && 'bg-accent']}>
								<Face src={avatar} name={login} class="size-4.5" />
								<span class="font-medium">{login}</span>
							</span>
						{/each}
					</span>
				{/if}
			</span>
		{:else}
			<span class="text-muted-foreground">Leave a comment</span>
		{/if}
	</section>

	<section class="grid grid-cols-1 gap-4 justify-self-end p-5">
		<div class="grid gap-1.5">
			<p class="text-base leading-snug font-semibold tracking-tight">
				Merge into {ready.pr?.base}?
			</p>
			<p class="text-ui text-muted-foreground">
				{ready.title} <span class="tabular-nums">#{ready.number}</span>
			</p>
		</div>
		<MergeForm
			p={ready}
			method="SQUASH"
			deleteBranch
			canDeleteBranch
			oncancel={nothing}
			onconfirm={nothing}
		/>
	</section>
</div>
