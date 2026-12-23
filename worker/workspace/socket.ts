export interface SessionLease {
	id: string;
	endsAt: number;
}

export const socketUrl = ({ id, endsAt }: SessionLease) =>
	`https://workspace/live?${new URLSearchParams({ session: id, endsAt: String(endsAt) })}`;

export function sessionOf(url: string): SessionLease {
	const { searchParams } = new URL(url);
	return { id: searchParams.get('session') ?? '', endsAt: Number(searchParams.get('endsAt')) };
}
