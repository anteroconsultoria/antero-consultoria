/* Painel — gestão da Área do Cliente (contas, processos, comprovantes e mensagens).
 * Os direitos são da Antero Consultoria e Registro de Marcas.
 */
(() => {
  const A = window.anteroAdmin;
  if (!A) return;
  const { call, toast, esc, icons, brDate } = A;
  const cfg = window.ANTERO_CONFIG || {};
  const LONG = 90000;
  const st = { data: null, selected: null, editingProcess: null, certData: null, certRemoved: false, renewalMsg: null, hist: [], docData: null, docName: '' };
  const CD = window.anteroCountdown;
  const $ = (id) => document.getElementById(id);

  const brDateTime = (v) => {
    const [d, t] = String(v || '').split(' ');
    return d ? brDate(d) + (t ? ` às ${t}` : '') : '-';
  };
  const portalUrl = () => new URL('cliente.html', window.location.href).href;

  function download(res) {
    const bin = atob(res.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: res.mimeType }));
    a.download = res.nome || 'arquivo';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) return reject(new Error('Envie o arquivo em PDF, JPG ou PNG.'));
      if (file.size > 6 * 1024 * 1024) return reject(new Error('Arquivo acima de 6 MB.'));
      const r = new FileReader();
      r.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
      r.onload = () => resolve(r.result);
      r.readAsDataURL(file);
    });
  }

  async function busy(btn, task) {
    if (btn) btn.disabled = true;
    try {
      return await task();
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
      return null;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ------------------------------------------------------------ CARGA

  async function load() {
    await busy(null, async () => {
      st.data = await call('portal_data');
      renderList();
      renderRenewals();
      if (st.selected && !st.data.clientes.find((c) => c.id === st.selected)) st.selected = null;
      renderDetail();
    });
  }

  document.addEventListener('admin:tab', (e) => {
    if (e.detail === 'portal') load();
  });
  $('pt-reload').addEventListener('click', load);
  $('pt-search').addEventListener('input', renderList);

  const unreadOf = (id) => st.data.mensagens.filter((m) => m.clienteId === id && m.origem === 'cliente' && !m.lida).length;
  const newReceiptsOf = (id) => st.data.comprovantes.filter((r) => r.clienteId === id && r.status === 'Recebido').length;

  function renderList() {
    if (!st.data) return;
    const q = $('pt-search').value.trim().toLowerCase();
    const list = st.data.clientes.filter((c) => !q || [c.nome, c.empresa, c.email].join(' ').toLowerCase().includes(q));
    $('pt-client-empty').classList.toggle('hidden', st.data.clientes.length > 0);
    $('pt-client-list').innerHTML = list
      .map((c) => {
        const unread = unreadOf(c.id);
        const rec = newReceiptsOf(c.id);
        return `<button type="button" data-client="${esc(c.id)}" class="w-full text-left px-3 py-2.5 rounded-xl ${st.selected === c.id ? 'bg-antero-tealSoft' : 'hover:bg-slate-50'}">
            <span class="flex items-center justify-between gap-2">
              <span class="font-semibold text-sm truncate ${c.ativo ? '' : 'text-slate-400 line-through'}">${esc(c.nome)}</span>
              <span class="flex gap-1">
                ${unread ? `<span class="text-[10px] font-bold bg-rose-600 text-white rounded-full px-1.5" title="Mensagens novas">${unread}</span>` : ''}
                ${rec ? `<span class="text-[10px] font-bold bg-amber-500 text-white rounded-full px-1.5" title="Comprovantes a conferir">${rec}</span>` : ''}
              </span>
            </span>
            <span class="block text-xs text-antero-muted truncate">${esc(c.empresa || c.email)}</span>
          </button>`;
      })
      .join('');
    const totalUnread = st.data.mensagens.filter((m) => m.origem === 'cliente' && !m.lida).length;
    $('pt-unread-badge').textContent = totalUnread;
    $('pt-unread-badge').classList.toggle('hidden', !totalUnread);
  }

  $('pt-client-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-client]');
    if (!btn) return;
    st.selected = btn.dataset.client;
    st.editingProcess = null;
    renderList();
    renderDetail();
    markRead(st.selected);
  });

  async function markRead(id) {
    if (!unreadOf(id)) return;
    try {
      await call('portal_message_read', { clienteId: id });
      st.data.mensagens.forEach((m) => {
        if (m.clienteId === id) m.lida = true;
      });
      renderList();
    } catch (err) {
      /* sem problema: tenta de novo na próxima abertura */
    }
  }

  // ------------------------------------------------------------ DETALHE

  $('pt-new-client').addEventListener('click', () => {
    st.selected = 'new';
    renderList();
    renderDetail();
  });

  function clientForm(c) {
    const isNew = !c;
    return `
    <form id="pt-client-form" class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display font-bold text-lg">${isNew ? 'Novo acesso de cliente' : 'Dados de acesso'}</h2>
        ${isNew ? '' : `<span class="text-xs text-antero-muted">Último acesso: ${c.ultimoAcesso ? brDateTime(c.ultimoAcesso) : 'nunca entrou'}</span>`}
      </div>
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="admin-label" for="pc-nome">Nome do cliente</label><input id="pc-nome" class="form-input" maxlength="120" value="${esc(c ? c.nome : '')}" /></div>
        <div><label class="admin-label" for="pc-empresa">Empresa</label><input id="pc-empresa" class="form-input" maxlength="120" value="${esc(c ? c.empresa : '')}" /></div>
        <div><label class="admin-label" for="pc-email">E-mail (é o login)</label><input id="pc-email" type="email" class="form-input" maxlength="160" value="${esc(c ? c.email : '')}" /></div>
        <div><label class="admin-label" for="pc-whatsapp">WhatsApp</label><input id="pc-whatsapp" class="form-input" maxlength="20" inputmode="tel" value="${esc(c ? c.whatsapp : '')}" /></div>
      </div>
      <label class="flex items-center gap-2 text-sm"><input id="pc-ativo" type="checkbox" class="w-4 h-4" ${!c || c.ativo ? 'checked' : ''} /> Acesso ativo</label>
      <div id="pt-temp-password"></div>
      <div class="flex flex-wrap justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          ${isNew ? '' : '<button type="button" id="pc-reset" class="admin-btn-secondary"><i data-lucide="key-round" class="w-4 h-4"></i>Gerar nova senha</button>'}
          ${isNew ? '' : '<button type="button" id="pc-delete" class="admin-btn-secondary text-rose-600"><i data-lucide="trash-2" class="w-4 h-4"></i>Apagar cliente</button>'}
        </div>
        <button type="submit" id="pc-save" class="admin-btn-primary"><i data-lucide="save" class="w-4 h-4"></i>${isNew ? 'Criar acesso' : 'Salvar'}</button>
      </div>
    </form>`;
  }

  function tempPasswordBox(c, senha) {
    const digits = String(c.whatsapp || '').replace(/\D/g, '');
    const phone = digits ? (digits.startsWith('55') ? digits : `55${digits}`) : '';
    const text = `Olá, ${c.nome}! Seu acesso à Área do Cliente da Antero Consultoria está pronto.\n\nEndereço: ${portalUrl()}\nLogin: ${c.email}\nSenha provisória: ${senha}\n\nNo primeiro acesso, troque a senha em "Minha senha".`;
    return `
      <div class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm space-y-2">
        <p><strong>Senha provisória:</strong> <code class="text-base font-bold bg-white px-2 py-0.5 rounded border border-amber-200 select-all">${esc(senha)}</code></p>
        <p class="text-amber-900">Ela aparece só agora. Envie ao cliente e peça para trocar no primeiro acesso.</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" id="pt-copy-access" class="chip-btn bg-white border border-amber-300"><i data-lucide="copy" class="w-3.5 h-3.5"></i>Copiar mensagem de acesso</button>
          ${phone ? `<a href="https://wa.me/${phone}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" class="chip-btn bg-emerald-600 text-white"><svg class="w-3.5 h-3.5 wa-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>Abrir no WhatsApp do cliente</a>` : ''}
        </div>
        <textarea id="pt-access-text" class="hidden">${esc(text)}</textarea>
      </div>`;
  }

  function processForm(p) {
    const statuses = st.data.statusProcesso || [];
    return `
    <form id="pp-form" class="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-4">
      <h3 class="font-display font-bold">${p ? 'Editar processo' : 'Novo processo'}</h3>
      <div class="grid sm:grid-cols-3 gap-4">
        <div class="sm:col-span-2"><label class="admin-label" for="pp-marca">Marca</label><input id="pp-marca" class="form-input" maxlength="120" value="${esc(p ? p.marca : '')}" /></div>
        <div><label class="admin-label" for="pp-classe">Classe (NCL)</label><input id="pp-classe" class="form-input" maxlength="60" value="${esc(p ? p.classe : '')}" /></div>
        <div><label class="admin-label" for="pp-numero">Nº do processo INPI</label><input id="pp-numero" class="form-input" maxlength="40" value="${esc(p ? p.numeroProcesso : '')}" /></div>
        <div><label class="admin-label" for="pp-data">Data da solicitação</label><input id="pp-data" type="date" class="form-input" value="${esc(p ? p.dataSolicitacao : '')}" /></div>
        <div><label class="admin-label" for="pp-status">Situação</label>
          <select id="pp-status" class="form-input bg-white">${statuses.map((s) => `<option ${p && p.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      </div>
      <div class="grid sm:grid-cols-[1fr_180px] gap-4">
        <div><label class="admin-label" for="pp-dilig">Última diligência</label><textarea id="pp-dilig" rows="3" maxlength="1500" class="form-input" placeholder="Ex: Publicado na RPI 2850; prazo de oposição até 10/02.">${esc(p ? p.ultimaDiligencia : '')}</textarea></div>
        <div><label class="admin-label" for="pp-dilig-data">Data da diligência</label><input id="pp-dilig-data" type="date" class="form-input" value="${esc(p ? p.dataUltimaDiligencia : '')}" /></div>
      </div>
      <div class="grid sm:grid-cols-[180px_1fr] gap-4 items-end">
        <div><label class="admin-label" for="pp-concessao">Data da concessão</label><input id="pp-concessao" type="date" class="form-input" value="${esc(p ? p.dataConcessao : '')}" /></div>
        <p class="text-xs text-antero-muted pb-2">Com a data da concessão, o sistema conta os 10 anos até a renovação, mostra o relógio aqui e na Área do Cliente e te avisa por e-mail 6 meses antes.</p>
      </div>
      <div><label class="admin-label" for="pp-proximo">Próximo passo (opcional)</label><input id="pp-proximo" class="form-input" maxlength="500" value="${esc(p ? p.proximoPasso : '')}" /></div>
      <div class="rounded-xl border border-cyan-200 bg-white p-4 space-y-4">
        <p class="text-sm font-bold text-antero-tealDark flex items-center gap-2"><i data-lucide="folder-kanban" class="w-4 h-4"></i>Acompanhamento para o cliente (aparece na aba "Marcas em andamento")</p>
        <div><label class="admin-label" for="pp-info">Informações para o cliente</label><textarea id="pp-info" rows="5" maxlength="5000" class="form-input" placeholder="Explique em palavras simples a situação, o que acontece agora, valores de taxas, orientações...">${esc(p ? p.informacoes : '')}</textarea></div>
        <div><label class="admin-label" for="pp-pend">O que o cliente precisa fazer (uma pendência por linha)</label><textarea id="pp-pend" rows="3" maxlength="2000" class="form-input" placeholder="Ex: Enviar o contrato social&#10;Pagar a GRU da taxa de concessão">${esc(p ? p.pendencias : '')}</textarea></div>
        <div class="grid sm:grid-cols-[180px_1fr] gap-4">
          <div><label class="admin-label" for="pp-prazo">Próximo prazo</label><input id="pp-prazo" type="date" class="form-input" value="${esc(p ? p.proximoPrazo : '')}" /></div>
          <div><label class="admin-label" for="pp-prazo-desc">O que vence nesse prazo</label><input id="pp-prazo-desc" class="form-input" maxlength="300" placeholder="Ex: Fim do prazo de oposição" value="${esc(p ? p.proximoPrazoDescricao : '')}" /></div>
        </div>
        <div>
          <span class="admin-label">Histórico de andamentos (cada nova "Última diligência" entra aqui sozinha)</span>
          <div id="pp-hist">${historyList()}</div>
        </div>
        <div>
          <span class="admin-label">Documentos para o cliente (procuração, guias, despachos... ficam privados)</span>
          ${p ? `<div id="pd-list" class="space-y-1.5 mb-2">${docList(p.id)}</div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="pd-titulo" class="form-input flex-1" maxlength="150" placeholder="Nome do documento (ex: Guia da taxa de concessão)" />
            <label class="admin-btn-secondary cursor-pointer shrink-0"><i data-lucide="paperclip" class="w-4 h-4"></i><span id="pd-file-label">Escolher arquivo</span>
              <input id="pd-file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" class="hidden" /></label>
            <button type="button" id="pd-send" class="admin-btn-primary shrink-0"><i data-lucide="upload" class="w-4 h-4"></i>Enviar</button>
          </div>` : '<p class="text-xs text-antero-muted">Salve o processo primeiro para anexar documentos.</p>'}
        </div>
      </div>
      <div>
        <span class="admin-label">Certificado de registro (fica privado; só o cliente logado baixa)</span>
        <div class="flex flex-wrap items-center gap-3">
          <label class="admin-btn-secondary cursor-pointer"><i data-lucide="file-up" class="w-4 h-4"></i><span>Enviar certificado</span>
            <input id="pp-cert" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" class="hidden" /></label>
          <span id="pp-cert-status" class="text-xs text-antero-muted">${p && p.temCertificado ? 'Certificado guardado.' : 'Nenhum certificado.'}</span>
          ${p && p.temCertificado ? `<button type="button" data-dl-cert="${esc(p.id)}" class="text-xs font-semibold text-antero-teal hover:underline">Baixar</button>
            <button type="button" id="pp-cert-remove" class="text-xs font-semibold text-rose-600 hover:underline">Remover</button>` : ''}
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" id="pp-cancel" class="admin-btn-secondary">Cancelar</button>
        <button type="submit" id="pp-save" class="admin-btn-primary"><i data-lucide="save" class="w-4 h-4"></i>Salvar processo</button>
      </div>
    </form>`;
  }

  function historyList() {
    if (!st.hist.length) return '<p class="text-xs text-antero-muted">Nenhum andamento registrado ainda.</p>';
    return `<ol class="space-y-1.5">${st.hist
      .map((h, i) => `<li class="flex items-start gap-2 text-sm bg-slate-50 rounded-lg px-3 py-2">
        <span class="font-semibold text-antero-tealDark shrink-0">${h.data ? brDate(h.data) : '-'}</span>
        <span class="flex-1 whitespace-pre-line">${esc(h.texto)}</span>
        <button type="button" data-hist-del="${i}" class="text-slate-400 hover:text-rose-600" aria-label="Tirar do histórico"><i data-lucide="x" class="w-4 h-4"></i></button>
      </li>`)
      .join('')}</ol>`;
  }

  function docList(processoId) {
    const docs = (st.data.documentos || []).filter((d) => d.processoId === processoId);
    if (!docs.length) return '<p class="text-xs text-antero-muted">Nenhum documento ainda.</p>';
    return docs
      .map((d) => `<div class="flex items-center justify-between gap-2 text-sm bg-slate-50 rounded-lg px-3 py-2">
        <span class="min-w-0 truncate"><strong>${esc(d.titulo)}</strong> <span class="text-xs text-antero-muted">· ${brDateTime(d.criadoEm)}</span></span>
        <span class="flex gap-1 shrink-0">
          <button type="button" data-dl-doc="${esc(d.id)}" class="chip-btn border border-slate-200"><i data-lucide="download" class="w-3.5 h-3.5"></i></button>
          <button type="button" data-del-doc="${esc(d.id)}" class="chip-btn text-rose-600 border border-rose-200"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </span>
      </div>`)
      .join('');
  }

  function openProcessForm(id) {
    st.editingProcess = id;
    st.certData = null;
    st.certRemoved = false;
    st.docData = null;
    st.docName = '';
    const p = id && id !== 'new' ? st.data.processos.find((x) => x.id === id) : null;
    st.hist = p && Array.isArray(p.historico) ? p.historico.map((h) => Object.assign({}, h)) : [];
    renderDetail();
  }

  function renderDetail() {
    const view = $('pt-view');
    if (!st.data || !st.selected) {
      view.classList.add('hidden');
      $('pt-placeholder').classList.remove('hidden');
      return;
    }
    $('pt-placeholder').classList.add('hidden');
    view.classList.remove('hidden');
    if (st.selected === 'new') {
      view.innerHTML = clientForm(null);
      icons();
      return;
    }
    const c = st.data.clientes.find((x) => x.id === st.selected);
    const procs = st.data.processos.filter((p) => p.clienteId === c.id);
    const recs = st.data.comprovantes.filter((r) => r.clienteId === c.id);
    const msgs = st.data.mensagens.filter((m) => m.clienteId === c.id);
    const names = Object.fromEntries(procs.map((p) => [p.id, p.marca]));
    const recStatuses = st.data.statusComprovante || [];

    view.innerHTML = `
      ${clientForm(c)}

      <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-display font-bold text-lg">Processos de registro</h2>
          <button type="button" id="pp-new" class="admin-btn-secondary"><i data-lucide="plus" class="w-4 h-4"></i>Novo processo</button>
        </div>
        <div id="pp-form-slot">${st.editingProcess ? processForm(st.editingProcess === 'new' ? null : procs.find((p) => p.id === st.editingProcess)) : ''}</div>
        ${procs.length ? '' : '<p class="text-sm text-antero-muted">Nenhum processo cadastrado para este cliente.</p>'}
        ${procs
          .map(
            (p) => `
          <div class="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <div class="min-w-0">
              <p class="font-semibold">${esc(p.marca)} <span class="text-xs font-bold ml-1 px-2 py-0.5 rounded-full bg-antero-tealSoft text-antero-tealDark">${esc(p.status)}</span></p>
              <p class="text-xs text-antero-muted mt-1">${p.numeroProcesso ? `Processo nº ${esc(p.numeroProcesso)} · ` : ''}Solicitado em ${brDate(p.dataSolicitacao) || '-'} · ${p.temCertificado ? 'com certificado' : 'sem certificado'}</p>
              ${renewalLine(p)}
              ${(() => {
                const nd = (st.data.documentos || []).filter((d) => d.processoId === p.id).length;
                const np = String(p.pendencias || '').split('\n').filter((x) => x.trim()).length;
                return nd || np || p.proximoPrazo ? `<p class="text-xs text-antero-muted mt-1">${[np ? `${np} pendência(s) do cliente` : '', nd ? `${nd} documento(s)` : '', p.proximoPrazo ? `próximo prazo ${brDate(p.proximoPrazo)}` : ''].filter(Boolean).join(' · ')}</p>` : '';
              })()}
              ${p.ultimaDiligencia ? `<p class="text-sm mt-1 line-clamp-2">Última diligência${p.dataUltimaDiligencia ? ` (${brDate(p.dataUltimaDiligencia)})` : ''}: ${esc(p.ultimaDiligencia)}</p>` : ''}
            </div>
            <div class="flex sm:flex-col gap-1.5 shrink-0">
              <button type="button" data-edit-proc="${esc(p.id)}" class="chip-btn bg-antero-teal text-white"><i data-lucide="pencil" class="w-3.5 h-3.5"></i>Editar</button>
              <button type="button" data-del-proc="${esc(p.id)}" class="chip-btn text-rose-600 border border-rose-200"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i>Apagar</button>
            </div>
          </div>`
          )
          .join('')}
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h2 class="font-display font-bold text-lg">Comprovantes enviados pelo cliente</h2>
        ${recs.length ? '' : '<p class="text-sm text-antero-muted">Nenhum comprovante ainda.</p>'}
        ${recs
          .map(
            (r) => `
          <div class="border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <div class="min-w-0">
              <p class="font-semibold text-sm truncate">${esc(r.descricao || r.nomeArquivo)}</p>
              <p class="text-xs text-antero-muted">${names[r.processoId] ? `${esc(names[r.processoId])} · ` : ''}${esc(r.nomeArquivo)} · ${brDateTime(r.enviadoEm)}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <select data-rec-status="${esc(r.id)}" class="text-xs font-semibold px-2 py-1.5 rounded-lg border border-slate-200 bg-white">
                ${recStatuses.map((s) => `<option ${s === r.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
              <button type="button" data-dl-rec="${esc(r.id)}" class="chip-btn border border-slate-200"><i data-lucide="download" class="w-3.5 h-3.5"></i>Baixar</button>
              <button type="button" data-del-rec="${esc(r.id)}" class="chip-btn text-slate-400 hover:text-rose-600" title="Apagar"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </div>
          </div>`
          )
          .join('')}
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 class="font-display font-bold text-lg mb-3">Mensagens</h2>
        <div id="pt-msgs" class="space-y-3 max-h-[360px] overflow-y-auto pr-1 mb-3">
          ${msgs.length ? '' : '<p class="text-sm text-antero-muted">Nenhuma mensagem.</p>'}
          ${msgs
            .map((m) => {
              const team = m.origem === 'equipe';
              return `<div class="flex ${team ? 'justify-end' : 'justify-start'}"><div class="max-w-[85%] rounded-2xl px-4 py-2.5 ${team ? 'bg-antero-teal text-white' : 'bg-slate-100'}">
                <p class="text-[11px] font-bold ${team ? 'text-cyan-100' : 'text-antero-muted'}">${team ? 'Equipe' : esc(c.nome)} · ${brDateTime(m.criadoEm)}</p>
                <p class="text-sm whitespace-pre-line">${esc(m.texto)}</p></div></div>`;
            })
            .join('')}
        </div>
        <form id="pt-msg-form" class="flex flex-col sm:flex-row gap-2">
          <textarea id="pt-msg-text" rows="2" maxlength="1500" class="form-input flex-1" placeholder="Responder ao cliente (aparece na Área do Cliente)"></textarea>
          <button type="submit" id="pt-msg-send" class="admin-btn-primary self-end"><i data-lucide="send" class="w-4 h-4"></i>Enviar</button>
        </form>
      </div>`;
    const box = $('pt-msgs');
    box.scrollTop = box.scrollHeight;
    icons();
    CD.start();
  }

  // ------------------------------------------------------------ RENOVAÇÕES (10 ANOS)

  const STAGE = {
    avisar: { label: 'Avisar o cliente', cls: 'bg-amber-100 text-amber-800' },
    avisado: { label: 'Cliente avisado', cls: 'bg-emerald-100 text-emerald-800' },
    prazo: { label: 'No prazo', cls: 'bg-slate-100 text-slate-600' },
    vencido: { label: 'Prazo encerrado', cls: 'bg-rose-100 text-rose-700' },
  };

  function renewalLine(p) {
    const venc = CD.renewalDate(p.dataConcessao);
    if (!venc) return '';
    const sg = STAGE[CD.stage(venc, p.renovacaoClienteAvisadoEm)];
    return `<p class="text-xs mt-1.5 flex flex-wrap items-center gap-1.5"><i data-lucide="hourglass" class="w-3.5 h-3.5 text-antero-teal"></i>
      Renovação em <strong>${brDate(venc)}</strong> · faltam <span class="font-mono font-semibold" data-countdown="${venc}"></span>
      <span class="font-bold px-2 py-0.5 rounded-full ${sg.cls}">${sg.label}</span></p>`;
  }

  function renewalRows() {
    const clients = Object.fromEntries(st.data.clientes.map((c) => [c.id, c]));
    return st.data.processos
      .map((p) => ({ p, c: clients[p.clienteId], venc: CD.renewalDate(p.dataConcessao) }))
      .filter((x) => x.venc && x.c)
      .sort((a, b) => a.venc.localeCompare(b.venc));
  }

  function defaultRenewalText(c, p, venc) {
    return `Olá, ${c.nome}! Aqui é da Antero Consultoria e Registro de Marcas.

O registro da sua marca ${p.marca}${p.numeroProcesso ? ` (processo INPI nº ${p.numeroProcesso})` : ''}, concedido em ${brDate(p.dataConcessao)}, completa 10 anos de vigência em ${brDate(venc)}.

Para que a marca continue protegida, é preciso pedir a renovação ao INPI, e nós vamos iniciar esse processo para você. Em breve enviaremos os detalhes e os valores.

Você pode acompanhar a contagem e falar com a nossa equipe pela Área do Cliente: ${portalUrl()}

Qualquer dúvida, estamos à disposição.`;
  }

  function renderRenewals() {
    const box = $('pt-renewals');
    if (!box || !st.data) return;
    const rows = renewalRows();
    const pending = rows.filter((x) => CD.stage(x.venc, x.p.renovacaoClienteAvisadoEm) === 'avisar').length;
    const badge = $('pt-renewal-badge');
    if (badge) {
      badge.textContent = pending;
      badge.classList.toggle('hidden', !pending);
    }
    const msg = st.renewalMsg && rows.find((x) => x.p.id === st.renewalMsg.id);
    box.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display font-bold text-lg flex items-center gap-2"><i data-lucide="hourglass" class="w-5 h-5 text-antero-teal"></i>Renovações de registro (10 anos)</h2>
            <p class="text-xs text-antero-muted">Contagem a partir da data da concessão de cada processo. Faltando 6 meses, o cliente aparece como "Avisar o cliente" e você recebe um e-mail.</p>
          </div>
          ${pending ? `<span class="text-sm font-bold text-amber-800 bg-amber-100 rounded-full px-3 py-1">${pending} para avisar</span>` : ''}
        </div>
        ${rows.length ? '' : '<p class="text-sm text-antero-muted">Nenhum processo com data de concessão ainda. Informe a data da concessão ao editar o processo do cliente.</p>'}
        <div class="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        ${rows
          .map(({ p, c, venc }) => {
            const sg = STAGE[CD.stage(venc, p.renovacaoClienteAvisadoEm)];
            return `<div class="border border-slate-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center gap-3 justify-between ${st.renewalMsg && st.renewalMsg.id === p.id ? 'ring-2 ring-antero-teal' : ''}">
              <div class="min-w-0">
                <p class="font-semibold text-sm">${esc(p.marca)} <span class="text-antero-muted font-normal">· ${esc(c.nome)}${c.empresa ? ` (${esc(c.empresa)})` : ''}</span></p>
                <p class="text-xs text-antero-muted mt-0.5">Concessão ${brDate(p.dataConcessao)} · vence em <strong class="text-antero-ink">${brDate(venc)}</strong>${p.renovacaoClienteAvisadoEm ? ` · cliente avisado em ${brDateTime(p.renovacaoClienteAvisadoEm)}` : ''}</p>
                <p class="text-sm mt-1"><span class="font-mono font-semibold text-antero-tealDark" data-countdown="${venc}"></span></p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                <span class="text-xs font-bold px-2.5 py-1 rounded-full ${sg.cls}">${sg.label}</span>
                <button type="button" data-renew-msg="${esc(p.id)}" class="chip-btn bg-antero-teal text-white"><i data-lucide="message-square-text" class="w-3.5 h-3.5"></i>Mensagem</button>
                <button type="button" data-renew-open="${esc(c.id)}" class="chip-btn border border-slate-200"><i data-lucide="user" class="w-3.5 h-3.5"></i>Cliente</button>
              </div>
            </div>`;
          })
          .join('')}
        </div>
        ${msg ? renewalMsgPanel(msg) : ''}
      </div>`;
    icons();
    CD.start();
  }

  function renewalMsgPanel({ p, c, venc }) {
    if (st.renewalMsg.text == null) st.renewalMsg.text = defaultRenewalText(c, p, venc);
    const digits = String(c.whatsapp || '').replace(/\D/g, '');
    return `
      <div class="rounded-xl border border-antero-teal/40 bg-antero-tealSoft/40 p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display font-bold">Mensagem de renovação para ${esc(c.nome)}</h3>
          <button type="button" id="rn-close" class="text-slate-400 hover:text-slate-700" aria-label="Fechar"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs text-antero-muted">Revise o texto antes de enviar. Nada é enviado ao cliente sem você clicar.</p>
        <textarea id="rn-text" rows="11" class="form-input bg-white text-sm">${esc(st.renewalMsg.text)}</textarea>
        <div class="flex flex-wrap gap-2">
          ${digits ? '<button type="button" id="rn-wa" class="chip-btn bg-emerald-600 text-white"><svg class="w-3.5 h-3.5 wa-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>Abrir no WhatsApp</button>' : '<span class="text-xs text-antero-muted self-center">Sem WhatsApp no cadastro.</span>'}
          ${c.email ? '<button type="button" id="rn-mail" class="chip-btn bg-white border border-slate-200"><i data-lucide="mail" class="w-3.5 h-3.5"></i>Abrir no e-mail</button>' : ''}
          <button type="button" id="rn-portal" class="chip-btn bg-white border border-slate-200"><i data-lucide="folder-lock" class="w-3.5 h-3.5"></i>Enviar na Área do Cliente</button>
          <button type="button" id="rn-copy" class="chip-btn bg-white border border-slate-200"><i data-lucide="copy" class="w-3.5 h-3.5"></i>Copiar</button>
          <button type="button" id="rn-reset" class="chip-btn bg-white border border-slate-200"><i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>Texto padrão</button>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-antero-teal/20 pt-3">
          <p class="text-xs text-antero-muted">${p.renovacaoClienteAvisadoEm ? `Marcado como avisado em ${brDateTime(p.renovacaoClienteAvisadoEm)}.` : 'Depois de enviar, marque como avisado para tirar o alerta.'}</p>
          ${p.renovacaoClienteAvisadoEm
            ? '<button type="button" id="rn-unmark" class="chip-btn border border-slate-200 bg-white">Desfazer "avisado"</button>'
            : '<button type="button" id="rn-mark" class="admin-btn-primary"><i data-lucide="check" class="w-4 h-4"></i>Marcar cliente como avisado</button>'}
        </div>
      </div>`;
  }

  function renewalCtx() {
    const x = renewalRows().find((r) => r.p.id === (st.renewalMsg && st.renewalMsg.id));
    if (x) st.renewalMsg.text = $('rn-text') ? $('rn-text').value : st.renewalMsg.text;
    return x;
  }

  async function markRenewal(btn, avisado) {
    const x = renewalCtx();
    if (!x) return;
    await busy(btn, async () => {
      const res = await call('portal_renewal_mark', { id: x.p.id, avisado });
      const idx = st.data.processos.findIndex((p) => p.id === res.item.id);
      if (idx >= 0) st.data.processos[idx] = res.item;
      renderRenewals();
      if (st.selected === x.c.id) renderDetail();
      toast(avisado ? 'Marcado como avisado.' : 'Alerta reativado.');
    });
  }

  $('pt-renewals').addEventListener('input', (e) => {
    if (e.target.id === 'rn-text' && st.renewalMsg) st.renewalMsg.text = e.target.value;
  });

  $('pt-renewals').addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.renewMsg) {
      st.renewalMsg = { id: t.dataset.renewMsg, text: null };
      renderRenewals();
      const ta = $('rn-text');
      if (ta) ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (t.dataset.renewOpen) {
      st.selected = t.dataset.renewOpen;
      st.editingProcess = null;
      renderList();
      renderDetail();
      $('pt-view').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (t.id === 'rn-close') {
      st.renewalMsg = null;
      renderRenewals();
      return;
    }
    const x = renewalCtx();
    if (!x) return;
    const text = st.renewalMsg.text;
    if (t.id === 'rn-reset') {
      st.renewalMsg.text = defaultRenewalText(x.c, x.p, x.venc);
      renderRenewals();
    } else if (t.id === 'rn-wa') {
      const digits = String(x.c.whatsapp || '').replace(/\D/g, '');
      const phone = digits.startsWith('55') ? digits : `55${digits}`;
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    } else if (t.id === 'rn-mail') {
      const subject = `Renovação do registro da marca ${x.p.marca}`;
      window.location.href = `mailto:${encodeURIComponent(x.c.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    } else if (t.id === 'rn-copy') {
      try {
        await navigator.clipboard.writeText(text);
        toast('Mensagem copiada.');
      } catch (err) {
        toast('Não foi possível copiar. Selecione o texto e copie manualmente.', 'error');
      }
    } else if (t.id === 'rn-portal') {
      if (!confirm(`Enviar esta mensagem para ${x.c.nome} na Área do Cliente?`)) return;
      await busy(t, async () => {
        const res = await call('portal_message_send', { clienteId: x.c.id, texto: text.slice(0, 1500) });
        st.data.mensagens.push(res.item);
        if (st.selected === x.c.id) renderDetail();
        toast('Mensagem enviada para a Área do Cliente.');
      });
    } else if (t.id === 'rn-mark') {
      await markRenewal(t, true);
    } else if (t.id === 'rn-unmark') {
      await markRenewal(t, false);
    }
  });

  // ------------------------------------------------------------ AÇÕES (delegadas)

  const view = $('pt-view');

  view.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;

    if (form.id === 'pt-client-form') {
      const item = {
        id: st.selected === 'new' ? '' : st.selected,
        nome: $('pc-nome').value.trim(),
        empresa: $('pc-empresa').value.trim(),
        email: $('pc-email').value.trim(),
        whatsapp: $('pc-whatsapp').value.trim(),
        ativo: $('pc-ativo').checked,
      };
      await busy($('pc-save'), async () => {
        const res = await call('portal_client_save', { item });
        const idx = st.data.clientes.findIndex((c) => c.id === res.item.id);
        if (idx >= 0) st.data.clientes[idx] = res.item;
        else st.data.clientes.push(res.item);
        st.selected = res.item.id;
        renderList();
        renderDetail();
        if (res.senhaTemporaria) {
          $('pt-temp-password').innerHTML = tempPasswordBox(res.item, res.senhaTemporaria);
          icons();
        }
        toast(res.senhaTemporaria ? 'Acesso criado.' : 'Dados salvos.');
      });
    }

    if (form.id === 'pp-form') {
      const item = {
        id: st.editingProcess === 'new' ? '' : st.editingProcess,
        clienteId: st.selected,
        marca: $('pp-marca').value.trim(),
        classe: $('pp-classe').value.trim(),
        numeroProcesso: $('pp-numero').value.trim(),
        dataSolicitacao: $('pp-data').value,
        status: $('pp-status').value,
        ultimaDiligencia: $('pp-dilig').value.trim(),
        dataUltimaDiligencia: $('pp-dilig-data').value,
        proximoPasso: $('pp-proximo').value.trim(),
        dataConcessao: $('pp-concessao').value,
        informacoes: $('pp-info').value.trim(),
        pendencias: $('pp-pend').value.trim(),
        proximoPrazo: $('pp-prazo').value,
        proximoPrazoDescricao: $('pp-prazo-desc').value.trim(),
        historico: st.hist,
      };
      if (st.certData) item.certificado = st.certData;
      else if (st.certRemoved) item.certificado = '';
      if (!item.marca) return toast('Informe o nome da marca.', 'error');
      await busy($('pp-save'), async () => {
        const res = await call('portal_process_save', { item }, LONG);
        const idx = st.data.processos.findIndex((p) => p.id === res.item.id);
        if (idx >= 0) st.data.processos[idx] = res.item;
        else st.data.processos.push(res.item);
        st.editingProcess = null;
        st.certData = null;
        st.certRemoved = false;
        renderDetail();
        renderRenewals();
        toast('Processo salvo. O cliente já vê a atualização.');
      });
    }

    if (form.id === 'pt-msg-form') {
      const texto = $('pt-msg-text').value.trim();
      if (!texto) return;
      await busy($('pt-msg-send'), async () => {
        const res = await call('portal_message_send', { clienteId: st.selected, texto });
        st.data.mensagens.push(res.item);
        renderDetail();
        toast('Resposta enviada para a Área do Cliente.');
      });
    }
  });

  view.addEventListener('change', async (e) => {
    if (e.target.id === 'pd-file') {
      const file = e.target.files[0];
      if (!file) return;
      try {
        st.docData = await readFile(file);
        st.docName = file.name;
        $('pd-file-label').textContent = file.name.length > 24 ? file.name.slice(0, 22) + '…' : file.name;
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }
    if (e.target.id === 'pp-cert') {
      const file = e.target.files[0];
      if (!file) return;
      try {
        st.certData = await readFile(file);
        st.certRemoved = false;
        $('pp-cert-status').textContent = `Pronto para enviar: ${file.name}`;
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }
    const sel = e.target.closest('[data-rec-status]');
    if (sel) {
      await busy(sel, async () => {
        const res = await call('portal_receipt_status', { id: sel.dataset.recStatus, status: sel.value });
        const r = st.data.comprovantes.find((x) => x.id === res.item.id);
        if (r) r.status = res.item.status;
        renderList();
        toast('Status do comprovante atualizado.');
      });
    }
  });

  view.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const c = st.data.clientes.find((x) => x.id === st.selected);

    if (t.id === 'pc-reset') {
      if (!confirm(`Gerar uma nova senha para ${c.nome}? A senha atual deixa de funcionar.`)) return;
      await busy(t, async () => {
        const res = await call('portal_client_reset_password', { id: c.id });
        $('pt-temp-password').innerHTML = tempPasswordBox(c, res.senhaTemporaria);
        icons();
      });
    } else if (t.id === 'pc-delete') {
      if (!confirm(`Apagar ${c.nome} da Área do Cliente? Os processos, comprovantes e mensagens dele também serão apagados (os arquivos vão para a lixeira do Drive).`)) return;
      await busy(t, async () => {
        await call('portal_client_delete', { id: c.id }, LONG);
        st.selected = null;
        await load();
        toast('Cliente apagado.');
      });
    } else if (t.id === 'pt-copy-access') {
      const text = $('pt-access-text').value;
      try {
        await navigator.clipboard.writeText(text);
        toast('Mensagem copiada.');
      } catch (err) {
        toast('Não foi possível copiar. Selecione a senha e copie manualmente.', 'error');
      }
    } else if (t.id === 'pp-new') {
      openProcessForm('new');
    } else if (t.dataset.editProc) {
      openProcessForm(t.dataset.editProc);
      $('pp-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (t.dataset.histDel) {
      st.hist.splice(Number(t.dataset.histDel), 1);
      $('pp-hist').innerHTML = historyList();
      icons();
      toast('Item tirado do histórico. Clique em Salvar processo para confirmar.');
    } else if (t.id === 'pd-send') {
      const titulo = $('pd-titulo').value.trim();
      if (!titulo) return toast('Dê um nome ao documento.', 'error');
      if (!st.docData) return toast('Escolha o arquivo do documento.', 'error');
      const processoId = st.editingProcess;
      await busy(t, async () => {
        const res = await call('portal_document_save', { processoId, titulo, nomeArquivo: st.docName, arquivo: st.docData }, LONG);
        (st.data.documentos = st.data.documentos || []).unshift(res.item);
        st.docData = null;
        st.docName = '';
        $('pd-titulo').value = '';
        $('pd-file-label').textContent = 'Escolher arquivo';
        $('pd-list').innerHTML = docList(processoId);
        icons();
        toast('Documento enviado. O cliente já pode baixar.');
      });
    } else if (t.dataset.dlDoc) {
      await busy(t, async () => download(await call('portal_file', { kind: 'documento', id: t.dataset.dlDoc }, LONG)));
    } else if (t.dataset.delDoc) {
      if (!confirm('Apagar este documento? O arquivo vai para a lixeira do Drive.')) return;
      await busy(t, async () => {
        await call('portal_document_delete', { id: t.dataset.delDoc });
        st.data.documentos = st.data.documentos.filter((x) => x.id !== t.dataset.delDoc);
        $('pd-list').innerHTML = docList(st.editingProcess);
        icons();
      });
    } else if (t.id === 'pp-cancel') {
      st.editingProcess = null;
      renderDetail();
    } else if (t.id === 'pp-cert-remove') {
      st.certData = null;
      st.certRemoved = true;
      $('pp-cert-status').textContent = 'O certificado será removido ao salvar.';
    } else if (t.dataset.delProc) {
      const p = st.data.processos.find((x) => x.id === t.dataset.delProc);
      if (!confirm(`Apagar o processo da marca ${p.marca}? O certificado guardado vai para a lixeira do Drive.`)) return;
      await busy(t, async () => {
        await call('portal_process_delete', { id: p.id });
        st.data.processos = st.data.processos.filter((x) => x.id !== p.id);
        renderDetail();
        renderRenewals();
      });
    } else if (t.dataset.dlCert) {
      await busy(t, async () => download(await call('portal_file', { kind: 'certificado', id: t.dataset.dlCert }, LONG)));
    } else if (t.dataset.dlRec) {
      await busy(t, async () => download(await call('portal_file', { kind: 'comprovante', id: t.dataset.dlRec }, LONG)));
    } else if (t.dataset.delRec) {
      if (!confirm('Apagar este comprovante? O arquivo vai para a lixeira do Drive.')) return;
      await busy(t, async () => {
        await call('portal_receipt_delete', { id: t.dataset.delRec });
        st.data.comprovantes = st.data.comprovantes.filter((x) => x.id !== t.dataset.delRec);
        renderList();
        renderDetail();
      });
    }
  });
})();
