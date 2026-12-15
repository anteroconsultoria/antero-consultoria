/* Painel — carrossel do topo do site (um slide por serviço, troca a cada 5 segundos).
 * Os direitos são da Antero Consultoria e Registro de Marcas.
 */
(() => {
  const A = window.anteroAdmin;
  if (!A) return;
  const { call, toast, esc, icons } = A;
  const $ = (id) => document.getElementById(id);
  const LONG = 90000;
  const MAX_SIDE = 1600;

  // Imagens prontas que vêm com o site (pasta assets/img/servicos) + a foto original do topo.
  const READY_IMAGES = [
    { value: 'https://images.unsplash.com/photo-1600880292203-757bb62b4baf?auto=format&fit=crop&w=900&q=80', label: 'Foto: reunião (a original do topo)' },
    { value: 'assets/img/servicos/registro.svg', label: 'Arte: registro de marca' },
    { value: 'assets/img/servicos/internacional.svg', label: 'Arte: internacionalização' },
    { value: 'assets/img/servicos/provas.svg', label: 'Arte: provas digitais' },
    { value: 'assets/img/servicos/aceleracao.svg', label: 'Arte: aceleração e mediação' },
  ];
  const ICONS = [
    ['sparkles', 'Brilho'], ['shield-check', 'Escudo'], ['globe-2', 'Mundo'], ['plane-takeoff', 'Avião'],
    ['fingerprint', 'Digital'], ['trending-up', 'Crescimento'], ['badge-check', 'Selo'], ['file-check', 'Documento'],
    ['scale', 'Balança'], ['handshake', 'Aperto de mão'], ['rocket', 'Foguete'], ['search-check', 'Busca'],
  ];
  const st = { slides: [], uploads: {}, draft: null };

  function previewSrc(v) {
    const s = String(v || '');
    if (/^data:image\//.test(s) || /^https:\/\//.test(s) || /^assets\/img\//.test(s)) return s;
    return '';
  }

  function shrink(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Envie a imagem em PNG, JPG ou WEBP.'));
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
          ctx.fillStyle = '#0A0F14';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  function card(s, i, total) {
    const key = s.id || 'novo';
    const current = st.uploads[key] || s.imagem || '';
    const ready = READY_IMAGES.some((r) => r.value === current);
    const src = previewSrc(current);
    const options = READY_IMAGES.map((r) => `<option value="${esc(r.value)}" ${r.value === current ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
    const iconOpts = ICONS.map(([v, l]) => `<option value="${v}" ${v === (s.icone || 'sparkles') ? 'selected' : ''}>${l}</option>`).join('');
    const f = (name) => `data-sl-field="${name}" data-key="${esc(key)}"`;
    return `<article class="bg-white rounded-2xl border ${s.id ? 'border-slate-200' : 'border-antero-teal ring-2 ring-antero-teal/30'} overflow-hidden flex flex-col ${s.id && !s.visivel ? 'opacity-60' : ''}">
      <div class="relative bg-antero-dark h-40">
        ${src ? `<img src="${esc(src)}" alt="" class="w-full h-full object-cover" referrerpolicy="no-referrer" />` : '<div class="h-full flex items-center justify-center text-sm text-slate-400">Sem imagem</div>'}
        <span class="absolute top-2 left-2 text-[11px] font-bold bg-white/90 rounded-full px-2 py-0.5">${s.id ? `Slide ${i + 1}` : 'Novo slide'}</span>
      </div>
      <div class="p-4 space-y-2.5 flex-1 flex flex-col">
        <div><label class="admin-label">Imagem</label>
          <select ${f('pronta')} class="form-input text-sm">${ready ? '' : `<option value="" selected>${st.uploads[key] ? 'Imagem nova escolhida' : 'Imagem enviada por você'}</option>`}${options}</select>
          <label class="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-antero-teal cursor-pointer"><i data-lucide="image-plus" class="w-3.5 h-3.5"></i>Enviar outra imagem<input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" data-sl-file="${esc(key)}" /></label>
        </div>
        <div><label class="admin-label">Selo (linha pequena em cima)</label><input ${f('selo')} class="form-input text-sm" maxlength="60" value="${esc(s.selo)}" placeholder="Ex.: Registro de marca no INPI" /></div>
        <div><label class="admin-label">Título chamativo *</label><input ${f('titulo')} class="form-input text-sm" maxlength="90" value="${esc(s.titulo)}" placeholder="Ex.: Sua marca é só sua." /></div>
        <div><label class="admin-label">Texto curto (aparece no computador)</label><textarea ${f('texto')} class="form-input text-sm" rows="2" maxlength="180">${esc(s.texto)}</textarea></div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="admin-label">Botão</label><input ${f('destaque')} class="form-input text-sm" maxlength="24" value="${esc(s.destaque)}" placeholder="Ex.: Grátis" /></div>
          <div><label class="admin-label">Ícone</label><select ${f('icone')} class="form-input text-sm">${iconOpts}</select></div>
        </div>
        <div><label class="admin-label">Para onde o botão leva</label><input ${f('link')} class="form-input text-sm" maxlength="300" value="${esc(s.link)}" placeholder="#agendar ou https://..." /></div>
        <label class="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" ${f('visivel')} ${s.id ? (s.visivel ? 'checked' : '') : 'checked'} /> Mostrar no site</label>
        <div class="flex items-center justify-between gap-1 mt-auto pt-2">
          ${s.id ? `<div class="flex gap-1">
            <button type="button" data-sl-move="up" data-key="${esc(key)}" class="chip-btn border border-slate-200" ${i === 0 ? 'disabled' : ''} aria-label="Subir"><i data-lucide="arrow-up" class="w-3.5 h-3.5"></i></button>
            <button type="button" data-sl-move="down" data-key="${esc(key)}" class="chip-btn border border-slate-200" ${i === total - 1 ? 'disabled' : ''} aria-label="Descer"><i data-lucide="arrow-down" class="w-3.5 h-3.5"></i></button>
          </div>` : `<button type="button" data-sl-cancel="1" data-key="novo" class="chip-btn border border-slate-200">Cancelar</button>`}
          <button type="button" data-sl-save="1" data-key="${esc(key)}" class="chip-btn bg-antero-teal text-white"><i data-lucide="save" class="w-3.5 h-3.5"></i>Salvar</button>
          ${s.id ? `<button type="button" data-sl-del="1" data-key="${esc(key)}" class="chip-btn text-rose-600 border border-rose-200" aria-label="Apagar"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
        </div>
      </div>
    </article>`;
  }

  function render() {
    $('sl-seed-box').classList.toggle('hidden', st.slides.length > 0);
    const parts = [];
    if (st.draft) parts.push(card(st.draft, 0, 0));
    st.slides.forEach((s, i) => parts.push(card(s, i, st.slides.length)));
    $('sl-grid').innerHTML = parts.join('');
    icons();
  }

  async function load() {
    try {
      const res = await call('admin_data');
      st.slides = res.slides || [];
      render();
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    }
  }

  function readForm(key) {
    const field = (name) => $('sl-grid').querySelector(`[data-sl-field="${name}"][data-key="${key.replace(/[^\w-]/g, "")}"]`);
    const item = {
      selo: field('selo').value.trim(),
      titulo: field('titulo').value.trim(),
      texto: field('texto').value.trim(),
      destaque: field('destaque').value.trim(),
      link: field('link').value.trim(),
      icone: field('icone').value,
      visivel: field('visivel').checked,
    };
    if (key !== 'novo') item.id = key;
    const pronta = field('pronta').value;
    if (st.uploads[key]) item.imagem = st.uploads[key];
    else if (pronta) item.imagem = pronta;
    return item;
  }

  // Guarda o que já foi digitado nos cartões antes de redesenhar a lista.
  function syncAll() {
    const keys = st.slides.map((x) => x.id).concat(st.draft ? ['novo'] : []);
    keys.forEach((key) => {
      if (!$('sl-grid').querySelector(`[data-sl-field="titulo"][data-key="${key.replace(/[^\w-]/g, "")}"]`)) return;
      const s = key === 'novo' ? st.draft : st.slides.find((x) => x.id === key);
      const f = readForm(key);
      delete f.imagem;
      delete f.id;
      if (s) Object.assign(s, f);
    });
  }

  document.addEventListener('admin:tab', (e) => {
    if (e.detail === 'slides') load();
  });

  $('sl-new').addEventListener('click', () => {
    syncAll();
    st.draft = { selo: '', titulo: '', texto: '', destaque: 'Saiba mais', link: '#agendar', icone: 'sparkles', imagem: READY_IMAGES[1].value };
    delete st.uploads.novo;
    render();
    const first = $('sl-grid').querySelector('[data-sl-field="titulo"][data-key="novo"]');
    if (first) first.focus();
  });

  $('sl-seed').addEventListener('click', async () => {
    const b = $('sl-seed');
    b.disabled = true;
    try {
      const res = await call('slide_seed');
      st.slides = res.slides || [];
      render();
      toast('Slides prontos trazidos. Agora é só editar.');
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    } finally {
      b.disabled = false;
    }
  });

  $('sl-grid').addEventListener('change', async (e) => {
    const file = e.target.closest('[data-sl-file]');
    if (file && file.files[0]) {
      const key = file.dataset.slFile;
      try {
        st.uploads[key] = await shrink(file.files[0]);
        syncAll();
        render();
        toast('Imagem escolhida. Clique em Salvar para enviar.');
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }
    const pronta = e.target.closest('[data-sl-field="pronta"]');
    if (pronta && pronta.value) {
      const key = pronta.dataset.key;
      delete st.uploads[key];
      const s = key === 'novo' ? st.draft : st.slides.find((x) => x.id === key);
      if (s) {
        syncAll();
        s.imagem = pronta.value;
        render();
      }
    }
  });

  $('sl-grid').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !b.dataset.key) return;
    const key = b.dataset.key;
    if (b.dataset.slCancel) {
      st.draft = null;
      delete st.uploads.novo;
      render();
      return;
    }
    b.disabled = true;
    try {
      if (b.dataset.slSave) {
        const item = readForm(key);
        if (!item.titulo) return toast('Escreva o título do slide.', 'error');
        if (key === 'novo' && !item.imagem) return toast('Escolha a imagem do slide.', 'error');
        const res = await call('slide_save', { item }, st.uploads[key] ? LONG : undefined);
        delete st.uploads[key];
        if (key === 'novo') {
          st.draft = null;
          st.slides.push(res.item);
        } else {
          const s = st.slides.find((x) => x.id === key);
          if (s) Object.assign(s, res.item);
        }
        render();
        toast('Slide salvo. Ele já aparece no site.');
      } else if (b.dataset.slDel) {
        if (!confirm('Apagar este slide do carrossel?')) return;
        await call('slide_delete', { id: key });
        st.slides = st.slides.filter((x) => x.id !== key);
        render();
      } else if (b.dataset.slMove) {
        await call('slide_move', { id: key, direction: b.dataset.slMove });
        await load();
      }
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED') toast(err.message, 'error');
    } finally {
      b.disabled = false;
    }
  });
})();
