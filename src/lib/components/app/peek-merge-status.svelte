<script lang="ts">
	import type { Component } from 'svelte';
	import { acting, sendAction } from '$lib/gh-act.svelte';
	import { canEditFields, itemFieldEditor, shownFields } from '$lib/item-field-editor.svelte';
	import { verdictOf } from '$lib/review-state';
	import { ciWord } from '$lib/shared/ci';
	import { profileUrl, teamUrl } from '$lib/shared/github-links';
	import { FILES_TAB, itemPagePath } from '$lib/shared/item-page';
	import type { CheckState, PeekDTO } from '$lib/shared/types';
	import { TONE_TEXT, type Tone } from '$lib/tones';
	import { cn } from '$lib/utils';
	import { Button, buttonVariants } from '$lib/components/ui/button';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleDashed from '@lucide/svelte/icons/circle-dashed';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import CircleMinus from '@lucide/svelte/icons/circle-minus';
	import CircleX from '@lucide/svelte/icons/circle-x';
	import Clock from '@lucide/svelte/icons/clock';
	import GitMergeConflict from '@lucide/svelte/icons/git-merge-conflict';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import Face from './face.svelte';
	import Faces, { type Person } from './faces.svelte';
	import GhLink from './gh-link.svelte';
	import ItemFieldPicker from './item-field-picker.svelte';
	import PeekFiles from './peek-files.svelte';
	import StatusRow from './status-row.svelte';

	let { p, pr, page }: { p: PeekDTO; pr: NonNullable<PeekDTO['pr']>; page: boolean } = $props();

	interface Status {
		icon: Component;
		tone: Tone;
		title: string;
		detail?: string;
	}

	interface Reviewer extends Person {
		href: string | null;
		said: string;
		tone: Tone;
	}

	const CHECK: Record<CheckState, { icon: Component; tone: Tone }> = {
		failure: { icon: CircleX, tone: 'bad' },
		pending: { icon: CircleDashed, tone: 'warn' },
		neutral: { icon: CircleMinus, tone: 'muted' },
		success: { icon: CircleCheck, tone: 'good' }
	};
	const REQUEST = cn(
		buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
		'touch-target relative text-muted-foreground'
	);
	const WORST_FIRST: CheckState[] = ['failure', 'pending', 'success', 'neutral'];
	const DECISION: Record<string, Status> = {
		APPROVED: { icon: CircleCheck, tone: 'good', title: 'Approved' },
		CHANGES_REQUESTED: { icon: CircleX, tone: 'bad', title: 'Changes requested' },
		REVIEW_REQUIRED: { icon: CircleDot, tone: 'warn', title: 'Review required' }
	};

	const counted = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

	const isOpen = $derived(p.state === 'open');
	const filesPath = $derived(`${itemPagePath(p.repo, p.number, 'pr')}/${FILES_TAB}`);
	const waitingRuns = $derived(isOpen ? (p.can.pr?.runsAwaitingApproval ?? 0) : 0);

	const editor = itemFieldEditor(() => p, 'reviewers');
	const canRequest = $derived(isOpen && canEditFields(p));
	const requested = $derived(shownFields(p).pr?.requested ?? []);
	const requestedNames = $derived(new Set(requested.map((r) => r.name)));
	const reviewers = $derived<Reviewer[]>([
		...pr.reviews
			.filter((r) => !requestedNames.has(r.who.login))
			.map(({ who, state }) => {
				const { verb, tone } = verdictOf(state);
				const verdict = tone === 'good' || tone === 'bad' ? tone : null;
				const href = profileUrl(who.login, who.bot);
				return { name: who.login, avatar: who.avatar, verdict, href, said: verb, tone };
			}),
		...requested.map(({ name, avatar, team, slug }) => ({
			name,
			avatar,
			team,
			href: team ? slug && teamUrl(slug) : profileUrl(name),
			said: 'requested',
			tone: 'muted' as const
		}))
	]);
	const said = (tone: Tone) => reviewers.some((r) => r.verdict === tone);
	const decision = $derived(
		pr.reviewDecision ?? (said('bad') ? 'CHANGES_REQUESTED' : said('good') ? 'APPROVED' : '')
	);
	const undecided = $derived(
		requested.length
			? 'Waiting for review'
			: reviewers.length
				? 'No approval yet'
				: 'No reviews yet'
	);
	const review = $derived<Status>(
		DECISION[decision] ?? { icon: CircleDot, tone: 'muted', title: undecided }
	);

	const inState = (state: CheckState) => pr.checks.filter((c) => c.state === state);
	const checksState = $derived(
		ciWord(pr.ci) ?? WORST_FIRST.find((s) => inState(s).length) ?? 'success'
	);
	const checks = $derived.by((): Status => {
		const n = inState(checksState).length;
		const words: Record<CheckState, { title: string; detail?: string }> = {
			failure: {
				title: n ? `${counted(n, 'check')} failed` : 'Some checks failed',
				detail: inState('failure')
					.map((c) => c.name)
					.join(', ')
			},
			pending: {
				title: n ? `${counted(n, 'check')} running` : 'Checks are running',
				detail: n ? `${pr.checks.length - n} of ${pr.checks.length} done` : undefined
			},
			neutral: { title: 'Checks were skipped' },
			success: { title: pr.checksTotal === 1 ? 'The check passed' : 'All checks passed' }
		};
		return { ...CHECK[checksState], ...words[checksState] };
	});

	let allChecks = $state(false);
	const unfinished = $derived([...inState('failure'), ...inState('pending')]);
	const shownChecks = $derived(allChecks || !unfinished.length ? pr.checks : unfinished);
</script>

<section
	class="min-w-0 divide-y divide-hairline rounded-xl bg-card text-ui shadow-raised [--surface:var(--card)] [&>*:first-child]:rounded-t-xl [&>*:last-child]:rounded-b-xl"
	aria-label="Merge status"
>
	<StatusRow
		{...review}
		label={[review.title, ...reviewers.map((r) => `${r.name} ${r.said}`)].join(', ')}
		children={reviewers.length ? reviewerList : undefined}
		controls={canRequest ? requestReview : undefined}
	>
		{#snippet extra()}{#if reviewers.length}<Faces people={reviewers} max={4} />{/if}{/snippet}
	</StatusRow>
	{#if pr.checksTotal}<StatusRow {...checks} children={checkList} />{/if}
	{#if waitingRuns}
		<StatusRow
			icon={Clock}
			tone="warn"
			title="{counted(waitingRuns, 'workflow waits', 'workflows wait')} for approval"
			controls={approveRuns}
		/>
	{/if}
	{#if isOpen && pr.mergeable === 'CONFLICTING'}
		<StatusRow icon={GitMergeConflict} tone="bad" title="Conflicts with {pr.base}" />
	{/if}
	{#if isOpen && pr.openThreads}
		<StatusRow
			icon={MessagesSquare}
			tone="new"
			title={counted(pr.openThreads, 'unresolved thread')}
			controls={openThreads}
		/>
	{/if}
	{#if pr.files}
		<PeekFiles
			repo={p.repo}
			number={p.number}
			head={p.can.pr?.headOid ?? ''}
			changedFiles={pr.files}
			additions={pr.additions}
			deletions={pr.deletions}
			linked={!page}
		/>
	{/if}
</section>

{#snippet requestReview()}
	<ItemFieldPicker
		label="Reviewers"
		chosenHeading="Requested"
		tip="Request a review"
		options={editor.options}
		selected={editor.chosen}
		loading={editor.loading}
		error={editor.error}
		bind:search={editor.search}
		bind:open={editor.open}
		ontoggle={editor.toggle}
		triggerClass={REQUEST}
	>
		{#snippet trigger()}<UserPlus />{/snippet}
	</ItemFieldPicker>
{/snippet}

{#snippet approveRuns()}
	<Button
		size="xs"
		variant="outline"
		class="touch-target relative"
		disabled={!!acting.id}
		onclick={() => sendAction(p, 'approve_runs')}
	>
		{#if acting.id === 'approve_runs'}<LoaderCircle class="animate-spin" />{/if}
		Approve and run
	</Button>
{/snippet}

{#snippet openThreads()}
	<Button size="xs" variant="ghost" class="touch-target relative" href={filesPath}
		>Go to them</Button
	>
{/snippet}

{#snippet reviewerList()}
	<ul class="grid gap-1.5 px-3 pt-0.5 pb-3">
		{#each reviewers as r (r.name)}
			<li class="flex items-center gap-2.5">
				<svelte:element
					this={r.href ? 'a' : 'span'}
					href={r.href}
					target="_blank"
					rel="noreferrer"
					class="flex min-w-0 items-center gap-2 underline-offset-2 [&[href]]:hover:underline"
				>
					<Face src={r.avatar} name={r.name} square={r.team} class="size-5" />
					<span class="truncate">{r.name}</span>
				</svelte:element>
				<span class={cn('ml-auto shrink-0 text-xs', TONE_TEXT[r.tone])}>{r.said}</span>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet checkList()}
	<div class="grid grid-cols-1 px-1.5 pb-1.5">
		{#each shownChecks as c, k (k)}
			{@const { icon: Icon, tone } = CHECK[c.state]}
			<a
				href={c.url ?? `${p.url}/checks`}
				target="_blank"
				rel="noreferrer"
				class="flex h-7 items-center gap-2 rounded-md px-1.5 outline-none hover:bg-muted focus-visible:bg-muted pointer-coarse:h-10"
			>
				<Icon class={cn('size-3.5 shrink-0', TONE_TEXT[tone])} />
				<span class="truncate">{c.name}</span>
			</a>
		{/each}
		<div class="flex gap-3 px-1.5 pt-1 text-xs text-muted-foreground empty:hidden">
			{#if unfinished.length && unfinished.length < pr.checks.length}
				<button
					type="button"
					class="underline-offset-2 hover:text-foreground hover:underline"
					onclick={() => (allChecks = !allChecks)}
					>{allChecks ? 'Show only failed and running' : `Show all ${pr.checks.length}`}</button
				>
			{/if}
			{#if pr.checksTotal > pr.checks.length}
				<GhLink href="{p.url}/checks">All {pr.checksTotal} on GitHub</GhLink>
			{/if}
		</div>
	</div>
{/snippet}
