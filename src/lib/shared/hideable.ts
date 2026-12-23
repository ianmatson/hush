import { closedSectionLabel } from './closed-items';
import { HIDDEN_KINDS, HIDEABLE, viewKinds } from './item-views';
import { sameLogin } from './logins';
import { counted, listed } from './text';
import type { DashItem, DashKind, HiddenKind, Hideable, ItemView } from './types';

export const HIDDEN_LABELS: Record<HiddenKind, string> = {
	bots: 'What bots open',
	drafts: 'Drafts of others'
};

export const hides = ({ hide }: Pick<ItemView, 'hide'>, kind: Hideable) => !!hide?.includes(kind);

export const withHidden = (view: Pick<ItemView, 'hide'>, kinds: readonly Hideable[], on: boolean) =>
	HIDEABLE.filter((kind) => (kinds.includes(kind) ? on : hides(view, kind)));

export function hideChoices(view: ItemView) {
	const kinds = viewKinds(view);
	return HIDEABLE.filter((kind) => kind !== 'drafts' || kinds.includes('pr')).map((kind) => {
		const hidden = hides(view, kind);
		return {
			kind,
			label: kind === 'closed' ? closedSectionLabel(kinds) : HIDDEN_LABELS[kind],
			hidden,
			toggled: withHidden(view, [kind], !hidden)
		};
	});
}

type Hidden = Pick<DashItem, 'author' | 'authorIsBot' | 'assignees' | 'requestedMe' | 'draft'>;

const HIDDEN_WHEN: Record<HiddenKind, (item: Hidden, me: string) => boolean> = {
	bots: ({ authorIsBot, requestedMe, assignees }, me) =>
		authorIsBot && !requestedMe && !assignees.some((login) => sameLogin(login, me)),
	drafts: ({ draft, author }, me) => draft && !sameLogin(author, me)
};

export const hiddenAs = (item: Hidden, me: string, hidden: HiddenKind[]) =>
	hidden.filter((kind) => HIDDEN_WHEN[kind](item, me));

export interface HiddenGroup {
	kind: DashKind;
	as: HiddenKind[];
	count: number;
}

export function countHidden(hidden: Iterable<Omit<HiddenGroup, 'count'>>): HiddenGroup[] {
	const groups = new Map<string, HiddenGroup>();
	for (const { kind, as } of hidden) {
		const key = [kind, ...as].join();
		const count = groups.get(key)?.count ?? 0;
		groups.set(key, { kind, as, count: count + 1 });
	}
	return [...groups.values()];
}

const IN_WORDS: Record<HiddenKind, (count: number) => string> = {
	bots: (count) => counted(count, 'from a bot', 'from bots'),
	drafts: (count) => `${counted(count, 'draft')} of others`
};

export function hiddenIn(groups: HiddenGroup[], shown: DashKind[]) {
	const here = groups.filter(({ kind }) => shown.includes(kind));
	const mainlyAs = (kind: HiddenKind) =>
		here.reduce((sum, { as, count }) => (as[0] === kind ? sum + count : sum), 0);
	const phrases = HIDDEN_KINDS.flatMap((kind) => {
		const count = mainlyAs(kind);
		return count ? [IN_WORDS[kind](count)] : [];
	});
	return {
		kinds: HIDDEN_KINDS.filter((kind) => here.some(({ as }) => as.includes(kind))),
		inWords: listed(phrases, 'and')
	};
}
