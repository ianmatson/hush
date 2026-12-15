import { createContext, tick } from 'svelte';
import { createQuery } from '@tanstack/svelte-query';
import { onViewportChange, suggestMenuSpot, type MenuSpot } from '$lib/caret';
import { commandFor } from '$lib/keys.svelte';
import { meQuery, peekQuery, queryClient, suggestQuery } from '$lib/queries';
import {
	applyPick,
	rankEmoji,
	rankRefs,
	rankUsers,
	triggerAt,
	type RefSuggestion,
	type Suggestion,
	type Trigger,
	type UserSuggestion
} from '$lib/shared/suggest';
import { expandClosedShortcode, loadEmojiList } from '$lib/emoji';
import type { PeekDTO } from '$lib/shared/types';

type EmojiTrigger = Extract<Trigger, { kind: 'emoji' }>;
type RemoteTrigger = Exclude<Trigger, EmojiTrigger>;

export type CommentSubject = { repo: string; number: number };

export const [getCommentSubject, setCommentSubject] = createContext<() => CommentSubject>();

const CARET_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

function participantsOf(p: PeekDTO): UserSuggestion[] {
	const u = (login: string, avatar: string | null = null): UserSuggestion => ({
		kind: 'user',
		login,
		name: null,
		avatar,
		team: false
	});
	return [
		u(p.author.login, p.author.avatar),
		...[...p.timeline.items].reverse().map((e) => u(e.author.login, e.author.avatar)),
		...(p.pr?.reviews ?? []).map((r) => u(r.who.login, r.who.avatar)),
		...(p.pr?.requested ?? []).filter((r) => !r.team).map((r) => u(r.name)),
		...p.assignees.map((a) => u(a.login, a.avatar))
	].filter((x) => x.login !== 'ghost');
}

export class CommentSuggest {
	trigger = $state<Trigger | null>(null);
	items = $state<Suggestion[]>([]);
	loading = $state(false);
	active = $state(0);
	pos = $state<MenuSpot>({ x: 0, y: 0, above: false, scale: 1 });

	#box = $state<HTMLTextAreaElement | null>(null);
	#closedAt = -1;
	#asked = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#me = createQuery(meQuery);
	#subject = getCommentSubject();
	#peek = createQuery(() => {
		const { repo, number } = this.#subject();
		return { ...peekQuery(repo, number), enabled: false };
	});
	#participants = $derived(this.#peek.data ? participantsOf(this.#peek.data) : []);
	private text: { get: () => string; set: (next: string) => void };

	constructor(text: { get: () => string; set: (next: string) => void }) {
		this.text = text;
		$effect(() =>
			onViewportChange(() => {
				if (this.trigger && this.#box) this.#place(this.#box, this.trigger);
			})
		);
	}

	get menuOpen() {
		const t = this.trigger;
		return !!t && (this.items.length > 0 || this.loading || (!!t.query && t.kind !== 'emoji'));
	}

	get menu() {
		return {
			items: this.items,
			active: this.active,
			loading: this.loading,
			pos: this.pos,
			onpick: this.pick,
			onhover: this.hover
		};
	}

	textarea = (box: HTMLTextAreaElement) => {
		this.#box = box;
		const update = () => this.#update();
		const close = () => queueMicrotask(() => this.close());
		const onInput = () => {
			this.#update();
			void expandClosedShortcode(box, this.text.get, this.text.set);
		};
		const onKeyup = (e: KeyboardEvent) => {
			if (CARET_KEYS.has(e.key)) this.#update();
		};
		const onKeydown = (e: KeyboardEvent) => {
			if (!this.#listKey(e)) return;
			e.preventDefault();
			e.stopPropagation();
		};
		box.addEventListener('input', onInput);
		box.addEventListener('click', update);
		box.addEventListener('keyup', onKeyup);
		box.addEventListener('keydown', onKeydown);
		box.addEventListener('blur', close);
		return () => {
			box.removeEventListener('input', onInput);
			box.removeEventListener('click', update);
			box.removeEventListener('keyup', onKeyup);
			box.removeEventListener('keydown', onKeydown);
			box.removeEventListener('blur', close);
			close();
			if (this.#box === box) this.#box = null;
		};
	};

	close() {
		this.trigger = null;
		this.items = [];
		this.#asked++;
		clearTimeout(this.#timer);
	}

	pick = async (s: Suggestion) => {
		const el = this.#box;
		if (!el || !this.trigger) return;
		const r = applyPick(this.text.get(), el.selectionStart, this.trigger, s);
		this.text.set(r.text);
		this.close();
		await tick();
		el.focus();
		el.setSelectionRange(r.caret, r.caret);
	};

	hover = (i: number) => {
		this.active = i;
	};

	#place(el: HTMLTextAreaElement, t: Trigger) {
		this.pos = suggestMenuSpot(el, t.start);
	}

	#suggestionsFor(t: RemoteTrigger) {
		const { repo } = this.#subject();
		return suggestQuery(t.kind === 'ref' && t.repo ? t.repo : repo, t.kind, t.query, repo);
	}

	#update() {
		const el = this.#box;
		if (!el || el.selectionStart !== el.selectionEnd) return this.close();
		const t = triggerAt(this.text.get(), el.selectionStart);
		if (!t) this.#closedAt = -1;
		if (!t || t.start === this.#closedAt) return this.close();
		const prev = this.trigger;
		const same = !!prev && prev.kind === t.kind && prev.start === t.start;
		if (!same) this.active = 0;
		this.trigger = t;
		this.#place(el, t);
		if (t.kind === 'emoji') return this.#suggestEmoji(t);
		const mine = (u: Suggestion[]) =>
			t.kind === 'user'
				? rankUsers(this.#participants, u as UserSuggestion[], t.query, this.#me.data?.login ?? '')
				: rankRefs(u as RefSuggestion[], t.query);
		const saved = queryClient.getQueryData(this.#suggestionsFor(t).queryKey);
		if (saved) this.#show(mine(saved));
		else if (t.kind === 'user') this.#show(mine(same ? this.items : []));
		else if (!same) this.#show([]);
		const n = ++this.#asked;
		this.loading = true;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(
			() =>
				queryClient
					.fetchQuery(this.#suggestionsFor(t))
					.then((found) => {
						if (n !== this.#asked) return;
						this.#show(mine(found as Suggestion[]));
					})
					.catch(() => {})
					.finally(() => {
						if (n === this.#asked) this.loading = false;
					}),
			t.query ? 150 : 0
		);
	}

	#suggestEmoji(t: EmojiTrigger) {
		const n = ++this.#asked;
		clearTimeout(this.#timer);
		this.loading = true;
		loadEmojiList()
			.then((list) => {
				if (n !== this.#asked) return;
				this.#show(rankEmoji(list, t.query));
			})
			.catch(() => {})
			.finally(() => {
				if (n === this.#asked) this.loading = false;
			});
	}

	#show(items: Suggestion[]) {
		this.items = items;
		this.active = Math.min(this.active, Math.max(0, items.length - 1));
	}

	#listKey(e: KeyboardEvent): boolean {
		if (!this.trigger || e.isComposing) return false;
		const cmd = commandFor(e, ['editor']);
		if (cmd === 'editor.send') {
			this.close();
			return false;
		}
		if (cmd === 'editor.suggestClose') {
			this.#closedAt = this.trigger.start;
			this.close();
			return true;
		}
		const n = this.items.length;
		if (!n) return false;
		if (cmd === 'editor.suggestNext') this.active = (this.active + 1) % n;
		else if (cmd === 'editor.suggestPrev') this.active = (this.active - 1 + n) % n;
		else if (cmd === 'editor.suggestPick') void this.pick(this.items[this.active]);
		else return false;
		return true;
	}
}
