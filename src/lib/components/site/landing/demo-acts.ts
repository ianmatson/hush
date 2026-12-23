import type { GhActionId } from '$lib/shared/actions';
import type { CheckState } from '$lib/shared/types';
import { DEMO_ME, MY_TEAM } from './demo-data';
import type { DemoRequest, DemoSubject, DemoVerdict } from './demo-subject';

type Act = (s: DemoSubject, text: string) => Partial<DemoSubject>;

const now = () => new Date().toISOString();

const asksMe = (request: DemoRequest) =>
	'team' in request ? request.team === MY_TEAM : request.who.login === DEMO_ME.login;

const comment: Act = ({ entries }, text) => ({
	entries: [...entries, { who: DEMO_ME, at: now(), text }]
});

const review =
	(state: DemoVerdict): Act =>
	({ entries, pr }, text) => ({
		entries: [...entries, { who: DEMO_ME, at: now(), text, state }],
		pr: pr && { ...pr, requests: pr.requests.filter((r) => !asksMe(r)) }
	});

const turnChecks =
	(from: CheckState, to: CheckState): Act =>
	({ pr }) => ({
		pr: pr && {
			...pr,
			checks: pr.checks.map((c) => (c.state === from ? { ...c, state: to } : c))
		}
	});

const end =
	(as: 'merged' | 'closed'): Act =>
	() => ({ closed: { as, at: now() } });

const ACTS: Partial<Record<GhActionId, Act>> = {
	approve: review('APPROVED'),
	request_changes: review('CHANGES_REQUESTED'),
	comment,
	rerun: turnChecks('failure', 'pending'),
	merge: end('merged'),
	close: end('closed'),
	reopen: () => ({ closed: undefined })
};

const updated =
	(act: Act) =>
	(s: DemoSubject, text = ''): DemoSubject => ({ ...s, ...act(s, text), updatedAt: now() });

export const play = (action: GhActionId) => updated(ACTS[action]!);
export const passChecks = updated(turnChecks('pending', 'success'));
