import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const file = name => new URL("../" + name, import.meta.url);
const read = name => readFileSync(file(name), "utf8");

test("Twilight entrance has a named wordmark, one native Fly button and the existing start handler", () => {
  const source = read("src/ui/menu.js");
  const entrance = source.split('this.el.innerHTML = `')[1].split('` : `')[0];
  assert.match(entrance, /twilight-wordmark\.svg/);
  assert.match(entrance, /alt="OwlFly"/);
  assert.equal((entrance.match(/<button\b/g) || []).length, 1);
  assert.match(entrance, /id="startBtn">Fly/);
  assert.match(source, /startBtn\?\.addEventListener\("click", onStart\)/);
  assert.match(source, /classList\.toggle\("twilightMenu", !optionsOnly\)/);
  assert.match(source, /classList\.remove\("twilightMenu"\)/);
  assert.doesNotMatch(entrance, /leaderboard|difficulty|settings/i);
});

test("Twilight art is local, small, responsive and isolated to the entrance", () => {
  const style = read("web/style.css");
  const homeStyle = read("web/home.css");
  for (const asset of ["twilight-wordmark.svg","twilight-scene.svg","twilight-scene-wide.svg","twilight-fly.svg"]) {
    const path = file("web/assets/brand/" + asset);
    assert.ok(existsSync(path), asset);
    assert.ok(statSync(path).size < 16000, asset + " exceeds lightweight vector budget");
    const svg = readFileSync(path, "utf8");
    assert.doesNotMatch(svg, /<script\b|<foreignObject\b|href=["']https?:/i);
    assert.match(svg, /viewBox=/);
  }
  assert.match(style, /#menu\.twilightMenu #startBtn:focus-visible/);
  assert.match(style, /@media \(min-aspect-ratio: 1\/1\)/);
  assert.match(style, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(homeStyle, /twilight-scene-wide\.svg/);
  assert.match(read("web/assets/brand/twilight-scene.svg"), /prefers-reduced-motion: reduce/);
});

test("Public website keeps its guide, policy and player entry while sharing Twilight branding", () => {
  const home = read("web/home.html");
  const entrance = home.split('<section class="hero twilightHome"')[1].split("</section>")[0];
  assert.match(entrance, /twilight-wordmark\.svg/);
  assert.match(entrance, /href="\.\/play\.html">Fly/);
  assert.doesNotMatch(entrance, /hero-owl|owl_frame|leaderboard|difficulty/i);
  assert.match(home, /id="how-to-fly"/);
  assert.match(home, /href="\.\/privacy\.html"/);
  assert.match(home, /assets\/icons\/icon-192\.png/);
  assert.match(home, /class="homeIntro" aria-hidden="true"/);
  assert.match(read("web/home.css"), /homeIntroDismiss 1\.2s both/);
  assert.match(read(".github/workflows/deploy-pages.yml"), /cp web\/index\.html web\/play\.html/);
  assert.equal(JSON.parse(read("capacitor.config.json")).webDir, "web");
});
