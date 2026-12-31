export const MAX_IN_MEMORY_EXPORT_BYTES = 0x7fffffff;

/**
 * @ensures result === extension.trim().toLowerCase()
 */
export function normalizeExportExtension(extension: string): string {
	return extension.trim().toLowerCase();
}

/**
 * @ensures twoGigabytes: implies(byteLength >= 2147483648, result)
 * @ensures fits: implies(byteLength <= 2147483647, !result)
 */
export function isExportTooLargeForInMemorySave(byteLength: number): boolean {
	return byteLength > MAX_IN_MEMORY_EXPORT_BYTES;
}

/**
 * @ensures tooLarge: implies(blobSize >= 2147483648, !result)
 * @ensures mp4StaysOnDisk: implies(hasExportStreamApi && extension === "mp4", !result)
 * @ensures noStreamApi: implies(!hasExportStreamApi && blobSize <= 2147483647, result)
 */
export function canUseInMemoryExportSaveFallback({
	blobSize,
	extension,
	hasExportStreamApi,
}: {
	blobSize: number;
	extension: string;
	hasExportStreamApi: boolean;
}): boolean {
	if (isExportTooLargeForInMemorySave(blobSize)) {
		return false;
	}

	// In Electron, MP4 exports should stay on the temp-file path. If that path
	// failed, silently falling back to ArrayBuffer reintroduces the >2 GiB crash.
	if (hasExportStreamApi && normalizeExportExtension(extension) === "mp4") {
		return false;
	}

	return true;
}

/**
 * @ensures namesReason: implies(blobSize >= 2147483648, result.includes("too large"))
 * @ensures asksToRetry: result.endsWith(".") && result.startsWith("The ")
 */
export function describeBlockedInMemoryExportSave({
	blobSize,
	extension,
}: {
	blobSize: number;
	extension: string;
}): string {
	const normalizedExtension = normalizeExportExtension(extension) || "export";
	if (isExportTooLargeForInMemorySave(blobSize)) {
		return `The ${normalizedExtension.toUpperCase()} export is too large to save through the legacy in-memory path. Please retry the export so Recordly can save it through the temp-file streaming path.`;
	}

	return `The ${normalizedExtension.toUpperCase()} export could not be saved through the temp-file streaming path, and Recordly will not fall back to the legacy in-memory path for MP4 exports. Please retry the export.`;
}
