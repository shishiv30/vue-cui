import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, fn, waitFor } from 'storybook/test';
import GeoCanvas from './GeoCanvas.vue';
import mock from '../../../data/mock/geoCanvasMock.json';

/**
 * Fake `/api/*` for the story: a small Texas slice (Austin, its zips, schools, POIs, profile).
 * The component still caches it in IndexedDB the same way as real data.
 */
function mockGeoApi() {
	const w = window as Window & { geoCanvasMock?: boolean };
	if (w.geoCanvasMock) return;
	w.geoCanvasMock = true;
	const real = window.fetch.bind(window);
	const routes: [RegExp, (m: RegExpMatchArray) => unknown][] = [
		[/^\/api\/geo\/manifest/, () => mock.geoManifest],
		[/^\/api\/geo\/pack\/TX/, () => mock.geoPack],
		[/^\/api\/geo\/profile\/(.+)$/, (m) => (mock.profiles as Record<string, unknown>)[m[1]]],
		[/^\/api\/school\/manifest/, () => mock.schoolManifest],
		[/^\/api\/school\/pack\/TX/, () => mock.schoolPack],
		[/^\/api\/poi\/manifest/, () => mock.poiManifest],
		[/^\/api\/poi\/pack\/TX/, () => mock.poiPack],
		[/^\/api\/poi\/city\/tx\/austin/, () => mock.poiCity],
		[/^\/api\/poi\/nearby/, () => ({ places: [] })],
		[/^\/api\/poi\/anchor/, () => ({ rows: [] })],
		[/^\/api\/geo-canvas\/feedback/, () => ({ ok: true })],
	];
	window.fetch = async (input, init) => {
		const url = new URL(String(input instanceof Request ? input.url : input), location.href);
		if (url.origin === location.origin && url.pathname.startsWith('/api/')) {
			for (const [re, body] of routes) {
				const m = url.pathname.match(re);
				if (!m) continue;
				const data = body(m);
				return new Response(JSON.stringify(data ?? { error: 'not found' }), {
					status: data ? 200 : 404,
					headers: { 'Content-Type': 'application/json' },
				});
			}
			return new Response('{"error":"no mock"}', { status: 404 });
		}
		return real(input, init);
	};
}

const meta = {
	title: 'Components/GeoCanvas',
	component: GeoCanvas,
	tags: ['autodocs'],
	loaders: [mockGeoApi],
	parameters: {
		layout: 'fullscreen',
		docs: {
			description: {
				component:
					'Geo query canvas. It loads geo, school and POI packs from `/api/*` and keeps them in IndexedDB; a sync only downloads changed states. It never navigates: the host listens to `geoHit` (query done), `geoChange` (panel geo) and `nodeClick` (`link`, `poi`, `school`, `geo`, `bench`) and decides what to do. The story serves fake Texas data (`data/mock/geoCanvasMock.json`): try "2b rent in austin near good schools".',
			},
		},
	},
	argTypes: {
		query: { control: 'text', description: 'Text to run on mount.' },
		autofocus: { control: 'boolean', description: 'Focus the input on mount.' },
		showResults: { control: 'boolean', description: 'Show result cards under the canvas.' },
	},
	args: {
		query: '',
		autofocus: false,
		showResults: true,
		onGeoHit: fn(),
		onGeoChange: fn(),
		onNodeClick: fn(),
	},
} satisfies Meta<typeof GeoCanvas>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('.geo-canvas input')).not.toBeNull();
		await expect(canvasElement.querySelector('canvas.geo-canvas-stage')).not.toBeNull();
		// The fake packs sync into IndexedDB.
		await waitFor(
			() =>
				expect(canvasElement.querySelector('.geo-canvas-sync')?.textContent).toMatch(
					/geos offline/,
				),
			{ timeout: 5000 },
		);
	},
};

export const WithQuery: Story = {
	args: { query: '2b rent in austin tx under 3k near good schools and a gym' },
};

export const CanvasOnly: Story = {
	args: { showResults: false },
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('.geo-results')).toBeNull();
	},
};
