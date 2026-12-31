import { clampMediaTimeToDuration } from "@/lib/mediaTiming";

const HAVE_CURRENT_DATA_READY_STATE = 2;

/**
 * Standalone uploads follow the project clock. Paired captures follow screen edits.
 * @ensures result === (loop === true ? timelineSeconds : sourceSeconds) || Number.isNaN(result)
 */
export function webcamReferenceSeconds(
	loop: boolean | undefined,
	sourceSeconds: number,
	timelineSeconds: number,
): number {
	return loop ? timelineSeconds : sourceSeconds;
}

/**
 * Maps the editor timeline time to the corresponding webcam media timestamp,
 * accounting for the webcam start offset and whether the footage repeats.
 * @requires Number.isFinite(currentTime)
 * @requires implies(typeof timeOffsetMs === "number", !Number.isFinite(timeOffsetMs) || Math.abs(timeOffsetMs) <= 1e12)
 * @requires Math.abs(currentTime) <= 1e12
 * @ensures notNegative: result >= 0
 * @ensures withinFootage: implies(webcamDuration !== undefined && webcamDuration !== null && Number.isFinite(webcamDuration) && webcamDuration >= 0, result <= webcamDuration)
 * @ensures beforeStart: implies(currentTime <= 0 && (timeOffsetMs === undefined || timeOffsetMs === null || timeOffsetMs >= 0), result === 0)
 */
export function getWebcamMediaTargetTimeSeconds({
	currentTime,
	webcamDuration,
	timeOffsetMs,
	loop,
}: {
	currentTime: number;
	webcamDuration?: number | null;
	timeOffsetMs?: number | null;
	loop?: boolean;
}): number {
	const safeOffsetMs = Number.isFinite(timeOffsetMs) ? (timeOffsetMs ?? 0) : 0;
	const shiftedTime = currentTime - safeOffsetMs / 1000;
	if (loop && webcamDuration != null && Number.isFinite(webcamDuration) && webcamDuration > 0) {
		return Math.max(0, shiftedTime) % webcamDuration;
	}
	return clampMediaTimeToDuration(shiftedTime, webcamDuration);
}

export const getWebcamPreviewTargetTimeSeconds = getWebcamMediaTargetTimeSeconds;

/**
 * Older projects only identify recorded webcam footage by its paired filename.
 * @ensures noVideo: implies(videoPath === null || videoPath === "", !result)
 * @ensures noWebcam: implies(webcamPath === null || webcamPath === "", !result)
 * @ensures recordedTogether: implies(timeOffsetMs !== 0, !result)
 * @ensures sameFile: implies(videoPath === webcamPath, !result)
 */
export function shouldLoopWebcamSource(
	videoPath: string | null,
	webcamPath: string | null,
	timeOffsetMs = 0,
): boolean {
	if (!videoPath || !webcamPath || timeOffsetMs !== 0) return false;
	const stem = (path: string) => path.replace(/\\/g, "/").replace(/\.[^./]+$/, "");
	const filename = (path: string) => path.slice(path.lastIndexOf("/") + 1);
	const videoStem = stem(videoPath);
	const webcamStem = stem(webcamPath);
	// iOS pairs use the session directory name because the movie stem can change after muxing.
	const directory = videoStem.slice(0, videoStem.lastIndexOf("/"));
	const sessionName = filename(directory);
	if (
		sessionName.startsWith("ios-") &&
		(filename(videoStem) === "source-video" || filename(videoStem) === "recording") &&
		(webcamStem === `${directory}/${sessionName}-webcam` ||
			webcamStem === `${directory}/${sessionName}-recovered-webcam`)
	)
		return false;
	return webcamStem !== videoStem && filename(webcamStem) !== `${filename(videoStem)}-webcam`;
}

/**
 * @ensures seeking: implies(isSeeking, !result)
 * @ensures notReady: implies(readyState < 2, !result)
 * @ensures equalTimes: implies(readyState >= 2 && !isSeeking && currentTime === targetTime && Number.isFinite(currentTime) && toleranceSeconds >= 0, result)
 * @ensures close: implies(result, Math.abs(currentTime - targetTime) <= toleranceSeconds)
 */
export function isWebcamMediaSynchronized({
	currentTime,
	targetTime,
	readyState,
	isSeeking,
	toleranceSeconds = 0.12,
}: {
	currentTime: number;
	targetTime: number;
	readyState: number;
	isSeeking: boolean;
	toleranceSeconds?: number;
}): boolean {
	return (
		readyState >= HAVE_CURRENT_DATA_READY_STATE &&
		!isSeeking &&
		Math.abs(currentTime - targetTime) <= toleranceSeconds
	);
}

/**
 * Decides whether the webcam media element needs a corrective seek for the
 * current preview frame, while avoiding repeated seeks during active media seeks.
 * @ensures notWhileSeeking: implies(isSeeking, !result)
 * @ensures reached: implies(webcamCurrentTime === desiredTime && previousTimelineTime === timelineTime && Number.isFinite(desiredTime) && Number.isFinite(timelineTime), !result)
 * @ensures firstFrame: implies(!isSeeking && previousTimelineTime === null && desiredTime !== 0, result)
 * @ensures backToStart: implies(!isSeeking && desiredTime === 0, result === (webcamCurrentTime !== 0))
 * @ensures fixesDrift: implies(!isSeeking && Math.abs(webcamCurrentTime - desiredTime) > 0.35, result || desiredTime === 0)
 */
export function shouldSeekWebcamMedia({
	desiredTime,
	isPlaying,
	isSeeking,
	previousTimelineTime,
	timelineTime,
	webcamCurrentTime,
}: {
	desiredTime: number;
	isPlaying: boolean;
	isSeeking: boolean;
	previousTimelineTime: number | null;
	timelineTime: number;
	webcamCurrentTime: number;
}): boolean {
	if (isSeeking) {
		return false;
	}

	if (desiredTime === 0) return webcamCurrentTime !== 0;

	const timelineJumped =
		previousTimelineTime === null || Math.abs(timelineTime - previousTimelineTime) > 0.25;
	const driftThreshold = isPlaying ? 0.35 : 0.01;

	return timelineJumped || Math.abs(webcamCurrentTime - desiredTime) > driftThreshold;
}

/** Missing ranges means an original recording; an empty list means no webcam frames. */
export function isWebcamVisibleAtTime(
	webcam:
		| { hideAfterMs?: number; visibleRanges?: { startMs: number; endMs: number }[] }
		| undefined,
	sourceMs: number,
	timelineMs: number,
): boolean {
	// The inspector stores whole milliseconds, even when paused on a fractional frame.
	if (webcam?.hideAfterMs !== undefined && Math.round(timelineMs) >= webcam.hideAfterMs)
		return false;
	return (
		!webcam?.visibleRanges ||
		webcam.visibleRanges.some(({ startMs, endMs }) => sourceMs >= startMs && sourceMs < endMs)
	);
}
