/**
 * Content-based image verification for customer photo uploads.
 * Browser-supplied content types and filenames are untrusted; only the
 * leading bytes of the stored file decide what it is.
 */

export const IMAGE_SIGNATURE_BYTES = 64;

export const SAFE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/heic", "image/heif"];

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs"]);
const HEIF_BRANDS = new Set(["mif1", "msf1", "heif"]);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(bytes, start, end) {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function detectHeifFamily(bytes) {
  if (bytes.length < 16 || ascii(bytes, 4, 8) !== "ftyp") return null;

  const boxSize =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  if (boxSize < 16) return null;

  const majorBrand = ascii(bytes, 8, 12);
  if (!HEIC_BRANDS.has(majorBrand) && !HEIF_BRANDS.has(majorBrand)) return null;

  const brands = [majorBrand];
  const end = Math.min(boxSize, bytes.length);
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    brands.push(ascii(bytes, offset, offset + 4));
  }

  if (brands.some((brand) => HEIC_BRANDS.has(brand))) return "image/heic";
  if (brands.some((brand) => HEIF_BRANDS.has(brand))) return "image/heif";
  return null;
}

/** Returns the real image type from file bytes, or null if not JPEG/PNG/HEIC/HEIF. */
export function detectImageType(input) {
  if (!input) return null;
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((value, index) => bytes[index] === value)
  ) {
    return "image/png";
  }

  return detectHeifFamily(bytes);
}

/** Reads up to `maxBytes` from the start of a stream, then cancels it. */
export async function readStreamPrefix(stream, maxBytes = IMAGE_SIGNATURE_BYTES) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  const out = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const slice = chunk.subarray(0, out.length - offset);
    out.set(slice, offset);
    offset += slice.length;
    if (offset >= out.length) break;
  }
  return out;
}

/** Normalizes a stored content type to an allowlisted raster image type, or null. */
export function toSafeImageContentType(type) {
  if (typeof type !== "string") return null;
  const normalized = type.split(";")[0].trim().toLowerCase();
  const canonical = normalized === "image/jpg" ? "image/jpeg" : normalized;
  return SAFE_IMAGE_TYPES.includes(canonical) ? canonical : null;
}

/**
 * Response headers for streaming a private customer photo.
 * Non-image types are downloaded as opaque bytes, and the sandbox CSP stops
 * script execution even if a file is opened directly in the browser.
 */
export function privatePhotoResponseHeaders(...candidateTypes) {
  const safeType = candidateTypes.map(toSafeImageContentType).find(Boolean) || null;
  return {
    "Content-Type": safeType || "application/octet-stream",
    "Content-Disposition": safeType ? "inline" : "attachment",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  };
}
