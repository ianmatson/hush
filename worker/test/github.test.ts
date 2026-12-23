import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	CallBudget,
	failedWriteStatus,
	fetchItems,
	fetchTeams,
	fetchPeek,
	fetchPeekOlder,
	gh,
	graphql,
	graphqlFailure,
	graphqlWriteFailure,
	peekEntryFromRest,
	rateLimitRetryAt,
	refusal,
	restWriteFailure,
	readSearches,
	SUBJECT_FIELDS,
	toSubject
} from '../github';
import type { SubjectFacts } from '../../src/lib/shared/subject';
import { tokenHelp } from '../../src/lib/token-help';
import { vapidFromEnv } from '../webpush';

afterEach(() => vi.unstubAllGlobals());

const body = (init?: RequestInit) =>
	JSON.parse(String(init?.body)) as { query: string; variables: Record<string, unknown> };

describe('gh', () => {
	afterEach(() => vi.useRealTimers());

	it('leaves no timer behind once GitHub answers, so the Durable Object can sleep', async () => {
		vi.useFakeTimers();
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('{}'))
		);
		await gh('t', '/user');
		expect(vi.getTimerCount()).toBe(0);
	});

	it('gives up when GitHub does not answer', async () => {
		vi.useFakeTimers();
		vi.stubGlobal(
			'fetch',
			vi.fn(
				(_url: string, init?: RequestInit) =>
					new Promise<Response>((_, reject) =>
						init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
					)
			)
		);
		const answer = gh('t', '/user');
		vi.runAllTimers();
		await expect(answer).rejects.toMatchObject({ name: 'TimeoutError' });
	});

	it('gives up when the body stops arriving', async () => {
		vi.useFakeTimers();
		vi.stubGlobal(
			'fetch',
			vi.fn(
				async (_url: string, init?: RequestInit) =>
					new Response(
						new ReadableStream({
							start(controller) {
								controller.enqueue(new TextEncoder().encode('{"data":'));
								init?.signal?.addEventListener('abort', () =>
									controller.error(init.signal!.reason)
								);
							}
						})
					)
			)
		);
		const answer = graphql('t', 'query { viewer { login } }', {});
		const settled = expect(answer).rejects.toMatchObject({ name: 'TimeoutError' });
		await vi.runAllTimersAsync();
		await settled;
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('readSearches', () => {
	const search = (id: string) => ({
		id,
		adapter: 'search' as const,
		kind: 'pr' as const,
		query: `is:pr ${id}`
	});
	const node = {
		__typename: 'PullRequest',
		id: 'PR_1',
		updatedAt: '2026-09-02T00:00:00Z',
		mergeable: 'MERGEABLE',
		statusCheckRollup: { state: 'SUCCESS' },
		reviewThreads: { nodes: [{ isResolved: true }, { isResolved: false }] }
	};
	const fingerprint = {
		id: 'PR_1',
		updatedAt: '2026-09-02T00:00:00Z',
		ci: 'SUCCESS',
		mergeable: 'MERGEABLE',
		openThreads: 1
	};
	type Asked = { query: string; variables: Record<string, string> };
	const answers = (answer: (request: Asked) => Response | Promise<Response>) => {
		const fetch = vi.fn(async (_url: string, init?: RequestInit) => answer(body(init)));
		vi.stubGlobal('fetch', fetch);
		return fetch;
	};
	const searchesIn = (query: string) => (query.match(/search\(/g) ?? []).length;

	it('asks for what changes without the update time, and not for what GitHub computes slowly', async () => {
		const sent: string[] = [];
		answers(({ query, variables }) => {
			sent.push(query);
			return Response.json({
				data: { s0: { nodes: variables.q0.includes('mine') ? [node] : [] } }
			});
		});
		const reads = await readSearches('t', [search('mine'), search('reviewed')]);
		expect(sent.map(searchesIn)).toEqual([1, 1]);
		expect(sent[0]).not.toMatch(/reviewDecision|comments/);
		expect(reads.get('mine')).toEqual({
			outcome: 'ok',
			window: { candidates: [fingerprint], truncated: false }
		});
		expect(reads.get('reviewed')).toMatchObject({ outcome: 'ok', window: { candidates: [] } });
	});

	it('asks for no fingerprint when the caller needs only the items', async () => {
		const sent: string[] = [];
		answers(({ query }) => {
			sent.push(query);
			return Response.json({ data: { s0: { nodes: [node] } } });
		});
		await readSearches('t', [search('mine')], undefined, 'id');
		expect(sent[0]).toContain('updatedAt');
		expect(sent[0]).not.toMatch(/statusCheckRollup|mergeable|reviewThreads/);
	});

	it('sends 3 plain searches in a request, and marks a full page as truncated', async () => {
		const page = Array.from({ length: 100 }, (_, k) => ({ ...node, id: `PR_${k}` }));
		const fetch = answers(({ query }) =>
			Response.json({
				data: Object.fromEntries(
					Array.from({ length: searchesIn(query) }, (_, k) => [`s${k}`, { nodes: page }])
				)
			})
		);
		const reads = await readSearches('t', ['a', 'b', 'c', 'd'].map(search), undefined, 'id');
		expect(fetch).toHaveBeenCalledTimes(2);
		expect([...reads.keys()].sort()).toEqual(['a', 'b', 'c', 'd']);
		expect(reads.get('d')).toMatchObject({ window: { truncated: true } });
	});

	it('gives a search that failed its own error, and keeps the others', async () => {
		answers(() =>
			Response.json({
				data: { s0: { nodes: [node] }, s1: null },
				errors: [{ message: 'Search timed out', path: ['s1'] }]
			})
		);
		const reads = await readSearches('t', [search('a'), search('b')], undefined, 'id');
		expect(reads.get('a')).toMatchObject({ outcome: 'ok' });
		expect(reads.get('b')).toEqual({ outcome: 'failed', error: 'Search timed out' });
	});

	it('leaves out an item of an organization that blocks Hush, says so, and keeps the rest', async () => {
		const message = 'Resource protected by organization SAML enforcement.';
		answers(() =>
			Response.json({
				data: { s0: { nodes: [null, node] } },
				errors: [
					{
						type: 'FORBIDDEN',
						message,
						path: ['s0', 'nodes', 0]
					}
				]
			})
		);
		const reads = await readSearches('t', [search('a')]);
		expect(reads.get('a')).toMatchObject({
			outcome: 'ok',
			window: { candidates: [fingerprint] },
			error: message
		});
	});

	it('asks again in halves when GitHub takes too long', async () => {
		const sizes: number[] = [];
		answers(({ query }) => {
			sizes.push(searchesIn(query));
			return searchesIn(query) > 1
				? new Response('', { status: 502 })
				: Response.json({ data: { s0: { nodes: [] } } });
		});
		const six = ['a', 'b', 'c', 'd', 'e', 'f'].map(search);
		const reads = await readSearches('t', six, undefined, 'id');
		expect([...reads.values()].every((read) => read.outcome === 'ok')).toBe(true);
		expect(sizes.filter((n) => n === 1)).toHaveLength(6);
	});

	it('says so when even one search takes too long, or gets no answer', async () => {
		const errorOf = async () => {
			const read = (await readSearches('t', [search('a')])).get('a');
			return read?.outcome === 'failed' ? read.error : null;
		};
		answers(() => new Response('', { status: 504 }));
		expect(await errorOf()).toMatch(/too long/);
		answers(() => {
			throw new DOMException('The operation timed out.', 'TimeoutError');
		});
		expect(await errorOf()).toMatch(/did not answer/);
	});
});

describe('fetchItems', () => {
	it('reads the full facts by node ID, 8 in a request', async () => {
		const asked: string[][] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (_url: string, init?: RequestInit) => {
				const ids = body(init).variables.ids as string[];
				asked.push(ids);
				return new Response(
					JSON.stringify({
						data: {
							nodes: ids.map((id) => ({
								__typename: 'Issue',
								id,
								number: 1,
								title: 't',
								url: 'https://github.com/o/r/issues/1',
								state: 'OPEN',
								createdAt: '2026-09-01T00:00:00Z',
								updatedAt: '2026-09-02T00:00:00Z',
								repository: { nameWithOwner: 'o/r' },
								author: { login: 'alice' }
							}))
						}
					})
				);
			})
		);
		const ids = Array.from({ length: 45 }, (_, i) => `I_${i}`);
		const r = await fetchItems('t', 'ian', ids);
		expect(asked.map((a) => a.length)).toEqual([8, 8, 8, 8, 8, 5]);
		expect(r.read).toHaveLength(45);
	});

	it.each(['FORBIDDEN', 'NOT_FOUND'])(
		'does not call an item inaccessible after a pathless %s error',
		async (type) => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => Response.json({ errors: [{ message: 'Unavailable', type }] }))
			);
			const reads = await fetchItems('t', 'ian', ['I_1', 'I_2']);
			expect(reads).toMatchObject({ inaccessible: [], failed: ['I_1', 'I_2'] });
		}
	);

	it('reads a timed-out request again in halves and keeps the half that answered', async () => {
		const asked: string[][] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (_url: string, init?: RequestInit) => {
				const ids = body(init).variables.ids as string[];
				asked.push(ids);
				return ids.includes('I_2')
					? new Response('', { status: 502 })
					: Response.json({ data: { nodes: [{ __typename: 'Issue', id: 'I_1' }] } });
			})
		);
		const reads = await fetchItems('t', 'ian', ['I_1', 'I_2']);
		expect(asked).toEqual([['I_1', 'I_2'], ['I_1'], ['I_2']]);
		expect(reads.read.map((facts) => facts.id)).toEqual(['I_1']);
		expect(reads.failed).toEqual(['I_2']);
	});
});

describe('rate limits', () => {
	const now = Date.parse('2026-10-17T12:00:00Z');
	const resetAt = now + 45 * 60_000;
	const headers = (values: Record<string, string>) => new Headers(values);

	it('waits for Retry-After on a secondary rate limit', () => {
		expect(
			rateLimitRetryAt(
				headers({
					'Retry-After': '60',
					'X-RateLimit-Remaining': '4000',
					'X-RateLimit-Reset': String(resetAt / 1000)
				}),
				now
			)
		).toBe(now + 60_000);
	});

	it('waits for the reset only when the quota is used up', () => {
		expect(
			rateLimitRetryAt(
				headers({ 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(resetAt / 1000) }),
				now
			)
		).toBe(resetAt);
	});

	it('does not wait on a 403 that is not a rate limit', () => {
		expect(
			rateLimitRetryAt(
				headers({ 'X-RateLimit-Remaining': '4999', 'X-RateLimit-Reset': String(resetAt / 1000) }),
				now
			)
		).toBeUndefined();
	});

	it('notes the quota GitHub reports, and a token it rejects', async () => {
		const quota = {
			'X-RateLimit-Remaining': '4200',
			'X-RateLimit-Limit': '5000',
			'X-RateLimit-Reset': String(resetAt / 1000)
		};
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(Response.json({ data: {} }, { headers: quota }))
				.mockResolvedValueOnce(new Response('{}', { status: 401 }))
		);
		const budget = new CallBudget(5);
		await graphql('t', 'query { viewer { login } }', {}, budget);
		expect(budget.quota).toEqual({ remaining: 4200, limit: 5000, resetAt });
		expect(budget.open).toBe(true);
		await graphql('t', 'query { viewer { login } }', {}, budget);
		expect(budget).toMatchObject({ unauthorized: true, open: false });
	});
});

describe('peek with a partial GraphQL response', () => {
	it('shows what GitHub could read', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({
					data: {
						repository: {
							issueOrPullRequest: { id: 'PR_1', __typename: 'PullRequest', labels: null }
						}
					},
					errors: [
						{ message: 'Labels failed', path: ['repository', 'issueOrPullRequest', 'labels'] }
					]
				})
			)
		);
		expect((await fetchPeek('t', 'o', 'r', 1))?.can.id).toBe('PR_1');
	});
});

describe('the two parts of a peek', () => {
	const pr = {
		id: 'PR_1',
		__typename: 'PullRequest',
		number: 1,
		state: 'OPEN',
		headRefName: 'ian/feature',
		baseRefName: 'main',
		mergeable: 'MERGEABLE',
		reviewThreads: { nodes: [{ isResolved: false }] },
		repository: { nameWithOwner: 'o/r', viewerPermission: 'WRITE' }
	};
	const suite = (conclusion: string, workflowRun: { databaseId: number } | null) => ({
		conclusion,
		workflowRun
	});
	const run = (attempt: number, conclusion: string) => ({
		__typename: 'CheckRun',
		name: 'build',
		status: 'COMPLETED',
		conclusion,
		checkSuite: {
			app: { databaseId: 1 },
			workflowRun: { databaseId: attempt, workflow: { databaseId: 1 } }
		}
	});
	const activity = {
		...pr,
		statusCheckRollup: { state: 'SUCCESS' },
		commits: {
			nodes: [
				{
					commit: {
						statusCheckRollup: {
							state: 'FAILURE',
							contexts: {
								totalCount: 2,
								nodes: [run(11, 'CANCELLED'), run(12, 'SUCCESS')]
							}
						},
						checkSuites: {
							nodes: [
								suite('ACTION_REQUIRED', { databaseId: 1 }),
								suite('ACTION_REQUIRED', null),
								suite('SUCCESS', { databaseId: 2 })
							]
						}
					}
				}
			]
		}
	};
	const gitHub = (headAt: string, activityAt: string) =>
		vi.fn(async (url: string, init?: RequestInit) => {
			if (!url.endsWith('/graphql')) return Response.json([]);
			const node = body(init).query.includes('checkSuites')
				? { ...activity, updatedAt: activityAt }
				: { ...pr, updatedAt: headAt };
			return Response.json({ data: { repository: { issueOrPullRequest: node } } });
		});
	const EARLIER = '2026-12-01T10:00:00Z';
	const LATER = '2026-12-01T10:00:01Z';

	it.each([
		['the description', EARLIER, LATER],
		['the activity', LATER, EARLIER]
	])('is only as new as its older part: %s', async (_, headAt, activityAt) => {
		vi.stubGlobal('fetch', gitHub(headAt, activityAt));
		expect((await fetchPeek('t', 'o', 'r', 1))?.fingerprint).toEqual({
			id: 'PR_1',
			updatedAt: EARLIER,
			ci: 'SUCCESS',
			mergeable: 'MERGEABLE',
			openThreads: 1
		});
	});

	it('says what GitHub says about the checks, and lists the last run of each', async () => {
		vi.stubGlobal('fetch', gitHub(EARLIER, EARLIER));
		expect((await fetchPeek('t', 'o', 'r', 1))?.pr).toMatchObject({
			ci: 'SUCCESS',
			checks: [{ name: 'build', state: 'success' }],
			checksTotal: 1
		});
	});

	it('counts the workflow runs that wait for your approval', async () => {
		vi.stubGlobal('fetch', gitHub(EARLIER, EARLIER));
		expect((await fetchPeek('t', 'o', 'r', 1))?.can.pr?.runsAwaitingApproval).toBe(1);
	});
});

describe('peek timeline pages', () => {
	const comment = (id: string) => ({ __typename: 'IssueComment', id, body: id, bodyHTML: id });
	const answer = (pageInfo: { hasPreviousPage: boolean; startCursor: string | null }) =>
		vi.fn(async (_url: string, _init: RequestInit) =>
			Response.json({
				data: {
					repository: {
						issueOrPullRequest: {
							id: 'subject_1',
							__typename: 'Issue',
							timelineItems: {
								totalCount: 84,
								filteredCount: 30,
								pageInfo,
								nodes: [comment('c_1')]
							}
						}
					}
				}
			})
		);

	it('counts only the comments and reviews, not every timeline event', async () => {
		vi.stubGlobal('fetch', answer({ hasPreviousPage: true, startCursor: 'Y3Vyc29y' }));
		expect((await fetchPeek('t', 'o', 'r', 1))?.timeline.total).toBe(30);
	});

	it('gives the cursor of the page before the newest items', async () => {
		vi.stubGlobal('fetch', answer({ hasPreviousPage: true, startCursor: 'Y3Vyc29y' }));
		const peek = await fetchPeek('t', 'o', 'r', 1);
		expect(peek?.timeline).toMatchObject({ total: 30, before: 'Y3Vyc29y' });
	});

	it('gives no cursor at the first item', async () => {
		vi.stubGlobal('fetch', answer({ hasPreviousPage: false, startCursor: 'Y3Vyc29y' }));
		expect((await fetchPeek('t', 'o', 'r', 1))?.timeline.before).toBeNull();
	});

	it('asks for the items before a cursor', async () => {
		const fetch = answer({ hasPreviousPage: true, startCursor: 'b2xkZXI=' });
		vi.stubGlobal('fetch', fetch);
		const page = await fetchPeekOlder('t', 'o', 'r', 1, 'Y3Vyc29y');
		expect(page).toEqual({ items: [expect.objectContaining({ id: 'c_1' })], before: 'b2xkZXI=' });
		const sent = JSON.parse(String(fetch.mock.calls[0][1].body));
		expect(sent.variables).toMatchObject({ o: 'o', r: 'r', n: 1, before: 'Y3Vyc29y' });
		expect(sent.query).toContain('before: $before');
	});
});

describe('peek head branch', () => {
	const openPr = {
		id: 'PR_1',
		__typename: 'PullRequest',
		number: 1,
		state: 'OPEN',
		headRefName: 'ian/feature',
		baseRefName: 'main',
		headRepository: { nameWithOwner: 'o/r' },
		repository: {
			nameWithOwner: 'o/r',
			defaultBranchRef: { name: 'main' },
			deleteBranchOnMerge: false
		}
	};
	const gitHub = (branchWalk: () => Response) =>
		vi.fn(async (url: string) => {
			if (url.includes('/stacks')) return Response.json([]);
			if (url.includes('/pulls?')) return branchWalk();
			return Response.json({ data: { repository: { issueOrPullRequest: openPr } } });
		});

	it('offers to delete a branch that no open PR is built on', async () => {
		vi.stubGlobal(
			'fetch',
			gitHub(() => Response.json([]))
		);
		expect((await fetchPeek('t', 'o', 'r', 1))?.can.pr?.headBranchDeletable).toBe(true);
	});

	it('does not offer it when Hush could not read the PRs built on the branch', async () => {
		vi.stubGlobal(
			'fetch',
			gitHub(() => Response.json({ message: 'Server Error' }, { status: 500 }))
		);
		expect((await fetchPeek('t', 'o', 'r', 1))?.can.pr?.headBranchDeletable).toBe(false);
	});
});

describe('peek labels and assignees', () => {
	it('shows every applied label, past the ten that the stored facts keep', async () => {
		const labels = Array.from({ length: 12 }, (_, i) => ({ name: `label-${i}`, color: 'ededed' }));
		const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
			Response.json({
				data: {
					repository: {
						issueOrPullRequest: {
							id: 'I_1',
							__typename: 'Issue',
							labels: { nodes: labels },
							assignees: { nodes: [{ login: 'ada', avatarUrl: 'https://a', __typename: 'User' }] }
						}
					}
				}
			})
		);
		vi.stubGlobal('fetch', fetchMock);
		const peek = await fetchPeek('t', 'o', 'r', 1);
		expect(peek?.labels).toHaveLength(12);
		expect(peek?.assignees).toEqual([{ login: 'ada', avatar: 'https://a', bot: false }]);
		const queries = fetchMock.mock.calls.map(([, init]) => String(init?.body));
		expect(queries.some((query) => query.includes('labels(first: 100)'))).toBe(true);
	});
});

describe('peek comment editing permissions', () => {
	it.each(['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED'])(
		'does not permit editing %s reviews without body text',
		async (state) => {
			const bodies = [undefined, null, '', ' \n\t ', 'Looks good.'];
			const entries = bodies.map((body, i) => ({
				__typename: 'PullRequestReview',
				id: `review_${i}`,
				state,
				body,
				viewerDidAuthor: true,
				viewerCanUpdate: true,
				comments: { totalCount: 2 }
			}));
			vi.stubGlobal(
				'fetch',
				vi.fn(async () =>
					Response.json({
						data: {
							repository: {
								issueOrPullRequest: {
									id: 'subject_1',
									__typename: 'PullRequest',
									timelineItems: { nodes: entries, filteredCount: entries.length }
								}
							}
						}
					})
				)
			);
			const peek = await fetchPeek('t', 'o', 'r', 1);
			expect(peek?.timeline.items.map((entry) => entry.canEdit)).toEqual([
				false,
				false,
				false,
				false,
				true
			]);
			expect(peek?.timeline.items.map((entry) => entry.inline)).toEqual([2, 2, 2, 2, 2]);
		}
	);

	it.each(['Issue', 'PullRequest'])(
		'keeps Markdown and only permits owned editable entries on a %s',
		async (type) => {
			const entries = [
				{ __typename: 'IssueComment', viewerDidAuthor: true, viewerCanUpdate: true },
				{ __typename: 'IssueComment', viewerDidAuthor: false, viewerCanUpdate: true },
				{ __typename: 'IssueComment', viewerDidAuthor: true, viewerCanUpdate: false },
				{ __typename: 'PullRequestReview', viewerDidAuthor: true, viewerCanUpdate: true }
			].map((entry, i) => ({
				...entry,
				id: `entry_${i}`,
				body: '**Markdown**',
				bodyHTML: '<strong>Markdown</strong>'
			}));
			vi.stubGlobal(
				'fetch',
				vi.fn(async () =>
					Response.json({
						data: {
							repository: {
								issueOrPullRequest: {
									id: 'subject_1',
									__typename: type,
									timelineItems: { nodes: entries, filteredCount: entries.length }
								}
							}
						}
					})
				)
			);
			const peek = await fetchPeek('t', 'o', 'r', 1);
			expect(peek?.timeline.items.map((entry) => entry.canEdit)).toEqual([
				true,
				false,
				false,
				true
			]);
			expect(peek?.timeline.items.every((entry) => entry.body === '**Markdown**')).toBe(true);
		}
	);
});

describe('toSubject stack links', () => {
	const pr = (number: number, baseRefName: string, under?: Record<string, unknown>) => ({
		number,
		title: `PR ${number}`,
		url: `https://github.com/o/r/pull/${number}`,
		isDraft: false,
		baseRefName,
		author: { login: 'alice' },
		baseRef: { associatedPullRequests: { nodes: under ? [under] : [] } }
	});
	const top = (under: Record<string, unknown> | undefined, baseRefName = 'b2') => ({
		__typename: 'PullRequest',
		...pr(3, baseRefName, under),
		repository: { nameWithOwner: 'o/r', defaultBranchRef: { name: 'main' } }
	});

	it('lists the open PRs under it, nearest first, down to the default branch', () => {
		const s = toSubject(top(pr(2, 'b1', pr(1, 'main', pr(9, 'x')))));
		expect(s.stackBelowNearestFirst?.map((l) => l.number)).toEqual([2, 1]);
	});

	it('has no links for a PR on the default branch', () => {
		expect(toSubject(top(pr(2, 'b1'), 'main'), 'ian').stackBelowNearestFirst).toEqual([]);
	});

	it('stops at a loop', () => {
		const s = toSubject(top(pr(2, 'b1', pr(3, 'b2'))), 'ian');
		expect(s.stackBelowNearestFirst?.map((l) => l.number)).toEqual([2]);
	});
});

describe('toSubject close facts', () => {
	const CLOSED_AT = '2026-10-13T10:00:00Z';
	const node = (over: Record<string, unknown>) => ({
		number: 5,
		url: 'https://github.com/o/r/issues/5',
		repository: { nameWithOwner: 'o/r' },
		author: { login: 'alice' },
		...over
	});
	const issue = (state: string, stateReason: string | null) =>
		toSubject(node({ __typename: 'Issue', state, stateReason, closedAt: CLOSED_AT }), 'ian');

	it('reads when a pull request or an issue closed', () => {
		const merged = node({
			__typename: 'PullRequest',
			state: 'MERGED',
			merged: true,
			closedAt: CLOSED_AT
		});
		expect(toSubject(merged, 'ian')).toMatchObject({
			state: 'merged',
			closedAt: CLOSED_AT,
			closeReason: null
		});
		expect(
			toSubject(node({ __typename: 'Issue', state: 'OPEN', closedAt: null }), 'ian').closedAt
		).toBe(null);
	});

	it('reads why an issue closed', () => {
		expect(issue('CLOSED', 'COMPLETED').closeReason).toBe('completed');
		expect(issue('CLOSED', 'NOT_PLANNED').closeReason).toBe('not_planned');
		expect(issue('CLOSED', 'DUPLICATE').closeReason).toBe('duplicate');
		expect(issue('CLOSED', null).closeReason).toBeNull();
		expect(issue('OPEN', 'REOPENED').closeReason).toBeNull();
	});
});

describe('toSubject mentions', () => {
	const EARLY = '2026-10-05T14:14:28Z';
	const LATE = '2026-10-05T14:14:29Z';
	const node = (over: Record<string, unknown>) =>
		toSubject(
			{
				__typename: 'PullRequest',
				number: 7,
				url: 'https://github.com/o/r/pull/7',
				state: 'OPEN',
				repository: { nameWithOwner: 'o/r' },
				author: { login: 'alice' },
				createdAt: EARLY,
				...over
			},
			'ian'
		);
	const mentioned = (login: string, createdAt: string) => ({ createdAt, actor: { login } });
	const comment = (login: string, bodyText: string, createdAt: string) => ({
		author: { login },
		bodyText,
		createdAt,
		url: 'https://github.com/o/r/pull/7#c'
	});

	it('keeps when you were last mentioned, even when one comment mentions others after you', () => {
		const s = node({
			mentionEvents: {
				nodes: [mentioned('Ian', EARLY), mentioned('smallbrownbike', LATE), mentioned('joe', LATE)]
			}
		});
		expect(s.mentionedAt).toBe(EARLY);
		expect(node({ mentionEvents: { nodes: [mentioned('joe', LATE)] } }).mentionedAt).toBeNull();
	});

	it('keeps the newest time each team was written by someone else', () => {
		const s = node({
			bodyText: 'cc @Acme/Web',
			comments: {
				nodes: [
					comment('bob', '@acme/web and @acme/infra please look', LATE),
					comment('ian', '@acme/docs fyi', LATE),
					{
						...comment('github-actions', '@acme/bots', LATE),
						author: { login: 'github-actions', __typename: 'Bot' }
					}
				]
			}
		});
		expect(s.teamMentions).toEqual([
			{ team: 'acme/web', at: LATE },
			{ team: 'acme/infra', at: LATE }
		]);
	});
});

describe('toSubject reviews', () => {
	const AT = '2026-10-13T10:00:00Z';
	const reviewBy = (author: Record<string, unknown>) =>
		toSubject(
			{
				__typename: 'PullRequest',
				number: 7,
				url: 'https://github.com/o/r/pull/7',
				state: 'OPEN',
				repository: { nameWithOwner: 'o/r' },
				author: { login: 'alice' },
				latestReview: { nodes: [{ author, submittedAt: AT, state: 'COMMENTED' }] }
			},
			'ian'
		).latestReview;

	it('marks a review by a GitHub App as a bot review', () => {
		expect(reviewBy({ login: 'copilot-pull-request-reviewer', __typename: 'Bot' })).toEqual({
			author: 'copilot-pull-request-reviewer',
			authorIsBot: true,
			at: AT,
			state: 'COMMENTED'
		});
		expect(reviewBy({ login: 'bob', __typename: 'User' })?.authorIsBot).toBe(false);
	});

	it('asks only for submitted reviews, so a pending review hides no submitted one', () => {
		const reviewArguments = SUBJECT_FIELDS.match(/reviews\([^)]*\)/g) ?? [];
		expect(reviewArguments).toHaveLength(2);
		for (const args of reviewArguments)
			expect(args).toContain('states: [APPROVED, CHANGES_REQUESTED, COMMENTED, DISMISSED]');
		expect(SUBJECT_FIELDS).toMatch(
			/latestReview: reviews\([^)]*\) \{ nodes \{ author \{ login __typename \}/
		);
	});
});

describe('peekEntryFromRest', () => {
	const user = {
		login: 'ann',
		avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
		type: 'User'
	};

	it('matches the peek timeline shape for a new comment', () => {
		expect(
			peekEntryFromRest('comment', {
				node_id: 'IC_1',
				html_url: 'https://github.com/o/r/pull/2#issuecomment-3',
				body_html: '<p>hi</p>',
				body: 'hi',
				created_at: '2026-10-07T10:00:00Z',
				user
			})
		).toEqual({
			type: 'comment',
			id: 'IC_1',
			author: {
				login: 'ann',
				avatar: 'https://avatars.githubusercontent.com/u/1?v=4&s=48',
				bot: false
			},
			at: '2026-10-07T10:00:00Z',
			url: 'https://github.com/o/r/pull/2#issuecomment-3',
			html: '<p>hi</p>',
			body: 'hi',
			canEdit: true,
			canUpdate: true,
			reactions: { id: 'IC_1', canReact: true, groups: [] }
		});
	});

	it('keeps the review state and its submit time', () => {
		const entry = peekEntryFromRest('review', {
			node_id: 'PRR_1',
			html_url: 'https://github.com/o/r/pull/2#pullrequestreview-4',
			submitted_at: '2026-10-07T11:00:00Z',
			state: 'APPROVED',
			user
		});
		expect(entry).toMatchObject({
			type: 'review',
			id: 'PRR_1',
			state: 'APPROVED',
			inline: 0,
			html: ''
		});
		expect(entry.at).toBe('2026-10-07T11:00:00Z');
	});
});

describe('tokenHelp', () => {
	it('explains an org that blocks classic tokens', () => {
		const h = tokenHelp(
			'`acme` forbids access via a personal access token (classic). Please use a GitHub App, OAuth App, or a personal access token with fine-grained permissions.'
		);
		expect(h?.title).toBe('acme blocks classic tokens');
	});
	it('explains an org that has not approved the OAuth app', () => {
		const h = tokenHelp(
			'Although you appear to have the correct authorization credentials, the `acme` organization has enabled OAuth App access restrictions, meaning that data access to third-parties is limited.'
		);
		expect(h?.title).toBe('acme has not approved Hush');
	});
	it('ignores other errors', () => {
		expect(tokenHelp('Something else')).toBeNull();
	});
});

describe('vapidFromEnv', () => {
	it('uses the app URL when no contact is set', () => {
		const env = { VAPID_PUBLIC_KEY: 'p', VAPID_PRIVATE_KEY: 'k' };
		expect(vapidFromEnv(env, 'https://hush.example').subject).toBe('https://hush.example');
		expect(vapidFromEnv({ ...env, VAPID_SUBJECT: 'mailto:a@b.c' }, 'https://x').subject).toBe(
			'mailto:a@b.c'
		);
	});
});

describe('graphql', () => {
	it('returns the data and the GraphQL errors, without throwing', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({ data: { a: 1 }, errors: [{ message: 'Partial', path: ['b'] }] })
			)
		);
		expect(await graphql('t', 'query { a b }', {})).toEqual({
			ok: true,
			status: 200,
			data: { a: 1 },
			errors: [{ message: 'Partial', path: ['b'] }]
		});
	});

	it('keeps the status of a failure that has no readable answer', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('Bad gateway', { status: 502 }))
		);
		expect(await graphql('t', 'query { a }', {})).toEqual({
			ok: false,
			status: 502,
			data: undefined,
			errors: []
		});
	});

	it('throws when a successful answer cannot be read, as when GitHub does not answer', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('not json'))
		);
		await expect(graphql('t', 'query { a }', {})).rejects.toThrow('GitHub did not answer.');
	});
});

describe('GitHub failures', () => {
	const result = (ok: boolean, status: number, messages: string[] = []) => ({
		ok,
		status,
		errors: messages.map((message) => ({ message }))
	});

	it('gives the first GraphQL error, else the status, else nothing', () => {
		expect(graphqlFailure(result(true, 200, ['First', 'Second']))).toBe('First');
		expect(graphqlFailure(result(false, 401))).toBe('GitHub returned 401.');
		expect(graphqlFailure(result(true, 200))).toBeNull();
	});

	it('answers 422 when GitHub refuses a write and 502 when GitHub fails', () => {
		expect(failedWriteStatus(403)).toBe(422);
		expect(failedWriteStatus(422)).toBe(422);
		expect(failedWriteStatus(502)).toBe(502);
		expect(graphqlWriteFailure(result(true, 200, ['Locked']))).toEqual({
			error: 'Locked',
			status: 422
		});
		expect(graphqlWriteFailure(null)).toEqual({ error: 'GitHub did not answer.', status: 502 });
		expect(graphqlWriteFailure(result(true, 200))).toBeNull();
	});

	it('reads the reason of a REST refusal as one sentence', async () => {
		expect(
			await refusal(
				Response.json(
					{ message: 'Validation Failed', errors: [{ message: 'Line is outside the diff' }, 'x'] },
					{ status: 422 }
				)
			)
		).toBe('Validation Failed: Line is outside the diff: x');
		expect(await refusal(new Response('', { status: 500 }))).toBe('GitHub returned 500.');
		expect(await restWriteFailure(null)).toEqual({ error: 'GitHub did not answer.', status: 502 });
	});
});

describe('fetchTeams', () => {
	it('reports a partial answer as a failure, so the complete cached teams stay', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({
					data: {
						viewer: {
							organizations: {
								nodes: [
									{ login: 'acme', teams: { nodes: [{ combinedSlug: 'acme/web', name: 'Web' }] } },
									{ login: 'other', teams: null }
								]
							}
						}
					},
					errors: [{ message: 'Timeout', path: ['viewer', 'organizations', 'nodes', 1, 'teams'] }]
				})
			)
		);
		expect((await fetchTeams('t', 'ian')).error).toBe('Timeout');
	});
});
