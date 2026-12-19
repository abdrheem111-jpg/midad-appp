// Khalfoun 5.6: Khalfoun's tool shapes (JSON Schema made by zod) in the plainer form Gemini's
// function calling takes (an OpenAPI subset: no free-form maps, no `const`, enums of text only).
//
// A free-form object (a map such as `values: {الاسم: "..."}`, or a stage beat with any keys) has
// no Gemini form, so Gemini is asked for it as JSON text instead, and `reviveJson` turns that text
// back into the object before the tool sees it. Every other shape stays as it is, so the tool's own
// checks (zod, then core/tool-guide.js) still run on exactly what the tool expects.

const KEEP = new Set(['type', 'format', 'description', 'nullable', 'enum', 'items', 'properties', 'required',
  'minItems', 'maxItems', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'anyOf', 'title']);
const NUM_FORMATS = new Set(['float', 'double', 'int32', 'int64']);
const JSON_NOTE = 'اكتبها نص JSON (كائن).';

const freeForm = (s) => s && s.type === 'object' && (!s.properties || !Object.keys(s.properties).length)
  && (s.additionalProperties !== undefined || s.propertyNames !== undefined || !s.properties || !Object.keys(s.properties || {}).length);

/**
 * @param {object} schema a tool's inputSchema (JSON Schema)
 * @returns {{schema: object|null, json: string[][]}} the Gemini form (null: the tool takes nothing)
 *   and the paths of the values asked for as JSON text («[]» is «every item of this list»)
 */
export function geminiSchema(schema) {
  const json = [];
  const walk = (s, path) => {
    if (!s || typeof s !== 'object') return { type: 'string' };
    // a map / an object with any keys: asked for as JSON text
    if (freeForm(s) && path.length) {
      json.push(path);
      return { type: 'string', description: [s.description, JSON_NOTE].filter(Boolean).join(' ') };
    }
    const out = {};
    let type = s.type;
    if (Array.isArray(type)) {
      const real = type.filter((x) => x !== 'null');
      if (real.length < type.length) out.nullable = true;
      // two kinds («رقم أو نص»): text carries both, and the tool's own check reads it
      type = real.length === 1 ? real[0] : 'string';
    }
    if (s.const !== undefined) {
      if (typeof s.const === 'string') { out.type = 'string'; out.enum = [s.const]; } else if (type) out.type = type;
    } else if (type) out.type = type;
    for (const [k, v] of Object.entries(s)) {
      if (!KEEP.has(k) || k === 'type' || k === 'properties' || k === 'items' || k === 'anyOf' || k === 'required') continue;
      if (k === 'enum') {
        // Gemini takes a list of choices for text only
        if ((out.type || type) === 'string' && Array.isArray(v)) out.enum = v.map(String);
        else if (Array.isArray(v)) out.description = [out.description || s.description, `القيم: ${v.join('، ')}`].filter(Boolean).join(' ');
        continue;
      }
      if (k === 'format') {
        const t = out.type || type;
        if ((t === 'string' && (v === 'date-time' || v === 'enum')) || ((t === 'number' || t === 'integer') && NUM_FORMATS.has(v))) out.format = v;
        continue;
      }
      if (k === 'pattern' && (out.type || type) !== 'string') continue;
      if (k === 'description') { out.description = out.description ? `${v} ${out.description}` : v; continue; }
      out[k] = v;
    }
    if (s.exclusiveMinimum !== undefined && out.minimum === undefined && typeof s.exclusiveMinimum === 'number') out.minimum = s.exclusiveMinimum;
    if (s.exclusiveMaximum !== undefined && out.maximum === undefined && typeof s.exclusiveMaximum === 'number') out.maximum = s.exclusiveMaximum;
    if (Array.isArray(s.anyOf)) {
      out.anyOf = s.anyOf.map((x, i) => walk(x, path)).filter(Boolean);
      // a list of choices that are all plain text: one enum (simpler for every model)
      if (out.anyOf.every((x) => x.type === 'string' && Array.isArray(x.enum) && Object.keys(x).every((k) => ['type', 'enum', 'description'].includes(k)))) {
        out.type = 'string'; out.enum = [...new Set(out.anyOf.flatMap((x) => x.enum))]; delete out.anyOf;
      } else if (out.anyOf.some((x) => x.type === 'string' && !x.enum && x.description?.endsWith(JSON_NOTE))) {
        // a choice between a map and something else: JSON text for all of it
        json.push(path);
        return { type: 'string', description: [s.description, JSON_NOTE].filter(Boolean).join(' ') };
      }
    }
    if (s.properties && typeof s.properties === 'object') {
      out.type = 'object';
      out.properties = {};
      for (const [k, v] of Object.entries(s.properties)) out.properties[k] = walk(v, [...path, k]);
      const req = Array.isArray(s.required) ? s.required.filter((k) => k in out.properties) : [];
      if (req.length) out.required = req;
    }
    if (s.items) out.items = walk(s.items, [...path, '[]']);
    if (out.type === 'array' && !out.items) out.items = { type: 'string' };
    return out;
  };
  const top = walk(schema || {}, []);
  if (!top.properties || !Object.keys(top.properties).length) return { schema: null, json };
  return { schema: { type: 'object', properties: top.properties, ...(top.required ? { required: top.required } : {}) }, json };
}

/**
 * Turns the JSON text Gemini wrote for a map back into the object (only at the paths geminiSchema
 * named). Text that is not JSON is left as it is: the tool's own check then says what is wrong.
 * @param {object} args
 * @param {string[][]} paths
 */
export function reviveJson(args, paths) {
  if (!args || typeof args !== 'object' || !paths?.length) return args;
  const at = (node, path) => {
    if (node === null || node === undefined || !path.length) return node;
    const [head, ...rest] = path;
    if (head === '[]') return Array.isArray(node) ? node.map((x) => (rest.length ? at(x, rest) : parse(x))) : node;
    if (typeof node !== 'object' || !(head in node)) return node;
    return { ...node, [head]: rest.length ? at(node[head], rest) : parse(node[head]) };
  };
  let out = args;
  for (const p of paths) out = at(out, p);
  return out;
}

function parse(v) {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  if (!/^[[{]/.test(t)) return v;
  try { return JSON.parse(t); } catch { return v; }
}
