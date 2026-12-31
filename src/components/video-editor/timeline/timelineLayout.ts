export const TIMELINE_AXIS_HEIGHT_PX = 36;
export const TIMELINE_ROW_MIN_HEIGHT_PX = 32;
export const TIMELINE_CLIP_ROW_HEIGHT_PX = TIMELINE_ROW_MIN_HEIGHT_PX * 2;
export const TIMELINE_COMPACT_TRACK_LIMIT = 4;
export const TIMELINE_PANEL_BOTTOM_PADDING_PX = 16;

/**
 * @ensures wholeCount: Number.isInteger(result) && result >= 0
 * @ensures invalid: implies(!Number.isFinite(rowCount) || rowCount < 1, result === 0)
 * @ensures keepsCount: implies(Number.isInteger(rowCount) && rowCount >= 0, result === rowCount)
 * @ensures roundsDown: implies(rowCount <= 1000000 && rowCount >= 0, result <= rowCount && result > rowCount - 1)
 */
function normalizeRowCount(rowCount: number) {
	if (!Number.isFinite(rowCount)) {
		return 0;
	}

	return Math.max(0, Math.floor(rowCount));
}

/**
 * @requires rowCount <= 1000000 || !Number.isFinite(rowCount)
 * @ensures noRows: implies(rowCount < 1, result === 0)
 * @ensures oneRow: implies(rowCount === 1, result === 66)
 * @ensures twoRows: implies(rowCount === 2, result === 132)
 * @ensures fourRows: implies(rowCount === 4, result === 168)
 * @ensures fiveRows: implies(rowCount === 5, result === 202)
 * @ensures notNegative: result >= 0
 * @ensures upToFour: implies(rowCount <= 4, result <= 168)
 */
export function getTimelineRowsMinHeightPx(rowCount: number) {
	const count = normalizeRowCount(rowCount);
	// Two lanes fit at full height. With more lanes, only the last hovered track is full height.
	return count
		? TIMELINE_CLIP_ROW_HEIGHT_PX +
				(count === 2 ? 2 : count - 1) * TIMELINE_ROW_MIN_HEIGHT_PX +
				count * 2
		: 0;
}

/**
 * @requires rowCount <= 1000000 || !Number.isFinite(rowCount)
 * @ensures axisOnly: implies(rowCount < 1, result === 36)
 * @ensures fourRows: implies(rowCount === 4, result === 204)
 * @ensures fiveRows: implies(rowCount === 5, result === 238)
 * @ensures atLeastAxis: result >= 36
 * @ensures upToFour: implies(rowCount <= 4, result <= 204)
 */
export function getTimelineContentMinHeightPx(rowCount: number) {
	return TIMELINE_AXIS_HEIGHT_PX + getTimelineRowsMinHeightPx(rowCount);
}

/**
 * @requires rowCount <= 1000000 || !Number.isFinite(rowCount)
 * @ensures minimum: result >= 188
 * @ensures limited: implies(rowCount >= 4 && Number.isFinite(rowCount), result === 220)
 * @ensures fourTracksAtMost: result <= 220
 */
export function getCompactTimelineMinHeightPx(rowCount: number) {
	const compactRowCount = Math.min(TIMELINE_COMPACT_TRACK_LIMIT, normalizeRowCount(rowCount));
	return Math.max(
		188,
		getTimelineContentMinHeightPx(compactRowCount) + TIMELINE_PANEL_BOTTOM_PADDING_PX,
	);
}
