import type { ExportEncodeBackend, ExportEncodingMode } from "./types";

const DEFAULT_ENCODING_MODE = "balanced";
type WebCodecsLatencyMode = "quality" | "realtime";
const BASELINE_PIXELS_PER_SECOND = 1280 * 720 * 60;

const LATENCY_MODE_PREFERENCES: Record<ExportEncodingMode, readonly WebCodecsLatencyMode[]> = {
	fast: ["realtime", "quality"],
	balanced: ["realtime", "quality"],
	quality: ["quality", "realtime"],
};

const TARGET_QUEUE_SECONDS: Record<ExportEncodingMode, number> = {
	fast: 1.25,
	balanced: 2,
	quality: 2.4,
};

const MIN_QUEUE_LIMIT: Record<ExportEncodingMode, number> = {
	fast: 36,
	balanced: 72,
	quality: 96,
};

const MAX_QUEUE_LIMIT: Record<ExportEncodingMode, number> = {
	fast: 96,
	balanced: 120,
	quality: 180,
};

const KEYFRAME_INTERVAL_SECONDS: Record<ExportEncodingMode, number> = {
	fast: 4,
	balanced: 3,
	quality: 2.5,
};

/**
 * @ensures given: implies(encodingMode !== undefined, result === encodingMode)
 * @ensures fallback: implies(encodingMode === undefined, result === "balanced")
 */
function normalizeEncodingMode(encodingMode?: ExportEncodingMode): ExportEncodingMode {
	return encodingMode ?? DEFAULT_ENCODING_MODE;
}

/**
 * @requires min <= max
 * @ensures inRange: implies(!Number.isNaN(value), result >= min && result <= max)
 * @ensures keepsInside: implies(min <= value && value <= max, result === value)
 * @ensures low: implies(value < min, result === min)
 * @ensures high: implies(value > max, result === max)
 */
function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

/**
 * @ensures atLeastOne: result >= 1
 * @ensures given: implies(hardwareConcurrency === 8, result === 8)
 */
function getEffectiveHardwareConcurrency(hardwareConcurrency?: number): number {
	if (typeof hardwareConcurrency === "number" && Number.isFinite(hardwareConcurrency)) {
		return Math.max(1, Math.floor(hardwareConcurrency));
	}

	if (
		typeof navigator !== "undefined" &&
		typeof navigator.hardwareConcurrency === "number" &&
		Number.isFinite(navigator.hardwareConcurrency)
	) {
		return Math.max(1, Math.floor(navigator.hardwareConcurrency));
	}

	return 8;
}

/**
 * @requires width <= 100000 && height <= 100000 && frameRate <= 1000
 * @ensures baseline: implies(width === 1280 && height === 720 && frameRate === 60, result === 1)
 * @ensures fullHd: implies(width === 1920 && height === 1080 && frameRate === 60, result === 2.25)
 */
function getRelativePixelRate(width: number, height: number, frameRate: number): number {
	return (
		(Math.max(1, width) * Math.max(1, height) * Math.max(1, frameRate)) /
		BASELINE_PIXELS_PER_SECOND
	);
}

export interface ExportBackpressureProfile {
	name: string;
	maxEncodeQueue: number;
	maxDecodeQueue: number;
	maxPendingFrames: number;
	maxInFlightNativeWrites: number;
}

interface ExportBackpressureProfileOptions {
	latencyMode?: WebCodecsLatencyMode;
	encodeBackend: ExportEncodeBackend;
	width: number;
	height: number;
	frameRate: number;
	encodingMode?: ExportEncodingMode;
	hardwareConcurrency?: number;
}

export function getPreferredWebCodecsLatencyModes(
	encodingMode?: ExportEncodingMode,
): readonly WebCodecsLatencyMode[] {
	return LATENCY_MODE_PREFERENCES[normalizeEncodingMode(encodingMode)];
}

export function getWebCodecsEncodeQueueLimit(
	frameRate: number,
	encodingMode?: ExportEncodingMode,
): number {
	const resolvedEncodingMode = normalizeEncodingMode(encodingMode);
	const targetLimit = Math.round(frameRate * TARGET_QUEUE_SECONDS[resolvedEncodingMode]);

	return clamp(
		targetLimit,
		MIN_QUEUE_LIMIT[resolvedEncodingMode],
		MAX_QUEUE_LIMIT[resolvedEncodingMode],
	);
}

/**
 * @requires frameRate === 24 || frameRate === 30 || frameRate === 60
 * @ensures fast: implies(encodingMode === "fast" && frameRate === 30, result === 120)
 * @ensures byDefault: implies(encodingMode === undefined && frameRate === 30, result === 90)
 */
export function getWebCodecsKeyFrameInterval(
	frameRate: number,
	encodingMode?: ExportEncodingMode,
): number {
	const resolvedEncodingMode = normalizeEncodingMode(encodingMode);
	return Math.max(1, Math.round(frameRate * KEYFRAME_INTERVAL_SECONDS[resolvedEncodingMode]));
}

// A single 4K RGBA surface costs ~32 MiB before the decoder and GPU copies.
// Keep space for frame reordering on quality and native H.264 encoders.
/**
 * @ensures definition: result === (width * height >= 8294400)
 */
function isUhdExport({ width, height }: { width: number; height: number }): boolean {
	return width * height >= 3840 * 2160;
}

/**
 * @ensures uhd: implies(size.width === 3840 && size.height === 2160, result === 16)
 * @ensures fullHd: implies(size.width === 1920 && size.height === 1080, result === 64)
 */
export function getNativeH264QueueLimit(size: { width: number; height: number }): number {
	return isUhdExport(size) ? 16 : 64;
}

export function getExportBackpressureProfile(
	options: ExportBackpressureProfileOptions,
): ExportBackpressureProfile {
	if (isUhdExport(options)) {
		const native = options.encodeBackend === "ffmpeg";
		return {
			name: native ? "breeze-uhd" : "webcodecs-uhd",
			maxEncodeQueue: native
				? getNativeH264QueueLimit(options)
				: options.encodingMode === "quality" || options.latencyMode === "quality"
					? 16
					: 6,
			maxDecodeQueue: 4,
			maxPendingFrames: 4,
			maxInFlightNativeWrites: native ? 2 : 1,
		};
	}
	const hardwareConcurrency = getEffectiveHardwareConcurrency(options.hardwareConcurrency);
	const relativePixelRate = getRelativePixelRate(
		options.width,
		options.height,
		options.frameRate,
	);
	const isLowCoreSystem = hardwareConcurrency <= 4;
	const isHighCoreSystem = hardwareConcurrency >= 8;
	const isHeavyWorkload = relativePixelRate >= 1.5;
	const isExtremeWorkload = relativePixelRate >= 3;
	const maxEncodeQueue = getWebCodecsEncodeQueueLimit(options.frameRate, options.encodingMode);

	if (options.encodeBackend === "ffmpeg") {
		if (isLowCoreSystem || isExtremeWorkload) {
			return {
				name: "breeze-conservative",
				maxEncodeQueue,
				maxDecodeQueue: 8,
				maxPendingFrames: 16,
				maxInFlightNativeWrites: 2,
			};
		}

		if (isHighCoreSystem && !isHeavyWorkload) {
			return {
				name: "breeze-balanced-plus",
				maxEncodeQueue,
				maxDecodeQueue: 14,
				maxPendingFrames: 40,
				maxInFlightNativeWrites: 8,
			};
		}

		return {
			name: "breeze-balanced",
			maxEncodeQueue,
			maxDecodeQueue: 12,
			maxPendingFrames: 28,
			maxInFlightNativeWrites: 4,
		};
	}

	if (isLowCoreSystem || isExtremeWorkload) {
		return {
			name: "webcodecs-conservative",
			maxEncodeQueue,
			maxDecodeQueue: 8,
			maxPendingFrames: 20,
			maxInFlightNativeWrites: 1,
		};
	}

	if (isHighCoreSystem && !isHeavyWorkload) {
		return {
			name: "webcodecs-balanced-plus",
			maxEncodeQueue,
			maxDecodeQueue: 12,
			maxPendingFrames: 32,
			maxInFlightNativeWrites: 1,
		};
	}

	return {
		name: "webcodecs-balanced",
		maxEncodeQueue,
		maxDecodeQueue: 10,
		maxPendingFrames: 24,
		maxInFlightNativeWrites: 1,
	};
}
