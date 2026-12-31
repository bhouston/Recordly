import type { CropRegion } from "../types";

const CURSOR_VIEWPORT_EPSILON = 0.000001;

export interface CursorViewportRect {
	x: number;
	y: number;
	width: number;
	height: number;
	renderWidth?: number;
	renderHeight?: number;
	sourceCrop?: CropRegion;
}

export interface ProjectedCursorPosition {
	cx: number;
	cy: number;
	visible: boolean;
}

/**
 * @requires !Number.isNaN(position.cx) && !Number.isNaN(position.cy)
 * @ensures noCrop: implies(sourceCrop === undefined, result.visible && result.cx === position.cx && result.cy === position.cy)
 * @ensures emptyCrop: implies(sourceCrop !== undefined && (sourceCrop.width <= 0 || sourceCrop.height <= 0), !result.visible && result.cx === position.cx && result.cy === position.cy)
 * @ensures visibleInside: implies(sourceCrop !== undefined && result.visible, result.cx >= -0.000001 && result.cx <= 1.000001 && result.cy >= -0.000001 && result.cy <= 1.000001)
 * @ensures hiddenOutside: implies(sourceCrop !== undefined && sourceCrop.width > 0 && sourceCrop.height > 0 && (result.cx < -0.000001 || result.cx > 1.000001 || result.cy < -0.000001 || result.cy > 1.000001), !result.visible)
 */
export function projectCursorPositionToViewport(
	position: { cx: number; cy: number },
	sourceCrop?: CropRegion,
): ProjectedCursorPosition {
	if (!sourceCrop) {
		return {
			cx: position.cx,
			cy: position.cy,
			visible: true,
		};
	}

	const cropWidth = sourceCrop.width;
	const cropHeight = sourceCrop.height;

	if (cropWidth <= 0 || cropHeight <= 0) {
		return {
			cx: position.cx,
			cy: position.cy,
			visible: false,
		};
	}

	const projectedX = (position.cx - sourceCrop.x) / cropWidth;
	const projectedY = (position.cy - sourceCrop.y) / cropHeight;
	const visible =
		projectedX >= -CURSOR_VIEWPORT_EPSILON &&
		projectedX <= 1 + CURSOR_VIEWPORT_EPSILON &&
		projectedY >= -CURSOR_VIEWPORT_EPSILON &&
		projectedY <= 1 + CURSOR_VIEWPORT_EPSILON;

	return {
		cx: projectedX,
		cy: projectedY,
		visible,
	};
}
