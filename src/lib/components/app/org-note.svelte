<script lang="ts">
	import { orgNote, setOrgNoteOff } from '$lib/org-note.svelte';
	import { fold } from '$lib/motion';
	import { Button } from '$lib/components/ui/button';
	import Notice from './notice.svelte';

	/** After sign-in: the orgs Hush can see, so you notice one that is missing. */
	const access = $derived(orgNote.access?.available ? orgNote.access : null);
	const title = $derived.by(() => {
		const orgs = access?.orgs ?? [];
		if (!orgs.length) return 'Hush sees only your own repositories';
		return `Hush can see ${orgs.length === 1 ? '1 org' : `${orgs.length} orgs`}: ${orgs.join(', ')}`;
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
				<Button size="xs" variant="ghost" href="/settings/general#token" onclick={close}
					>Use a custom token</Button
				>
				<Button size="xs" variant="ghost" onclick={() => setOrgNoteOff(true)}
					>Don't show again</Button
				>
			{/snippet}
		</Notice>
	</div>
{/if}
