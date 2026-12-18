// qpdf JSON v2 represents indirect references as "number generation R" and
// prefixes literal strings with "u:" or "b:". Never rewrite encoded stream data.
type Dictionary = Record<string, unknown>;
interface PdfObject {
  value?: Dictionary;
  stream?: { dict: Dictionary; datafile: string };
}
export type ResourceTable = [Dictionary, Record<string, PdfObject>];

const imageKeys = new Set([
  '/Type', '/Subtype', '/Width', '/Height', '/BitsPerComponent', '/ColorSpace',
  '/Filter', '/DecodeParms', '/Decode', '/Interpolate', '/Intent',
]);
const fontKeys = new Set(['/Subtype', '/Filter', '/DecodeParms', '/Length1', '/Length2', '/Length3']);

// A fast bucket key avoids comparing every same-sized resource. Only a full
// byte comparison allows reuse, so a hash collision cannot change the PDF.
function bucket(bytes: Uint8Array) {
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 16777619);
  return hash;
}

/** Build a small qpdf update containing only the dictionaries with duplicate
 * references. The writer drops the redundant streams when no longer in use. */
export function resourcePatch([header, objects]: ResourceTable, files: Record<string, Uint8Array>): Uint8Array | undefined {
  const fonts = new Map<string, string>();
  for (const { value } of Object.values(objects)) {
    if (value?.['/Type'] !== '/FontDescriptor') continue;
    for (const key of ['/FontFile', '/FontFile2', '/FontFile3']) {
      const ref = value[key];
      if (typeof ref === 'string') fonts.set(ref, key);
    }
  }

  const first = new Map<string, Array<{ ref: string; bytes: Uint8Array }>>();
  const duplicates = new Map<string, string>();
  for (const [key, { stream }] of Object.entries(objects)) {
    if (!stream?.datafile || !key.startsWith('obj:')) continue;
    const bytes = files[stream.datafile];
    if (!bytes?.length) continue;
    const ref = key.slice(4);
    const kind = stream.dict['/Subtype'] === '/Image' ? 'image' : fonts.get(ref);
    if (!kind) continue;
    // Exclude tagged images, external content, masks and metadata. Encoding,
    // colour interpretation and all other accepted dictionary entries must match.
    const allowed = kind === 'image' ? imageKeys : fontKeys;
    if (!Object.keys(stream.dict).every(k => allowed.has(k))) continue;
    const identity = `${kind}:${JSON.stringify(stream.dict)}:${bytes.length}:${bucket(bytes)}`;
    const group = first.get(identity);
    const match = group?.find(entry => bytes.every((byte, i) => byte === entry.bytes[i]));
    if (match) duplicates.set(ref, match.ref);
    else if (group) group.push({ ref, bytes });
    else first.set(identity, [{ ref, bytes }]);
  }
  if (!duplicates.size) return;

  const rewrite = (target: Dictionary) => {
    let changed = false;
    const json = JSON.stringify(target, (_, value) => {
      if (typeof value !== 'string' || !duplicates.has(value)) return value;
      changed = true;
      return duplicates.get(value);
    });
    return changed ? JSON.parse(json) as Dictionary : undefined;
  };

  const updates: Record<string, PdfObject> = {};
  for (const [key, entry] of Object.entries(objects)) {
    if (!key.startsWith('obj:')) continue;
    if (entry.value) {
      const value = rewrite(entry.value);
      if (value) updates[key] = { value };
    } else if (entry.stream?.dict && !duplicates.has(key.slice(4))) {
      // Form XObjects, appearance streams and patterns can store inline /Resources
      // directly on their stream dictionary without a separate indirect object.
      const dict = rewrite(entry.stream.dict);
      if (dict) updates[key] = { stream: { dict } as NonNullable<PdfObject['stream']> };
    }
  }
  if (!Object.keys(updates).length) return;
  return new TextEncoder().encode(JSON.stringify({ qpdf: [header, updates] }));
}
