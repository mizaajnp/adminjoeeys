const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Decode the provider PNG unchanged; invalid/missing media uses the checkout fallback. */
export function decodeQrisImage(data?: string | null): Buffer | null {
  if (!data || data.length > 2_000_000) return null;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match || match[1].length % 4 !== 0) return null;
  const buffer = Buffer.from(match[1], "base64");
  if (buffer.length <= pngHeader.length || !buffer.subarray(0, pngHeader.length).equals(pngHeader)) return null;
  return buffer;
}
