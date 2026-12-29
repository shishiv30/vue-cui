declare const __APP_BASE__: string;
/** GOOGLE_MAPS_API_KEY from .env.local, injected by the app and Storybook Vite builds (absent in the lib build). */
declare const __GOOGLE_MAPS_API_KEY__: string | undefined;

declare module '*.vue' {
	import type { DefineComponent } from 'vue';
	const component: DefineComponent<object, object, unknown>;
	export default component;
}

/** Types for the one lodash module we import by file path (the package ships none). */
declare module 'lodash/debounce.js' {
	export interface DebounceOptions {
		leading?: boolean;
		maxWait?: number;
		trailing?: boolean;
	}
	export interface Debounced<T extends (...args: never[]) => unknown> {
		/** The result of the last real call: undefined until there is one. */
		(...args: Parameters<T>): ReturnType<T> | undefined;
		cancel(): void;
		flush(): ReturnType<T> | undefined;
	}
	export default function debounce<T extends (...args: never[]) => unknown>(
		func: T,
		wait?: number,
		options?: DebounceOptions,
	): Debounced<T>;
}
