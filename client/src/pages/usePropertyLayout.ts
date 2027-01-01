import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import {
	CASE2_QUERY,
	layoutFromFlags,
	useViewTransition,
	type LayoutSnap,
	type PropertyView,
} from './useViewTransition';

export type LayoutFlags = {
	chat?: boolean;
	map?: boolean;
	detail?: boolean;
};

/**
 * Shared list / map / chat / detail layout for `/property` and `/layout`.
 * The page still owns `view` and `hasDetail`.
 */
export function usePropertyLayout(
	pageEl: Ref<HTMLElement | null>,
	view: Ref<PropertyView>,
	hasDetail: Ref<boolean> | ComputedRef<boolean>,
	options: { detailMap?: boolean } = {},
) {
	const { animating, runLayoutChange } = useViewTransition(pageEl);
	const chatOpen = ref(false);
	const detailMap = ref(!!options.detailMap);
	const showMap = computed(() => view.value === 'map' || detailMap.value);
	const inDetail = computed(() => view.value === 'detail' || hasDetail.value);

	watch(inDetail, (open) => {
		if (!open) {
			detailMap.value = false;
		}
	});

	const pageStatus = computed(() => ({
		'page-property': true,
		'result-list': !hasDetail.value,
		'result-detail': hasDetail.value,
		'view-chat': chatOpen.value,
		'view-map': !chatOpen.value && showMap.value,
		'view-grid': !chatOpen.value && !showMap.value,
		'view-animating': animating.value,
	}));

	function snap(next: LayoutFlags = {}): LayoutSnap {
		return layoutFromFlags({
			chat: next.chat ?? chatOpen.value,
			map: next.map ?? showMap.value,
			detail: next.detail ?? hasDetail.value,
		});
	}

	async function switchLayout(to: LayoutSnap, apply: () => void) {
		await runLayoutChange(to, apply);
	}

	function besideMap() {
		return (
			view.value === 'map' && typeof matchMedia === 'function' && matchMedia(CASE2_QUERY).matches
		);
	}

	function openChat() {
		void switchLayout(snap({ chat: true }), () => {
			chatOpen.value = true;
		});
	}

	function closeChatPanel() {
		void switchLayout(snap({ chat: false }), () => {
			chatOpen.value = false;
		});
	}

	function openDetailMap() {
		void switchLayout(snap({ map: true, chat: false }), () => {
			detailMap.value = true;
			chatOpen.value = false;
		});
	}

	function closeDetailMap(after?: () => void) {
		void switchLayout(snap({ map: false, chat: false }), () => {
			detailMap.value = false;
			after?.();
		});
	}

	return {
		animating,
		chatOpen,
		detailMap,
		showMap,
		inDetail,
		pageStatus,
		snap,
		switchLayout,
		besideMap,
		openChat,
		closeChatPanel,
		openDetailMap,
		closeDetailMap,
	};
}
