import type { CSSProperties } from "react";

export type ResultImageFrame = {
  width: number;
  height: number;
  left: number;
  top: number;
  rotation: number;
};

export type ResultAlignment = {
  aspect: number;
  before: ResultImageFrame;
  after: ResultImageFrame;
};

function isImageFrame(value: unknown): value is ResultImageFrame {
  if (!value || typeof value !== "object") return false;
  const frame = value as Record<string, unknown>;
  return ["width", "height", "left", "top", "rotation"].every((key) =>
    typeof frame[key] === "number" && Number.isFinite(frame[key]) && Math.abs(frame[key] as number) <= 2000,
  ) && (frame.width as number) > 0 && (frame.height as number) > 0 && Math.abs(frame.rotation as number) <= Math.PI;
}

export function isResultAlignment(value: unknown): value is ResultAlignment {
  if (!value || typeof value !== "object") return false;
  const alignment = value as Record<string, unknown>;
  return typeof alignment.aspect === "number" && Number.isFinite(alignment.aspect) &&
    alignment.aspect >= .1 && alignment.aspect <= 10 &&
    isImageFrame(alignment.before) && isImageFrame(alignment.after);
}

// Framing comes from each Supabase photo record. Uniform scaling and rotation
// align the display without changing source pixels or the subject's proportions.
export function resultFrameStyle(frame?: ResultImageFrame): CSSProperties | undefined {
  if (!frame) return undefined;
  return {
    width: `${frame.width}%`,
    height: `${frame.height}%`,
    left: `${frame.left}%`,
    top: `${frame.top}%`,
    right: "auto",
    bottom: "auto",
    maxWidth: "none",
    transform: `rotate(${frame.rotation}rad)`,
    transformOrigin: "0 0",
  };
}
