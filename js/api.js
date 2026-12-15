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

  async function request(method, params, body, timeoutMs) {
    if (!isConfigured()) throw new ApiError('O servidor do site ainda não foi configurado (js/config.js).', 'NOT_CONFIGURED');
    const url = new URL(cfg.apiUrl.trim());
    Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || cfg.requestTimeoutMs || 25000);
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
    post: (action, data = {}, timeoutMs) => request('POST', null, Object.assign({ action }, data), timeoutMs),
  };
})();

/* Contagem regressiva da renovação do registro (10 anos a partir da concessão).
 * Qualquer elemento com data-countdown="AAAA-MM-DD" (data de vencimento) é atualizado a cada segundo.
 */
window.anteroCountdown = (() => {
  const YEARS = 10;
  const ALERT_DAYS = 183;

  function renewalDate(concessao) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(concessao || ''));
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1] + YEARS, +m[2] - 1, +m[3]));
    if (d.getUTCMonth() !== +m[2] - 1) d.setUTCDate(0);
    return d.toISOString().slice(0, 10);
  }

  // Vencimento às 00:00 no horário de Fortaleza (UTC-3).
  const target = (venc) => Date.parse(`${venc}T00:00:00-03:00`);
  const daysLeft = (venc) => Math.ceil((target(venc) - Date.now()) / 86400000);

  function parts(venc) {
    const end = target(venc);
    const now = Date.now();
    if (!(end > now)) return { vencido: true };
    // Anos, meses e dias pelo calendário (horário de Fortaleza); horas, minutos e segundos do restante.
    const local = new Date(now - 3 * 3600000);
    let y = local.getUTCFullYear();
    let mo = local.getUTCMonth();
    let d = local.getUTCDate();
    const [ty, tm, td] = venc.split('-').map(Number);
    let years = ty - y;
    let months = tm - 1 - mo;
    let days = td - d;
    if (days < 0) {
      months -= 1;
      days += new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    // Ajusta o dia de hoje que já começou: conta horas até a meia-noite.
    const msToday = (now - 3 * 3600000) % 86400000;
    let rest = 86400000 - msToday;
    if (rest === 86400000) rest = 0;
    else if (days > 0) days -= 1;
    else if (months > 0) {
      months -= 1;
      days = new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate() - 1;
    } else if (years > 0) {
      years -= 1;
      months = 11;
      days = new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate() - 1;
    }
    const h = Math.floor(rest / 3600000);
    const mi = Math.floor((rest % 3600000) / 60000);
    const s = Math.floor((rest % 60000) / 1000);
    return { vencido: false, years, months, days, h, mi, s };
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const pad = (n) => String(n).padStart(2, '0');

  function text(venc) {
    const p = parts(venc);
    if (p.vencido) return 'Prazo de 10 anos encerrado';
    const big = [];
    if (p.years) big.push(plural(p.years, 'ano', 'anos'));
    if (p.months) big.push(plural(p.months, 'mês', 'meses'));
    big.push(plural(p.days, 'dia', 'dias'));
    return `${big.join(', ')} · ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`;
  }

  function tick() {
    document.querySelectorAll('[data-countdown]').forEach((el) => {
      const v = el.getAttribute('data-countdown');
      if (v) el.textContent = text(v);
    });
  }
  let timer = null;
  function start() {
    tick();
    if (!timer) timer = setInterval(tick, 1000);
  }

  function stage(venc, clienteAvisadoEm) {
    const dl = daysLeft(venc);
    if (dl <= 0) return 'vencido';
    if (clienteAvisadoEm) return 'avisado';
    return dl <= ALERT_DAYS ? 'avisar' : 'prazo';
  }

  return { renewalDate, daysLeft, parts, text, start, tick, stage, ALERT_DAYS };
})();
