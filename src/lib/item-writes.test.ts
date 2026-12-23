import { describe, expect, it, vi } from 'vitest';
import { itemWriteQueue } from './item-writes';

const WEB = { repo: 'sandbox/web', number: 7 };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('writes to one item', () => {
	it('go in order, and the queue is idle once, after the last answer', async () => {
		const answers = [Promise.withResolvers<string>(), Promise.withResolvers<string>()];
		const sent: string[] = [];
		const onIdle = vi.fn();
		const write = itemWriteQueue(onIdle);
		const send = (name: string, at: number) => () => {
			sent.push(name);
			return answers[at].promise;
		};
		const first = write(WEB, send('add', 0));
		const second = write(WEB, send('remove', 1));
		await flush();
		expect(sent).toEqual(['add']);
		answers[0].resolve('added');
		expect(await first).toBe('added');
		await flush();
		expect(sent).toEqual(['add', 'remove']);
		expect(onIdle).not.toHaveBeenCalled();
		answers[1].resolve('removed');
		expect(await second).toBe('removed');
		await flush();
		expect(onIdle.mock.calls).toEqual([[WEB]]);
	});

	it('continue after a refusal, which goes to its caller', async () => {
		const onIdle = vi.fn();
		const write = itemWriteQueue(onIdle);
		const refused = write(WEB, () => Promise.reject(new Error('Refused')));
		const next = write(WEB, async () => 'done');
		await expect(refused).rejects.toThrow('Refused');
		expect(await next).toBe('done');
		await flush();
		expect(onIdle).toHaveBeenCalledTimes(1);
	});

	it('do not wait for another item', async () => {
		const slow = Promise.withResolvers<void>();
		const write = itemWriteQueue(() => {});
		void write(WEB, () => slow.promise);
		expect(await write({ ...WEB, number: 8 }, async () => 'done')).toBe('done');
		slow.resolve();
	});
});
