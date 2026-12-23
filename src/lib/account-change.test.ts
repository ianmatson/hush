import { describe, expect, it, vi } from 'vitest';
import { DRAFTS_KEY } from './drafts';
import { DEFAULT_SETTINGS } from './shared/settings';
import type { MeDTO } from './shared/types';

vi.mock('$app/environment', () => ({ browser: true }));
const api = vi.hoisted(() => ({ me: vi.fn() }));
vi.mock('$lib/api', () => ({ api, ApiError: class extends Error {} }));

const store = new Map([[DRAFTS_KEY, '{}']]);
const localStorage = {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => void store.set(key, value),
	removeItem: (key: string) => void store.delete(key)
};
const replace = vi.fn();
vi.stubGlobal('localStorage', localStorage);
vi.stubGlobal('window', { localStorage });
vi.stubGlobal('location', { pathname: '/search', replace });

const { keys, meQuery, queryClient } = await import('./queries');

const signedInAs = (login: string) => ({ login, settings: DEFAULT_SETTINGS }) as MeDTO;
const readMeAgain = () =>
	queryClient.fetchQuery({ ...meQuery(), staleTime: 0 }).catch(() => undefined);

describe('another account that signed in from another tab', () => {
	it('sees nothing that this tab read for the account before it', async () => {
		const found = keys.searchItems('is:open');
		queryClient.setQueryData(keys.me, signedInAs('alice'));
		queryClient.setQueryData(found, { rows: [] });

		api.me.mockResolvedValue(signedInAs('alice'));
		await readMeAgain();
		expect(queryClient.getQueryData(found)).toBeDefined();

		api.me.mockResolvedValue(signedInAs('bob'));
		await readMeAgain();
		expect(queryClient.getQueryData(found)).toBeUndefined();
		expect(store.has(DRAFTS_KEY)).toBe(false);
		expect(replace).toHaveBeenCalledExactlyOnceWith('/v');
	});
});
