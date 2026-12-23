import { describe, expect, it } from 'vitest';
import { countHidden, hiddenAs, hiddenIn, hideChoices, hides, withHidden } from './hideable';
import type { HiddenKind, Hideable, ItemView } from './types';

const person = {
	author: 'alice',
	authorIsBot: false,
	assignees: [] as string[],
	requestedMe: false,
	draft: false
};
const bot = { ...person, author: 'dependabot[bot]', authorIsBot: true };
const both: HiddenKind[] = ['bots', 'drafts'];
const as = (item: typeof person, hidden = both) => hiddenAs(item, 'ian', hidden);

describe('what a view hides', () => {
	it('is what bots open, unless it asks for you', () => {
		expect(as(bot)).toEqual(['bots']);
		expect(as({ ...bot, requestedMe: true })).toEqual([]);
		expect(as({ ...bot, assignees: ['Ian'] })).toEqual([]);
		expect(as(bot, ['drafts'])).toEqual([]);
	});

	it('is the drafts of others, never your own', () => {
		expect(as({ ...person, draft: true })).toEqual(['drafts']);
		expect(as({ ...person, draft: true, author: 'Ian' })).toEqual([]);
		expect(as({ ...person, draft: true }, ['bots'])).toEqual([]);
	});

	it('is nothing until the view says so', () => {
		expect(hides({}, 'bots')).toBe(false);
		expect(hides({ hide: ['bots'] }, 'bots')).toBe(true);
		expect(as(bot, [])).toEqual([]);
	});

	it('changes one kind at a time, always in the same order', () => {
		const view: { hide: Hideable[] } = { hide: ['drafts', 'closed'] };
		expect(withHidden(view, ['bots'], true)).toEqual(['closed', 'bots', 'drafts']);
		expect(withHidden(view, ['drafts'], false)).toEqual(['closed']);
		expect(withHidden({}, ['bots', 'drafts'], false)).toEqual([]);
	});

	it('offers drafts only in a view that has pull requests', () => {
		const choices = (search: string) => {
			const view: ItemView = { id: 'v', name: 'v', searches: [search], groupBy: 'none' };
			return hideChoices({ ...view, hide: ['bots'] });
		};
		expect(choices('involves:@me')).toMatchObject([
			{ kind: 'closed', label: 'Merged and closed', hidden: false, toggled: ['closed', 'bots'] },
			{ kind: 'bots', hidden: true, toggled: [] },
			{ kind: 'drafts', hidden: false, toggled: ['bots', 'drafts'] }
		]);
		expect(choices('is:issue involves:@me')).toMatchObject([
			{ kind: 'closed', label: 'Closed' },
			{ kind: 'bots' }
		]);
	});

	it('is counted for the kinds that the list shows, and named in words', () => {
		const groups = countHidden([
			{ kind: 'pr', as: ['bots'] },
			{ kind: 'pr', as: ['bots'] },
			{ kind: 'issue', as: ['bots'] },
			{ kind: 'pr', as: ['drafts'] }
		]);
		expect(hiddenIn(groups, ['pr', 'issue'])).toEqual({
			kinds: ['bots', 'drafts'],
			inWords: '3 from bots and 1 draft of others'
		});
		expect(hiddenIn(groups, ['issue'])).toEqual({ kinds: ['bots'], inWords: '1 from a bot' });
		expect(hiddenIn([], ['pr'])).toEqual({ kinds: [], inWords: '' });
	});

	it('counts the draft of a bot once, and names both kinds that hide it', () => {
		const groups = countHidden([{ kind: 'pr', as: as({ ...bot, draft: true }) }]);
		expect(hiddenIn(groups, ['pr'])).toEqual({
			kinds: ['bots', 'drafts'],
			inWords: '1 from a bot'
		});
	});
});
