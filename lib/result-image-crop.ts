export type CropRect = { x: number; y: number; width: number; height: number };
export type CropCorner = "nw" | "ne" | "sw" | "se";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function centeredCrop(imageAspect: number, aspect?: number): CropRect {
  if (!aspect) return { x: 0, y: 0, width: 1, height: 1 };
  const width = Math.min(1, aspect / imageAspect), height = Math.min(1, imageAspect / aspect);
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

export function moveCrop(crop: CropRect, dx: number, dy: number): CropRect {
  return { ...crop, x: clamp(crop.x + dx, 0, 1 - crop.width), y: clamp(crop.y + dy, 0, 1 - crop.height) };
}

export function resizeCrop(crop: CropRect, corner: CropCorner, point: { x: number; y: number }, imageAspect: number, aspect?: number): CropRect {
  const west = corner.includes("w"), north = corner.includes("n");
  const anchorX = west ? crop.x + crop.width : crop.x, anchorY = north ? crop.y + crop.height : crop.y;
  const roomX = west ? anchorX : 1 - anchorX, roomY = north ? anchorY : 1 - anchorY;
  let width = clamp((point.x - anchorX) * (west ? -1 : 1), Math.min(.04, roomX), roomX);
  let height = clamp((point.y - anchorY) * (north ? -1 : 1), Math.min(.04, roomY), roomY);
  if (aspect) {
    const ratio = aspect / imageAspect, maxWidth = Math.min(roomX, roomY * ratio);
    const proposed = Math.abs(width - crop.width) >= Math.abs(height - crop.height) * ratio ? width : height * ratio;
    width = clamp(proposed, Math.min(.04, maxWidth), maxWidth);
    height = width / ratio;
  }
  return { x: west ? anchorX - width : anchorX, y: north ? anchorY - height : anchorY, width, height };
}

export function pixelCrop(crop: CropRect, width: number, height: number) {
  const x = clamp(Math.round(crop.x * width), 0, width - 1), y = clamp(Math.round(crop.y * height), 0, height - 1);
  return { x, y, width: clamp(Math.round(crop.width * width), 1, width - x), height: clamp(Math.round(crop.height * height), 1, height - y) };
}
