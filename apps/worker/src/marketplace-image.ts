export async function digest(data: Uint8Array<ArrayBuffer>) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}

function chunk(type: string, data: Uint8Array) {
  const bytes = new Uint8Array(12 + data.length),
    view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(data, 8);
  let crc = -1;
  for (const byte of bytes.subarray(4, -4)) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  view.setUint32(bytes.length - 4, ~crc);
  return bytes;
}

// Only non-interlaced 8-bit RGB(A). Rebuild a bounded preview from pixels;
// never forward uploaded chunks, profiles, text or hidden transparent RGB.
export async function derivative(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const signature = bytes.slice(0, 8);
  if (signature.join() !== "137,80,78,71,13,10,26,10") throw Error();
  const header = bytes.slice(16, 29),
    w = view.getUint32(16),
    h = view.getUint32(20);
  const channels = header[9] === 6 ? 4 : 3;
  if (
    !w ||
    !h ||
    w > 4096 ||
    h > 4096 ||
    w * h > 4194304 ||
    header[8] !== 8 ||
    ![2, 6].includes(header[9]) ||
    header.slice(10).some(Boolean)
  )
    throw Error();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let end = false;
  for (let i = 8; i < bytes.length;) {
    const len = view.getUint32(i),
      name = String.fromCharCode(...bytes.slice(i + 4, i + 8));
    if (
      i + len + 12 > bytes.length ||
      end ||
      (i === 8 && (name !== "IHDR" || len !== 13)) ||
      (i > 8 && name === "IHDR")
    )
      throw Error();
    const data = bytes.slice(i + 8, i + 8 + len);
    if (chunk(name, data).some((v, k) => v !== bytes[i + k])) throw Error();
    if (name === "IDAT") parts.push(data);
    else if (name === "IEND" && !len) end = true;
    else if (
      name !== "IHDR" &&
      (!/^[a-z]/.test(name) || ["acTL", "tRNS"].includes(name))
    )
      throw Error();
    i += 12 + len;
  }
  if (!end) throw Error();
  const stride = w * channels + 1,
    pixels = new Uint8Array(stride * h);
  const reader = new Blob(parts)
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > pixels.length) {
      await reader.cancel();
      throw Error();
    }
    pixels.set(value, offset);
    offset += value.length;
  }
  if (offset !== pixels.length) throw Error();
  const step = Math.max(2, Math.ceil(Math.max(w, h) / 640)),
    width = Math.ceil(w / step),
    height = Math.ceil(h / step);
  const output = new Uint8Array((1 + width * channels) * height);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const start = y * stride,
      filter = pixels[start];
    if (filter > 4) throw Error();
    if (y % step === 0) pos++;
    for (let x = 1; x < stride; x++) {
      const i = start + x,
        a = x > channels ? pixels[i - channels] : 0,
        b = y ? pixels[i - stride] : 0,
        c = y && x > channels ? pixels[i - stride - channels] : 0;
      const pa = Math.abs(b - c),
        pb = Math.abs(a - c),
        pc = Math.abs(a + b - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      pixels[i] +=
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? (a + b) >> 1
                : paeth;
      if (
        y % step === 0 &&
        x % channels === 0 &&
        (x / channels - 1) % step === 0
      ) {
        if (channels !== 4 || pixels[i])
          output.set(pixels.subarray(i - channels + 1, i + 1), pos);
        pos += channels;
      }
    }
  }
  const dimensions = new DataView(header.buffer);
  dimensions.setUint32(0, width);
  dimensions.setUint32(4, height);
  const compressed = new Uint8Array(
    await new Response(
      new Blob([output]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  );
  if (compressed.length > 512000) throw Error();
  return new Uint8Array(
    await new Blob([
      signature,
      chunk("IHDR", header),
      chunk("IDAT", compressed),
      chunk("IEND", new Uint8Array()),
    ]).arrayBuffer(),
  );
}
