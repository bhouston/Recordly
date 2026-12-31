import type { Span } from "dnd-timeline";

/**
 * @ensures touching: implies(left.end <= right.start || right.end <= left.start, !result)
 * @ensures shared: implies(left.start <= right.start && right.start < left.end && right.start < right.end, result)
 * @ensures same: implies(left.start === right.start && left.end === right.end && left.start < left.end, result)
 */
export function spansOverlap(left: Span, right: Span) {
	return left.end > right.start && left.start < right.end;
}

/**
 * @requires !Number.isNaN(params.startMs) && !Number.isNaN(params.endMs) && Math.abs(params.totalMs) <= 1e12 && Math.abs(params.minDurationMs) <= 1e12
 * @ensures inside: result.start >= 0 && result.end <= Math.max(0, params.totalMs)
 * @ensures ordered: result.start <= result.end
 * @ensures unchanged: implies(params.startMs >= 0 && params.endMs <= params.totalMs && params.minDurationMs <= 0 && params.startMs <= params.endMs, result.start === params.startMs && result.end === params.endMs)
 */
export function normalizeRegionSpan(params: {
	startMs: number;
	endMs: number;
	totalMs: number;
	minDurationMs: number;
}): { start: number; end: number } {
	const { startMs, endMs, totalMs, minDurationMs } = params;
	const safeTotalMs = Math.max(0, totalMs);
	const safeMinDurationMs = Math.max(0, Math.min(minDurationMs, safeTotalMs));
	const clampedStart = Math.max(0, Math.min(startMs, safeTotalMs));
	const normalizedStart = Math.max(0, Math.min(clampedStart, safeTotalMs - safeMinDurationMs));
	const normalizedEnd = Math.min(
		safeTotalMs,
		Math.max(endMs, normalizedStart + safeMinDurationMs),
	);

	return { start: normalizedStart, end: normalizedEnd };
}
