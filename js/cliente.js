/* Área do Cliente — Antero Consultoria.
 * Os dados ficam no servidor (Apps Script) e só chegam a quem entrou com e-mail e senha.
 * Os direitos são da Antero Consultoria e Registro de Marcas.
 */
(() => {
  const TOKEN_KEY = 'antero_cliente_token';
  const cfg = window.ANTERO_CONFIG || {};
  const UPLOAD_TIMEOUT = 90000;
  const state = { data: null, receiptFile: null };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
  const icons = () => window.lucide && window.lucide.createIcons();
  const token = () => sessionStorage.getItem(TOKEN_KEY) || '';
  const brDate = (iso) => {
    const p = String(iso || '').slice(0, 10).split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : '';
  };
  const brDateTime = (v) => {
    const [d, t] = String(v || '').split(' ');
    return brDate(d) + (t ? ` às ${t}` : '');
  };
  const waDigits = String(cfg.whatsapp || '').replace(/\D/g, '');

  // Etapas mostradas na linha do tempo de cada processo.
  const STEPS = ['Pedido protocolado', 'Publicação', 'Exame do INPI', 'Deferimento', 'Registro concedido'];
  const STEP_OF = {
    'Em preparação': -1,
    'Pedido protocolado': 0,
    'Aguardando publicação': 0,
    'Prazo de oposição': 1,
    'Oposição apresentada': 2,
    'Em exame': 2,
    'Exigência a cumprir': 2,
    Recurso: 2,
    Deferido: 3,
    'Aguardando taxa de concessão': 3,
    'Registro concedido': 4,
  };
  const STATUS_TONE = {
    'Registro concedido': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Deferido: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'Exigência a cumprir': 'bg-amber-50 text-amber-800 border-amber-200',
    'Aguardando taxa de concessão': 'bg-amber-50 text-amber-800 border-amber-200',
    'Oposição apresentada': 'bg-amber-50 text-amber-800 border-amber-200',
    Indeferido: 'bg-rose-50 text-rose-700 border-rose-200',
    Arquivado: 'bg-slate-100 text-slate-600 border-slate-200',
  };

  function toast(msg, type = 'success') {
    const el = document.createElement('div');
    el.className = `px-4 py-3 rounded-xl shadow-xl text-sm font-medium text-white ${type === 'success' ? 'bg-antero-dark' : 'bg-red-600'}`;
    el.textContent = msg;
    $('toast-container').appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  function showError(id, msg) {
    const el = $(id);
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
  }

  async function call(action, data = {}, timeoutMs) {
    try {
      return await anteroApi.post(action, Object.assign({ token: token() }, data), timeoutMs);
    } catch (err) {
      if (err.code === 'SESSION_EXPIRED') {
        sessionStorage.removeItem(TOKEN_KEY);
        showLogin();
        showError('login-error', err.message);
      }
      throw err;
    }
  }

  async function withButton(btn, task) {
    btn.disabled = true;
    btn.classList.add('opacity-60');
    try {
      return await task();
    } finally {
      btn.disabled = false;
      btn.classList.remove('opacity-60');
    }
  }

  function downloadPayload(res) {
    const bin = atob(res.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: res.mimeType || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = res.nome || 'arquivo';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------ LOGIN

  function showLogin() {
    $('view-panel').classList.add('hidden');
    $('btn-logout').classList.add('hidden');
    $('view-login').classList.remove('hidden');
    $('login-password').value = '';
    if (!anteroApi.isConfigured()) $('login-not-configured').classList.remove('hidden');
  }

  function showPanel() {
    $('view-login').classList.add('hidden');
    $('view-panel').classList.remove('hidden');
    $('btn-logout').classList.remove('hidden');
    selectTab('andamento');
    loadData();
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('login-error', '');
    const email = $('login-email').value.trim();
    const password = $('login-password').value;
    if (!email || !password) return showError('login-error', 'Informe e-mail e senha.');
    await withButton($('login-btn'), async () => {
      try {
        const res = await anteroApi.post('client_login', { email, password });
        sessionStorage.setItem(TOKEN_KEY, res.token);
        showPanel();
      } catch (err) {
        showError('login-error', err.message);
      }
    });
  });

  $('btn-logout').addEventListener('click', async () => {
    try {
      await anteroApi.post('client_logout', { token: token() });
    } catch (err) {
      /* sai mesmo assim */
    }
    sessionStorage.removeItem(TOKEN_KEY);
    state.data = null;
    showLogin();
  });

  // ------------------------------------------------------------ ABAS

  function selectTab(name) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${name}`));
    if (name === 'contato') scrollMessages();
  }
  document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));

  async function loadData() {
    try {
      state.data = await call('client_data');
      renderAll();
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    }
  }

  function renderAll() {
    const d = state.data;
    $('client-name').textContent = d.cliente.nome;
    $('client-company').textContent = d.cliente.empresa || '';
    renderProcesses();
    renderMaterials();
    renderReceipts();
    renderMessages();
    renderMeetingTimes();
    setupContactLinks();
    icons();
  }

  // ------------------------------------------------------------ PROCESSOS

  function timeline(status) {
    const step = STEP_OF[status];
    if (step === undefined) return '';
    return `
      <ol class="grid grid-cols-5 gap-1 mt-5" aria-label="Etapas do registro">
        ${STEPS.map((label, i) => {
          const done = i <= step;
          return `<li class="flex flex-col gap-1.5">
              <span class="h-1.5 rounded-full ${done ? 'bg-antero-teal' : 'bg-slate-200'}"></span>
              <span class="text-[10px] sm:text-[11px] leading-tight ${i === step ? 'font-bold text-antero-dark' : done ? 'text-slate-600' : 'text-slate-400'}">${label}</span>
            </li>`;
        }).join('')}
      </ol>`;
  }

  function renewalBox(p) {
    const CD = window.anteroCountdown;
    const venc = CD && CD.renewalDate(p.dataConcessao);
    if (!venc) return '';
    const dl = CD.daysLeft(venc);
    const soon = dl > 0 && dl <= CD.ALERT_DAYS;
    return `
        <div class="mt-5 rounded-2xl border ${soon ? 'border-amber-300 bg-amber-50' : 'border-cyan-200 bg-antero-tealSoft/50'} p-4 sm:p-5">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-antero-muted flex items-center gap-1.5"><i data-lucide="hourglass" class="w-3.5 h-3.5"></i>Renovação do registro</p>
              <p class="text-sm mt-1">Concedido em <strong>${brDate(p.dataConcessao)}</strong> · vale 10 anos, até <strong>${brDate(venc)}</strong></p>
            </div>
            <div class="sm:text-right">
              <p class="text-[11px] font-bold uppercase tracking-wider text-antero-muted">Tempo até a renovação</p>
              <p class="font-mono font-bold text-lg text-antero-tealDark" data-countdown="${venc}"></p>
            </div>
          </div>
          ${soon ? '<p class="text-sm text-amber-900 mt-3">A renovação está próxima. Nossa equipe vai entrar em contato para iniciar o pedido ao INPI.</p>' : ''}
        </div>`;
  }

  const isGranted = (p) => p.status === 'Registro concedido' || !!p.dataConcessao;

  function processHeader(p) {
    return `
        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <p class="text-xs font-bold uppercase tracking-wider text-antero-muted">Marca</p>
            <h2 class="font-display font-extrabold text-xl">${esc(p.marca)}</h2>
            <p class="text-sm text-antero-muted mt-1">
              ${p.numeroProcesso ? `Processo INPI nº <strong class="text-antero-dark">${esc(p.numeroProcesso)}</strong>` : 'Número do processo ainda não informado'}
              ${p.classe ? ` · Classe ${esc(p.classe)}` : ''}
            </p>
          </div>
          <span class="self-start inline-flex items-center text-xs font-bold px-3 py-1.5 rounded-full border ${STATUS_TONE[p.status] || 'bg-antero-tealSoft text-antero-tealDark border-cyan-200'}">${esc(p.status)}</span>
        </div>`;
  }

  function sectionTitle(icon, text) {
    return `<p class="text-xs font-bold uppercase tracking-wider text-antero-muted flex items-center gap-1.5"><i data-lucide="${icon}" class="w-3.5 h-3.5"></i>${text}</p>`;
  }

  function daysUntil(iso) {
    const CD = window.anteroCountdown;
    if (CD && CD.daysLeft) return CD.daysLeft(iso);
    return Math.ceil((new Date(iso + 'T23:59:59-03:00') - Date.now()) / 86400000);
  }

  function deadlineBox(p) {
    if (!p.proximoPrazo) return '';
    const dl = daysUntil(p.proximoPrazo);
    const tone = dl < 0 ? 'border-slate-200 bg-slate-50' : dl <= 15 ? 'border-amber-300 bg-amber-50' : 'border-cyan-200 bg-antero-tealSoft/50';
    const when = dl < 0 ? 'prazo encerrado' : dl === 0 ? 'vence hoje' : dl === 1 ? 'falta 1 dia' : `faltam ${dl} dias`;
    return `
        <div class="rounded-xl border ${tone} p-4">
          ${sectionTitle('calendar-clock', 'Próximo prazo')}
          <p class="mt-1"><strong>${brDate(p.proximoPrazo)}</strong> <span class="text-sm text-antero-muted">(${when})</span></p>
          ${p.proximoPrazoDescricao ? `<p class="text-sm mt-1">${esc(p.proximoPrazoDescricao)}</p>` : ''}
        </div>`;
  }

  function pendingBox(p) {
    const items = String(p.pendencias || '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (!items.length) return '';
    return `
        <div class="rounded-xl border border-amber-300 bg-amber-50 p-4">
          ${sectionTitle('list-checks', 'O que precisamos de você')}
          <ul class="mt-2 space-y-1.5">${items
            .map((t) => `<li class="flex items-start gap-2 text-sm"><i data-lucide="circle-alert" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5"></i><span>${esc(t)}</span></li>`)
            .join('')}</ul>
          <p class="text-xs text-amber-900 mt-2">Dúvidas? Use a aba "Falar com a equipe". Comprovantes vão na aba "Comprovantes".</p>
        </div>`;
  }

  function historyBox(p) {
    const h = Array.isArray(p.historico) ? p.historico : [];
    if (!h.length) return '';
    return `
        <details class="mt-5 rounded-xl border border-slate-200 p-4" ${h.length <= 3 ? 'open' : ''}>
          <summary class="cursor-pointer text-xs font-bold uppercase tracking-wider text-antero-muted">Histórico do processo (${h.length})</summary>
          <ol class="mt-3 border-l-2 border-cyan-200 ml-1.5 space-y-3">${h
            .map(
              (x) => `<li class="pl-4 relative"><span class="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-antero-teal"></span>
                <p class="text-xs font-bold text-antero-tealDark">${brDate(x.data) || 'Sem data'}</p>
                <p class="text-sm whitespace-pre-line">${esc(x.texto)}</p></li>`
            )
            .join('')}</ol>
        </details>`;
  }

  function docsBox(p) {
    const docs = (state.data.documentos || []).filter((d) => d.processoId === p.id);
    if (!docs.length) return '';
    return `
        <div class="mt-5">
          ${sectionTitle('folder-open', 'Documentos')}
          <div class="mt-2 grid sm:grid-cols-2 gap-2">${docs
            .map(
              (d) => `<button type="button" data-doc="${esc(d.id)}" class="flex items-center gap-3 text-left rounded-xl border border-slate-200 bg-white hover:border-antero-teal px-3 py-2.5">
                <i data-lucide="file-down" class="w-5 h-5 text-antero-teal shrink-0"></i>
                <span class="min-w-0"><span class="block text-sm font-semibold truncate">${esc(d.titulo)}</span><span class="block text-[11px] text-antero-muted">${brDateTime(d.criadoEm)}</span></span>
              </button>`
            )
            .join('')}</div>
        </div>`;
  }

  function certButton(p) {
    return p.temCertificado
      ? `<button type="button" data-cert="${esc(p.id)}" class="admin-btn-primary"><i data-lucide="download" class="w-4 h-4"></i><span>Baixar certificado de registro</span></button>`
      : '<span class="text-xs text-antero-muted">O certificado aparece aqui quando for anexado pela equipe.</span>';
  }

  function progressCard(p) {
    const side = [pendingBox(p), deadlineBox(p)].filter(Boolean).join('');
    return `
      <article class="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        ${processHeader(p)}
        ${timeline(p.status)}
        ${side ? `<div class="grid sm:grid-cols-2 gap-4 mt-5">${side}</div>` : ''}
        ${
          p.informacoes
            ? `<div class="mt-5 rounded-xl border border-cyan-200 bg-antero-tealSoft/40 p-4">${sectionTitle('info', 'O que você precisa saber')}<p class="text-sm mt-2 whitespace-pre-line leading-relaxed">${esc(p.informacoes)}</p></div>`
            : ''
        }
        <div class="grid sm:grid-cols-2 gap-4 mt-5">
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <p class="text-xs font-bold uppercase tracking-wider text-antero-muted">Data da solicitação do registro</p>
            <p class="font-semibold mt-1">${brDate(p.dataSolicitacao) || 'Ainda não informada'}</p>
          </div>
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <p class="text-xs font-bold uppercase tracking-wider text-antero-muted">Última diligência${p.dataUltimaDiligencia ? ` · ${brDate(p.dataUltimaDiligencia)}` : ''}</p>
            <p class="text-sm mt-1 whitespace-pre-line">${esc(p.ultimaDiligencia) || 'Nenhuma diligência registrada até agora.'}</p>
          </div>
        </div>
        ${p.proximoPasso ? `<p class="text-sm mt-4"><strong>Próximo passo:</strong> ${esc(p.proximoPasso)}</p>` : ''}
        ${historyBox(p)}
        ${docsBox(p)}
        <div class="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-slate-100">
          <p class="text-[11px] text-slate-400">Atualizado em ${brDateTime(p.atualizadoEm)}</p>
          ${p.temCertificado ? certButton(p) : '<span class="text-xs text-antero-muted">Quando o registro for concedido, a marca passa para a aba "Marcas concedidas".</span>'}
        </div>
      </article>`;
  }

  function grantedCard(p) {
    return `
      <article class="bg-white rounded-2xl border border-emerald-200 p-5 sm:p-6 flex flex-col">
        ${processHeader(p)}
        ${renewalBox(p)}
        ${docsBox(p)}
        ${historyBox(p)}
        <div class="flex flex-wrap items-center justify-between gap-3 mt-auto pt-5">
          ${certButton(p)}
        </div>
      </article>`;
  }

  function renderProcesses() {
    const all = state.data.processos;
    const progress = all.filter((p) => !isGranted(p));
    const granted = all.filter(isGranted);
    $('count-andamento').textContent = progress.length;
    $('count-concedidas').textContent = granted.length;
    $('proc-empty').classList.toggle('hidden', progress.length > 0);
    $('granted-empty').classList.toggle('hidden', granted.length > 0);
    $('proc-list').innerHTML = progress.map(progressCard).join('');
    $('granted-list').innerHTML = granted.map(grantedCard).join('');
    if (!state.tabChosen && !progress.length && granted.length) selectTab('concedidas');
    state.tabChosen = true;
    if (window.anteroCountdown) window.anteroCountdown.start();
  }

  async function onProcessClick(e) {
    const btn = e.target.closest('[data-cert],[data-doc]');
    if (!btn) return;
    await withButton(btn, async () => {
      try {
        const res = btn.dataset.cert
          ? await call('client_download_certificate', { processoId: btn.dataset.cert }, UPLOAD_TIMEOUT)
          : await call('client_download_document', { id: btn.dataset.doc }, UPLOAD_TIMEOUT);
        downloadPayload(res);
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
      }
    });
  }
  $('proc-list').addEventListener('click', onProcessClick);
  $('granted-list').addEventListener('click', onProcessClick);

  // ------------------------------------------------------------ MEUS MATERIAIS

  function materialButton(attrs, icon, title, sub) {
    return `<button type="button" ${attrs} class="flex items-center gap-3 text-left rounded-xl border border-slate-200 bg-white hover:border-antero-teal px-3 py-2.5">
        <i data-lucide="${icon}" class="w-5 h-5 text-antero-teal shrink-0"></i>
        <span class="min-w-0"><span class="block text-sm font-semibold truncate">${esc(title)}</span>${sub ? `<span class="block text-[11px] text-antero-muted">${esc(sub)}</span>` : ''}</span>
        <i data-lucide="download" class="w-4 h-4 text-slate-400 ml-auto shrink-0"></i>
      </button>`;
  }

  function renderMaterials() {
    const d = state.data;
    const groups = new Map();
    const add = (marca, html) => {
      const key = marca || 'Outros materiais';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(html);
    };
    const marcaOf = Object.fromEntries(d.processos.map((p) => [p.id, p.marca]));
    d.processos.filter((p) => p.temCertificado).forEach((p) =>
      add(p.marca, materialButton(`data-cert="${esc(p.id)}"`, 'file-badge', 'Certificado de registro', p.numeroProcesso ? `Processo nº ${p.numeroProcesso}` : ''))
    );
    (d.materiais || []).forEach((m) =>
      add(m.marca, materialButton(`data-mat-t="${esc(m.testimonialId)}" data-mat-i="${esc(m.imageId)}"`, 'image', m.titulo, 'Arquivo original'))
    );
    (d.documentos || []).forEach((doc) =>
      add(marcaOf[doc.processoId], materialButton(`data-doc="${esc(doc.id)}"`, 'file-down', doc.titulo, brDateTime(doc.criadoEm)))
    );
    let total = 0;
    groups.forEach((v) => (total += v.length));
    $('count-materiais').textContent = total;
    $('mat-empty').classList.toggle('hidden', total > 0);
    $('mat-list').innerHTML = [...groups.entries()]
      .map(
        ([marca, items]) => `<section class="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 class="font-display font-bold text-lg mb-3">${esc(marca)}</h2>
          <div class="grid sm:grid-cols-2 gap-2">${items.join('')}</div>
        </section>`
      )
      .join('');
  }

  $('mat-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-mat-t]');
    if (!btn) return onProcessClick(e);
    await withButton(btn, async () => {
      try {
        downloadPayload(await call('client_download_material', { testimonialId: btn.dataset.matT, imageId: btn.dataset.matI }, UPLOAD_TIMEOUT));
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
      }
    });
  });

  // ------------------------------------------------------------ COMPROVANTES

  function renderReceipts() {
    const { processos, comprovantes } = state.data;
    $('rc-processo').innerHTML =
      processos.map((p) => `<option value="${esc(p.id)}">${esc(p.marca)}${p.numeroProcesso ? ` (nº ${esc(p.numeroProcesso)})` : ''}</option>`).join('') +
      '<option value="">Outro assunto</option>';
    const names = Object.fromEntries(processos.map((p) => [p.id, p.marca]));
    $('rc-empty').classList.toggle('hidden', comprovantes.length > 0);
    $('rc-list').innerHTML = comprovantes
      .map(
        (r) => `
      <div class="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
        <div class="min-w-0">
          <p class="font-semibold text-sm truncate">${esc(r.descricao || r.nomeArquivo)}</p>
          <p class="text-xs text-antero-muted">${names[r.processoId] ? `${esc(names[r.processoId])} · ` : ''}Enviado em ${brDateTime(r.enviadoEm)}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-[11px] font-bold px-2.5 py-1 rounded-full ${r.status === 'Conferido' ? 'bg-emerald-50 text-emerald-700' : r.status === 'Pendente de ajuste' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}">${esc(r.status)}</span>
          <button type="button" data-receipt="${esc(r.id)}" class="chip-btn border border-slate-200 hover:bg-slate-50"><i data-lucide="download" class="w-3.5 h-3.5"></i>Baixar</button>
        </div>
      </div>`
      )
      .join('');
  }

  $('rc-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-receipt]');
    if (!btn) return;
    await withButton(btn, async () => {
      try {
        downloadPayload(await call('client_download_receipt', { id: btn.dataset.receipt }, UPLOAD_TIMEOUT));
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
      }
    });
  });

  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) return reject(new Error('Envie o arquivo em PDF, JPG ou PNG.'));
      if (file.size > 6 * 1024 * 1024) return reject(new Error('Arquivo acima de 6 MB. Use um arquivo menor.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  $('rc-file').addEventListener('change', (e) => {
    state.receiptFile = e.target.files[0] || null;
    $('rc-file-name').textContent = state.receiptFile ? state.receiptFile.name : 'Nenhum arquivo escolhido.';
    showError('rc-error', '');
  });

  $('rc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('rc-error', '');
    if (!state.receiptFile) return showError('rc-error', 'Escolha o arquivo do comprovante.');
    await withButton($('rc-save'), async () => {
      try {
        const arquivo = await readFile(state.receiptFile);
        const res = await call(
          'client_upload_receipt',
          {
            processoId: $('rc-processo').value,
            descricao: $('rc-descricao').value.trim(),
            nomeArquivo: state.receiptFile.name,
            arquivo,
          },
          UPLOAD_TIMEOUT
        );
        state.data.comprovantes.unshift(res.item);
        renderReceipts();
        icons();
        $('rc-form').reset();
        state.receiptFile = null;
        $('rc-file-name').textContent = 'Nenhum arquivo escolhido.';
        toast('Comprovante enviado. A nossa equipe vai conferir.');
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') showError('rc-error', err.message);
      }
    });
  });

  // ------------------------------------------------------------ MENSAGENS E CONTATO

  function setupContactLinks() {
    const nome = state.data.cliente.nome;
    const text = `Olá! Sou ${nome}${state.data.cliente.empresa ? `, da ${state.data.cliente.empresa}` : ''}, cliente da Antero Consultoria, e gostaria de falar sobre o meu processo.`;
    if (waDigits) $('contact-whatsapp').href = `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
    else $('contact-whatsapp').classList.add('hidden');
    if (cfg.email) $('contact-email').href = `mailto:${encodeURIComponent(cfg.email)}?subject=${encodeURIComponent('Área do Cliente — ' + nome)}`;
    else $('contact-email').classList.add('hidden');
  }

  function renderMessages() {
    const list = state.data.mensagens;
    $('msg-empty').classList.toggle('hidden', list.length > 0);
    $('msg-list').innerHTML = list
      .map((m) => {
        const mine = m.origem === 'cliente';
        return `
        <div class="flex ${mine ? 'justify-end' : 'justify-start'}">
          <div class="max-w-[85%] rounded-2xl px-4 py-2.5 ${mine ? 'bg-antero-teal text-white rounded-br-sm' : 'bg-slate-100 text-antero-dark rounded-bl-sm'}">
            <p class="text-[11px] font-bold ${mine ? 'text-cyan-100' : 'text-antero-muted'}">${mine ? 'Você' : 'Equipe Antero'} · ${brDateTime(m.criadoEm)}</p>
            <p class="text-sm whitespace-pre-line mt-0.5">${esc(m.texto)}</p>
          </div>
        </div>`;
      })
      .join('');
    scrollMessages();
  }

  function scrollMessages() {
    const box = $('msg-list');
    box.scrollTop = box.scrollHeight;
  }

  $('msg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('msg-error', '');
    const texto = $('msg-texto').value.trim();
    if (!texto) return showError('msg-error', 'Escreva a sua mensagem.');
    await withButton($('msg-send'), async () => {
      try {
        const res = await call('client_message', { texto });
        state.data.mensagens.push(res.item);
        renderMessages();
        $('msg-texto').value = '';
        toast('Mensagem enviada para a nossa equipe.');
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') showError('msg-error', err.message);
      }
    });
  });

  // ------------------------------------------------------------ REUNIÃO

  function renderMeetingTimes() {
    const times = state.data.horarios || [];
    $('mt-horario').innerHTML = '<option value="">Escolha</option>' + times.map((t) => `<option>${esc(t)}</option>`).join('');
    const today = new Date();
    const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    $('mt-data').min = iso;
  }

  $('mt-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('mt-error', '');
    const data = $('mt-data').value;
    const horario = $('mt-horario').value;
    if (!data) return showError('mt-error', 'Escolha a data.');
    if (!horario) return showError('mt-error', 'Escolha o horário.');
    await withButton($('mt-save'), async () => {
      try {
        await call('client_meeting', { data, horario, assunto: $('mt-assunto').value.trim() });
        $('mt-form').reset();
        toast(`Pedido de reunião enviado para ${brDate(data)} às ${horario}. Vamos confirmar com você.`);
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') showError('mt-error', err.message);
      }
    });
  });

  // ------------------------------------------------------------ SENHA

  $('pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('pw-error', '');
    const next = $('pw-new').value;
    if (next.length < 8) return showError('pw-error', 'A nova senha precisa ter pelo menos 8 caracteres.');
    if (next !== $('pw-confirm').value) return showError('pw-error', 'As duas senhas novas não são iguais.');
    await withButton($('pw-save'), async () => {
      try {
        await call('client_change_password', { currentPassword: $('pw-current').value, newPassword: next });
        $('pw-form').reset();
        sessionStorage.removeItem(TOKEN_KEY);
        showLogin();
        toast('Senha trocada. Entre de novo com a nova senha.');
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') showError('pw-error', err.message);
      }
    });
  });

  // ------------------------------------------------------------ INÍCIO

  document.addEventListener('DOMContentLoaded', async () => {
    $('footer-year').textContent = new Date().getFullYear();
    if (waDigits) {
      $('login-help').href = `https://wa.me/${waDigits}?text=${encodeURIComponent('Olá! Preciso de ajuda para acessar a Área do Cliente da Antero Consultoria.')}`;
    }
    icons();
    if (!anteroApi.isConfigured() || !token()) return showLogin();
    try {
      await anteroApi.post('client_session', { token: token() });
      showPanel();
    } catch (err) {
      sessionStorage.removeItem(TOKEN_KEY);
      showLogin();
    }
  });
})();
