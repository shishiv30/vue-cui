import { assetUrl } from './assetUrl';

export interface SliderImageMeta {
	index: string | number;
	title: string;
	description: string;
}

/** Markup from the old EJS album, options from `client/js/plugins/_slider.js`. */
export interface SliderUiModel {
	/** Image URLs. The mock list matches `data-images` in `client/src/pages/Document.vue`. */
	images: string[];
	/** Index of the first visible image. */
	initialIndex?: number;
	/** Accessible name for the images. */
	alt?: string;
	/** Extra classes on the root. The root class `slider` stays on the component. */
	className?: string;
	/** Dot buttons under the frames. Defaults to shown. */
	showProcess?: boolean;
	/** Most dots visible at once; extra dots slide in with the active one. Defaults to 5; 0 shows all. */
	processMaxCount?: number;
	/**
	 * Slide animation length in seconds. Defaults to 0.2 (drag), or 0.5 with `switch`.
	 * Fast arrow clicks shorten it, down to 25%.
	 */
	duration?: number;
	/** Drag distance in pixels that changes the frame. */
	throttle?: number;
	/**
	 * How frames change. Omitted: drag and dots. `hover`: plays while a mouse is over it, with dots.
	 * `click`: prev/next arrows only, no autoplay. `hover` and `click` turn off dragging.
	 */
	switch?: 'hover' | 'click';
	/** `switch="hover"` delay between frames in milliseconds. Defaults to 2000. */
	interval?: number;
	/** Optional caption for each image. */
	imagesMeta?: SliderImageMeta[];
}

export const sliderMock: SliderUiModel = {
	images: [
		assetUrl('/images/01.jpg'),
		assetUrl('/images/02.jpg'),
		assetUrl('/images/03.jpg'),
		assetUrl('/images/04.jpg'),
		assetUrl('/images/05.jpg'),
		assetUrl('/images/06.jpg'),
		assetUrl('/images/07.jpg'),
	],
	initialIndex: 0,
	alt: 'Slider',
	className: 'property-slider',
	showProcess: true,
	duration: 0.2,
	throttle: 50,
};
