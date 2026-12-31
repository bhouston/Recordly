// Stands in for WaveformGenerator.ts while VerifyScript runs (paths in
// verifyscript.tsconfig.json), because it does not read ?worker imports as modules.
import type { AudioPeaksData } from "../../timeline/core/timelineTypes";

export declare const waveformGenerator: {
	generate(url: string, peakCount?: number, resourceVersion?: number): Promise<AudioPeaksData>;
};
