// Electron is always the stand-in; the network and Claude packages too; the others are the real ones when installed.
const here = new URL('./', import.meta.url).href;
const own = (f) => ({ url: here + f, shortCircuit: true, format: 'module' });
const STANDS = new Set(['electron-updater', '@anthropic-ai/claude-agent-sdk', 'ws', 'selfsigned', 'qrcode']);
export async function resolve(spec, ctx, next) {
  if (spec === 'electron') return own('electron.mjs');
  if (STANDS.has(spec) || spec.startsWith('@modelcontextprotocol/')) return own(`any.mjs?${encodeURIComponent(spec)}`);
  try { return await next(spec, ctx); } catch (err) {
    if (err.code !== 'ERR_MODULE_NOT_FOUND' || /^(?:[./]|file:)/.test(spec)) throw err;
    return own(`any.mjs?${encodeURIComponent(spec)}`);
  }
}
