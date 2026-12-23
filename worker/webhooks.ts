import type { Env } from './db';
import { personRoute, routeKey, teamRoute } from './workspace/routes';

export const MAX_ROUTES_PER_DELIVERY = 50;

export const webhooksEnabled = (env: Env) => !!env.GITHUB_APP_ID && !!env.GITHUB_WEBHOOK_SECRET;

interface Person {
	id?: number;
}

interface Team {
	slug?: string;
}

interface Numbered {
	number?: number;
}

interface Subject extends Numbered {
	user?: Person | null;
	assignees?: Person[];
	requested_reviewers?: Person[];
	requested_teams?: Team[];
}

export interface WebhookPayload {
	action?: string;
	installation?: { id?: number };
	repository?: { id?: number; owner?: { login?: string } };
	pull_request?: Subject;
	issue?: Subject;
	assignee?: Person | null;
	requested_reviewer?: Person;
	requested_team?: Team;
	check_suite?: { pull_requests?: (Numbered & { base?: { repo?: { id?: number } } })[] };
}

type Located = { repoId: number | undefined; number: number | undefined };

const itemOf =
	(field: 'pull_request' | 'issue') =>
	(payload: WebhookPayload): Located[] => [
		{ repoId: payload.repository?.id, number: payload[field]?.number }
	];

const ITEMS_OF_EVENT: Record<string, (payload: WebhookPayload) => Located[]> = {
	pull_request: itemOf('pull_request'),
	pull_request_review: itemOf('pull_request'),
	pull_request_review_comment: itemOf('pull_request'),
	pull_request_review_thread: itemOf('pull_request'),
	issues: itemOf('issue'),
	issue_comment: itemOf('issue'),
	check_suite: (payload) =>
		payload.action === 'completed'
			? (payload.check_suite?.pull_requests ?? []).map((pr) => ({
					repoId: pr.base?.repo?.id ?? payload.repository?.id,
					number: pr.number
				}))
			: []
};

const ENTERS_EVERY_VIEW = new Set(['opened', 'reopened', 'ready_for_review']);

function concernedBy(event: string, payload: WebhookPayload): { people: Person[]; teams: Team[] } {
	const { action = '', assignee, requested_reviewer, requested_team } = payload;
	const subject =
		event === 'pull_request' ? payload.pull_request : event === 'issues' ? payload.issue : null;
	if (subject && ENTERS_EVERY_VIEW.has(action))
		return {
			people: [
				subject.user,
				...(subject.assignees ?? []),
				...(subject.requested_reviewers ?? [])
			].filter((person) => !!person),
			teams: subject.requested_teams ?? []
		};
	if (subject && action === 'assigned') return { people: assignee ? [assignee] : [], teams: [] };
	if (subject && action === 'review_requested')
		return {
			people: requested_reviewer ? [requested_reviewer] : [],
			teams: requested_team ? [requested_team] : []
		};
	return { people: [], teams: [] };
}

function readerRoutes(event: string, payload: WebhookPayload): string[] {
	const { people, teams } = concernedBy(event, payload);
	const org = payload.repository?.owner?.login;
	return [
		...people.flatMap(({ id }) => (Number.isInteger(id) ? [personRoute(id!)] : [])),
		...teams.flatMap(({ slug }) => (org && slug ? [teamRoute(`${org}/${slug}`)] : []))
	];
}

export function routeKeysOf(event: string, payload: WebhookPayload): string[] {
	const located = ITEMS_OF_EVENT[event]?.(payload) ?? [];
	const items = located.flatMap(({ repoId, number }) =>
		Number.isInteger(repoId) && Number.isInteger(number) ? [routeKey(repoId!, number!)] : []
	);
	return [...new Set([...items, ...readerRoutes(event, payload)])].slice(
		0,
		MAX_ROUTES_PER_DELIVERY
	);
}

const HEX_SIGNATURE = /^sha256=([0-9a-f]{64})$/i;

export async function validSignature(
	secret: string,
	body: ArrayBuffer,
	header: string | undefined
): Promise<boolean> {
	const hex = header?.match(HEX_SIGNATURE)?.[1];
	if (!hex) return false;
	const key = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['verify']
	);
	const signature = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
	return crypto.subtle.verify('HMAC', key, signature, body);
}
