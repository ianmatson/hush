import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from './shared/settings';
import { mergeSettings, type SettingsPatch } from './shared/settings-schema';
import type { MeDTO, Settings } from './shared/types';

vi.mock('$app/environment', () => ({ browser: false }));
const api = vi.hoisted(() => ({ me: vi.fn(), saveSettings: vi.fn(), replaceSettings: vi.fn() }));
vi.mock('$lib/api', () => ({ api, ApiError: class extends Error {} }));
vi.mock('svelte-sonner', () => ({
	toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() })
}));

const { toast } = await import('svelte-sonner');
const { applySettings, saveSettings, togglePushFact } = await import('./save-settings');
const { undo } = await import('./undo.svelte');
const { cachedSettings, keys, meQuery, queryClient } = await import('./queries');

interface PendingAnswer {
	patch: SettingsPatch;
	answer: () => void;
	refuse: (message: string) => void;
}

let server: Settings;
let pending: PendingAnswer[];

const flush = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	vi.clearAllMocks();
	server = DEFAULT_SETTINGS;
	pending = [];
	queryClient.clear();
	queryClient.setQueryData(keys.me, { login: 'me', settings: server } as MeDTO);
	api.me.mockImplementation(async () => ({ login: 'me', settings: server }));
	api.saveSettings.mockImplementation(
		(patch: SettingsPatch) =>
			new Promise((resolve, reject) =>
				pending.push({
					patch,
					answer: () => {
						server = mergeSettings(server, patch);
						resolve({ settings: server });
					},
					refuse: (message) => reject(new Error(message))
				})
			)
	);
});

describe('applySettings', () => {
	it('keeps the first change when a second one comes before the first save returns', async () => {
		const first = togglePushFact('mentioned', false);
		const second = togglePushFact('replied', false);
		expect(cachedSettings()?.pushFacts).not.toContain('mentioned');
		expect(cachedSettings()?.pushFacts).not.toContain('replied');

		await flush();
		expect(pending).toHaveLength(1);
		pending[0].answer();
		await flush();
		expect(pending).toHaveLength(2);
		expect(pending[1].patch.pushFacts).not.toContain('mentioned');
		pending[1].answer();

		expect(await first).toBe(true);
		expect(await second).toBe(true);
		expect(server.pushFacts).not.toContain('mentioned');
		expect(server.pushFacts).not.toContain('replied');
		expect(cachedSettings()?.pushFacts).toEqual(server.pushFacts);
	});

	it('keeps a change that is still saving when an older answer to a refetch comes in', async () => {
		const saving = applySettings({ pushWhileOpen: true });
		await queryClient.fetchQuery({ ...meQuery(), staleTime: 0 });
		expect(cachedSettings()?.pushWhileOpen).toBe(true);

		await flush();
		pending[0].answer();
		await saving;
		expect(cachedSettings()?.pushWhileOpen).toBe(true);
	});

	it('changes only the given keys of a group', async () => {
		const saving = applySettings({ dash: { hideBots: !DEFAULT_SETTINGS.dash.hideBots } });
		expect(cachedSettings()?.dash).toEqual({
			...DEFAULT_SETTINGS.dash,
			hideBots: !DEFAULT_SETTINGS.dash.hideBots
		});
		await flush();
		pending[0].answer();
		await saving;
	});

	it('throws the refusal and gets the settings from the server again', async () => {
		const saving = applySettings({ pushWhileOpen: true });
		await flush();
		pending[0].refuse('Nope');
		await expect(saving).rejects.toThrow('Nope');
		expect(queryClient.getQueryState(keys.me)?.isInvalidated).toBe(true);

		await queryClient.fetchQuery({ ...meQuery(), staleTime: 0 });
		expect(cachedSettings()?.pushWhileOpen).toBe(false);
	});

	it('refuses what the server would refuse, before it sends anything', async () => {
		await expect(applySettings({ pushDigestMinutes: 1 })).rejects.toThrow(/pushDigestMinutes/);
		expect(api.saveSettings).not.toHaveBeenCalled();
		expect(cachedSettings()?.pushDigestMinutes).toBe(DEFAULT_SETTINGS.pushDigestMinutes);
	});
});

describe('undo of a saved setting', () => {
	const answering = (save: (patch: SettingsPatch) => Settings) => async (patch: SettingsPatch) => {
		server = save(patch);
		return { settings: server };
	};

	beforeEach(() => {
		api.saveSettings.mockImplementation(answering((patch) => mergeSettings(server, patch)));
		api.replaceSettings.mockImplementation(
			answering((patch) => mergeSettings(DEFAULT_SETTINGS, patch))
		);
	});

	const takeBack = async (untilTrue: () => boolean) => {
		undo.last?.();
		await vi.waitFor(() => expect(untilTrue()).toBe(true));
	};

	it('puts back the last save, then the import before it', async () => {
		await saveSettings({ pushWhileOpen: true });
		await saveSettings({ openItems: 'page' }, 'Imported', true);
		expect(server).toEqual({ ...DEFAULT_SETTINGS, openItems: 'page' });
		await saveSettings({ pushRepeat: 'every' });

		await takeBack(() => server.pushRepeat === DEFAULT_SETTINGS.pushRepeat);
		expect(server.openItems).toBe('page');

		await takeBack(() => server.openItems === DEFAULT_SETTINGS.openItems);
		expect(server).toEqual({ ...DEFAULT_SETTINGS, pushWhileOpen: true });
	});

	it('offers to do it again', async () => {
		await saveSettings({ pushWhileOpen: true }, 'Saved');
		await takeBack(() => !server.pushWhileOpen);
		await vi.waitFor(() => expect(toast).toHaveBeenCalled());
		const [title, { action }] = vi.mocked(toast).mock.lastCall as [
			string,
			{ action: { label: string; onClick: () => void } }
		];
		expect([title, action.label]).toEqual(['Undone', 'Redo']);

		action.onClick();
		await vi.waitFor(() => expect(server.pushWhileOpen).toBe(true));
	});

	it('has nothing to take back when the server refused the save', async () => {
		while (undo.last) undo.last();
		await new Promise((resolve) => setTimeout(resolve));
		api.saveSettings.mockRejectedValue(new Error('Nope'));
		expect(await saveSettings({ pushWhileOpen: true })).toBe(false);
		expect(undo.last).toBeUndefined();
	});
});
