import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { owlFramePlacement } from "../src/render/renderer.js";

function pngInfo(p) {
  const data = readFileSync(new URL("../" + p, import.meta.url));
  assert.equal(data.subarray(1, 4).toString(), "PNG", p);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), type: data[25] };
}

test("browser and iOS icons match their declared square dimensions, without alpha", () => {
  for (const [path, size] of [
    ["web/assets/icons/icon-192.png", 192],
    ["web/assets/icons/icon-512.png", 512],
    ["ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png", 1024],
  ]) {
    const info = pngInfo(path);
    assert.deepEqual(info, { width: size, height: size, type: 2 }, path);
  }
});

test("Android legacy, round and adaptive foreground icons match density dimensions", () => {
  for (const [density, scale] of [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]]) {
    for (const [name, size] of [["ic_launcher", 48], ["ic_launcher_round", 48], ["ic_launcher_foreground", 108]]) {
      const path = "android/app/src/main/res/mipmap-" + density + "/" + name + ".png";
      const { width, height, type } = pngInfo(path);
      assert.equal(width, size * scale, path);
      assert.equal(height, size * scale, path);
      if (name !== "ic_launcher") assert.equal(type, 6, path);
    }
  }
});

test("measured eye midpoints stay anchored across down, mid and raised wings", () => {
  const landmarks = [[0.725, 0.450], [0.797, 0.531], [0.705, 0.531]];
  for (const [index, [x, y]] of landmarks.entries()) {
    const placement = owlFramePlacement(index, 64);
    assert.ok(Math.abs(placement.x + placement.w * x - 12.8) < 1e-9);
    assert.ok(Math.abs(placement.y + placement.h * y) < 1e-9);
  }
});
