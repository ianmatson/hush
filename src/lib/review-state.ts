export const REVIEW: Record<string, { label: string; tone: string }> = {
	APPROVED: { label: 'approved', tone: 'text-signal-merge' },
	CHANGES_REQUESTED: { label: 'requested changes', tone: 'text-signal-fail' },
	COMMENTED: { label: 'reviewed', tone: 'text-muted-foreground' },
	DISMISSED: { label: 'review dismissed', tone: 'text-muted-foreground' },
	PENDING: { label: 'review pending', tone: 'text-muted-foreground' }
};

export const reviewOf = (state: string | null | undefined) =>
	REVIEW[state ?? ''] ?? REVIEW.COMMENTED;
