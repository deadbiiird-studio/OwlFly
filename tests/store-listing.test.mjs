import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const read = p => readFileSync(new URL("../" + p, import.meta.url));
test("Store copy advertises only available controls and replayable flights", () => {
  const listing = read("docs/STORE_LISTING.md").toString();
  const short = listing.split("## Short description")[1].split("## Full description")[0].trim();
  const copy = listing.split("## Full description")[1].split("## Presentation")[0].trim();
  assert.ok(short.length <= 80, "Play short description limit");
  assert.ok(copy.length <= 4000, "Play full description limit");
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

test("Release dependencies and signing workflow are constrained to the intended ad-free game", () => {
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.deepEqual(lock.packages[""].dependencies, pkg.dependencies);
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ["@capacitor/android","@capacitor/cli","@capacitor/core","@capacitor/ios"]);
  assert.equal(lock.packages["node_modules/@vercel/analytics"], undefined);
  const workflow = read(".github/workflows/android-bundle.yml").toString();
  assert.match(workflow, /inputs\.sign_release/);
  assert.match(workflow, /code > HIGHEST_PLAY_CODE/);
  assert.match(workflow, /Signed AAB does not match registered Play upload certificate/);
  assert.match(workflow, /verify-android-package\.py "\$AAB"/);
});
