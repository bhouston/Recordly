import {
	ANNOTATION_ROW_ID,
	ANNOTATION_ROW_PREFIX,
	AUDIO_ROW_ID,
	AUDIO_ROW_PREFIX,
} from "./constants";

/**
 * @requires trackIndex <= 1000000 && !Number.isNaN(trackIndex)
 * @ensures firstTrack: implies(trackIndex <= 0, result === "row-annotation-0")
 * @ensures prefix: result.startsWith("row-annotation-")
 */
export function getAnnotationTrackRowId(trackIndex: number) {
	return `${ANNOTATION_ROW_ID}-${Math.max(0, Math.floor(trackIndex))}`;
}

/**
 * @ensures base: implies(rowId === "row-annotation", result)
 * @ensures track: implies(rowId === "row-annotation-3", result)
 * @ensures otherRow: implies(!rowId.startsWith("row-annotation"), !result)
 */
export function isAnnotationTrackRowId(rowId: string) {
	return rowId === ANNOTATION_ROW_ID || rowId.startsWith(ANNOTATION_ROW_PREFIX);
}

/**
 * @ensures notNegative: result >= 0
 * @ensures base: implies(rowId === "row-annotation", result === 0)
 */
export function getAnnotationTrackIndex(rowId: string) {
	if (rowId === ANNOTATION_ROW_ID) {
		return 0;
	}

	const parsed = Number.parseInt(rowId.slice(ANNOTATION_ROW_PREFIX.length), 10);
	return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

/**
 * @requires trackIndex <= 1000000 && !Number.isNaN(trackIndex)
 * @ensures firstTrack: implies(trackIndex <= 0, result === "row-audio-0")
 * @ensures prefix: result.startsWith("row-audio-")
 */
export function getAudioTrackRowId(trackIndex: number) {
	return `${AUDIO_ROW_PREFIX}${Math.max(0, Math.floor(trackIndex))}`;
}

/**
 * @ensures base: implies(rowId === "row-audio", result)
 * @ensures track: implies(rowId === "row-audio-3", result)
 * @ensures otherRow: implies(!rowId.startsWith("row-audio"), !result)
 */
export function isAudioTrackRowId(rowId: string) {
	return rowId === AUDIO_ROW_ID || rowId.startsWith(AUDIO_ROW_PREFIX);
}

/**
 * @ensures notNegative: result >= 0
 * @ensures base: implies(rowId === "row-audio", result === 0)
 */
export function getAudioTrackIndex(rowId: string) {
	if (rowId === AUDIO_ROW_ID) {
		return 0;
	}

	const parsed = Number.parseInt(rowId.slice(AUDIO_ROW_PREFIX.length), 10);
	return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}
