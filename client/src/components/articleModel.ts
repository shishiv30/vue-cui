import { assetUrl } from './assetUrl';

export interface ArticleAttr {
	/** Fact label, for example Bd. */
	key?: string;
	/** Fact value. Omitted rows are not rendered. */
	value?: string;
	/** Tooltip on the label. */
	desc?: string;
	/** Extra class on the value cell. */
	className?: string;
}

export interface ArticleTag {
	/** Tag text. Omitted when empty. */
	text?: string;
	/** Extra class on the tag, for example major active. */
	className?: string;
	/** Font icon before the text, e.g. `icon-level-up`. A tag may be icon only. */
	icon?: string;
}

/**
 * Card shape rendered by Article.vue.
 * Same fields mapPropertyToArticle returns for the template.
 */
export interface ArticleUiModel {
	/** Full address: street, city, state and zipcode. */
	title: string;
	/** Link when set. Otherwise path is used. */
	href?: string;
	/** Path used when href is omitted. */
	path?: string;
	/** Appended as /detail_<id> when present. */
	id?: string;
	/** Photo URL. Empty or failed to load uses fallbackImg. */
	img?: string;
	/** All photo URLs. More than one renders a slider with prev/next arrows. */
	images?: string[];
	/** Image shown when img is empty or fails to load. Defaults to empty (no image), or `/images/n_a.svg` on `horizontal` cards. */
	fallbackImg?: string;
	/** Image alt text. */
	imgAlt?: string;
	/** Caption over the photo. */
	imgTag?: string;
	/** Key/value facts. */
	attrs?: ArticleAttr[];
	/** Status chips. */
	tags?: ArticleTag[];
	/** Extra classes on the card, for example default. */
	className?: string;
}

export const articleMock: ArticleUiModel = {
	title: '1200 Main St, Austin, TX 78701',
	path: '/property/tx/78701/',
	img: 'https://picsum.photos/800/600?random=1',
	fallbackImg: assetUrl('/images/n_a.svg'),
	imgAlt: '1200 Main St, Austin, TX 78701',
	imgTag: 'Sample Office',
	className: '',
	attrs: [
		{ key: 'Est', value: '$450,000', desc: 'Estimate Price' },
		{ key: 'Bd', value: '3', desc: 'Bedrooms' },
		{ key: 'Ba', value: '2', desc: 'Bathrooms' },
	],
	tags: [{ className: 'major active', text: 'For Sale' }],
};
