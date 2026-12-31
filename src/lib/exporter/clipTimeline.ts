import { type ClipRegion, getClipSourceStartMs } from "@/components/video-editor/types";

/**
 * Trim-only native paths concatenate source ranges; they cannot place clips.
 * @requires clips === undefined || clips.every((clip) => Number.isFinite(clip.startMs))
 * @ensures noClips: implies(clips === undefined, !result)
 * @ensures several: implies(clips !== undefined && clips.length !== 1, result)
 * @ensures moved: implies(clips !== undefined && clips.length === 1 && clips[0].startMs !== 0, result)
 * @ensures otherSpeed: implies(clips !== undefined && clips.length === 1 && clips[0].speed !== 1, result)
 */
export function requiresClipTimelineRendering(clips?: ClipRegion[]): boolean {
	if (!clips) return false;
	return (
		clips.length !== 1 ||
		clips[0].startMs !== 0 ||
		getClipSourceStartMs(clips[0]) !== 0 ||
		clips[0].speed !== 1
	);
}
