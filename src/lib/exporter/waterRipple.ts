export interface WaterRippleWave {
	radius: number;
	width: number;
	strength: number;
}

// Shared by the video shader and the settings panel's DOM displacement map.
/**
 * @requires size >= 0 && size <= 10000 && progress >= 0 && progress <= 1 && strength >= 0 && strength <= 100
 * @ensures visibleRing: result.width >= 1
 * @ensures starts: implies(progress === 0, result.strength === 0)
 * @ensures ends: implies(progress === 1, result.radius === 0)
 */
export function waterRippleWave(size: number, progress: number, strength: number): WaterRippleWave {
	const radius = size * 2.35 * (1 - Math.pow(progress, 1.5));
	return {
		radius,
		width: Math.max(1, size * 0.8),
		strength: strength * progress * Math.min(size * 0.19, radius * 0.4),
	};
}

// Radial sampling offset per unit of delta, matching both shader variants.
export function rippleDisplacement(distance: number, wave: WaterRippleWave): number {
	const t = (distance - wave.radius) / wave.width;
	const a = Math.abs(t);
	if (a >= 1) return 0;
	const envelope = 1 - a * a * (3 - 2 * a);
	return (Math.sin(4.5 * t) * envelope * wave.strength) / Math.max(distance, 0.25 * wave.width);
}
