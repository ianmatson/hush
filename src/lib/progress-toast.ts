import { toast, type ExternalToast } from 'svelte-sonner';
import { undoable } from '$lib/undo.svelte';

export interface ProgressToast {
	success: (message: string, undo?: () => unknown) => void;
	info: (message: string, data?: ExternalToast) => void;
	error: (message: string, data?: ExternalToast) => void;
}

export function progressToast(pending: string, data: ExternalToast = {}): ProgressToast {
	const id = toast.loading(pending, data);
	return {
		success: (message, undo) =>
			void toast.success(message, { ...data, ...(undo && undoable(undo, id)), id }),
		info: (message, more) => void toast(message, { ...data, ...more, id }),
		error: (message, more) => void toast.error(message, { ...data, ...more, id })
	};
}

export async function withProgress(
	pending: string,
	done: string,
	work: () => Promise<unknown>
): Promise<boolean> {
	const progress = progressToast(pending);
	try {
		await work();
		progress.success(done);
		return true;
	} catch (err) {
		progress.error((err as Error).message);
		return false;
	}
}
