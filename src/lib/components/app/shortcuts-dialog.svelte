<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { SETTINGS_PAGES } from '$lib/shared/settings-schema';
	import { runCommand } from '$lib/keys.svelte';
	import { shortcutGroups } from '$lib/shortcuts';
	import { ui } from '$lib/ui.svelte';
	import Keys from './keys.svelte';

	let scroller = $state<HTMLElement | null>(null);
	const close = () => (ui.shortcutsOpen = false);
</script>

<Dialog.Root bind:open={ui.shortcutsOpen}>
	<Dialog.Content
		class="max-h-[calc(100dvh-2rem)] grid-cols-1 grid-rows-[auto_minmax(0,1fr)] sm:max-w-2xl lg:max-w-5xl"
		onOpenAutoFocus={(e) => {
			e.preventDefault();
			scroller?.focus();
		}}
		onkeydown={(e) => runCommand(e, ['global'], { help: close })}
	>
		<Dialog.Header>
			<Dialog.Title>Keyboard shortcuts</Dialog.Title>
			<Dialog.Description>
				Change any key in <a
					class="text-link"
					href="{SETTINGS_PAGES.shortcuts.href}#keyboard"
					onclick={close}>Settings</a
				>.
			</Dialog.Description>
		</Dialog.Header>
		<div
			bind:this={scroller}
			tabindex="-1"
			class="-mx-5 -mb-5 overflow-y-auto overscroll-contain px-5 outline-none"
		>
			<div class="gap-10 sm:columns-2 lg:columns-3">
				{#each shortcutGroups() as group (group.heading)}
					<section class="break-inside-avoid pb-5" aria-label={group.heading}>
						<h3 class="mb-1 text-2xs font-medium text-muted-foreground">{group.heading}</h3>
						<dl>
							{#each group.shortcuts as { label, keys } (label)}
								<div class="flex min-h-7 items-center gap-4 text-ui">
									<dt class="min-w-0 flex-1">{label}</dt>
									<dd class="flex items-center gap-1.5">
										{#each keys as chord, k (chord)}
											{#if k}<span class="text-xs text-muted-foreground/60">or</span>{/if}
											<Keys text={chord} />
										{/each}
									</dd>
								</div>
							{/each}
						</dl>
					</section>
				{/each}
			</div>
		</div>
	</Dialog.Content>
</Dialog.Root>
