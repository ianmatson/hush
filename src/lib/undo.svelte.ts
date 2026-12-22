import { toast, type ExternalToast } from 'svelte-sonner';
import { keysOf } from '$lib/keys.svelte';
import { touchScreen } from '$lib/viewport';

const REMEMBERED_ACTIONS = 20;

interface Step {
	toastId: string;
	takeBack: () => unknown;
}

let steps = $state.raw<Step[]>([]);
let toastCount = 0;

function forget(step: Step) {
	steps = steps.filter((s) => s !== step);
}

function run(step: Step) {
	if (!steps.includes(step)) return;
	forget(step);
	toast.dismiss(step.toastId);
	void step.takeBack();
}

export const undo = {
	get last(): (() => void) | undefined {
		const step = steps.at(-1);
		return step && (() => run(step));
	}
};

function undoLabel(): string {
	const key = touchScreen.current ? undefined : keysOf('undo')[0];
	return key ? `Undo ${key.replaceAll(' ', '')}` : 'Undo';
}

export function undoable(
	takeBack: () => unknown,
	work?: Promise<unknown>
): Pick<ExternalToast, 'id' | 'action'> {
	const step: Step = {
		toastId: `undoable-${++toastCount}`,
		takeBack: work ? () => work.then(takeBack, () => {}) : takeBack
	};
	steps = [...steps, step].slice(-REMEMBERED_ACTIONS);
	work?.catch(() => forget(step));
	return {
		id: step.toastId,
		get action() {
			return steps.includes(step) ? { label: undoLabel(), onClick: () => run(step) } : undefined;
		}
	};
}
