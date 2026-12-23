import { SvelteSet } from 'svelte/reactivity';
import { toast } from 'svelte-sonner';
import { copyLinks } from '$lib/copy-links';
import { ghActionRunner } from '$lib/gh-action-menu';
import { willMute, type ItemActions } from '$lib/item-toggles';
import { progressToast } from '$lib/progress-toast';
import { Selection } from '$lib/selection.svelte';
import { GH_ACTIONS, ghActions, type ComposeIntent, type GhActionId } from '$lib/shared/actions';
import { SECOND_MS } from '$lib/shared/durations';
import { snoozeLabel, type SnoozeChoice } from '$lib/shared/item-snooze';
import { counted, lowerFirstWord } from '$lib/shared/text';
import type { DashItem, DashKind, ItemView, MergeMethod } from '$lib/shared/types';
import { savedViewSections, viewPopulation } from '$lib/shared/view-projection';
import { undoable } from '$lib/undo.svelte';
import { wideScreen } from '$lib/viewport';
import { passChecks, play } from './demo-acts';
import {
	DEMO_CATEGORY_GROUPS,
	DEMO_ME,
	DEMO_PROJECT,
	DEMO_SUBJECTS,
	DEMO_VIEWS,
	LOADED_AT
} from './demo-data';
import { idOf, itemOf, peekOf, type DemoSubject } from './demo-subject';

const GITHUB_ANSWERS_MS = 0.7 * SECOND_MS;
const CI_RUNS_MS = 3.5 * SECOND_MS;

export const sectionsOf = (items: DashItem[], view: ItemView, kinds: DashKind[]) =>
	savedViewSections(
		items.filter((i) => kinds.includes(i.kind)),
		view,
		{
			me: DEMO_ME.login,
			categoryGroups: DEMO_CATEGORY_GROUPS,
			projects: [DEMO_PROJECT],
			sections: view.sections
		},
		kinds
	);

export class Demo implements ItemActions {
	#subjects = $state.raw(DEMO_SUBJECTS);
	#views = $state.raw(DEMO_VIEWS);
	#drafts = $state<Record<string, string>>({});
	#timers = new Set<ReturnType<typeof setTimeout>>();

	viewId = $state(DEMO_VIEWS[0].id);
	kinds = $state.raw<DashKind[]>(['pr', 'issue']);
	showHidden = $state(false);
	selectedId = $state<string | null>(null);
	peeking = $state(wideScreen.current);
	updatedAt = $state<number>(LOADED_AT);
	updating = $state(false);
	readonly selection = new Selection();
	readonly folded = new SvelteSet<string>();

	running = $state<GhActionId | null>(null);
	merging = $state(false);
	mergeMethod = $state<MergeMethod>('SQUASH');
	deleteBranch = $state(true);

	readonly items = $derived(this.#subjects.map(itemOf));
	readonly view = $derived(this.#views.find((v) => v.id === this.viewId)!);
	readonly groups = $derived(
		sectionsOf(this.population(), this.view, this.kinds).map((section) => ({
			...section,
			rows: section.items.map((item) => ({ key: item.id, item }))
		}))
	);
	readonly order = $derived(
		this.groups.flatMap((group) => (this.folded.has(group.key) ? [] : group.items))
	);
	readonly place = $derived(
		Math.max(
			0,
			this.order.findIndex((i) => i.id === this.selectedId)
		)
	);
	readonly current = $derived(this.order.at(this.place) ?? null);
	readonly selected = $derived(this.order.filter((i) => this.selection.has(i.id)));
	readonly peek = $derived.by(() => {
		const id = this.current?.id;
		const subject = this.#subjects.find((s) => idOf(s) === id);
		return subject ? peekOf(subject) : null;
	});
	readonly offered = $derived(this.peeking && this.peek ? ghActions(this.peek) : []);
	readonly run = ghActionRunner({
		states: () => this.offered,
		running: () => this.running,
		confirm: () => (this.merging = true),
		send: (action) => this.send(action)
	});

	get draft() {
		return this.#drafts[this.current?.id ?? ''] ?? '';
	}
	set draft(text) {
		if (this.current) this.#drafts[this.current.id] = text;
	}

	population(view = this.view, hidden = this.showHidden) {
		return viewPopulation(this.items, view, DEMO_CATEGORY_GROUPS, [], hidden);
	}

	get targets() {
		return this.selected.length || !this.current ? this.selected : [this.current];
	}

	async refresh() {
		this.updating = true;
		await this.#wait(GITHUB_ANSWERS_MS);
		this.updating = false;
		this.updatedAt = Date.now();
	}

	open(viewId: string) {
		this.selection.clear();
		this.viewId = viewId;
	}

	changeView(patch: Partial<ItemView>) {
		this.#views = this.#views.map((v) => (v.id === this.viewId ? { ...v, ...patch } : v));
	}

	fold(key: string) {
		if (!this.folded.delete(key)) this.folded.add(key);
	}

	show(id: string) {
		this.selection.clear();
		this.selectedId = id;
		this.peeking = true;
	}

	reveal(id: string) {
		this.showHidden = !!this.items.find((i) => i.id === id)?.dismissed;
		this.folded.clear();
		this.show(id);
	}

	move(step: number) {
		const last = this.order.length - 1;
		const next = this.order[Math.min(last, Math.max(0, this.place + step))];
		if (next) this.selectedId = next.id;
	}

	setRead(ids: string[], read: boolean) {
		const look = read ? { seenAt: Date.now(), changes: [] } : {};
		this.#change(ids, (s) => ({ ...s, unread: !read, ...look }));
	}

	snooze(ids: string[], snooze: SnoozeChoice) {
		this.#putAside(ids, { snooze }, `Snoozed ${lowerFirstWord(snoozeLabel(snooze))}`);
	}

	unsnooze(ids: string[]) {
		this.#putAside(ids, undefined, 'Back in the list');
	}

	toggleMute(ids: string[]) {
		if (willMute(this.#found(ids))) this.#putAside(ids, { muted: true }, 'Muted');
		else this.#putAside(ids, undefined, 'Unmuted');
	}

	copyLinks(ids: string[]) {
		return copyLinks(this.#found(ids).map((i) => i.url));
	}

	async comment(intent: ComposeIntent) {
		const { id } = this.current!;
		await this.send(intent, id, this.draft.trim());
		this.#drafts[id] = '';
		return true;
	}

	send(action: GhActionId, id = this.current!.id, text = '') {
		const { undo } = GH_ACTIONS[action];
		return this.#perform(action, id, text, undo && (() => this.#perform(undo, id)));
	}

	async #perform(action: GhActionId, id: string, text = '', takeBack?: () => unknown) {
		const { pending, done } = GH_ACTIONS[action];
		const answer = this.#wait(GITHUB_ANSWERS_MS);
		const step = takeBack && undoable(takeBack, answer);
		const progress = progressToast(pending, { description: id, id: step?.id });
		this.running = action;
		this.selectedId = id;
		await answer;
		this.running = null;
		this.#change([id], (s) => play(action)(s, text));
		progress.success(done, step);
		if (action === 'rerun') void this.#finishChecks(id);
	}

	async #finishChecks(id: string) {
		await this.#wait(CI_RUNS_MS);
		this.#change([id], passChecks);
		toast.success('CI passed', { description: id });
	}

	stop() {
		for (const timer of this.#timers) clearTimeout(timer);
		toast.dismiss();
	}

	#wait(ms: number) {
		return new Promise<void>((resolve) => this.#timers.add(setTimeout(resolve, ms)));
	}

	#found(ids: string[]) {
		return this.items.filter((i) => ids.includes(i.id));
	}

	#change(ids: string[], next: (s: DemoSubject) => DemoSubject) {
		this.#subjects = this.#subjects.map((s) => (ids.includes(idOf(s)) ? next(s) : s));
	}

	#putAside(ids: string[], aside: DemoSubject['aside'], done: string) {
		const rows = this.#found(ids);
		if (!rows.length) return;
		const { selectedId } = this;
		const asideBefore = new Map(this.#subjects.map((s) => [idOf(s), s.aside]));
		const stays = (i: { id: string }) => !ids.includes(i.id);
		const next = this.order.slice(this.place).find(stays) ?? this.order.findLast(stays);
		this.#change(ids, (s) => ({ ...s, aside }));
		this.selection.drop(ids);
		this.selectedId = next?.id ?? null;
		toast(done, {
			description: rows.length === 1 ? rows[0].title : counted(rows.length, 'item'),
			...undoable(() => {
				this.#change(ids, (s) => ({ ...s, aside: asideBefore.get(idOf(s)) }));
				this.selectedId = selectedId;
			})
		});
	}
}
