<script lang="ts">
	import type { Component } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { fold } from '$lib/motion';
	import { fileAnchor, type FileTreeNode, type PullFile, type ViewedFiles } from '$lib/shared/diff';
	import { counted } from '$lib/shared/text';
	import { TONE_TEXT, type Tone } from '$lib/tones';
	import { cn } from '$lib/utils';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import FileIcon from '@lucide/svelte/icons/file';
	import FileCheck from '@lucide/svelte/icons/file-check';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import DiffStat from './diff-stat.svelte';

	let {
		nodes,
		current,
		viewed,
		openThreadsOf,
		onpick
	}: {
		nodes: FileTreeNode[];
		current?: string;
		viewed: ViewedFiles;
		openThreadsOf: (file: PullFile) => number;
		onpick: (file: PullFile) => void;
	} = $props();

	const INDENT_PX = 14;
	const GUIDE_PX = 13;
	const ROW =
		'flex h-7 min-w-0 items-center gap-1.5 rounded-md pr-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset pointer-fine:hover:bg-foreground/4 pointer-coarse:h-11';

	interface Mark {
		icon: Component;
		tone: Tone;
		label?: string;
	}
	const UNSEEN: Mark = { icon: FileIcon, tone: 'muted' };
	const MARK: Partial<Record<string, Mark>> = {
		VIEWED: { icon: FileCheck, tone: 'good', label: 'Viewed' },
		DISMISSED: { icon: FileDiff, tone: 'warn', label: 'Changed since you viewed it' }
	};

	const closed = new SvelteSet<string>();
	const toggle = (path: string) => void (closed.delete(path) || closed.add(path));
	const indent = (depth: number) => `${depth * INDENT_PX + 6}px`;
</script>

{#snippet level(nodes: FileTreeNode[], depth: number)}
	{#each nodes as node (node.kind === 'file' ? node.file.filename : `${node.path}/`)}
		<li class="grid grid-cols-1">
			{#if node.kind === 'folder'}
				{@const open = !closed.has(node.path)}
				<button
					type="button"
					class={cn(ROW, 'text-muted-foreground')}
					style:padding-left={indent(depth)}
					aria-expanded={open}
					onclick={() => toggle(node.path)}
				>
					<ChevronRight
						class={cn(
							'size-3.5 shrink-0 transition-[rotate] duration-200 ease-out',
							open && 'rotate-90'
						)}
					/>
					<span class="truncate">{node.name}</span>
				</button>
				{#if open}
					<ul
						transition:fold
						class="relative grid grid-cols-1 before:absolute before:inset-y-0 before:left-(--guide) before:w-px before:bg-hairline"
						style:--guide="{depth * INDENT_PX + GUIDE_PX}px"
					>
						{@render level(node.children, depth + 1)}
					</ul>
				{/if}
			{:else}
				{@const { file } = node}
				{@const state = viewed[file.filename]}
				{@const { icon: Icon, tone, label } = MARK[state ?? ''] ?? UNSEEN}
				{@const threads = openThreadsOf(file)}
				<a
					href="#{fileAnchor(file.filename)}"
					class={cn(
						ROW,
						state === 'VIEWED' && 'text-muted-foreground',
						file.filename === current && 'bg-foreground/6 text-foreground'
					)}
					style:padding-left={indent(depth)}
					aria-current={file.filename === current ? 'location' : undefined}
					onclick={(e) => {
						e.preventDefault();
						onpick(file);
					}}
				>
					<Icon class={cn('size-3.5 shrink-0', TONE_TEXT[tone])} aria-label={label} />
					<span class="min-w-0 flex-1 truncate">{node.name}</span>
					{#if threads}
						<span
							class="flex shrink-0 items-center gap-0.5 text-signal-review tabular-nums"
							aria-label={counted(threads, 'open review thread')}
							><MessageSquare class="size-3" />{threads}</span
						>
					{/if}
					<DiffStat
						additions={file.additions}
						deletions={file.deletions}
						quiet
						class="text-2xs text-muted-foreground"
					/>
				</a>
			{/if}
		</li>
	{/each}
{/snippet}

<ul class="grid grid-cols-1 font-mono text-xs">{@render level(nodes, 0)}</ul>
