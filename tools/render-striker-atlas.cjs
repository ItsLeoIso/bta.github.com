/**
 * Renders Striker's pixel-art sprite atlas from Sprites/Striker/striker-3d.html.
 * Usage: node tools/render-striker-atlas.cjs <path-to-three-r128-build-dir> [outDir]
 *   (needs Playwright; <dir> must contain three.min.js, e.g. `npm pack three@0.128.0`)
 * Frame order matches DEFAULT_ANIMATIONS in src/characters/CharacterDefinitions.js.
 */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const FRAME = 96, COLUMNS = 8, SS = 4, WORLD = 2.46;
const out = process.argv[3] ?? path.join(__dirname, "..", "assets", "sprites", "striker");

const SPEC = [
  /* idle 0-1 */ ["idle"], ["idle", { hy: -0.025, a: [0.75, 0.95] }],
  /* walk 2-5 */ ["walk", { w: 0.9 }], ["walk", { w: 0 }], ["walk", { w: -0.9 }], ["walk", { w: 0 }],
  /* crouch 6-7 */ ["idle>crouch", { k: 0.5 }], ["crouch"],
  /* jump 8-9, fall 10 */ ["idle>jump", { k: 0.7, hy: 0 }], ["jump", { hy: 0.03 }], ["fall", { hy: 0 }],
  /* dash 11-12 */ ["idle>dash", { k: 0.6 }], ["dash"],
  /* backdash 13-14 */ ["idle>back-dash", { k: 0.6 }], ["back-dash"],
  /* air-dash 15-16 */ ["idle>air-dash", { k: 0.6, hy: 0 }], ["air-dash", { hy: 0.02 }],
  /* guard 17-18 */ ["guard"], ["crouch-guard"],
  /* light 19-23 */ ["idle>light", { k: 0.3, tw: 0.25 }], ["light"], ["light", { a: [1.6, 0.5] }], ["idle>light", { k: 0.55 }], ["idle>light", { k: 0.15 }],
  /* medium 24-29 */ ["idle>medium", { k: 0.3, tw: 0.35 }], ["idle>medium", { k: 0.7 }], ["medium"], ["medium", { a: [1.45, 0.3] }], ["idle>medium", { k: 0.6 }], ["idle>medium", { k: 0.2 }],
  /* heavy 30-35 */ ["idle>heavy", { k: 0.3, tw: 0.4, a: [-0.8, 0.5] }], ["idle>heavy", { k: 0.6 }], ["heavy"], ["heavy", { a: [2.55, -0.9] }], ["idle>heavy", { k: 0.6 }], ["idle>heavy", { k: 0.2 }],
  /* energy-shot 36-40 */ ["idle>energy-shot", { k: 0.3 }], ["idle>energy-shot", { k: 0.7 }], ["energy-shot"], ["energy-shot"], ["idle>energy-shot", { k: 0.6 }],
  /* arc-lance 41-45 */ ["idle>arc-lance", { k: 0.3 }], ["idle>arc-lance", { k: 0.7 }], ["arc-lance"], ["arc-lance"], ["idle>arc-lance", { k: 0.6 }],
  /* hitstun 46-47, blockstun 48 */ ["hit-light"], ["hit-heavy"], ["guard>hit-light", { k: 0.3 }],
  /* guard-break 49-50 */ ["idle>guard-break", { k: 0.6 }], ["guard-break"],
  /* knockdown 51, wake-up 52-53 */ ["knockdown"], ["wake-up"], ["wake-up>idle", { k: 0.6 }]
];

(async () => {
  const threeDir = process.argv[2];
  if (!threeDir) throw new Error("pass the directory containing three.min.js");
  const three = fs.readFileSync(path.join(threeDir, "three.min.js"), "utf8");
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 800, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/three.min.js", (r) => r.fulfill({ contentType: "application/javascript", body: three }));
  await page.goto("file://" + path.join(__dirname, "..", "Sprites", "Striker", "striker-3d.html"));
  await page.waitForFunction(() => window.StrikerRig);

  const result = await page.evaluate(({ SPEC, FRAME, COLUMNS, SS, WORLD }) => {
    const { T, R, S, P, floor, grid, shadow, room } = window.StrikerRig;
    const lerp = (a, b, k) => a + (b - a) * k;
    const blend = (A, B, k) => ({
      hy: lerp(A.hy ?? 0, B.hy ?? 0, k), rz: lerp(A.rz ?? 0, B.rz ?? 0, k), ly: lerp(A.ly, B.ly, k),
      tw: lerp(A.tw, B.tw, k), hd: lerp(A.hd, B.hd, k),
      a: A.a.map((v, i) => lerp(v, B.a[i], k)), f: A.f.map((v, i) => lerp(v, B.f[i], k)),
      t: A.t.map((v, i) => lerp(v, B.t[i], k)), s: A.s.map((v, i) => lerp(v, B.s[i], k))
    });
    const poseFor = (name, o = {}) => {
      let g;
      if (name === "walk") {
        const w = o.w ?? 0;
        g = { hy: -0.03 + Math.abs(Math.cos(Math.asin(Math.max(-1, Math.min(1, w))))) * 0.03, rz: 0, ly: -0.05, tw: 0, hd: 0.03,
          a: [-w * 0.6 + 0.2, w * 0.6 + 0.2], f: [0.7, 0.7], t: [w * 0.7, -w * 0.7],
          s: [-0.25 - 0.8 * Math.max(0, -w), -0.25 - 0.8 * Math.max(0, w)] };
      } else if (name.includes(">")) {
        const [x, y] = name.split(">");
        g = blend(P[x], P[y], o.k ?? 0.5);
      } else {
        g = blend(P[name], P[name], 0);
      }
      for (const key of ["hy", "tw", "hd", "ly"]) if (o[key] !== undefined) g[key] = o[key] + (key === "tw" && name.includes(">") ? g[key] : 0);
      if (o.a) g.a = o.a;
      g.fx = 0; g.lance = 0;
      return g;
    };

    floor.visible = grid.visible = shadow.visible = room.visible = false;
    R.setPixelRatio(1);
    const size = FRAME * SS;
    R.setSize(size, size, false);
    R.setClearColor(0x000000, 0);
    const cam = new T.OrthographicCamera(-WORLD / 2, WORLD / 2, WORLD / 2, -WORLD / 2, 0.1, 50);
    const grab = () => {
      const c = document.createElement("canvas"); c.width = c.height = size;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(R.domElement, 0, 0, size, size);
      return x.getImageData(0, 0, size, size);
    };
    // bottomWorld = world-space y shown at the bottom edge of the frame.
    const place = (bottomWorld) => { const cy = bottomWorld + WORLD / 2; cam.position.set(0, cy, 10); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); };

    // Calibrate the feet baseline from the standing idle frame.
    window.StrikerRig.set(poseFor("idle"));
    place(-0.2); R.render(S, cam);
    const img0 = grab(); let lowest = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (img0.data[(y * size + x) * 4 + 3] > 128) lowest = y;
    const feetWorld = (-0.2 + WORLD) - (lowest / size) * WORLD;
    const bottom = feetWorld - 3 * (WORLD / FRAME);   // 3px margin below the feet for outline
    place(bottom);

    const atlas = document.createElement("canvas");
    const rows = Math.ceil(SPEC.length / COLUMNS);
    atlas.width = COLUMNS * FRAME; atlas.height = rows * FRAME;
    const actx = atlas.getContext("2d");
    const OUTLINE = [10, 7, 16];
    SPEC.forEach(([name, o], i) => {
      window.StrikerRig.set(poseFor(name, o));
      R.render(S, cam);
      const hi = grab().data;
      const px = new Uint8ClampedArray(FRAME * FRAME * 4);
      for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) {
        let r = 0, g = 0, b = 0, aSum = 0;
        for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
          const j = ((y * SS + dy) * size + x * SS + dx) * 4, a = hi[j + 3];
          r += hi[j] * a; g += hi[j + 1] * a; b += hi[j + 2] * a; aSum += a;
        }
        const k = (y * FRAME + x) * 4, cover = aSum / (255 * SS * SS);
        if (cover >= 0.5 && aSum > 0) {
          const q = (v) => Math.min(255, Math.round(v / aSum / 28) * 28);   // posterize for clustered pixel look
          px[k] = q(r); px[k + 1] = q(g); px[k + 2] = q(b); px[k + 3] = 255;
        }
      }
      const outl = new Uint8ClampedArray(px);
      for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) {
        const k = (y * FRAME + x) * 4;
        if (px[k + 3]) continue;
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const xx = x + dx, yy = y + dy;
          return xx >= 0 && yy >= 0 && xx < FRAME && yy < FRAME && px[(yy * FRAME + xx) * 4 + 3];
        });
        if (n) { outl[k] = OUTLINE[0]; outl[k + 1] = OUTLINE[1]; outl[k + 2] = OUTLINE[2]; outl[k + 3] = 255; }
      }
      actx.putImageData(new ImageData(outl, FRAME, FRAME), (i % COLUMNS) * FRAME, Math.floor(i / COLUMNS) * FRAME);
    });
    return { png: atlas.toDataURL("image/png"), width: atlas.width, height: atlas.height, frames: SPEC.length, rows };
  }, { SPEC, FRAME, COLUMNS, SS, WORLD });

  if (errors.length) throw new Error(errors.join("\n"));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "striker-atlas.png"), Buffer.from(result.png.split(",")[1], "base64"));
  fs.writeFileSync(path.join(out, "striker-atlas.json"), JSON.stringify({
    image: "striker-atlas.png", frameWidth: FRAME, frameHeight: FRAME, columns: COLUMNS, rows: result.rows,
    frames: result.frames, readingOrder: "left-to-right, top-to-bottom", facing: "right", pivot: { x: 0.5, y: 1 },
    note: "Rendered from Sprites/Striker/striker-3d.html by tools/render-striker-atlas.cjs. Frame indices match DEFAULT_ANIMATIONS."
  }, null, 2) + "\n");
  console.log("wrote", result.width + "x" + result.height, result.frames, "frames");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
