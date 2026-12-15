/* Comunicação com o Apps Script (Google Planilhas).
 * O Apps Script responde /exec com um redirecionamento; só a resposta final tem o cabeçalho CORS.
 * Por isso: modo "cors" padrão, corpo JSON enviado como text/plain (sem pré-verificação) e sem credenciais.
 */
class ApiError extends Error {
  constructor(message, code = 'REQUEST_FAILED') {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

const anteroApi = (() => {
  const cfg = window.ANTERO_CONFIG || {};

  function isConfigured() {
    return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(String(cfg.apiUrl || '').trim());
  }

  async function request(method, params, body) {
    if (!isConfigured()) throw new ApiError('O servidor do site ainda não foi configurado (js/config.js).', 'NOT_CONFIGURED');
    const url = new URL(cfg.apiUrl.trim());
    Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.requestTimeoutMs || 25000);
    let response;
    try {
      response = await fetch(url.toString(), {
        method,
        redirect: 'follow',
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal,
        headers: body ? { 'Content-Type': 'text/plain;charset=utf-8' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw new ApiError('O servidor demorou para responder. Tente novamente.', 'TIMEOUT');
      throw new ApiError('Não foi possível conectar. Verifique sua internet e tente novamente.', 'NETWORK');
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch (err) {
      throw new ApiError('O servidor respondeu em formato inesperado. Confira se a implantação do Apps Script está com acesso "Qualquer pessoa".', 'INVALID_RESPONSE');
    }
    if (!response.ok || !payload || payload.ok !== true) {
      throw new ApiError((payload && payload.error) || 'Não foi possível concluir a operação.', (payload && payload.code) || 'REQUEST_FAILED');
    }
    return payload;
  }

  return {
    isConfigured,
    get: (action, params = {}) => request('GET', Object.assign({ action }, params)),
    post: (action, data = {}) => request('POST', null, Object.assign({ action }, data)),
  };
})();
