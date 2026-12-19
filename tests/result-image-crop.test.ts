import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { centeredCrop, moveCrop, pixelCrop, resizeCrop } from "../lib/result-image-crop.ts";

test("preset crops fit within the image and keep the requested pixel aspect", () => {
  for (const imageAspect of [.2, .56, 1, 2, 5]) for (const aspect of [.5, 4 / 5, 15 / 16, 1, 3]) {
    const crop = centeredCrop(imageAspect, aspect);
    assert.ok(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= 1 && crop.y + crop.height <= 1);
    assert.ok(Math.abs(crop.width / crop.height * imageAspect - aspect) < 1e-9);
  }
});

test("moving a crop clamps at the image edges without resizing", () => {
  assert.deepEqual(moveCrop({ x: .2, y: .3, width: .5, height: .4 }, -20, 20), { x: 0, y: .6, width: .5, height: .4 });
});

test("all resize corners stay in bounds with and without a locked aspect", () => {
  const initial = { x: .1, y: .1, width: .8, height: .8 };
  for (const corner of ["nw", "ne", "sw", "se"] as const) for (const point of [{ x: -2, y: -3 }, { x: 3, y: 2 }, { x: .5, y: .6 }]) for (const aspect of [undefined, 1, 4 / 5]) {
    const crop = resizeCrop(initial, corner, point, .75, aspect);
    assert.ok(crop.width > 0 && crop.height > 0 && crop.x >= -1e-9 && crop.y >= -1e-9);
    assert.ok(crop.x + crop.width <= 1 + 1e-9 && crop.y + crop.height <= 1 + 1e-9);
    if (aspect) assert.ok(Math.abs(crop.width / crop.height * .75 - aspect) < 1e-9);
  }
});

test("a locked crop can shrink using only a horizontal keyboard step", () => {
  const crop = centeredCrop(.75, 1);
  const resized = resizeCrop(crop, "se", { x: crop.x + crop.width - .01, y: crop.y + crop.height }, .75, 1);
  assert.ok(resized.width < crop.width);
  assert.ok(Math.abs(resized.width / resized.height * .75 - 1) < 1e-9);
});

test("pixel crops are rounded, nonempty, and cannot exceed the source", () => {
  assert.deepEqual(pixelCrop({ x: .25, y: .1, width: .5, height: .6 }, 600, 800), { x: 150, y: 80, width: 300, height: 480 });
  assert.deepEqual(pixelCrop({ x: .9999, y: 1, width: .0001, height: 0 }, 600, 800), { x: 599, y: 799, width: 1, height: 1 });
});
