/* Painel — galeria de prints de mensagens enviadas pelos clientes.
 * Os direitos são da Antero Consultoria e Registro de Marcas.
 */
(() => {
  const A = window.anteroAdmin;
  if (!A) return;
  const { call, toast, esc, icons } = A;
  const $ = (id) => document.getElementById(id);
  const LONG = 90000;
  const MAX_SIDE = 1600;
  const st = { prints: [], queue: [], loaded: false };

  // Reduz a imagem no navegador (lado maior até 1600 px, JPEG) para o envio ser rápido.
  function shrink(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return reject(new Error(`${file.name || 'Arquivo'}: envie imagens PNG, JPG ou WEBP.`));
      const r = new FileReader();
      r.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      r.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida.'));
        img.onload = () => {
          const w0 = img.naturalWidth || MAX_SIDE;
          const h0 = img.naturalHeight || MAX_SIDE;
          const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w0 * scale));
          canvas.height = Math.max(1, Math.round(h0 * scale));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  async function addFiles(files) {
    for (const f of files) {
      try {
        st.queue.push({ data: await shrink(f), name: f.name || 'print colado' });
      } catch (err) {
        toast(err.message, 'error');
      }
    }
    renderQueue();
  }

  function renderQueue() {
    $('pr-queue').innerHTML = st.queue
      .map(
        (q, i) => `<div class="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
          <img src="${q.data}" alt="" class="w-full h-32 object-cover object-top" />
          <button type="button" data-unqueue="${i}" class="absolute top-1 right-1 bg-white/90 rounded-full p-1 text-rose-600" aria-label="Tirar da lista"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>`
      )
      .join('');
    $('pr-queue-info').textContent = st.queue.length ? `${st.queue.length} imagem(ns) prontas para enviar.` : 'Nenhuma imagem escolhida ainda.';
    $('pr-send').disabled = !st.queue.length;
    icons();
  }

  function render() {
    const list = st.prints;
    $('pr-empty').classList.toggle('hidden', list.length > 0);
    $('pr-grid').innerHTML = list
      .map(
        (p, i) => `<article class="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col ${p.visivel ? '' : 'opacity-60'}">
          <a href="${esc(p.imagem)}" target="_blank" rel="noopener noreferrer" class="block bg-slate-100"><img src="${esc(p.imagem)}" alt="" loading="lazy" class="w-full h-48 object-cover object-top" referrerpolicy="no-referrer" /></a>
          <div class="p-3 space-y-2 flex-1 flex flex-col">
            <input data-pr-field="cliente" data-id="${esc(p.id)}" class="form-input text-sm" maxlength="120" placeholder="Cliente (opcional)" value="${esc(p.cliente)}" />
            <input data-pr-field="legenda" data-id="${esc(p.id)}" class="form-input text-sm" maxlength="300" placeholder="Legenda (opcional)" value="${esc(p.legenda)}" />
            <label class="flex items-center gap-2 text-xs"><input type="checkbox" data-pr-field="autorizacaoArquivada" data-id="${esc(p.id)}" ${p.autorizacaoArquivada ? 'checked' : ''} /> Autorização do cliente guardada</label>
            <label class="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" data-pr-field="visivel" data-id="${esc(p.id)}" ${p.visivel ? 'checked' : ''} /> Mostrar no site</label>
            <div class="flex items-center justify-between gap-1 mt-auto pt-2">
              <div class="flex gap-1">
                <button type="button" data-pr-move="up" data-id="${esc(p.id)}" class="chip-btn border border-slate-200" ${i === 0 ? 'disabled' : ''} aria-label="Subir"><i data-lucide="arrow-up" class="w-3.5 h-3.5"></i></button>
                <button type="button" data-pr-move="down" data-id="${esc(p.id)}" class="chip-btn border border-slate-200" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Descer"><i data-lucide="arrow-down" class="w-3.5 h-3.5"></i></button>
              </div>
              <button type="button" data-pr-save="${esc(p.id)}" class="chip-btn bg-antero-teal text-white"><i data-lucide="save" class="w-3.5 h-3.5"></i>Salvar</button>
              <button type="button" data-pr-del="${esc(p.id)}" class="chip-btn text-rose-600 border border-rose-200" aria-label="Apagar"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
            </div>
          </div>
        </article>`
      )
      .join('');
    icons();
  }

  async function load() {
    try {
      const res = await call('admin_data');
      st.prints = res.prints || [];
      st.loaded = true;
      render();
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    }
  }

  document.addEventListener('admin:tab', (e) => {
    if (e.detail === 'prints') load();
  });

  $('pr-files').addEventListener('change', async (e) => {
    await addFiles([...e.target.files]);
    e.target.value = '';
  });

  // Colar (Ctrl+V) prints direto da área de transferência quando a aba estiver aberta.
  document.addEventListener('paste', (e) => {
    if ($('tab-prints').classList.contains('hidden')) return;
    const files = [...(e.clipboardData ? e.clipboardData.items : [])]
      .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter(Boolean);
    if (!files.length) return;
    e.preventDefault();
    addFiles(files);
    toast(`${files.length} imagem(ns) colada(s).`);
  });

  const drop = $('pr-drop');
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('ring-2', 'ring-antero-teal');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('ring-2', 'ring-antero-teal'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('ring-2', 'ring-antero-teal');
    addFiles([...e.dataTransfer.files]);
  });

  $('pr-queue').addEventListener('click', (e) => {
    const b = e.target.closest('[data-unqueue]');
    if (!b) return;
    st.queue.splice(Number(b.dataset.unqueue), 1);
    renderQueue();
  });

  $('pr-send').addEventListener('click', async () => {
    if (!st.queue.length) return;
    const btn = $('pr-send');
    btn.disabled = true;
    const base = {
      cliente: $('pr-cliente').value.trim(),
      legenda: $('pr-legenda').value.trim(),
      autorizacaoArquivada: $('pr-autorizacao').checked,
      visivel: $('pr-visivel').checked,
    };
    let ok = 0;
    const total = st.queue.length;
    while (st.queue.length) {
      $('pr-queue-info').textContent = `Enviando ${ok + 1} de ${total}...`;
      try {
        const res = await call('print_save', { item: Object.assign({ imagem: st.queue[0].data }, base) }, LONG);
        st.prints.push(res.item);
        st.queue.shift();
        ok += 1;
      } catch (err) {
        if (err.code !== 'SESSION_EXPIRED') toast(`Parou no print ${ok + 1}: ${err.message}`, 'error');
        break;
      }
    }
    renderQueue();
    render();
    if (ok) toast(`${ok} print(s) salvo(s).`);
  });

  $('pr-grid').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = b.dataset.id || b.dataset.prSave || b.dataset.prDel;
    const p = st.prints.find((x) => x.id === id);
    if (!p) return;
    b.disabled = true;
    try {
      if (b.dataset.prSave) {
        const field = (name) => $('pr-grid').querySelector(`[data-pr-field="${name}"][data-id="${CSS.escape(id)}"]`);
        const item = {
          id,
          cliente: field('cliente').value.trim(),
          legenda: field('legenda').value.trim(),
          autorizacaoArquivada: field('autorizacaoArquivada').checked,
          visivel: field('visivel').checked,
        };
        if (item.visivel && !item.autorizacaoArquivada && !confirm('Este print vai aparecer no site sem a autorização do cliente marcada. Continuar?')) return;
        const res = await call('print_save', { item });
        Object.assign(p, res.item);
        render();
        toast('Print atualizado.');
      } else if (b.dataset.prDel) {
        if (!confirm('Apagar este print da galeria?')) return;
        await call('print_delete', { id });
        st.prints = st.prints.filter((x) => x.id !== id);
        render();
      } else if (b.dataset.prMove) {
        await call('print_move', { id, direction: b.dataset.prMove });
        await load();
      }
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    } finally {
      b.disabled = false;
    }
  });

  renderQueue();
})();
