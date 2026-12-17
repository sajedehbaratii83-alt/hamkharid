import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, MAX_IMAGES, checkUploads, detectImage, imageObjectKey, isTrustedBlobUrl } from "./image";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
const svg = new TextEncoder().encode("<svg onload=alert(1)></svg>");
const pad = (b: Uint8Array, n: number) => { const o = new Uint8Array(n); o.set(b); return o; };

describe("detectImage", () => {
  it("recognizes the three allowed formats by their first bytes", () => {
    expect(detectImage(jpeg)?.ext).toBe("jpg");
    expect(detectImage(png)?.ext).toBe("png");
    expect(detectImage(webp)?.ext).toBe("webp");
  });
  it("rejects executables, SVG (script carrier), RIFF that is not WebP, empty and tiny input", () => {
    expect(detectImage(exe)).toBeNull();
    expect(detectImage(svg)).toBeNull();
    expect(detectImage(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))).toBeNull();
    expect(detectImage(new Uint8Array([]))).toBeNull();
    expect(detectImage(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe("checkUploads", () => {
  it("accepts up to three valid images", () => {
    expect(checkUploads([{ bytes: jpeg }, { bytes: png }, { bytes: webp }]).ok).toBe(true);
    expect(checkUploads([]).ok).toBe(true);
  });
  it("refuses too many, too large, wrong type, and a too-large total", () => {
    expect(MAX_IMAGES).toBe(3);
    expect(checkUploads([{ bytes: jpeg }, { bytes: jpeg }, { bytes: jpeg }, { bytes: jpeg }])).toEqual({ ok: false, code: "too_many" });
    expect(checkUploads([{ bytes: pad(jpeg, MAX_IMAGE_BYTES + 1) }])).toEqual({ ok: false, code: "too_large" });
    expect(checkUploads([{ bytes: exe }])).toEqual({ ok: false, code: "bad_type" });
    const big = pad(jpeg, MAX_IMAGE_BYTES);
    expect(checkUploads([{ bytes: big }, { bytes: big }, { bytes: big }])).toEqual({ ok: false, code: "total_too_large" });
  });
});

describe("imageObjectKey / isTrustedBlobUrl", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  it("builds keys only from ids and random hex", () => {
    expect(imageObjectKey(id, "0123456789abcdef", "png")).toBe(`products/${id}/0123456789abcdef.png`);
    expect(() => imageObjectKey("../../etc", "0123456789abcdef", "png")).toThrow();
    expect(() => imageObjectKey(id, "../x", "png")).toThrow();
  });
  it("trusts only https blob-store hosts", () => {
    expect(isTrustedBlobUrl("https://abc123.public.blob.vercel-storage.com/products/x.png")).toBe(true);
    expect(isTrustedBlobUrl("http://abc.public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isTrustedBlobUrl("https://evil.com/x.png")).toBe(false);
    expect(isTrustedBlobUrl("https://public.blob.vercel-storage.com.evil.com/x.png")).toBe(false);
    expect(isTrustedBlobUrl("https://user:pw@abc.public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isTrustedBlobUrl("not a url")).toBe(false);
  });
});
