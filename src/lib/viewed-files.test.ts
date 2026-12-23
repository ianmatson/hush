import { expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: false }));
const api = vi.hoisted(() => ({ setFileViewed: vi.fn() }));
vi.mock('$lib/api', () => ({ api, ApiError: class extends Error {} }));

const { setFileViewed, shownViewedFiles } = await import('./viewed-files');

const WEB = { repo: 'acme/web', number: 7 };

it('keeps the mark over an answer that is older than it, until GitHub refuses it', async () => {
	const github = Promise.withResolvers<void>();
	api.setFileViewed.mockReturnValue(github.promise);
	const written = setFileViewed(WEB, 'PR_7', 'a.ts', true);
	expect(shownViewedFiles(WEB, { 'b.ts': 'VIEWED' })).toEqual({
		'a.ts': 'VIEWED',
		'b.ts': 'VIEWED'
	});
	expect(shownViewedFiles({ ...WEB, number: 8 })).toEqual({});
	github.reject(new Error('Refused'));
	await expect(written).rejects.toThrow('Refused');
	expect(shownViewedFiles(WEB, { 'b.ts': 'VIEWED' })).toEqual({ 'b.ts': 'VIEWED' });
});
