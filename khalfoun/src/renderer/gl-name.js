// Is there a real graphics chip? (three.js is not needed to know)

/** A GPU renderer name that means the drawing is done by the processor (no graphics card). */
export const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

/**
 * True when this page can draw 3D on a real graphics chip (checked once, before building).
 * Software WebGL (no driver, a remote session, a test machine) would take the processor away
 * from listening and speaking, so he stays 2D there.
 */
export function webglAvailable({ allowSoftware = false } = {}) {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '') : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return allowSoftware || !SOFTWARE_GL.test(name);
  } catch { return false; }
}
