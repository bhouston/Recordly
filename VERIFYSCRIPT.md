# VerifyScript contracts

The JSDoc comments of some functions contain contracts: `@requires` states what a function needs, and `@ensures` states what it guarantees. [VerifyScript](https://verifyscript.org) proves them for all inputs that meet the `@requires` clauses.

```sh
npm ci --ignore-scripts
npm run verify
npx vitest --run src/verifyscript.test.mjs
```

The expected result is 205 verified functions and no diagnostics. The check takes several minutes. The last command runs the original functions on generated inputs.

The contracts cover:

- bitrates, frame rates, export settings, time limits, shadows, the water ripple and the layout of the exported video (`src/lib/exporter`)
- cursor size, sway, clicks and fading, zoom and focus, easing curves and the timing of the webcam (`src/components/video-editor/videoPlayback`)
- rows, spans, the visible range and the labels of the timeline (`src/components/video-editor/timeline`)
- captions and pauses (`electron/ipc/captions`), the recorded cursor (`electron/ipc/cursor`) and the arguments for ffmpeg (`electron/ipc/nativeVideoArgs`)
- settings of the editor (`src/components/video-editor/types.ts`), media timing (`src/lib/mediaTiming.ts`), rounded corners (`src/lib/geometry`) and shared helpers (`src/shared`)

`verifyscript.tsconfig.json` selects the files. The files named `*.verify.ts` stand in for images and for a web worker while the check runs, because VerifyScript 0.0.24 does not read these imports. For the same reason, two files import with the `@/` path of the project instead of a relative path.
