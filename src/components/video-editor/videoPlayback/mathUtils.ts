/**
 * @ensures inRange: implies(!Number.isNaN(value), result >= 0 && result <= 1)
 * @ensures keepsInside: implies(value > 0 && value <= 1, result === value)
 * @ensures low: implies(value <= 0, result === 0)
 * @ensures high: implies(value >= 1, result === 1)
 * @ensures nan: implies(Number.isNaN(value), Number.isNaN(result))
 */
export function clamp01(value: number) {
	return Math.max(0, Math.min(1, value));
}

/**
 * @requires Math.abs(a1) <= 1000 && Math.abs(a2) <= 1000
 * @ensures startsAtZero: implies(t === 0, result === 0)
 * @ensures endsAtOne: implies(t === 1, result === 1)
 */
function sampleCubicBezier(a1: number, a2: number, t: number) {
	const oneMinusT = 1 - t;
	return 3 * a1 * oneMinusT * oneMinusT * t + 3 * a2 * oneMinusT * t * t + t * t * t;
}

/**
 * @requires Math.abs(a1) <= 1000 && Math.abs(a2) <= 1000
 * @ensures startSlope: implies(t === 0, result === 3 * a1)
 * @ensures endSlope: implies(t === 1, result === 3 * (1 - a2))
 */
function sampleCubicBezierDerivative(a1: number, a2: number, t: number) {
	const oneMinusT = 1 - t;
	return 3 * a1 * oneMinusT * oneMinusT + 6 * (a2 - a1) * oneMinusT * t + 3 * (1 - a2) * t * t;
}

/**
 * @requires Math.abs(x1) <= 1 && Math.abs(x2) <= 1 && Math.abs(y1) <= 10 && Math.abs(y2) <= 10
 * @ensures startsAtZero: implies(t <= 0, result === 0)
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number, t: number) {
	const targetX = clamp01(t);
	let solvedT = targetX;

	for (let i = 0; i < 8; i += 1) {
		const currentX = sampleCubicBezier(x1, x2, solvedT) - targetX;
		const currentDerivative = sampleCubicBezierDerivative(x1, x2, solvedT);

		if (Math.abs(currentX) < 1e-6 || Math.abs(currentDerivative) < 1e-6) {
			break;
		}

		solvedT -= currentX / currentDerivative;
	}

	let lower = 0;
	let upper = 1;
	solvedT = clamp01(solvedT);

	for (let i = 0; i < 10; i += 1) {
		const currentX = sampleCubicBezier(x1, x2, solvedT);
		if (Math.abs(currentX - targetX) < 1e-6) {
			break;
		}

		if (currentX < targetX) {
			lower = solvedT;
		} else {
			upper = solvedT;
		}

		solvedT = (lower + upper) / 2;
	}

	return sampleCubicBezier(y1, y2, solvedT);
}

/**
 * @ensures startsAtZero: implies(t <= 0, result === 0)
 * @ensures endsAtOne: implies(t >= 1, result === 1)
 * @ensures inRange: implies(!Number.isNaN(t), result >= 0 && result <= 1)
 */
export function easeOutExpo(t: number) {
	const clamped = clamp01(t);
	if (clamped === 1) {
		return 1;
	}

	return 1 - Math.pow(2, -7 * clamped);
}

/**
 * @ensures startsAtZero: implies(t <= 0, result === 0)
 */
export function easeOutZoom(t: number) {
	return cubicBezier(0.16, 1, 0.3, 1, t);
}

/**
 * @ensures startsAtZero: implies(t <= 0, result === 0)
 * @ensures endsAtOne: implies(t >= 1, result === 1)
 * @ensures middle: implies(t === 0.5, result === 0.5)
 */
export function smoothStep(t: number) {
	const clamped = clamp01(t);
	return clamped * clamped * (3 - 2 * clamped);
}

/**
 * Gentle ease-in-out cubic — slow start, smooth middle, gentle landing.
 * Used for zoom-in transitions.
 * @requires !Number.isNaN(t)
 * @ensures startsAtZero: implies(t <= 0, result === 0)
 * @ensures endsAtOne: implies(t >= 1, result === 1)
 * @ensures middle: implies(t === 0.5, result === 0.5)
 */
export function easeInOutCubic(t: number) {
	const x = clamp01(t);
	return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Ease-out cubic — starts at speed, then decelerates to a gentle stop.
 * Used for zoom-out transitions so strength eases smoothly to zero.
 * @requires !Number.isNaN(t)
 * @ensures startsAtZero: implies(t <= 0, result === 0)
 * @ensures endsAtOne: implies(t >= 1, result === 1)
 */
export function easeOutCubic(t: number) {
	const x = clamp01(t);
	return 1 - Math.pow(1 - x, 3);
}
