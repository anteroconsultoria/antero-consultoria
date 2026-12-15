/* Área administrativa — Antero Consultoria.
 * A senha é conferida no servidor (Apps Script); este arquivo não guarda senha nem dados de clientes.
 * Os direitos são da Antero Consultoria e Registro de Marcas.
 */
(() => {
  const TOKEN_KEY = 'antero_admin_token';
  const cfg = window.ANTERO_CONFIG || {};
  const state = { bookings: [], testimonials: [], logoData: null, logoRemoved: false, certRemoved: false, editing: null, portalClientes: [], mode: 'casos' };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
  const icons = () => window.lucide && window.lucide.createIcons();
  const token = () => sessionStorage.getItem(TOKEN_KEY) || '';
  const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? u : '');
  const brDate = (iso) => {
    const p = String(iso || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso || '-';
  };

  function toast(msg, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast-enter px-4 py-3 rounded-xl shadow-xl text-sm font-medium text-white ${type === 'success' ? 'bg-antero-dark' : 'bg-red-600'}`;
    el.textContent = msg;
    $('toast-container').appendChild(el);
    setTimeout(() => el.remove(), 4000);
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
    selectTab('bookings');
    loadData();
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('login-error', '');
    const btn = $('login-btn');
    btn.disabled = true;
    try {
      const res = await anteroApi.post('login', { password: $('login-password').value });
      sessionStorage.setItem(TOKEN_KEY, res.token);
      showPanel();
    } catch (err) {
      showError('login-error', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $('btn-logout').addEventListener('click', async () => {
    try {
      await anteroApi.post('logout', { token: token() });
    } catch (err) {
      /* sai mesmo assim */
    }
    sessionStorage.removeItem(TOKEN_KEY);
    showLogin();
  });

  // ------------------------------------------------------------ ABAS

  // As abas "Casos de sucesso" e "Depoimentos" usam o mesmo painel, cada uma com a sua lista e o seu formulário.
  function selectTab(name) {
    const panel = name === 'casos' || name === 'depoimentos' ? 'testimonials' : name;
    if (panel === 'testimonials') setMode(name);
    document.querySelectorAll('.tab-btn').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${panel}`));
    document.dispatchEvent(new CustomEvent('admin:tab', { detail: name }));
  }
  document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));

  async function loadData() {
    try {
      const res = await call('admin_data');
      state.bookings = res.bookings || [];
      state.testimonials = res.testimonials || [];
      state.portalClientes = res.portalClientes || [];
      renderBookings();
      renderTestimonials();
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    }
  }
  $('btn-reload').addEventListener('click', loadData);

  // ------------------------------------------------------------ AGENDAMENTOS

  const STATUS_STYLE = {
    Agendado: 'bg-amber-50 text-amber-700 border-amber-200',
    Confirmado: 'bg-antero-tealSoft text-antero-tealDark border-cyan-200',
    'Concluído': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Cancelado: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  function renderBookings() {
    const list = state.bookings;
    $('stat-total').textContent = list.length;
    $('stat-agendado').textContent = list.filter((b) => b.status === 'Agendado').length;
    $('stat-confirmado').textContent = list.filter((b) => b.status === 'Confirmado').length;
    $('stat-concluido').textContent = list.filter((b) => b.status === 'Concluído').length;

    const q = $('bk-search').value.trim().toLowerCase();
    const f = $('bk-filter').value;
    const rows = list.filter((b) => {
      const hay = [b.nome, b.empresa, b.whatsapp, b.email].join(' ').toLowerCase();
      return (!q || hay.includes(q)) && (f === 'TODOS' || b.status === f);
    });

    $('bk-empty').classList.toggle('hidden', rows.length > 0);
    $('bk-list').innerHTML = rows
      .map(
        (b) => `
      <article class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div class="flex flex-col lg:flex-row lg:items-start gap-4">
          <div class="flex-1 min-w-0">
            <p class="font-display font-bold text-base">${esc(b.nome)} <span class="text-antero-teal font-semibold text-sm">· ${esc(b.empresa)}</span></p>
            <p class="text-sm text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
              <span class="inline-flex items-center gap-1"><i data-lucide="phone" class="w-3.5 h-3.5 text-emerald-600"></i>${esc(b.whatsapp)}</span>
              <span class="inline-flex items-center gap-1"><i data-lucide="mail" class="w-3.5 h-3.5 text-slate-400"></i>${esc(b.email)}</span>
            </p>
            <p class="text-sm mt-2"><span class="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-xs font-semibold">${esc(b.servico)}</span>
              <strong class="ml-2">${brDate(b.data)} às ${esc(b.horario)}</strong></p>
            ${b.observacoes ? `<p class="text-xs text-slate-500 mt-2">"${esc(b.observacoes)}"</p>` : ''}
            <p class="text-[11px] text-slate-400 mt-2">Recebido em ${esc(b.criadoEm)} · Lembrete WhatsApp: ${b.lembreteWhatsapp ? 'sim' : 'não'} · Confirmação por e-mail: ${b.lembreteEmail ? 'sim' : 'não'}</p>
          </div>
          <div class="flex flex-wrap lg:flex-col lg:items-end gap-2 shrink-0">
            <select data-status="${esc(b.id)}" class="text-xs font-bold px-2.5 py-1.5 rounded-lg border ${STATUS_STYLE[b.status] || ''}">
              ${Object.keys(STATUS_STYLE).map((s) => `<option ${s === b.status ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <div class="flex flex-wrap gap-1.5 lg:justify-end">
              <button type="button" data-wa="confirmacao" data-id="${esc(b.id)}" class="chip-btn bg-emerald-600 hover:bg-emerald-700 text-white"><svg class="w-3.5 h-3.5 wa-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>Confirmar WA</button>
              <button type="button" data-wa="lembrete" data-id="${esc(b.id)}" class="chip-btn bg-emerald-50 text-emerald-800 border border-emerald-200"><i data-lucide="bell" class="w-3.5 h-3.5"></i>Lembrete WA</button>
              <button type="button" data-mail="confirmacao" data-id="${esc(b.id)}" class="chip-btn bg-antero-teal text-white"><i data-lucide="mail-check" class="w-3.5 h-3.5"></i>E-mail</button>
              <button type="button" data-del="${esc(b.id)}" class="chip-btn text-slate-400 hover:text-rose-600" title="Apagar"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </div>
          </div>
        </div>
      </article>`
      )
      .join('');
    icons();
  }

  $('bk-search').addEventListener('input', renderBookings);
  $('bk-filter').addEventListener('change', renderBookings);

  $('bk-list').addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-status]');
    if (!sel) return;
    try {
      await call('booking_status', { id: sel.dataset.status, status: sel.value });
      const item = state.bookings.find((b) => b.id === sel.dataset.status);
      if (item) item.status = sel.value;
      renderBookings();
      toast(`Status alterado para "${sel.value}".`);
    } catch (err) {
      toast(err.message, 'error');
      renderBookings();
    }
  });

  $('bk-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const b = state.bookings.find((x) => x.id === btn.dataset.id || x.id === btn.dataset.del);
    if (!b) return;

    if (btn.dataset.del) {
      if (!confirm(`Apagar o agendamento de ${b.nome}? Ele também sai da planilha.`)) return;
      try {
        await call('booking_delete', { id: b.id });
        state.bookings = state.bookings.filter((x) => x.id !== b.id);
        renderBookings();
        toast('Agendamento apagado.');
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }

    if (btn.dataset.wa) {
      const digits = String(b.whatsapp).replace(/\D/g, '');
      const phone = digits.startsWith('55') ? digits : `55${digits}`;
      const text =
        btn.dataset.wa === 'confirmacao'
          ? `Olá, ${b.nome}! Aqui é da Antero Consultoria. Sua 1ª consultoria para a marca ${b.empresa} está confirmada para ${brDate(b.data)} às ${b.horario} (${b.servico}). Qualquer imprevisto, é só avisar por aqui.`
          : `Olá, ${b.nome}! Passando para lembrar da nossa 1ª consultoria em ${brDate(b.data)} às ${b.horario}, sobre a marca ${b.empresa}. Podemos confirmar sua presença?`;
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      return;
    }

    if (btn.dataset.mail) {
      const subject = 'Confirmação da sua 1ª consultoria — Antero Consultoria';
      const body = `Olá, ${b.nome}!\n\nConfirmamos sua 1ª consultoria com a Antero Consultoria.\n\n- Empresa/Marca: ${b.empresa}\n- Assunto: ${b.servico}\n- Data: ${brDate(b.data)}\n- Horário: ${b.horario}\n\nAtenciosamente,\nEquipe Antero Consultoria`;
      window.location.href = `mailto:${encodeURIComponent(b.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }
  });

  $('btn-export').addEventListener('click', () => {
    if (!state.bookings.length) return toast('Não há agendamentos para exportar.', 'error');
    const headers = ['Recebido em', 'Nome', 'Empresa/Marca', 'WhatsApp', 'E-mail', 'Serviço', 'Data', 'Horário', 'Status', 'Observações'];
    const rows = state.bookings.map((b) =>
      [b.criadoEm, b.nome, b.empresa, b.whatsapp, b.email, b.servico, brDate(b.data), b.horario, b.status, b.observacoes || '']
        .map((v) => {
          let s = String(v == null ? '' : v);
          if (/^[=+\-@]/.test(s)) s = `'${s}`; // evita fórmulas ao abrir no Excel
          return `"${s.replace(/"/g, '""')}"`;
        })
        .join(';')
    );
    const blob = new Blob(['﻿' + [headers.join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `agendamentos-antero-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // ------------------------------------------------------------ CASOS DE SUCESSO E DEPOIMENTOS
  // Um caso de sucesso é um cliente com registro concedido (registroConcedido = true).
  // Os dois ficam na mesma aba da planilha, então nada do que já foi cadastrado precisa mudar.

  const MODES = {
    casos: {
      title: 'Casos de sucesso',
      desc: 'Clientes com registro concedido. Aparecem na seção "Casos de sucesso" do site, com a logo, a experiência do cliente, as imagens e os links.',
      novo: 'Novo caso de sucesso',
      editar: 'Editar caso de sucesso',
      vazio: 'Nenhum caso de sucesso cadastrado. Toque em "Novo caso de sucesso" para incluir o primeiro.',
      texto: 'Experiência do cliente (opcional)',
      nome: 'Nome de quem falou pela empresa (opcional)',
      empresa: 'Empresa / marca registrada',
    },
    depoimentos: {
      title: 'Depoimentos',
      desc: 'O que os clientes dizem sobre a Antero. O texto entra no carrossel "Depoimentos" do site. Só com logomarca e sem texto, aparece apenas na faixa de logos.',
      novo: 'Novo depoimento',
      editar: 'Editar depoimento',
      vazio: 'Nenhum depoimento cadastrado. Toque em "Novo depoimento" para incluir o primeiro.',
      texto: 'Depoimento (texto exatamente como o cliente autorizou)',
      nome: 'Nome do cliente',
      empresa: 'Empresa / marca (opcional)',
    },
  };

  function isCaso(t) {
    return t.registroConcedido === true;
  }

  function modeList() {
    return state.testimonials.filter((t) => isCaso(t) === (state.mode === 'casos'));
  }

  function setMode(mode) {
    if (!MODES[mode]) return;
    if (state.mode !== mode) closeForm();
    state.mode = mode;
    renderTestimonials();
  }

  function renderTestimonials() {
    const list = modeList();
    const m = MODES[state.mode];
    $('tm-title').textContent = m.title;
    $('tm-desc').textContent = m.desc;
    $('btn-new-label').textContent = m.novo;
    $('tm-empty').textContent = MODES[state.mode].vazio;
    $('tm-empty').classList.toggle('hidden', list.length > 0);
    $('tm-list').innerHTML = list
      .map((t, i) => {
        const logo = safeUrl(t.logo);
        return `
      <article class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-4 ${t.visivel ? '' : 'opacity-70'}">
        <div class="w-24 h-16 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
          ${logo ? `<img src="${esc(logo)}" alt="" class="max-w-full max-h-full object-contain" referrerpolicy="no-referrer" />` : '<i data-lucide="image-off" class="w-5 h-5 text-slate-300"></i>'}
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-display font-bold">${esc(t.nome || t.empresa)} ${t.nome && t.empresa ? `<span class="text-sm font-semibold text-antero-teal">· ${esc(t.empresa)}</span>` : ''}</p>
          ${t.cargo ? `<p class="text-xs text-antero-muted">${esc(t.cargo)}</p>` : ''}
          <p class="text-sm text-slate-600 mt-1 line-clamp-2">${t.texto ? `"${esc(t.texto)}"` : `<em>${t.registroConcedido ? 'Sem texto da experiência' : 'Só logomarca (aparece na faixa de logos)'}</em>`}</p>
          <p class="text-[11px] mt-2 flex flex-wrap gap-2">
            <span class="px-2 py-0.5 rounded-full ${t.visivel ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${t.visivel ? 'No site' : 'Oculto'}</span>
            ${t.registroConcedido && t.dataConcessao ? `<span class="px-2 py-0.5 rounded-full bg-antero-tealSoft text-antero-tealDark">Concedido em ${esc(brDate(t.dataConcessao))}</span>` : ''}
            ${t.registroConcedido && (t.imagens || []).length ? `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${t.imagens.length} imagem(ns)</span>` : ''}
            ${t.portalClienteId ? '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Ligado à Área do Cliente</span>' : ''}
            ${t.autorizacaoArquivada ? '' : '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">Autorização não marcada</span>'}
          </p>
        </div>
        <div class="flex sm:flex-col gap-1.5 shrink-0">
          <button type="button" data-move="up" data-id="${esc(t.id)}" class="chip-btn border border-slate-200 ${i === 0 ? 'invisible' : ''}" title="Subir"><i data-lucide="arrow-up" class="w-3.5 h-3.5"></i></button>
          <button type="button" data-move="down" data-id="${esc(t.id)}" class="chip-btn border border-slate-200 ${i === list.length - 1 ? 'invisible' : ''}" title="Descer"><i data-lucide="arrow-down" class="w-3.5 h-3.5"></i></button>
        </div>
        <div class="flex sm:flex-col gap-1.5 shrink-0">
          <button type="button" data-edit="${esc(t.id)}" class="chip-btn bg-antero-teal text-white"><i data-lucide="pencil" class="w-3.5 h-3.5"></i>Editar</button>
          <button type="button" data-toggle="${esc(t.id)}" class="chip-btn border border-slate-200">${t.visivel ? 'Ocultar' : 'Mostrar'}</button>
          <button type="button" data-remove="${esc(t.id)}" class="chip-btn text-rose-600 border border-rose-200"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i>Apagar</button>
        </div>
      </article>`;
      })
      .join('');
    icons();
  }

  function setLogoPreview(url) {
    const img = $('tm-logo-preview');
    if (url) {
      img.src = url;
      img.classList.remove('hidden');
      $('tm-logo-placeholder').classList.add('hidden');
      $('tm-logo-remove').classList.remove('hidden');
    } else {
      img.removeAttribute('src');
      img.classList.add('hidden');
      $('tm-logo-placeholder').classList.remove('hidden');
      $('tm-logo-remove').classList.add('hidden');
    }
  }

  function setCertLegacy(url) {
    const open = $('tm-cert-open');
    const show = !!url && !state.certRemoved;
    $('tm-cert-legacy').classList.toggle('hidden', !show);
    if (show && /^https:\/\//.test(url)) open.href = url;
  }

  function renderImages() {
    const t = state.editing;
    $('tm-img-new-hint').classList.toggle('hidden', !!t);
    $('tm-img-box').classList.toggle('hidden', !t);
    if (!t) return;
    const list = t.imagens || [];
    $('tm-img-list').innerHTML = list.length
      ? list
          .map(
            (im, i) => `<figure class="rounded-xl border border-slate-200 bg-white p-2 flex flex-col gap-1.5">
          <img src="${esc(im.url)}" alt="" class="w-full h-28 object-cover rounded-lg bg-slate-50" referrerpolicy="no-referrer" />
          <input data-img-legenda="${esc(im.id)}" class="form-input !py-1 text-xs" maxlength="150" placeholder="Legenda" value="${esc(im.legenda)}" />
          <span class="flex justify-between gap-1">
            <span class="flex gap-1">
              <button type="button" data-img-move="up" data-img="${esc(im.id)}" class="chip-btn border border-slate-200 ${i === 0 ? 'invisible' : ''}" title="Para a esquerda"><i data-lucide="arrow-left" class="w-3.5 h-3.5"></i></button>
              <button type="button" data-img-move="down" data-img="${esc(im.id)}" class="chip-btn border border-slate-200 ${i === list.length - 1 ? 'invisible' : ''}" title="Para a direita"><i data-lucide="arrow-right" class="w-3.5 h-3.5"></i></button>
            </span>
            <span class="flex gap-1">
              <button type="button" data-img-dl="${esc(im.id)}" class="chip-btn border border-slate-200" title="Baixar o original"><i data-lucide="download" class="w-3.5 h-3.5"></i></button>
              <button type="button" data-img-del="${esc(im.id)}" class="chip-btn text-rose-600 border border-rose-200" title="Apagar"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
            </span>
          </span>
        </figure>`
          )
          .join('')
      : '<p class="col-span-full text-xs text-antero-muted">Nenhuma imagem ainda.</p>';
    icons();
  }

  function fillPortalSelect(selected) {
    const sel = $('tm-portal-cliente');
    sel.innerHTML =
      '<option value="">Nenhum (só mostrar no site)</option>' +
      state.portalClientes
        .map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}${c.empresa ? ` · ${esc(c.empresa)}` : ''}</option>`)
        .join('');
    sel.value = selected || '';
  }

  function toggleRegistroFields() {
    $('tm-registro-fields').classList.toggle('hidden', !$('tm-registro').checked);
  }
  $('tm-registro').addEventListener('change', toggleRegistroFields);

  function openForm(item) {
    state.editing = item || null;
    state.logoData = null;
    state.logoRemoved = false;
    state.certRemoved = false;
    const caso = item ? isCaso(item) : state.mode === 'casos';
    const m = MODES[caso ? 'casos' : 'depoimentos'];
    $('tm-form-title').textContent = item ? m.editar : m.novo;
    $('tm-texto-label').textContent = m.texto;
    $('tm-nome-label').textContent = m.nome;
    $('tm-empresa-label').textContent = m.empresa;
    $('tm-registro-fieldset').classList.toggle('hidden', !caso);
    $('tm-links-fieldset').classList.toggle('hidden', !caso);
    $('tm-estrelas-wrap').classList.toggle('hidden', caso);
    $('tm-id').value = item ? item.id : '';
    $('tm-nome').value = item ? item.nome : '';
    $('tm-cargo').value = item ? item.cargo : '';
    $('tm-empresa').value = item ? item.empresa : '';
    $('tm-texto').value = item ? item.texto : '';
    $('tm-estrelas').value = item ? String(item.estrelas || 0) : '5';
    $('tm-autorizacao').checked = item ? !!item.autorizacaoArquivada : false;
    $('tm-visivel').checked = item ? !!item.visivel : true;
    $('tm-logo-file').value = '';
    setLogoPreview(item ? safeUrl(item.logo) : '');
    $('tm-registro').checked = caso;
    $('tm-processo').value = item ? item.numeroProcesso || '' : '';
    $('tm-concessao').value = item ? item.dataConcessao || '' : '';
    setCertLegacy(item ? safeUrl(item.certificado) : '');
    fillPortalSelect(item ? item.portalClienteId : '');
    $('tm-img-legenda').value = '';
    $('tm-img-progress').textContent = '';
    renderImages();
    $('tm-site').value = item ? item.site || '' : '';
    $('tm-instagram').value = item && item.instagram ? '@' + item.instagram : '';
    $('tm-whatsapp').value = item ? item.whatsappCliente || '' : '';
    toggleRegistroFields();
    showError('tm-error', '');
    $('tm-form').classList.remove('hidden');
    $('tm-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
    icons();
  }

  function closeForm() {
    $('tm-form').classList.add('hidden');
    state.editing = null;
  }

  $('btn-new-testimonial').addEventListener('click', () => openForm(null));
  $('tm-cancel').addEventListener('click', closeForm);
  $('tm-cancel-2').addEventListener('click', closeForm);

  // Reduz a imagem no próprio navegador (máx. 600 px), mantendo a transparência do PNG.
  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return reject(new Error('Use PNG, JPG, WEBP ou SVG.'));
      if (file.size > 8 * 1024 * 1024) return reject(new Error('Imagem muito grande (máx. 8 MB).'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida.'));
        img.onload = () => {
          const max = 600;
          const w0 = img.naturalWidth || 600;
          const h0 = img.naturalHeight || 300;
          const scale = Math.min(1, max / Math.max(w0, h0));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(w0 * scale);
          canvas.height = Math.round(h0 * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          const keepAlpha = file.type !== 'image/jpeg';
          resolve(canvas.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', 0.9));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  $('tm-logo-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      state.logoData = await resizeImage(file);
      state.logoRemoved = false;
      setLogoPreview(state.logoData);
    } catch (err) {
      showError('tm-error', err.message);
    }
  });

  // ---------------------------------------------------------- IMAGENS DA VITRINE
  // Para cada arquivo: uma prévia reduzida com marca d'água (vai para o site) e o original (fica privado).
  const LONG = 120000;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
      r.onload = () => resolve(r.result);
      r.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.onload = () => resolve(img);
      img.src = src;
    });
  }

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = PDFJS;
      sc.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        resolve(window.pdfjsLib);
      };
      sc.onerror = () => reject(new Error('Não consegui abrir o leitor de PDF. Envie a carta como imagem (JPG ou PNG).'));
      document.head.appendChild(sc);
    });
  }

  async function pdfFirstPage(dataUrl) {
    const pdfjs = await loadPdfJs();
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
    const pdf = await pdfjs.getDocument({ data: bytes }).promise;
    const page = await pdf.getPage(1);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 1400 / Math.max(vp1.width, vp1.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return canvas;
  }

  function watermark(source) {
    const w0 = source.naturalWidth || source.width || 1000;
    const h0 = source.naturalHeight || source.height || 1000;
    const scale = Math.min(1, 1000 / Math.max(w0, h0));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const size = Math.max(14, Math.round(Math.max(canvas.width, canvas.height) / 26));
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.font = `700 ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 15, 20, 0.16)';
    const diag = Math.hypot(canvas.width, canvas.height);
    for (let y = -diag / 2; y < diag / 2; y += size * 4) {
      for (let x = -diag / 2; x < diag / 2; x += size * 14) {
        ctx.fillText('ANTERO CONSULTORIA • SOMENTE VISUALIZAÇÃO', x + ((y / (size * 4)) % 2 ? size * 7 : 0), y);
      }
    }
    ctx.restore();
    const band = Math.round(size * 1.6);
    ctx.fillStyle = 'rgba(10, 15, 20, 0.72)';
    ctx.fillRect(0, canvas.height - band, canvas.width, band);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.round(size * 0.62)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Cópia de visualização · Antero Consultoria e Registro de Marcas', canvas.width / 2, canvas.height - band / 2 + size * 0.22);
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  async function prepareVitrineFile(file) {
    const isPdf = file.type === 'application/pdf';
    if (!isPdf && !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error(`${file.name}: use PDF, JPG, PNG ou WEBP.`);
    if (file.size > 15 * 1024 * 1024) throw new Error(`${file.name}: arquivo acima de 15 MB.`);
    let original = await readAsDataUrl(file);
    let source;
    if (isPdf) {
      if (file.size > 6 * 1024 * 1024) throw new Error(`${file.name}: PDF acima de 6 MB.`);
      source = await pdfFirstPage(original);
    } else {
      source = await loadImage(original);
      if (file.size > 5 * 1024 * 1024) {
        // Original grande demais para o Drive via site: guarda em até 2400 px, boa qualidade.
        const sc = Math.min(1, 2400 / Math.max(source.naturalWidth || 2400, source.naturalHeight || 2400));
        const c = document.createElement('canvas');
        c.width = Math.round((source.naturalWidth || 2400) * sc);
        c.height = Math.round((source.naturalHeight || 2400) * sc);
        const cx = c.getContext('2d');
        cx.fillStyle = '#ffffff';
        cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(source, 0, 0, c.width, c.height);
        original = c.toDataURL('image/jpeg', 0.92);
      }
    }
    return { preview: watermark(source), original, nomeArquivo: file.name };
  }

  $('tm-img-files').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    const t = state.editing;
    if (!t || !files.length) return;
    const legenda = $('tm-img-legenda').value.trim();
    const prog = $('tm-img-progress');
    let done = 0;
    for (const file of files) {
      prog.textContent = `Enviando ${done + 1} de ${files.length}: ${file.name}...`;
      try {
        const prepared = await prepareVitrineFile(file);
        const res = await call('testimonial_image_add', Object.assign({ testimonialId: t.id, legenda }, prepared), LONG);
        t.imagens = res.item.imagens;
        done += 1;
        renderImages();
      } catch (err) {
        toast(err.message, 'error');
      }
    }
    prog.textContent = done ? `${done} imagem(ns) enviada(s). O site atualiza em até 5 minutos.` : '';
    $('tm-img-legenda').value = '';
    renderTestimonials();
  });

  function downloadPayload(res) {
    const bytes = Uint8Array.from(atob(res.base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: res.mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = res.nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  $('tm-img-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    const t = state.editing;
    if (!btn || !t) return;
    try {
      if (btn.dataset.imgDel) {
        if (!confirm('Apagar esta imagem do site e o original guardado?')) return;
        const res = await call('testimonial_image_delete', { testimonialId: t.id, imageId: btn.dataset.imgDel });
        t.imagens = res.item.imagens;
      } else if (btn.dataset.imgMove) {
        const res = await call('testimonial_image_update', { testimonialId: t.id, imageId: btn.dataset.img, direction: btn.dataset.imgMove });
        t.imagens = res.item.imagens;
      } else if (btn.dataset.imgDl) {
        btn.disabled = true;
        downloadPayload(await call('testimonial_image_file', { testimonialId: t.id, imageId: btn.dataset.imgDl }, LONG));
        btn.disabled = false;
        return;
      }
      renderImages();
      renderTestimonials();
    } catch (err) {
      btn.disabled = false;
      toast(err.message, 'error');
    }
  });

  $('tm-img-list').addEventListener('change', async (e) => {
    const id = e.target.dataset.imgLegenda;
    const t = state.editing;
    if (!id || !t) return;
    try {
      const res = await call('testimonial_image_update', { testimonialId: t.id, imageId: id, legenda: e.target.value.trim() });
      t.imagens = res.item.imagens;
      toast('Legenda salva.');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  $('tm-cert-remove').addEventListener('click', () => {
    state.certRemoved = true;
    setCertLegacy('');
    toast('O certificado antigo será removido quando você salvar.');
  });

  $('tm-logo-remove').addEventListener('click', () => {
    state.logoData = null;
    state.logoRemoved = true;
    $('tm-logo-file').value = '';
    setLogoPreview('');
  });

  $('tm-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('tm-error', '');
    const item = {
      id: $('tm-id').value || '',
      nome: $('tm-nome').value.trim(),
      cargo: $('tm-cargo').value.trim(),
      empresa: $('tm-empresa').value.trim(),
      texto: $('tm-texto').value.trim(),
      estrelas: Number($('tm-estrelas').value),
      autorizacaoArquivada: $('tm-autorizacao').checked,
      visivel: $('tm-visivel').checked,
      registroConcedido: $('tm-registro').checked,
      numeroProcesso: $('tm-processo').value.trim(),
      dataConcessao: $('tm-concessao').value,
      site: $('tm-site').value.trim(),
      instagram: $('tm-instagram').value.trim(),
      whatsappCliente: $('tm-whatsapp').value.trim(),
    };
    item.portalClienteId = $('tm-portal-cliente').value;
    if (state.certRemoved) item.certificado = '';
    else if (state.editing) item.certificado = state.editing.certificado || '';
    if (state.logoData) item.logo = state.logoData;
    else if (state.logoRemoved) item.logo = '';
    else if (state.editing) item.logo = state.editing.logo || '';

    if (item.registroConcedido) {
      if (!item.empresa && !item.nome) return showError('tm-error', 'Informe a empresa ou a marca registrada.');
      if (!item.texto && !item.logo) return showError('tm-error', 'Inclua a logomarca, a experiência do cliente ou os dois.');
    } else {
      // Depoimento: estes campos ficam escondidos, então não mudam o que já estava salvo.
      if (!item.nome && !item.empresa) return showError('tm-error', 'Informe o nome do cliente ou da empresa.');
      if (!item.texto && !item.logo) return showError('tm-error', 'Inclua o texto do depoimento, a logomarca ou os dois.');
    }
    if (item.visivel && !item.autorizacaoArquivada) {
      const ok = confirm('Você não marcou que tem a autorização do cliente por escrito. Publicar mesmo assim?');
      if (!ok) return;
    }

    const btn = $('tm-save');
    btn.disabled = true;
    try {
      const res = await call('testimonial_save', { item });
      const idx = state.testimonials.findIndex((t) => t.id === res.item.id);
      if (idx >= 0) state.testimonials[idx] = res.item;
      else state.testimonials.push(res.item);
      renderTestimonials();
      if (!state.editing && item.registroConcedido) {
        openForm(res.item);
        toast('Caso de sucesso salvo. Agora você pode adicionar as imagens.');
      } else {
        closeForm();
        toast(`${item.registroConcedido ? 'Caso de sucesso' : 'Depoimento'} salvo. O site atualiza em até 5 minutos.`);
      }
    } catch (err) {
      showError('tm-error', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $('tm-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.dataset.edit || btn.dataset.toggle || btn.dataset.remove || btn.dataset.id;
    const t = state.testimonials.find((x) => x.id === id);
    if (!t) return;

    try {
      if (btn.dataset.edit) return openForm(t);
      if (btn.dataset.toggle) {
        const res = await call('testimonial_save', { item: Object.assign({}, t, { visivel: !t.visivel }) });
        Object.assign(t, res.item);
        renderTestimonials();
        toast(t.visivel ? 'Agora aparece no site.' : 'Ocultado do site.');
      } else if (btn.dataset.remove) {
        const tipo = isCaso(t) ? 'o caso de sucesso' : 'o depoimento';
        if (!confirm(`Apagar ${tipo} de ${t.empresa || t.nome}?${isCaso(t) && (t.imagens || []).length ? ' As imagens dele também serão apagadas.' : ''}`)) return;
        await call('testimonial_delete', { id: t.id });
        state.testimonials = state.testimonials.filter((x) => x.id !== t.id);
        renderTestimonials();
        toast(isCaso(t) ? 'Caso de sucesso apagado.' : 'Depoimento apagado.');
      } else if (btn.dataset.move) {
        await call('testimonial_move', { id: t.id, direction: btn.dataset.move });
        await loadData();
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  // ------------------------------------------------------------ SENHA

  $('pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('pw-error', '');
    const next = $('pw-new').value;
    if (next.length < 8) return showError('pw-error', 'A nova senha precisa ter pelo menos 8 caracteres.');
    if (next !== $('pw-confirm').value) return showError('pw-error', 'As duas senhas novas não são iguais.');
    const btn = $('pw-save');
    btn.disabled = true;
    try {
      await call('change_password', { currentPassword: $('pw-current').value, newPassword: next });
      $('pw-form').reset();
      sessionStorage.removeItem(TOKEN_KEY);
      showLogin();
      toast('Senha trocada. Entre de novo com a nova senha.');
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') showError('pw-error', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Funções compartilhadas com js/admin-portal.js (Área do Cliente).
  window.anteroAdmin = { call, toast, esc, icons, brDate };

  // ------------------------------------------------------------ INÍCIO

  document.addEventListener('DOMContentLoaded', async () => {
    icons();
    if (!anteroApi.isConfigured()) return showLogin();
    if (!token()) return showLogin();
    try {
      await anteroApi.post('session', { token: token() });
      showPanel();
    } catch (err) {
      sessionStorage.removeItem(TOKEN_KEY);
      showLogin();
    }
  });
})();
