import { toast } from 'svelte-sonner';

export async function copyLinks(urls: string[]) {
	await navigator.clipboard.writeText(urls.join('\n'));
	toast.success(urls.length === 1 ? 'Link copied' : `${urls.length} links copied`);
}
