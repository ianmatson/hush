import type { Component } from 'svelte';
import Laptop from '@lucide/svelte/icons/laptop';
import Smartphone from '@lucide/svelte/icons/smartphone';

export const deviceIcon = (label: string | null): Component =>
	/iPhone|iPad|Android/.test(label ?? '') ? Smartphone : Laptop;
