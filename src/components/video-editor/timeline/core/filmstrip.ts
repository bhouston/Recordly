import type { Span } from "dnd-timeline";

/** Sample the visible edit in source coordinates, including source trims and speed. */
export function filmstripSampleTimes(span: Span, source: Span, visible: Span, count: number) {
	const start = Math.max(span.start, visible.start);
	const end = Math.min(span.end, visible.end);
	if (end <= start || span.end <= span.start || count < 1) return [];
	return Array.from({ length: count }, (_, index) => {
		const timelineMs = start + ((index + 0.5) / count) * (end - start);
		return (
			source.start +
			((timelineMs - span.start) / (span.end - span.start)) * (source.end - source.start)
		);
	});
}

/**
 * Only wide, evenly spaced timeline tiles can opt in to representative keyframes.
 * @requires times.every((time) => Number.isFinite(time))
 * @ensures inRange: result >= 0 && result <= 2000
 * @ensures narrowTiles: implies(times.length >= 2 && times[1] - times[0] < 4000, result === 0)
 * @ensures oneTile: implies(times.length < 2, result === 0)
 * @ensures insideTile: implies(times.length >= 2 && times[1] >= times[0], result <= times[1] - times[0])
 */
export function filmstripKeyframeTolerance(times: number[]) {
	if (times.length < 2) return 0;
	const spacing = times[1] - times[0];
	if (spacing < 4000) return 0;
	// Never sample outside the middle half of the source tile, even near a trim.
	return Math.min(2000, spacing / 4);
}

/**
 * @requires !Number.isNaN(centerMs)
 * @ensures keyOrCenter: result === centerMs || result === keyMs
 * @ensures notLater: result <= centerMs
 * @ensures nearby: implies(toleranceMs >= 0 && result !== centerMs, centerMs - result <= toleranceMs)
 * @ensures noKeyframe: implies(keyMs === undefined, result === centerMs)
 */
export function filmstripRepresentativeTime(
	centerMs: number,
	keyMs: number | undefined,
	toleranceMs: number,
) {
	return keyMs !== undefined && keyMs >= 0 && keyMs <= centerMs && centerMs - keyMs <= toleranceMs
		? keyMs
		: centerMs;
}
