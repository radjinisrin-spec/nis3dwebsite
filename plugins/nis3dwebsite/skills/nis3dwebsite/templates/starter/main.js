import { initI18n } from './i18n.js';
initI18n();                                                            // languages work on the static page too

// Gate: only GPU-backed browsers download and run the 3D experience; software renderers get the static page.
function gpuOk() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|softpipe|software/i.test(name);
  } catch { return false; }
}
// While the 3D boots, the page holds on the opening screen (html.booting) so text and 3D never get out of step.
const unboot = () => document.documentElement.classList.remove('booting');
setTimeout(unboot, 9000);                                              // safety net
if (gpuOk() || new URLSearchParams(location.search).has('force')) {
  import('./app.js').catch((e) => { console.error(e); document.body.classList.add('static'); unboot(); });
} else {
  document.body.classList.add('static'); unboot();
}
