import type { App, Directive } from 'vue';
import Article from '../components/Article.vue';
import Chart from '../components/Chart.vue';
import Checkbox from '../components/Checkbox.vue';
import DatePicker from '../components/DatePicker.vue';
import Donut from '../components/Donut.vue';
import DropdownCheckbox from '../components/DropdownCheckbox.vue';
import DropdownRadio from '../components/DropdownRadio.vue';
import GroupDropdown from '../components/GroupDropdown.vue';
import GeoCanvas from '../components/GeoCanvas.vue';
import PageHeader from '../components/PageHeader.vue';
import Layout from '../components/Layout.vue';
import Map from '../components/Map.vue';
import Pagination from '../components/Pagination.vue';
import Passcode from '../components/Passcode.vue';
import Player from '../components/Player.vue';
import Radio from '../components/Radio.vue';
import RangeSlider from '../components/RangeSlider.vue';
import Ranger from '../components/Ranger.vue';
import Select from '../components/Select.vue';
import Sharelink from '../components/Sharelink.vue';
import Shifter from '../components/Shifter.vue';
import Slider from '../components/Slider.vue';
import Textbox from '../components/Textbox.vue';
import Toast from '../components/Toast.vue';
import ValueSlider from '../components/ValueSlider.vue';
import Welcome from '../components/Welcome.vue';
import WorkflowProgress from '../components/WorkflowProgress.vue';
import autocomplete from '../directives/autocomplete';
import collapse from '../directives/collapse';
import dialog from '../directives/dialog';
import lazyload from '../directives/lazyload';
import modal from '../directives/modal';
import scrollTo from '../directives/scrollTo';
import tab from '../directives/tab';
import theme from '../directives/theme';
import tooltip from '../directives/tooltip';

export {
	Article,
	Chart,
	Checkbox,
	DatePicker,
	Donut,
	DropdownCheckbox,
	DropdownRadio,
	GeoCanvas,
	GroupDropdown,
	PageHeader,
	Layout,
	Map,
	Pagination,
	Passcode,
	Player,
	Radio,
	RangeSlider,
	Ranger,
	Select,
	Sharelink,
	Shifter,
	Slider,
	Textbox,
	Toast,
	ValueSlider,
	Welcome,
	WorkflowProgress,
	autocomplete,
	collapse,
	dialog,
	lazyload,
	modal,
	scrollTo,
	tab,
	theme,
	tooltip,
};

export { showToast, closeToast, toasts, TOAST_MS } from '../components/toastModel';
export type { ToastItem } from '../components/toastModel';
export {
	SEND_LOCK_SECONDS,
	startSendLock,
	getSendLockSeconds,
	clearSendLock,
} from '../utils/sendLock';
export type { FormEnumOption } from '../components/formEnumOption';
export type { ArticleUiModel, ArticleField, ArticleAttr } from '../components/articleModel';
export type { ChartUiModel, ChartSeries, ChartType } from '../components/chartModel';
export type {
	GeoCanvasModel,
	GeoHitEvent,
	GeoChangeEvent,
	GeoNodeClickEvent,
	GeoCanvasPoi,
} from '../components/geoCanvasModel';
export type { DatePickerUiModel } from '../components/datePickerModel';
export type { DonutUiModel, DonutSegment } from '../components/donutModel';
export type { PaginationUiModel, PaginationItem } from '../components/paginationModel';
export type {
	MapUiModel,
	MapMarker,
	MapPinTheme,
	MapLatLng,
	MapBounds,
	MapType,
} from '../components/mapModel';
export type { MapGroup, MapMergeTree } from '../components/mapMerge';
export { buildMergeTree, groupsAt } from '../components/mapMerge';
export type { MapStyleName, MapStyleSetting, MapStyleOverlay } from '../components/mapStyles';
export { mapStyleList, defaultMapStyle, mapStyleOverlay } from '../components/mapStyles';
export type {
	WelcomeUiModel,
	WelcomeData,
	WelcomePanel,
	WelcomeSrc,
	WelcomeAnimation,
	WelcomeAnimationMode,
} from '../components/welcomeModel';
export type {
	WorkflowProgressUiModel,
	WorkflowProgressStep,
	WorkflowProgressState,
} from '../components/workflowProgressModel';
export type {
	AutocompleteItem,
	AutocompleteFetcher,
	AutocompleteSource,
	AutocompleteOptions,
	AutocompleteValue,
} from '../directives/autocomplete';
export type { ScrollToOptions, ScrollToValue } from '../directives/scrollTo';
export type { SharelinkUiModel, SharelinkPlatformId } from '../components/sharelinkModel';
export {
	SHARELINK_PLATFORM_IDS,
	SHARELINK_AI_IDS,
	SHARELINK_DEFAULT_PLATFORMS,
} from '../components/sharelinkModel';
export type {
	HeaderUiModel,
	HeaderMenuItem,
	HeaderSearch,
	HeaderUser,
} from '../components/headerModel';

const components = {
	Article,
	Chart,
	Checkbox,
	DatePicker,
	Donut,
	DropdownCheckbox,
	DropdownRadio,
	GroupDropdown,
	PageHeader,
	Layout,
	Map,
	Passcode,
	Player,
	Radio,
	RangeSlider,
	Ranger,
	Select,
	Sharelink,
	Shifter,
	Slider,
	Textbox,
	ValueSlider,
	Welcome,
	WorkflowProgress,
};

const directives: Record<string, Directive> = {
	autocomplete,
	collapse,
	dialog,
	lazyload,
	modal,
	scrollTo,
	tab,
	theme,
	tooltip,
} as Record<string, Directive>;

export default {
	install(app: App) {
		for (const [name, component] of Object.entries(components)) {
			app.component(`C${name}`, component);
		}
		for (const [name, directive] of Object.entries(directives)) {
			app.directive(name, directive);
		}
	},
};
