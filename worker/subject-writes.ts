import type { ItemRef } from '../src/lib/shared/item-page';
import type { Ctx } from './app';
import { workspace } from './app';
import { graphql, hasGraphqlErrorAt } from './github';

const NODE_SUBJECT_QUERY = `query($id: ID!) { node(id: $id) {
  ... on PullRequest { number headRefOid repository { nameWithOwner } }
  ... on Issue { number repository { nameWithOwner } }
  ... on PullRequestReview { pullRequest { number repository { nameWithOwner } } }
  ... on PullRequestReviewThread { pullRequest { number repository { nameWithOwner } } }
  ... on PullRequestReviewComment { pullRequest { number repository { nameWithOwner } } }
  ... on IssueComment { issue { number repository { nameWithOwner } } }
} }`;

export interface WrittenSubject extends ItemRef {
	headOid?: string;
}

type SubjectRef = {
	number?: number;
	headRefOid?: string;
	repository?: { nameWithOwner?: string };
};
type NodeSubjectData = {
	node?: (SubjectRef & { pullRequest?: SubjectRef; issue?: SubjectRef }) | null;
};

export async function nodeSubject(token: string, id: string): Promise<WrittenSubject | null> {
	const result = await graphql<NodeSubjectData>(token, NODE_SUBJECT_QUERY, { id }).catch(
		() => null
	);
	if (!result?.ok || hasGraphqlErrorAt(result.errors, ['node'])) return null;
	const node = result.data?.node;
	const subject = node?.pullRequest ?? node?.issue ?? node;
	return subject?.number && subject.repository?.nameWithOwner
		? {
				repo: subject.repository.nameWithOwner,
				number: subject.number,
				headOid: subject.headRefOid
			}
		: null;
}

export function refreshWrittenSubject(c: Ctx, subject: ItemRef): void {
	c.executionCtx.waitUntil(
		workspace(c.env, c.get('user').id)
			.recheck(subject.repo, subject.number)
			.catch((error) => ({ error: (error as Error).message }))
			.then((result) => {
				if ('error' in result) console.error('subject refresh after write failed', result.error);
			})
	);
}
