// Compares two renders of the video, frame by frame.
//   node tools/compare-frames.mjs pngs <dirA> <dirB>        decoded RGBA per PNG, paired by file name
//   node tools/compare-frames.mjs framemd5 <fileA> <fileB>  ffmpeg -f framemd5 outputs
// Exits 1 if anything differs, unless --report-only is given (then always 0).
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const args = process.argv.slice(2);
const reportOnly = args.includes("--report-only");
const [mode, a, b] = args.filter((x) => x !== "--report-only");

function usage() {
  console.error("usage: compare-frames.mjs (pngs <dirA> <dirB> | framemd5 <fileA> <fileB>) [--report-only]");
  process.exit(2);
}
if (!mode || !a || !b) usage();

function comparePngs(dirA, dirB) {
  const names = fs.readdirSync(dirA).filter((f) => f.endsWith(".png")).sort();
  const rows = [];
  let differing = 0;
  for (const name of names) {
    const fileB = path.join(dirB, name);
    if (!fs.existsSync(fileB)) {
      rows.push(`${name}  MISSING in ${dirB}`);
      differing++;
      continue;
    }
    const pa = PNG.sync.read(fs.readFileSync(path.join(dirA, name)));
    const pb = PNG.sync.read(fs.readFileSync(fileB));
    if (pa.width !== pb.width || pa.height !== pb.height) {
      rows.push(`${name}  SIZE ${pa.width}x${pa.height} vs ${pb.width}x${pb.height}`);
      differing++;
      continue;
    }
    let count = 0,
      x0 = Infinity,
      y0 = Infinity,
      x1 = -1,
      y1 = -1;
    for (let i = 0; i < pa.data.length; i += 4) {
      if (
        pa.data[i] !== pb.data[i] ||
        pa.data[i + 1] !== pb.data[i + 1] ||
        pa.data[i + 2] !== pb.data[i + 2] ||
        pa.data[i + 3] !== pb.data[i + 3]
      ) {
        count++;
        const p = i / 4,
          x = p % pa.width,
          y = Math.floor(p / pa.width);
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    if (count) differing++;
    rows.push(
      `${name}  ${count} differing px` + (count ? `  bbox x ${x0}-${x1}, y ${y0}-${y1}` : ""),
    );
  }
  const extra = fs.readdirSync(dirB).filter((f) => f.endsWith(".png") && !names.includes(f));
  for (const name of extra) {
    rows.push(`${name}  MISSING in ${dirA}`);
    differing++;
  }
  console.log(rows.join("\n"));
  console.log(`\n${names.length} frames compared, ${differing} differ`);
  return differing;
}

function readFramemd5(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const tb = lines.find((l) => l.startsWith("#tb 0:"));
  const [num, den] = (tb ? tb.slice(6).trim() : "1/1").split("/").map(Number);
  const frames = lines
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => {
      const f = l.split(",").map((s) => s.trim());
      return { pts: Number(f[2]), hash: f[5] };
    });
  return { frames, seconds: (pts) => (pts * num) / den };
}

function compareFramemd5(fileA, fileB) {
  const A = readFramemd5(fileA),
    B = readFramemd5(fileB);
  const n = Math.max(A.frames.length, B.frames.length);
  const diffs = [];
  for (let i = 0; i < n; i++) {
    const fa = A.frames[i],
      fb = B.frames[i];
    if (!fa || !fb || fa.hash !== fb.hash || fa.pts !== fb.pts) diffs.push(fa ?? fb);
  }
  console.log(`frames: ${A.frames.length} (${path.basename(fileA)}) vs ${B.frames.length} (${path.basename(fileB)})`);
  console.log(`differing frames: ${diffs.length}`);
  if (diffs.length) {
    const first = diffs[0],
      last = diffs[diffs.length - 1];
    console.log(
      `first differing pts ${first.pts} (${A.seconds(first.pts).toFixed(3)} s), ` +
        `last ${last.pts} (${A.seconds(last.pts).toFixed(3)} s)`,
    );
  }
  return diffs.length + (A.frames.length !== B.frames.length ? 1 : 0);
}

const bad = mode === "pngs" ? comparePngs(a, b) : mode === "framemd5" ? compareFramemd5(a, b) : usage();
process.exit(bad && !reportOnly ? 1 : 0);
