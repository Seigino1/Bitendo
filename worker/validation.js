import {Buffer} from 'node:buffer';
import pngjs from 'pngjs';

export const MiB = 1024 * 1024;
export class InputError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

function cleanPng(bytes, layers, limit) {
  try {
    const data = Buffer.from(bytes);
    const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
    if (!width || !height || width % layers || width / layers > 2048 || height > 2048 || width * height > 16777216) throw Error();
    for (let offset = 8; offset < data.length;) {
      const length = data.readUInt32BE(offset);
      const type = data.toString('ascii', offset + 4, offset + 8);
      if (type === 'acTL' || length > data.length - offset - 12) throw Error();
      offset += length + 12;
    }
    const image = pngjs.PNG.sync.read(data, {checkCRC: true});
    const clean = pngjs.PNG.sync.write(image);
    if (clean.length > limit) throw Error();
    return clean;
  } catch { throw new InputError('PNG 文件、尺寸或切片数量无效。'); }
}

export async function readUpload(request) {
  // Enforce the envelope limit even for clients using chunked transfer.
  const max = 9 * MiB + 16384;
  const reader = request.body?.getReader();
  if (!reader) throw new InputError('缺少文件。');
  const chunks = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); throw new InputError('作品包过大。', 413); }
    chunks.push(value);
  }
  let form;
  try { form = await new Response(new Blob(chunks), {headers: {'Content-Type': request.headers.get('Content-Type') || ''}}).formData(); }
  catch { throw new InputError('需要 multipart/form-data。'); }
  function text(name, limit) {
    const value = form.get(name);
    if (typeof value !== 'string' || !value.trim() || [...value.trim()].length > limit) throw new InputError('请检查作品名称和介绍。');
    return value.trim();
  }
  const title = text('title', 64), description = text('description', 300), category = form.get('category');
  if (!['games', 'models', 'other'].includes(category)) throw new InputError('分区无效。');
  const layers = Number(form.get('layers') ?? 1);
  if (!Number.isInteger(layers) || layers < 1 || layers > 128) throw new InputError('切片数量无效。');
  async function file(name, maxSize) {
    const item = form.get(name);
    if (!(item instanceof File) || !item.size || item.size > maxSize) throw new InputError('文件缺失或超出大小限制。', 400);
    return new Uint8Array(await item.arrayBuffer());
  }
  let bytes = await file('file', 8 * MiB);
  if (category === 'models') bytes = cleanPng(bytes, layers, 8 * MiB);
  else {
    try { if (!/<(?:!doctype\s+html|html|body|canvas|script)\b/i.test(new TextDecoder('utf-8', {fatal:true}).decode(bytes))) throw Error(); }
    catch { throw new InputError('需要可独立打开的 UTF-8 HTML。'); }
  }
  const cover = form.has('cover') ? cleanPng(await file('cover', MiB), 1, MiB) : null;
  return {meta: {category, layers, title, description}, bytes, cover};
}
