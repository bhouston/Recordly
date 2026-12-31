type CaptureSource = { id?: string; sourceType?: string } | null | undefined;

/**
 * @ensures missing: implies(source === null || source === undefined, !result)
 * @ensures byType: implies(source !== null && source !== undefined && source.sourceType === "window", result)
 * @ensures byId: implies(source !== null && source !== undefined && source.id === "window:12:0", result)
 */
export function isWindowCaptureSource(source: CaptureSource): boolean {
	return source?.sourceType === "window" || source?.id?.startsWith("window:") === true;
}

/**
 * @ensures missing: implies(source === null || source === undefined, !result)
 * @ensures byType: implies(source !== null && source !== undefined && source.sourceType === "area", result)
 * @ensures byId: implies(source !== null && source !== undefined && source.id === "area:1", result)
 */
export function isAreaCaptureSource(source: CaptureSource): boolean {
	return source?.sourceType === "area" || source?.id?.startsWith("area:") === true;
}

// Browser capture cannot preserve the bounds of a fixed Windows recording.
/**
 * @ensures missing: implies(source === null || source === undefined, !result)
 * @ensures window: implies(source !== null && source !== undefined && source.sourceType === "window", result)
 * @ensures area: implies(source !== null && source !== undefined && source.sourceType === "area", result)
 */
export function isFixedRegionSource(source: CaptureSource): boolean {
	return isWindowCaptureSource(source) || isAreaCaptureSource(source);
}
