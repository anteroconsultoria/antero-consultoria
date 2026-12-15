/* Área administrativa — Antero Consultoria.
 * A senha é conferida no servidor (Apps Script); este arquivo não guarda senha nem dados de clientes.
 * Os direitos são da Antero Consultoria e Registro de Marcas.
 */
(() => {
  const TOKEN_KEY = 'antero_admin_token';
  const cfg = window.ANTERO_CONFIG || {};
  const state = { bookings: [], testimonials: [], logoData: null, logoRemoved: false, certData: null, certRemoved: false, editing: null };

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

  function selectTab(name) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${name}`));
    document.dispatchEvent(new CustomEvent('admin:tab', { detail: name }));
  }
  document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));

  async function loadData() {
    try {
      const res = await call('admin_data');
      state.bookings = res.bookings || [];
      state.testimonials = res.testimonials || [];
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
              <button type="button" data-wa="confirmacao" data-id="${esc(b.id)}" class="chip-btn bg-emerald-600 hover:bg-emerald-700 text-white"><i data-lucide="message-circle" class="w-3.5 h-3.5"></i>Confirmar WA</button>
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

  // ------------------------------------------------------------ DEPOIMENTOS

  function renderTestimonials() {
    const list = state.testimonials;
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
          <p class="text-sm text-slate-600 mt-1 line-clamp-2">${t.texto ? `"${esc(t.texto)}"` : '<em>Só logomarca (aparece na faixa de logos)</em>'}</p>
          <p class="text-[11px] mt-2 flex flex-wrap gap-2">
            <span class="px-2 py-0.5 rounded-full ${t.visivel ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${t.visivel ? 'No site' : 'Oculto'}</span>
            ${t.registroConcedido ? '<span class="px-2 py-0.5 rounded-full bg-antero-tealSoft text-antero-tealDark">Registro concedido</span>' : ''}
            ${t.registroConcedido && t.certificado ? '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Com certificado</span>' : ''}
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

  function setCertStatus(url, label) {
    const open = $('tm-cert-open');
    $('tm-cert-status').textContent = label || (url ? 'Certificado enviado.' : 'Nenhum certificado enviado.');
    if (url && /^https:\/\//.test(url)) {
      open.href = url;
      open.classList.remove('hidden');
    } else {
      open.removeAttribute('href');
      open.classList.add('hidden');
    }
    $('tm-cert-remove').classList.toggle('hidden', !url && !label);
  }

  function toggleRegistroFields() {
    $('tm-registro-fields').classList.toggle('hidden', !$('tm-registro').checked);
  }
  $('tm-registro').addEventListener('change', toggleRegistroFields);

  function openForm(item) {
    state.editing = item || null;
    state.logoData = null;
    state.logoRemoved = false;
    state.certData = null;
    state.certRemoved = false;
    $('tm-form-title').textContent = item ? 'Editar cliente' : 'Novo cliente';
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
    $('tm-registro').checked = item ? !!item.registroConcedido : false;
    $('tm-processo').value = item ? item.numeroProcesso || '' : '';
    $('tm-concessao').value = item ? item.dataConcessao || '' : '';
    $('tm-cert-file').value = '';
    setCertStatus(item ? safeUrl(item.certificado) : '');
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

  // Certificado: imagem é reduzida (máx. 1800 px); PDF vai como está (máx. 6 MB).
  function readCertificate(file) {
    return new Promise((resolve, reject) => {
      if (file.type === 'application/pdf') {
        if (file.size > 6 * 1024 * 1024) return reject(new Error('PDF acima de 6 MB. Use um arquivo menor.'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Não foi possível ler o PDF.'));
        reader.onload = () => resolve(reader.result);
        return reader.readAsDataURL(file);
      }
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Envie o certificado em PDF, JPG ou PNG.'));
      if (file.size > 15 * 1024 * 1024) return reject(new Error('Imagem muito grande (máx. 15 MB).'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida.'));
        img.onload = () => {
          const scale = Math.min(1, 1800 / Math.max(img.naturalWidth || 1800, img.naturalHeight || 1800));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round((img.naturalWidth || 1800) * scale);
          canvas.height = Math.round((img.naturalHeight || 1800) * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  $('tm-cert-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      state.certData = await readCertificate(file);
      state.certRemoved = false;
      setCertStatus('', `Pronto para enviar: ${file.name}`);
    } catch (err) {
      showError('tm-error', err.message);
    }
  });

  $('tm-cert-remove').addEventListener('click', () => {
    state.certData = null;
    state.certRemoved = true;
    $('tm-cert-file').value = '';
    setCertStatus('');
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
    if (state.certData) item.certificado = state.certData;
    else if (state.certRemoved) item.certificado = '';
    else if (state.editing) item.certificado = state.editing.certificado || '';
    if (state.logoData) item.logo = state.logoData;
    else if (state.logoRemoved) item.logo = '';
    else if (state.editing) item.logo = state.editing.logo || '';

    if (!item.nome && !item.empresa) return showError('tm-error', 'Informe o nome do cliente ou da empresa.');
    if (!item.texto && !item.logo) return showError('tm-error', 'Inclua o texto do depoimento, a logomarca ou os dois.');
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
      closeForm();
      toast('Cliente salvo. O site atualiza em até 5 minutos.');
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
        if (!confirm(`Apagar o depoimento de ${t.nome || t.empresa}?`)) return;
        await call('testimonial_delete', { id: t.id });
        state.testimonials = state.testimonials.filter((x) => x.id !== t.id);
        renderTestimonials();
        toast('Depoimento apagado.');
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
