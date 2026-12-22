import { toast } from 'svelte-sonner';

export async function attempt<Result>(
	work: () => Promise<Result>,
	done?: string | ((result: Result) => string)
): Promise<boolean> {
	try {
		const result = await work();
		if (done) toast.success(typeof done === 'string' ? done : done(result));
		return true;
	} catch (err) {
		toast.error((err as Error).message);
		return false;
	}
}
