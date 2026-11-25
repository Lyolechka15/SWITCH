import assert from "node:assert/strict";
import { test } from "node:test";
import { cropSquare, prepareAvatar } from "../lib/avatarImage";

test("square avatar crops maintain proportions and remain inside landscape and portrait originals", () => {
  assert.deepEqual(cropSquare(1200, 800, { zoom: 1, x: 50, y: 50 }), { x: 200, y: 0, size: 800 });
  assert.deepEqual(cropSquare(800, 1200, { zoom: 2, x: 100, y: 0 }), { x: 400, y: 0, size: 400 });
  const crop = cropSquare(400, 1200, { zoom: 3, x: 100, y: 100 });
  assert.equal(crop.x + crop.size, 400);
  assert.equal(crop.y + crop.size, 1200);
});

test("unrecognized files and oversized input are rejected before image decoding", async () => {
  await assert.rejects(prepareAvatar(new File(["not an image"], "photo.heic")), /JPG/);
  await assert.rejects(prepareAvatar(new File([new Uint8Array(40 * 1024 * 1024 + 1)], "large.jpg")), /40 МБ/);
});
