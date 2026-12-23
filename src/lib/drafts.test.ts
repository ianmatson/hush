import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => void store.set(key, value),
	removeItem: (key: string) => void store.delete(key)
});

const { clearSentDraft, loadDraft, moveDraft, saveDraft } = await import('./drafts');

beforeEach(() => store.clear());

describe('clearSentDraft', () => {
	it('clears the stored draft when it is still the sent text', () => {
		saveDraft('a', 'hello');
		clearSentDraft('a', 'hello');
		expect(loadDraft('a')).toBe('');
	});

	it('keeps text typed after the send', () => {
		saveDraft('a', 'hello again');
		clearSentDraft('a', 'hello');
		expect(loadDraft('a')).toBe('hello again');
	});

	it('leaves other drafts alone', () => {
		saveDraft('a', 'hello');
		saveDraft('b', 'other');
		clearSentDraft('a', 'hello');
		expect(loadDraft('b')).toBe('other');
	});
});

describe('moveDraft', () => {
	it('takes the text to the new line', () => {
		saveDraft('line 5', 'hello');
		moveDraft('line 5', 'line 8');
		expect([loadDraft('line 5'), loadDraft('line 8')]).toEqual(['', 'hello']);
	});

	it('keeps the text when the line stays where it is', () => {
		saveDraft('line 5', 'hello');
		moveDraft('line 5', 'line 5');
		expect(loadDraft('line 5')).toBe('hello');
	});

	it('loses no text when the new line has a draft', () => {
		saveDraft('line 6', 'saved before');
		saveDraft('line 5', 'being written');
		moveDraft('line 5', 'line 6');
		expect(loadDraft('line 6')).toBe('saved before\n\nbeing written');
	});

	it('leaves that draft alone when there is no text to move', () => {
		saveDraft('line 6', 'saved before');
		moveDraft('line 5', 'line 6');
		expect(loadDraft('line 6')).toBe('saved before');
	});
});
