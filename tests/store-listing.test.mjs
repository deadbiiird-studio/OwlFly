import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const read = p => readFileSync(new URL("../" + p, import.meta.url));
test("Store copy advertises only available controls and replayable flights", () => {
  const copy = read("docs/STORE_LISTING.md").toString().split("## Full description")[1].split("## Presentation")[0];
  assert.doesNotMatch(copy, /unlockable|achievements|sky themes/i);
  assert.match(copy, /Tap to flap, hold to climb, and release to descend/);
});

test("Store graphic dimensions and source artwork fingerprints match the current build", () => {
  for (const [name, width, height, type] of [["icon-512.png",512,512,6],["feature-graphic.png",1024,500,2]]) {
    const data = read("store/google-play/" + name);
    assert.equal(data.subarray(0,8).toString("hex"), "89504e470d0a1a0a");
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20), data[24], data[25]], [width,height,8,type]);
  }
  const source = JSON.parse(read("store/google-play/source-assets.json"));
  for (const [path, sha] of Object.entries(source)) {
    assert.equal(createHash("sha256").update(read(path)).digest("hex"), sha, path + " changed; re-review Google Play graphics");
  }
});
