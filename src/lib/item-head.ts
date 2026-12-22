import type { DashItem, PeekDTO } from '$lib/shared/types';

export type ItemHead = Pick<
	PeekDTO,
	| 'kind'
	| 'repo'
	| 'number'
	| 'title'
	| 'url'
	| 'state'
	| 'draft'
	| 'author'
	| 'authorAssociation'
	| 'createdAt'
> & { pr?: Partial<NonNullable<PeekDTO['pr']>> };

export const headOf = (item: DashItem): ItemHead => ({
	...item,
	author: { login: item.author, avatar: item.authorAvatar, bot: item.authorIsBot },
	pr: item.kind === 'pr' ? {} : undefined
});
