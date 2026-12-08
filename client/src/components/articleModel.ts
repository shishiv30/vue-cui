import { assetUrl } from './assetUrl';

export interface ArticleField {
	/** Fact label, for example Bd. */
	key?: string;
	/** Fact value. Omitted rows are not rendered. */
	value?: string;
	/** Tooltip on the label. */
	desc?: string;
	/** Extra class on the value cell. */
	className?: string;
}

export interface ArticleAttr {
	/** Tag text. Omitted when empty. */
	text?: string;
	/** Extra class on the attr, for example major active. */
	className?: string;
	/** Font icon before the text, e.g. `icon-level-up`. A attr may be icon only. */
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
	/** Score circle in place of the photo, e.g. `8/10` or `N/R`. Set on a no-photo card. */
	score?: string;
	/** Color of the score circle: `score-r0` … `score-r9` (the --color-r0 … --color-r9 tokens). */
	scoreClass?: string;
	/** Line under the title, styled like figcaption, e.g. the school district. */
	sub?: string;
	/** Bottom footer line: main description, e.g. the school name. */
	desc?: string;
	/** Bottom footer line: small caption, e.g. the grades. */
	caption?: string;
	/** Key/value facts. */
	fields?: ArticleField[];
	/** Status chips. */
	attrs?: ArticleAttr[];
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
	fields: [
		{ key: 'Est', value: '$450,000', desc: 'Estimate Price' },
		{ key: 'Bd', value: '3', desc: 'Bedrooms' },
		{ key: 'Ba', value: '2', desc: 'Bathrooms' },
	],
	attrs: [{ className: 'major', text: 'For Sale' }],
};
