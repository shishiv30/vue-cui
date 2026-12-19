/** Easing helpers shared by the geo canvas scene and its ambient backdrop. */
export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const ease = {
	outCubic: (t: number) => 1 - (1 - clamp01(t)) ** 3,
	inCubic: (t: number) => clamp01(t) ** 3,
	inOutSine: (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2,
	outBack: (t: number) => {
		const c = 1.70158;
		const x = clamp01(t) - 1;
		return 1 + (c + 1) * x ** 3 + c * x ** 2;
	},
};
