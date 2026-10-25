#!/usr/bin/env node
/**
 * Photo upload hardening checks.
 *
 * 1. Unit: byte-signature detection rejects disguised files (HTML/SVG/etc).
 * 2. Unit: private photo response headers never serve active content.
 * 3. Read-only: existing Blob photos under quote-requests/ still pass detection.
 *    Uses list/get only — never writes or deletes Blob objects or DB rows.
 *
 * Usage: node scripts/test-photo-signature.mjs
 */
import nextEnv from "@next/env";
import { get, list } from "@vercel/blob";
import {
  detectImageType,
  privatePhotoResponseHeaders,
  readStreamPrefix,
} from "../lib/image-signature.js";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

let failures = 0;
function check(cond, label) {
  if (cond) {
    console.log(`PASS — ${label}`);
  } else {
    failures += 1;
    console.log(`FAIL — ${label}`);
  }
}

const bytes = (...values) => new Uint8Array(values);
const text = (value) => new TextEncoder().encode(value);

function ftyp(major, ...compatible) {
  const brands = [major, "\0\0\0\0", ...compatible].join("");
  const size = 8 + brands.length;
  return new Uint8Array([0, 0, 0, size, ...text("ftyp"), ...text(brands)]);
}

function streamOf(...chunks) {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

async function unitTests() {
  check(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10)) === "image/jpeg", "JPEG detected");
  check(
    detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)) === "image/png",
    "PNG detected"
  );
  check(detectImageType(ftyp("heic", "mif1", "heic")) === "image/heic", "HEIC (iPhone) detected");
  check(detectImageType(ftyp("mif1", "heic")) === "image/heic", "HEIC via compatible brand detected");
  check(detectImageType(ftyp("mif1", "miaf")) === "image/heif", "HEIF detected");

  check(detectImageType(text("<html><script>alert(1)</script></html>")) === null, "HTML rejected");
  check(detectImageType(text("<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>")) === null, "SVG rejected");
  check(detectImageType(text("GIF89a......")) === null, "GIF rejected");
  check(detectImageType(text("%PDF-1.7 ....")) === null, "PDF rejected");
  check(detectImageType(ftyp("avif", "mif1", "avif")) === null, "AVIF rejected");
  check(detectImageType(ftyp("isom", "mp41")) === null, "MP4 rejected");
  check(detectImageType(bytes()) === null, "empty file rejected");
  check(detectImageType(bytes(0xff, 0xd8)) === null, "truncated JPEG rejected");

  const prefix = await readStreamPrefix(
    streamOf(bytes(0xff), bytes(0xd8, 0xff, 0xe1), new Uint8Array(200)),
    64
  );
  check(prefix.length === 64 && detectImageType(prefix) === "image/jpeg", "multi-chunk stream prefix read");

  const disguised = privatePhotoResponseHeaders("text/html", "text/html");
  check(disguised["Content-Type"] === "application/octet-stream", "text/html never served as HTML");
  check(disguised["Content-Disposition"] === "attachment", "unknown type forced to download");

  const svg = privatePhotoResponseHeaders("image/svg+xml");
  check(svg["Content-Type"] === "application/octet-stream", "SVG never served inline");

  const legacy = privatePhotoResponseHeaders("text/html", "image/jpeg");
  check(legacy["Content-Type"] === "image/jpeg", "falls back to stored blob image type");

  const jpg = privatePhotoResponseHeaders("image/jpg");
  check(jpg["Content-Type"] === "image/jpeg" && jpg["Content-Disposition"] === "inline", "image/jpg normalized");

  for (const headers of [disguised, svg, legacy, jpg]) {
    if (!headers["Content-Security-Policy"].includes("sandbox") ||
        headers["X-Content-Type-Options"] !== "nosniff") {
      check(false, "sandbox CSP + nosniff on every response");
      return;
    }
  }
  check(true, "sandbox CSP + nosniff on every response");
}

async function existingBlobsReadOnly() {
  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    console.log("SKIP — BLOB_READ_WRITE_TOKEN missing; existing photo check not run");
    return;
  }
  const listed = await list({ prefix: "quote-requests/", limit: 100 });
  const blobs = listed.blobs || [];
  const counts = {};
  let rejected = 0;
  for (const blob of blobs) {
    const file = await get(blob.pathname, { access: "private" });
    if (!file || file.statusCode !== 200 || !file.stream) continue;
    const type = detectImageType(await readStreamPrefix(file.stream));
    if (type) counts[type] = (counts[type] || 0) + 1;
    else rejected += 1;
  }
  console.log(`INFO — existing photos scanned=${blobs.length} by_type=${JSON.stringify(counts)} rejected=${rejected}`);
  check(rejected === 0, "all existing customer photos pass content check");
}

async function main() {
  await unitTests();
  await existingBlobsReadOnly();
  if (failures > 0) {
    console.error(`${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("ALL PASS");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
