<script lang="ts">
	import DashRow from '$lib/components/app/dash-row.svelte';
	import { DEFAULT_SWIPE } from '$lib/shared/swipe';
	import { swipeSide } from '$lib/swipe-sides';
	import { demoSubject } from './demo-data';
	import { demoKey } from './demo-keys';
	import { itemOf } from './demo-subject';
	import { playOnce } from './scene';

	const KEYS = [
		{ command: 'list.next', does: 'Next' },
		{ command: 'list.prev', does: 'Previous' },
		{ command: 'list.peek', does: 'Peek' },
		{ command: 'dash.snooze', does: 'Snooze' },
		{ command: 'dash.mute', does: 'Mute' },
		{ command: 'dash.read', does: 'Unread' },
		{ command: 'palette', does: 'Search' }
	];
	const SWIPED_NUMBER = 20700;
	const SWIPE_AFTER_MS = 500;

	const item = itemOf(demoSubject(SWIPED_NUMBER));
	const nothing = () => {};
	const side = swipeSide(DEFAULT_SWIPE.dash.right, item, {
		snooze: nothing,
		unsnooze: nothing,
		toggleMute: nothing,
		setRead: nothing,
		copyLinks: nothing
	});

	let swiped = $state(false);
</script>

<div
	class="grid grid-cols-1 gap-6"
	inert
	{@attach playOnce([[SWIPE_AFTER_MS, () => (swiped = true)]])}
>
	<div class="flex flex-wrap gap-2">
		{#each KEYS as { command, does } (command)}
			<span class="grid justify-items-center gap-1.5 text-2xs text-muted-foreground">
				<kbd
					class="grid h-9 min-w-9 place-items-center rounded-lg bg-surface px-2 font-sans text-sm font-medium text-foreground shadow-[0_0_0_1px_var(--hairline),0_2.5px_0_0_var(--hairline)] sm:h-11 sm:min-w-11 sm:rounded-xl sm:px-3"
					>{demoKey(command)}</kbd
				>
				{does}
			</span>
		{/each}
	</div>
	{#if side}
		<div class="relative overflow-hidden rounded-xl shadow-float">
			<div class={['absolute inset-0 flex items-center text-sm font-medium', side.tone]}>
				<span class="flex w-28 items-center justify-center gap-2">
					<side.icon class="size-5" />{side.label}
				</span>
			</div>
			<div
				class={[
					'relative rounded-xl bg-surface transition-[translate] duration-700 ease-in-out',
					swiped && 'translate-x-28'
				]}
			>
				<DashRow {item} />
			</div>
		</div>
	{/if}
</div>
