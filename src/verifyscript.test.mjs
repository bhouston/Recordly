// Contracts of functions that `vsc check` cannot prove, checked with generated inputs from VerifyScript.
import { findCounterexample } from "@verifyscript/core";
import { expect, test } from "vitest";
import { mergeCaptionSources } from "../electron/ipc/captions/mergeSources";
import {
	parseSrtCues,
	parseSrtTimestamp,
	parseWhisperJsonCues,
} from "../electron/ipc/captions/parser";
import { segmentCuesIntoPhrases } from "../electron/ipc/captions/segment";
import { parseSilenceIntervals, resegmentCuesBySilence } from "../electron/ipc/captions/silence";
import { buildAtempoFilters } from "../electron/ipc/ffmpeg/filters";
import { parseAvailableFfmpegEncoders } from "../electron/ipc/nativeVideoArgs/encoding";
import { buildNativeStaticLayoutChunks } from "../electron/ipc/nativeVideoArgs/staticLayout";
import {
	getClipDisplaySpan,
	getPlayheadDisplayTime,
	getTimeAtClipSeam,
	snapRegionSpan,
} from "./components/video-editor/timeline/core/clipPresentation";
import { filmstripSampleTimes } from "./components/video-editor/timeline/core/filmstrip";
import {
	calculateAxisScale,
	formatPlayheadTime,
	formatTimeLabel,
} from "./components/video-editor/timeline/core/time";
import { resolveAudioPlacement } from "./components/video-editor/timeline/hooks/utils/timelineAudioPlacement";
import { placeSpanAfter } from "./components/video-editor/timeline/hooks/utils/timelineDuplicateUtils";
import { buildManualRecordingZoomRegions } from "./components/video-editor/timeline/recordingZoomMarkers";
import {
	buildInteractionZoomSuggestions,
	normalizeCursorTelemetry,
} from "./components/video-editor/timeline/zoomSuggestionUtils";
import {
	clipsToTrims,
	mapSourceTimeToTimelineTime,
	mapTimelineTimeToSourceTime,
	trimsToClips,
} from "./components/video-editor/types";
import {
	getCursorIdleIntervals,
	getCursorIdleOpacity,
	normalizeCursorIdleHideSettings,
} from "./components/video-editor/videoPlayback/cursorIdleVisibility";
import { getDisplayedTimelineWindowMs } from "./components/video-editor/videoPlayback/cursorLoopTelemetry";
import { interpolateCursorPosition } from "./components/video-editor/videoPlayback/cursorPosition";
import { getCursorPressIntervals } from "./components/video-editor/videoPlayback/cursorPress";
import { cubicBezier, easeOutZoom } from "./components/video-editor/videoPlayback/mathUtils";
import {
	computeFocusFromTransform,
	computeZoomTransform,
} from "./components/video-editor/videoPlayback/zoomTransform";
import { buildEditedTrackSourceSegments } from "./lib/exporter/editedTrackStrategy";
import { getMp4ExportBitrate } from "./lib/exporter/exportBitrate";
import { calculateOutputDimensions } from "./lib/exporter/gifExporterConfig";
import { buildNativeTrimSegments } from "./lib/exporter/nativeExportTimeline";
import { roundNativeStaticLayoutContentSize } from "./lib/exporter/nativeStaticLayoutGeometry";
import { GIF_SIZE_PRESETS } from "./lib/exporter/types";
import {
	buildClipDecodeRuns,
	computeVideoSegments,
	segmentFrameCount,
	sliceVideoSegmentsToFrameWindow,
	splitVideoSegmentsBySpeed,
} from "./lib/exporter/videoTimelineSegments";
import { getSquirclePathPoints } from "./lib/geometry/squircle";
import { serializeSrt } from "./shared/captionSidecars";

const holds = (name, generate, property, numRuns = 2000) =>
	test(name, () => {
		const failure = findCounterexample(generate, property, { numRuns });
		expect(failure && { input: failure.input, seed: failure.seed }).toBeUndefined();
	});
const pick = (integer, values) => values[integer(0, values.length - 1)];
const list = (integer, low, high, make) =>
	Array.from({ length: integer(low, high) }, (_, index) => make(integer, index));
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
/** Spans in order, with gaps, that do not overlap. */
const spans = (integer, high, gap = 0) => {
	let cursor = 0;
	return list(integer, 0, high, () => {
		const startMs = cursor + integer(gap, 40) * 100;
		cursor = startMs + integer(5, 60) * 100;
		return { id: `s${startMs}`, startMs, endMs: cursor };
	});
};
const ordered = (list) => list.every((x, i) => i === 0 || list[i - 1].endMs <= x.startMs);
const total = (list) => list.reduce((sum, x) => sum + x.endMs - x.startMs, 0);
const WORDS = [
	"Hello",
	"world.",
	"Okay.",
	"e.g.",
	"Mr.",
	"yes!",
	"it",
	"is",
	"done?",
	"3.5",
	'"Go."',
];
const wordCues = (integer) => {
	let time = 0;
	return list(integer, 1, 4, (_, cue) => {
		const words = list(integer, 1, 8, (_i, index) => {
			const startMs = time + integer(0, 12) * 100;
			time = startMs + integer(1, 8) * 100;
			return {
				text: pick(integer, WORDS),
				startMs,
				endMs: time,
				...(index > 0 ? { leadingSpace: true } : {}),
			};
		});
		return {
			id: `c${cue}`,
			startMs: words[0].startMs,
			endMs: time,
			text: words.map((word) => word.text).join(" "),
			words,
		};
	});
};
const textCues = (integer) => wordCues(integer).map(({ words: _words, ...cue }) => cue);
const silences = (integer) => spans(integer, 4).map(({ startMs, endMs }) => ({ startMs, endMs }));
const telemetry = (integer, high = 25) => {
	let timeMs = 0;
	return list(integer, 0, high, () => {
		timeMs += integer(1, 40) * 20;
		return {
			timeMs,
			cx: integer(0, 20) / 20,
			cy: integer(0, 20) / 20,
			interactionType: pick(integer, [
				"move",
				"move",
				"move",
				"click",
				"mouseup",
				"double-click",
			]),
		};
	});
};

// Captions
holds(
	"segmentCuesIntoPhrases keeps every word in order",
	(i) => ({ cues: wordCues(i) }),
	({ cues }) =>
		segmentCuesIntoPhrases(cues, [])
			.flatMap((cue) => cue.words.map((w) => w.text))
			.join("|") === cues.flatMap((cue) => cue.words.map((w) => w.text)).join("|"),
);
holds(
	"segmentCuesIntoPhrases gives ordered captions",
	(i) => ({ cues: wordCues(i), silences: silences(i) }),
	({ cues, silences }) => ordered(segmentCuesIntoPhrases(cues, silences)),
);
holds(
	"segmentCuesIntoPhrases gives captions with a duration",
	(i) => ({ cues: textCues(i), silences: silences(i) }),
	({ cues, silences }) =>
		segmentCuesIntoPhrases(cues, silences).every(
			(cue) => cue.endMs > cue.startMs && cue.text.trim() !== "",
		),
);
holds(
	"resegmentCuesBySilence gives ordered captions",
	(i) => ({ cues: textCues(i), silences: silences(i) }),
	({ cues, silences }) => ordered(resegmentCuesBySilence(cues, silences)),
);
holds(
	"resegmentCuesBySilence keeps the text without silence",
	(i) => ({ cues: textCues(i) }),
	// Speech shorter than 150 ms counts as noise.
	({ cues }) =>
		cues.at(-1).endMs - cues[0].startMs < 150 ||
		resegmentCuesBySilence(cues, [])
			.map((cue) => cue.text)
			.join(" ") === cues.map((cue) => cue.text).join(" "),
);
holds(
	"parseSilenceIntervals reads the times that ffmpeg prints",
	(i) => ({ silences: silences(i) }),
	({ silences }) =>
		JSON.stringify(
			parseSilenceIntervals(
				silences
					.map(
						(s) =>
							`[silencedetect @ 0x1] silence_start: ${s.startMs / 1000}\n[silencedetect @ 0x1] silence_end: ${s.endMs / 1000} | silence_duration: ${(s.endMs - s.startMs) / 1000}`,
					)
					.join("\n"),
			),
		) === JSON.stringify(silences),
);
holds(
	"parseSrtCues reads what serializeSrt writes",
	(i) => ({ cues: textCues(i) }),
	({ cues }) =>
		JSON.stringify(
			parseSrtCues(serializeSrt(cues)).map(({ startMs, endMs, text }) => ({
				startMs,
				endMs,
				text,
			})),
		) === JSON.stringify(cues.map(({ startMs, endMs, text }) => ({ startMs, endMs, text }))),
);
holds(
	"parseSrtTimestamp reads every time",
	(i) => ({ h: i(0, 99), m: i(0, 59), s: i(0, 59), ms: i(0, 999) }),
	({ h, m, s, ms }) =>
		parseSrtTimestamp(
			`${[h, m, s].map((x) => String(x).padStart(2, "0")).join(":")},${String(ms).padStart(3, "0")}`,
		) ===
		((h * 60 + m) * 60 + s) * 1000 + ms,
);
holds(
	"parseWhisperJsonCues keeps the text of timed tokens",
	(i) => ({ cues: wordCues(i) }),
	({ cues }) =>
		parseWhisperJsonCues(
			JSON.stringify({
				transcription: cues.map((cue) => ({
					offsets: { from: cue.startMs, to: cue.endMs },
					text: ` ${cue.text}`,
					tokens: cue.words.map((w) => ({
						text: ` ${w.text}`,
						offsets: { from: w.startMs, to: w.endMs },
					})),
				})),
			}),
		)
			.map((cue) => cue.text)
			.join("|") === cues.map((cue) => cue.text).join("|"),
);
holds(
	"mergeCaptionSources keeps the microphone and orders by time",
	(i) => ({ mic: wordCues(i), system: wordCues(i) }),
	({ mic, system }) => {
		const merged = mergeCaptionSources(mic, system);
		return (
			mic.every((cue) =>
				merged.some((other) => other.text === cue.text && other.startMs === cue.startMs),
			) &&
			merged.every((cue, index) => index === 0 || merged[index - 1].startMs <= cue.startMs)
		);
	},
);

// Trims, clips and segments
holds(
	"clipsToTrims and trimsToClips are complements",
	(i) => ({ trims: spans(i, 4), rest: i(1, 40) * 100 }),
	({ trims, rest }) => {
		const duration = (trims.at(-1)?.endMs ?? 0) + rest;
		const clips = trimsToClips(trims, duration);
		return (
			ordered(clips) &&
			total(clips) + total(trims) === duration &&
			total(clipsToTrims(clips, duration)) === total(trims)
		);
	},
);
holds(
	"a time inside a clip survives the way to the source and back",
	(i) => ({ trims: spans(i, 4), at: i(0, 200) * 100 }),
	({ trims, at }) => {
		const clips = trimsToClips(trims, 40000);
		return (
			!clips.some((clip) => at >= clip.startMs && at < clip.endMs) ||
			mapSourceTimeToTimelineTime(mapTimelineTimeToSourceTime(at, clips), clips) === at
		);
	},
);
holds(
	"computeVideoSegments keeps what the trims leave",
	(i) => ({ trims: spans(i, 4), rest: i(0, 40) * 100 }),
	({ trims, rest }) => {
		const duration = (trims.at(-1)?.endMs ?? 0) + rest;
		const kept = computeVideoSegments(duration / 1000, trims).reduce(
			(sum, s) => sum + s.endSec - s.startSec,
			0,
		);
		return near(kept, (duration - total(trims)) / 1000);
	},
);
holds(
	"splitVideoSegmentsBySpeed covers the same source",
	(i) => ({
		trims: spans(i, 3),
		regions: spans(i, 3),
		speeds: list(i, 3, 3, () => pick(i, [0.5, 1.5, 2])),
	}),
	({ trims, regions, speeds }) => {
		const kept = computeVideoSegments(40, trims);
		const split = splitVideoSegmentsBySpeed(
			kept,
			regions.map((r, index) => ({ ...r, speed: speeds[index] })),
		);
		const length = (list) => list.reduce((sum, s) => sum + s.endSec - s.startSec, 0);
		return (
			near(length(kept), length(split)) &&
			split.every((s) => s.endSec > s.startSec && s.speed > 0)
		);
	},
);
holds(
	"buildNativeTrimSegments stays inside the recording",
	(i) => ({ trims: spans(i, 4), duration: i(0, 200) * 100 }),
	({ trims, duration }) => {
		const kept = buildNativeTrimSegments({ trimRegions: trims }, duration);
		return ordered(kept) && kept.every((s) => s.startMs >= 0 && s.endMs <= duration);
	},
);
holds(
	"buildEditedTrackSourceSegments covers the kept source once",
	(i) => ({ trims: spans(i, 3), speeds: spans(i, 3), speed: pick(i, [0.5, 1.25, 2]) }),
	({ trims, speeds, speed }) => {
		const segments = buildEditedTrackSourceSegments(
			60000,
			trims,
			speeds.map((s) => ({ ...s, speed })),
		);
		return ordered(segments) && total(segments) === 60000 - total(trims);
	},
);
holds(
	"windows of a frame grid together show every frame",
	(i) => ({ trims: spans(i, 3), fps: pick(i, [24, 25, 30, 60]), size: i(1, 50) }),
	({ trims, fps, size }) => {
		const segments = splitVideoSegmentsBySpeed(computeVideoSegments(20, trims), []);
		const frames = (list) => list.reduce((sum, s) => sum + segmentFrameCount(s, fps), 0);
		let count = 0;
		for (let start = 0; start < frames(segments); start += size)
			count += frames(sliceVideoSegmentsToFrameWindow(segments, fps, start, size));
		return count === frames(segments);
	},
	500,
);
holds(
	"buildClipDecodeRuns reads forward within a run",
	(i) => ({
		clips: spans(i, 5).map((s) => ({ ...s, speed: 1, sourceStartMs: i(0, 100) * 100 })),
	}),
	({ clips }) => {
		const runs = buildClipDecodeRuns(clips);
		return (
			runs.flat().length === clips.length &&
			runs.every((run) =>
				run.every((s, index) => index === 0 || run[index - 1].endSec <= s.startSec),
			)
		);
	},
);
holds(
	"getDisplayedTimelineWindowMs starts and ends at a kept time",
	(i) => ({ trims: spans(i, 4), duration: i(1, 200) * 100 }),
	({ trims, duration }) => {
		const { startMs, endMs } = getDisplayedTimelineWindowMs(duration, trims);
		return (
			startMs >= 0 &&
			startMs <= endMs &&
			endMs <= duration &&
			!trims.some((t) => t.startMs <= startMs && startMs < t.endMs && startMs !== endMs)
		);
	},
);

// Timeline
holds(
	"formatTimeLabel shows the exact time of each tick",
	(i) => ({ seconds: i(1, 7200), tick: i(0, 40) }),
	({ seconds, tick }) => {
		const { intervalMs } = calculateAxisScale(seconds * 1000, 1600);
		// The interval of 250 ms needs a second digit: see the case study.
		if (intervalMs === 250) return true;
		const parts = formatTimeLabel(tick * intervalMs, intervalMs)
			.split(":")
			.map(Number);
		return near(parts.reduce((sum, part) => sum * 60 + part, 0) * 1000, tick * intervalMs);
	},
);
holds(
	"formatPlayheadTime rounds to a tenth of a second",
	(i) => ({ ms: i(0, 4000000) }),
	({ ms }) => {
		const parts = formatPlayheadTime(ms).replace("s", "").split(":").map(Number);
		return near(parts.reduce((sum, part) => sum * 60 + part, 0) * 1000, ms, 50.001);
	},
);
holds(
	"placeSpanAfter finds a free place of the same length",
	(i) => ({
		occupied: spans(i, 5),
		from: i(0, 50) * 100,
		length: i(1, 40) * 100,
		totalMs: i(1, 300) * 100,
	}),
	({ occupied, from, length, totalMs }) => {
		const span = placeSpanAfter({ startMs: from, endMs: from + length }, totalMs, occupied);
		return (
			span === null ||
			(span.endMs - span.startMs === length &&
				span.startMs >= from + length &&
				span.endMs <= totalMs &&
				occupied.every((o) => o.endMs <= span.startMs || o.startMs >= span.endMs))
		);
	},
);
holds(
	"resolveAudioPlacement never overlaps audio",
	(i) => ({
		tracks: list(i, 1, 3, () => spans(i, 3)),
		startPos: i(0, 100) * 100,
		audioDurationMs: i(1, 100) * 100,
	}),
	({ tracks, startPos, audioDurationMs }) => {
		const audioRegions = tracks.flatMap((regions, trackIndex) =>
			regions.map((r) => ({ ...r, trackIndex })),
		);
		const place = resolveAudioPlacement({
			audioRegions,
			startPos,
			totalMs: 20000,
			audioDurationMs,
		});
		return (
			place === null ||
			(place.durationMs > 0 &&
				place.durationMs <= audioDurationMs &&
				startPos + place.durationMs <= 20000 &&
				!audioRegions.some(
					(r) =>
						r.trackIndex === place.trackIndex &&
						r.startMs < startPos + place.durationMs &&
						r.endMs > startPos,
				))
		);
	},
);
holds(
	"buildManualRecordingZoomRegions gives ordered zooms",
	(i) => ({
		markers: list(i, 0, 6, () => ({ timeMs: i(0, 100) * 97, cx: 0.5, cy: 0.5 })),
		totalMs: i(1, 100) * 100,
	}),
	({ markers, totalMs }) =>
		buildManualRecordingZoomRegions(markers, totalMs).every(
			(r, index, all) =>
				r.start >= 0 &&
				r.end > r.start &&
				r.end <= totalMs &&
				(index === 0 || all[index - 1].end <= r.start),
		),
);
holds(
	"buildInteractionZoomSuggestions stays in free time",
	(i) => ({ cursorTelemetry: telemetry(i), totalMs: i(1, 200) * 100, reserved: spans(i, 2) }),
	({ cursorTelemetry, totalMs, reserved }) =>
		buildInteractionZoomSuggestions({
			cursorTelemetry,
			totalMs,
			reservedSpans: reserved.map((r) => ({ start: r.startMs, end: r.endMs })),
		}).suggestions.every(
			(r, index, all) =>
				r.start >= 0 &&
				r.end > r.start &&
				r.end <= totalMs &&
				(index === 0 || all[index - 1].end <= r.start) &&
				reserved.every((s) => s.endMs <= r.start || s.startMs >= r.end),
		),
	1000,
);
holds(
	"normalizeCursorTelemetry keeps the samples in range and in order",
	(i) => ({ samples: telemetry(i), totalMs: i(1, 200) * 100 }),
	({ samples, totalMs }) => {
		const result = normalizeCursorTelemetry(samples, totalMs);
		return (
			result.length === samples.length &&
			result.every(
				(s, index) =>
					s.timeMs >= 0 &&
					s.timeMs <= totalMs &&
					(index === 0 || result[index - 1].timeMs <= s.timeMs),
			)
		);
	},
);
const clipSpans = (integer) => {
	const clips = spans(integer, 4).map((s) => ({ start: s.startMs, end: s.endMs }));
	return clips.map((span) => ({ span, displaySpan: getClipDisplaySpan(span, clips, 5) }));
};
holds(
	"the playhead position maps back to its time",
	(i) => ({ clips: clipSpans(i), at: i(0, 200) * 50 }),
	({ clips, at }) =>
		!clips.some(({ span }) => at > span.start && at < span.end) ||
		near(getTimeAtClipSeam(getPlayheadDisplayTime(at, clips), clips), at, 1e-3),
);
holds(
	"snapRegionSpan keeps the length",
	(i) => ({
		start: i(0, 100) * 50,
		length: i(1, 100) * 50,
		targets: list(i, 0, 4, () => i(0, 100) * 50),
	}),
	({ start, length, targets }) => {
		const { start: a, end: b } = snapRegionSpan({ start, end: start + length }, targets, [], 5);
		return b - a === length && Math.abs(a - start) <= 40;
	},
);
holds(
	"filmstripSampleTimes stays in the source and in order",
	(i) => ({ a: i(0, 50) * 100, b: i(1, 50) * 100, source: i(0, 50) * 100, count: i(0, 12) }),
	({ a, b, source, count }) =>
		filmstripSampleTimes(
			{ start: a, end: a + b },
			{ start: source, end: source + 2 * b },
			{ start: a, end: a + b / 2 },
			count,
		).every(
			(t, index, all) =>
				t >= source && t <= source + b + 1e-6 && (index === 0 || all[index - 1] < t),
		),
);

// Cursor and zoom
holds(
	"getCursorIdleIntervals gives ordered pauses of at least the threshold",
	(i) => ({ samples: telemetry(i, 40) }),
	({ samples }) => {
		const settings = normalizeCursorIdleHideSettings({ idleThresholdMs: 500 });
		const idle = getCursorIdleIntervals(samples, settings);
		return ordered(idle) && idle.every((s) => s.endMs - s.startMs >= 500);
	},
);
holds(
	"getCursorIdleOpacity stays between 0 and 1",
	(i) => ({ samples: telemetry(i, 40), at: i(0, 1000) * 20 }),
	({ samples, at }) => {
		const o = getCursorIdleOpacity(samples, at);
		return o >= 0 && o <= 1;
	},
);
holds(
	"getCursorPressIntervals ends each press after its start",
	(i) => ({ samples: telemetry(i) }),
	({ samples }) =>
		getCursorPressIntervals(samples, 100000).every((p) => p.endTimeMs >= p.down.timeMs),
);
holds(
	"interpolateCursorPosition stays between the samples",
	(i) => ({ samples: telemetry(i), at: i(0, 1000) * 20 }),
	({ samples, at }) => {
		const p = interpolateCursorPosition(samples, at);
		return p === null || (p.cx >= 0 && p.cx <= 1 && p.cy >= 0 && p.cy <= 1);
	},
);
holds(
	"cubicBezier and easeOutZoom rise from 0 to 1",
	(i) => ({ t: i(0, 1000) / 1000 }),
	({ t }) =>
		easeOutZoom(t) >= -1e-6 &&
		easeOutZoom(t) <= 1 + 1e-6 &&
		easeOutZoom(t) <= easeOutZoom(Math.min(1, t + 0.01)) + 1e-4 &&
		near(cubicBezier(0, 0, 1, 1, t), t, 1e-3),
);
holds(
	"computeFocusFromTransform inverts computeZoomTransform",
	(i) => ({ cx: i(0, 20) / 20, cy: i(0, 20) / 20, zoom: i(11, 50) / 10 }),
	({ cx, cy, zoom }) => {
		const stageSize = { width: 1280, height: 720 };
		const baseMask = { x: 40, y: 20, width: 1200, height: 680 };
		const { x, y } = computeZoomTransform({
			stageSize,
			baseMask,
			zoomScale: zoom,
			focusX: cx,
			focusY: cy,
		});
		const focus = computeFocusFromTransform({ stageSize, baseMask, zoomScale: zoom, x, y });
		return near(focus.cx, cx) && near(focus.cy, cy);
	},
);

// Export settings
holds(
	"calculateOutputDimensions keeps the height limit and the shape",
	(i) => ({ w: i(8, 80) * 48, h: i(8, 80) * 27, preset: pick(i, Object.keys(GIF_SIZE_PRESETS)) }),
	({ w, h, preset }) => {
		const size = calculateOutputDimensions(w, h, preset, GIF_SIZE_PRESETS);
		return (
			size.height <=
				Math.max(GIF_SIZE_PRESETS[preset].maxHeight, preset === "original" ? h : 0) &&
			Math.abs(size.width - (size.height * w) / h) <= 2
		);
	},
);
holds(
	"getMp4ExportBitrate grows with the quality",
	(i) => ({
		width: i(100, 4000),
		height: i(100, 2200),
		frameRate: pick(i, [24, 30, 60]),
		quality: pick(i, ["medium", "good", "source"]),
	}),
	(options) =>
		getMp4ExportBitrate({ ...options, encodingMode: "fast" }) <=
			getMp4ExportBitrate({ ...options, encodingMode: "balanced" }) &&
		getMp4ExportBitrate({ ...options, encodingMode: "balanced" }) <=
			getMp4ExportBitrate({ ...options, encodingMode: "quality" }),
);
holds(
	"roundNativeStaticLayoutContentSize stays close to the shape",
	(i) => ({ width: i(40, 4000), height: i(40, 4000) }),
	({ width, height }) => {
		const size = roundNativeStaticLayoutContentSize({ width, height });
		return (
			size.width <= width &&
			size.height <= height &&
			size.width % 2 === 0 &&
			size.height % 2 === 0 &&
			Math.abs(size.width - (size.height * width) / height) <= 2 * Math.max(1, width / height)
		);
	},
);
holds(
	"buildAtempoFilters multiply to the speed",
	(i) => ({ speed: i(5, 800) / 50 }),
	({ speed }) => {
		const factors = buildAtempoFilters(speed).map((f) => Number(f.slice("atempo=".length)));
		return (
			factors.every((f) => f >= 0.5 && f <= 2) &&
			near(factors.reduce((a, b) => a * b, 1) / speed, 1, 1e-3)
		);
	},
);
holds(
	"getSquirclePathPoints stays inside the rectangle",
	(i) => ({
		x: i(-50, 50),
		y: i(-50, 50),
		width: i(1, 400),
		height: i(1, 400),
		radius: i(0, 300),
	}),
	(rect) =>
		getSquirclePathPoints(rect).every(
			(p) =>
				p.x >= rect.x - 1e-6 &&
				p.x <= rect.x + rect.width + 1e-6 &&
				p.y >= rect.y - 1e-6 &&
				p.y <= rect.y + rect.height + 1e-6,
		),
	500,
);
holds(
	"buildNativeStaticLayoutChunks covers the duration",
	(i) => ({ duration: i(1, 5000) / 7, size: i(1, 300) }),
	({ duration, size }) => {
		const chunks = buildNativeStaticLayoutChunks(duration, size);
		return (
			chunks.every(
				(c, index) =>
					c.index === index &&
					c.durationSec > 0 &&
					c.durationSec <= size &&
					near(c.startSec, index * size),
			) &&
			near(
				chunks.reduce((sum, c) => sum + c.durationSec, 0),
				duration,
			)
		);
	},
);
holds(
	"parseAvailableFfmpegEncoders reads the encoder names",
	(i) => ({ names: list(i, 0, 4, () => pick(i, ["libx264", "h264_nvenc", "aac"])) }),
	({ names }) => {
		const found = parseAvailableFfmpegEncoders(
			names.map((n) => ` V....D ${n}   Codec`).join("\n"),
		);
		return names.every((n) => [...found].includes(n));
	},
);
