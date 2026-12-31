import type { ExportEncodingMode, ExportMp4FrameRate, ExportQuality } from "./types";

const MIN_MP4_BITRATE = 2_000_000;
const REFERENCE_FRAME_RATE = 30;
const HD_PIXELS = 1280 * 720;
const FULL_HD_PIXELS = 1920 * 1080;
const UHD_PIXELS = 3840 * 2160;
const QUALITY_BITS_PER_PIXEL_PER_FRAME = 0.3;

/**
 * @requires startPixels < endPixels && Math.abs(startPixels) <= 1e12 && Math.abs(endPixels) <= 1e12
 * @requires startBitrate >= 0 && startBitrate <= endBitrate && endBitrate <= 1e9
 * @ensures definition: result === Math.round(startBitrate + (endBitrate - startBitrate) * Math.max(0, Math.min(1, (totalPixels - startPixels) / (endPixels - startPixels)))) || Number.isNaN(result)
 */
function interpolateBitrate(
	totalPixels: number,
	startPixels: number,
	endPixels: number,
	startBitrate: number,
	endBitrate: number,
): number {
	const progress = Math.max(
		0,
		Math.min(1, (totalPixels - startPixels) / (endPixels - startPixels)),
	);
	return Math.round(startBitrate + (endBitrate - startBitrate) * progress);
}

/**
 * @ensures qualityIsFull: implies(encodingMode === "quality", result === 1)
 * @ensures fastIsSmallest: implies(encodingMode === "fast", result === 0.5)
 * @ensures balancedBetween: implies(encodingMode === "balanced", result > 0.5 && result < 1)
 */
export function getEncodingModeBitrateMultiplier(encodingMode: ExportEncodingMode): number {
	switch (encodingMode) {
		case "fast":
			return 0.5;
		case "quality":
			return 1;
		case "balanced":
		default:
			return 0.8;
	}
}

/**
 * @requires width > 0 && height > 0 && width <= 100000 && height <= 100000
 * @ensures hd: implies(width === 1280 && height === 720, result === 8000000)
 * @ensures fullHd: implies(width === 1920 && height === 1080, result === 12000000)
 * @ensures uhd: implies(width === 3840 && height === 2160, result === 45000000)
 */
export function getSourceQualityBitrate(width: number, height: number): number {
	const totalPixels = width * height;
	if (totalPixels <= HD_PIXELS) {
		return 8_000_000;
	}
	if (totalPixels <= FULL_HD_PIXELS) {
		return 12_000_000;
	}
	if (totalPixels >= UHD_PIXELS) {
		return 45_000_000;
	}
	return interpolateBitrate(totalPixels, FULL_HD_PIXELS, UHD_PIXELS, 12_000_000, 45_000_000);
}

/**
 * @requires width > 0 && height > 0 && width <= 16384 && height <= 16384
 * @ensures fullHd: implies(width === 1920 && height === 1080, result === (quality === "source" ? 12000000 : 8000000))
 * @ensures uhd: implies(width === 3840 && height === 2160, result === (quality === "source" ? 45000000 : 35000000))
 */
function getBaseMp4ExportBitrate(width: number, height: number, quality: ExportQuality): number {
	if (quality === "source") {
		return getSourceQualityBitrate(width, height);
	}

	const totalPixels = width * height;
	if (totalPixels <= HD_PIXELS) {
		return 5_000_000;
	}
	if (totalPixels <= FULL_HD_PIXELS) {
		return 8_000_000;
	}
	if (totalPixels >= UHD_PIXELS) {
		return 35_000_000;
	}
	return interpolateBitrate(totalPixels, FULL_HD_PIXELS, UHD_PIXELS, 8_000_000, 35_000_000);
}

/**
 * @ensures reference: implies(frameRate <= 30, result === 1)
 * @ensures lessThanDouble: implies(frameRate === 60, result > 1 && result < 2)
 */
function getFrameRateBitrateMultiplier(frameRate: ExportMp4FrameRate): number {
	// Repeated screen content at 60 FPS does not need twice the bitrate of 30 FPS.
	return Math.sqrt(Math.max(1, frameRate / REFERENCE_FRAME_RATE));
}

export function getMp4ExportBitrate(options: {
	width: number;
	height: number;
	frameRate: ExportMp4FrameRate;
	quality: ExportQuality;
	encodingMode: ExportEncodingMode;
	useModernNativeStaticLayout?: boolean;
}): number {
	const requestedBitrate = Math.round(
		getBaseMp4ExportBitrate(options.width, options.height, options.quality) *
			getFrameRateBitrateMultiplier(options.frameRate) *
			getEncodingModeBitrateMultiplier(options.encodingMode),
	);

	// Balanced follows the delivery budget above. Applying a second pixel-per-frame
	// floor here inflated 1080p/60 output from ~9 Mbps to ~22 Mbps regardless of content.
	// Explicit Quality mode retains its larger detail budget for demanding footage.
	const qualityBitrate =
		options.encodingMode === "quality"
			? Math.round(
					options.width *
						options.height *
						options.frameRate *
						QUALITY_BITS_PER_PIXEL_PER_FRAME,
				)
			: 0;
	return Math.max(MIN_MP4_BITRATE, requestedBitrate, qualityBitrate);
}
