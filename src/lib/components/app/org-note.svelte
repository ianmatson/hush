<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fold } from '$lib/motion';
	import { neverShowOrgNote, orgNote } from '$lib/org-note.svelte';
	import { orgsQuery } from '$lib/queries';
	import { SETTINGS_PAGES } from '$lib/shared/settings-schema';
	import { counted } from '$lib/shared/text';
	import { Button } from '$lib/components/ui/button';
	import Notice from './notice.svelte';

	/** After sign-in: the orgs Hush can see, so you notice one that is missing. */
	const orgs = createQuery(() => ({ ...orgsQuery(), enabled: orgNote.open }));
	const access = $derived(orgs.data?.available ? orgs.data : null);
	const title = $derived.by(() => {
		const names = access?.orgs ?? [];
		if (!names.length) return 'Hush sees only your own repositories';
		return `Hush can see ${counted(names.length, 'org')}: ${names.join(', ')}`;
	});
	const close = () => (orgNote.open = false);
</script>

{#if orgNote.open && access}
	<div class="mx-auto max-w-4xl px-4 pt-3 pb-1" transition:fold>
		<Notice {title} onclose={close}>
			Is one missing? Its owners must approve Hush first.
			{#snippet actions()}
				<Button size="xs" href={access.approveUrl} target="_blank" rel="noreferrer"
					>Request approval</Button
				>
				<Button size="xs" variant="ghost" href="{SETTINGS_PAGES.account.href}#token" onclick={close}
					>Use a custom token</Button
				>
				<Button size="xs" variant="ghost" onclick={neverShowOrgNote}>Don't show again</Button>
			{/snippet}
		</Notice>
	</div>
{/if}
