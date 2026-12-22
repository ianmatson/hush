import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GhActionId, GhActionState } from '$lib/shared/actions';

vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }));

const { toast } = await import('svelte-sonner');
const { compose } = await import('./compose.svelte');
const { ghActionRunner } = await import('./gh-action-menu');

const confirm = vi.fn();
const send = vi.fn();

const runnerFor = (states: GhActionState[], running: GhActionId | null = null) =>
	ghActionRunner({ states: () => states, running: () => running, confirm, send });

describe('ghActionRunner', () => {
	beforeEach(() => vi.clearAllMocks());

	it('sends an action that needs nothing more', () => {
		runnerFor([{ id: 'approve' }])('approve');
		expect(send).toHaveBeenCalledWith('approve');
	});

	it('goes to the comment box for an action that starts with text', () => {
		const before = compose.requests;
		runnerFor([{ id: 'request_changes' }])('request_changes');
		expect(compose).toEqual({ intent: 'request_changes', requests: before + 1 });
		expect(send).not.toHaveBeenCalled();
	});

	it('asks first before a merge', () => {
		runnerFor([{ id: 'merge' }])('merge');
		expect(confirm).toHaveBeenCalledOnce();
		expect(send).not.toHaveBeenCalled();
	});

	it('says why an action cannot run now', () => {
		runnerFor([{ id: 'merge', blocked: 'It is a draft.' }])('merge');
		expect(toast.error).toHaveBeenCalledWith('It is a draft.');
		expect(confirm).not.toHaveBeenCalled();
	});

	it('does nothing for an action that is not offered or while another one runs', () => {
		runnerFor([])('close');
		runnerFor([{ id: 'close' }], 'approve')('close');
		expect(send).not.toHaveBeenCalled();
	});
});
