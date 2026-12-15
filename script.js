/* ==========================================================================
   ANTERO CONSULTORIA — SITE PÚBLICO
   Agendamento (enviado ao Google Planilhas), depoimentos em carrossel,
   faixa de logomarcas, menu, FAQ e animações.
   Os direitos são da Antero Consultoria e Registro de Marcas.
   ========================================================================== */

const CONFIG = Object.assign(
  {
    companyName: 'Antero Consultoria',
    whatsapp: '558592550496',
    cnpj: '',
  },
  window.ANTERO_CONFIG || {}
);

// ---------------------------------------------------------------- UTILITÁRIOS

function handleLogoError(imgEl, fallbackId) {
  imgEl.classList.add('hidden');
  const fallback = document.getElementById(fallbackId);
  if (fallback) fallback.classList.remove('hidden');
}

function todayISO() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().split('T')[0];
}

function formatDateBR(isoDate) {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function maskWhatsApp(value) {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function safeImageUrl(url) {
  return /^https:\/\/[^\s"'<>]+$/.test(String(url || '')) ? url : '';
}

function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  const colorClass =
    type === 'success'
      ? 'bg-antero-dark text-white border-antero-teal'
      : 'bg-red-600 text-white border-red-400';
  toast.className = `toast-enter flex items-center gap-2.5 px-4 py-3 rounded-xl border-l-4 shadow-xl text-sm font-medium ${colorClass}`;
  toast.innerHTML = `<i data-lucide="${type === 'success' ? 'check-circle' : 'alert-circle'}" class="w-4 h-4 shrink-0"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  refreshIcons();
  setTimeout(() => toast.remove(), 4200);
}

// ---------------------------------------------------------------- AGENDAMENTO

function whatsappLinkFor(booking) {
  const text =
    `Olá, ${CONFIG.companyName}! Quero agendar minha 1ª consultoria pelo site.\n\n` +
    `*Nome:* ${booking.nome}\n` +
    `*Empresa/Marca:* ${booking.empresa}\n` +
    `*Assunto:* ${booking.servico}\n` +
    `*Data/Hora desejada:* ${formatDateBR(booking.data)} às ${booking.horario}` +
    (booking.observacoes ? `\n*Observações:* ${booking.observacoes}` : '');
  return `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
}

function setBookingError(message) {
  const el = document.getElementById('booking-error');
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('hidden', !message);
}

function validateBooking(b) {
  if (!b.nome || !b.empresa || !b.whatsapp || !b.email) return 'Preencha nome, empresa, WhatsApp e e-mail.';
  if (b.whatsapp.replace(/\D/g, '').length < 10) return 'Informe o WhatsApp com DDD.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) return 'Confira o e-mail informado.';
  if (!b.data) return 'Escolha a data desejada.';
  if (b.data < todayISO()) return 'Escolha uma data a partir de hoje.';
  if (!b.consentimento) return 'Para agendar, marque que concorda com a Política de Privacidade.';
  return '';
}

function initBookingForm() {
  const form = document.getElementById('booking-form');
  const phoneInput = document.getElementById('client-whatsapp');
  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => {
      e.target.value = maskWhatsApp(e.target.value);
    });
  }
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setBookingError('');

    const booking = {
      nome: document.getElementById('client-name').value.trim(),
      empresa: document.getElementById('client-company').value.trim(),
      whatsapp: document.getElementById('client-whatsapp').value.trim(),
      email: document.getElementById('client-email').value.trim(),
      servico: document.getElementById('client-service').value,
      data: document.getElementById('client-date').value,
      horario: document.getElementById('client-time').value,
      observacoes: document.getElementById('client-notes').value.trim(),
      lembreteWhatsapp: document.getElementById('notify-whatsapp').checked,
      lembreteEmail: document.getElementById('notify-email').checked,
      consentimento: document.getElementById('consent-lgpd').checked,
      website: document.getElementById('client-website').value,
    };

    const problem = validateBooking(booking);
    if (problem) {
      setBookingError(problem);
      return;
    }

    const submitBtn = document.getElementById('submit-btn');
    const submitLabel = document.getElementById('submit-label');
    const originalLabel = submitLabel ? submitLabel.textContent : '';
    const restoreButton = () => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-70', 'cursor-wait');
      }
      if (submitLabel) submitLabel.textContent = originalLabel;
    };
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.classList.add('opacity-70', 'cursor-wait');
    }
    if (submitLabel) submitLabel.textContent = 'Enviando...';

    let sentToServer = false;
    try {
      if (anteroApi.isConfigured()) {
        await anteroApi.post('booking', { data: booking });
        sentToServer = true;
      }
    } catch (err) {
      if (err.code === 'VALIDATION' || err.code === 'RATE_LIMIT') {
        setBookingError(err.message);
        restoreButton();
        return;
      }
      console.warn('Falha ao enviar agendamento:', err);
    }
    restoreButton();

    form.classList.add('hidden');
    document.getElementById('booking-success').classList.remove('hidden');
    document.getElementById('success-wa-link').href = whatsappLinkFor(booking);

    if (sentToServer) {
      document.getElementById('success-title').textContent = 'Pedido recebido!';
      document.getElementById('success-summary').textContent =
        `Obrigado, ${booking.nome}! Recebemos seu pedido de 1ª consultoria (${booking.servico}) para ${formatDateBR(booking.data)} às ${booking.horario}. Nossa equipe vai confirmar o horário com você.`;
      document.getElementById('success-wa-label').textContent = 'Falar com a equipe no WhatsApp';
    } else {
      // Sem servidor (ou fora do ar): o pedido segue pelo WhatsApp para não se perder.
      document.getElementById('success-title').textContent = 'Falta só um passo';
      document.getElementById('success-summary').textContent =
        'Toque no botão abaixo para enviar seu pedido pelo WhatsApp. A mensagem já vai preenchida com seus dados.';
      document.getElementById('success-wa-label').textContent = 'Enviar pedido pelo WhatsApp';
    }
    refreshIcons();
    document.getElementById('agendar').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function resetBookingForm() {
  document.getElementById('booking-form').reset();
  document.getElementById('client-date').min = todayISO();
  document.getElementById('booking-success').classList.add('hidden');
  document.getElementById('booking-form').classList.remove('hidden');
  setBookingError('');
}

// ---------------------------------------------------------------- DEPOIMENTOS E LOGOS

function starsHtml(n) {
  const count = Math.max(0, Math.min(5, Number(n) || 0));
  if (!count) return '';
  let html = `<div class="flex gap-1 text-antero-teal mb-4" aria-label="${count} de 5 estrelas">`;
  for (let i = 0; i < count; i++) html += '<i data-lucide="star" class="w-4 h-4 fill-current"></i>';
  return html + '</div>';
}

// Tira aspas que o próprio texto já traga, para não aparecer ""duplicado"".
function cleanQuote(text) {
  return String(text || '').trim().replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
}

// Depoimentos: cada fala mostra o que o cliente disse em destaque, com a logo pequena da marca.
// Entram os depoimentos de texto (aba Depoimentos do painel) e os prints (aba Prints).
// O print fica em segundo plano, numa miniatura que abre a imagem.
function normName(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Acha a logo da marca: pelo nome da empresa escrito no depoimento ou no campo "Cliente" do print.
function findBrandLogo(list, text) {
  const n = normName(text);
  if (!n) return null;
  let best = null;
  list.forEach((t) => {
    const logo = safeImageUrl(t.logo);
    const emp = normName(t.empresa);
    if (!logo || !emp || emp.length < 3) return;
    if (n.includes(emp) && (!best || emp.length > best.len)) best = { logo, empresa: t.empresa, len: emp.length };
  });
  return best;
}

function initials(text) {
  return String(text || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
}

function falaCard(f) {
  const logo = f.logo
    ? `<img src="${escapeHtml(f.logo)}" alt="Logo ${escapeHtml(f.empresa || f.nome || 'cliente')}" loading="lazy" referrerpolicy="no-referrer" draggable="false" />`
    : `<span>${escapeHtml(initials(f.empresa || f.nome))}</span>`;
  const quote = f.texto
    ? `<blockquote class="fala-texto">“${escapeHtml(f.texto)}”</blockquote>`
    : '<p class="fala-texto fala-texto-vazio">Mensagem enviada pelo cliente</p>';
  return `<figure class="fala-card">
      ${starsHtml(f.estrelas)}
      ${quote}
      <figcaption class="fala-autor">
        <span class="fala-logo">${logo}</span>
        <span class="min-w-0 flex-1">
          ${f.nome ? `<strong class="block text-sm text-antero-dark truncate">${escapeHtml(f.nome)}</strong>` : ''}
          ${f.empresa ? `<span class="block text-xs text-antero-muted truncate">${escapeHtml(f.empresa)}</span>` : ''}
        </span>
        ${f.print != null ? `<button type="button" class="fala-print" data-print="${f.print}" aria-label="Ver a mensagem${f.empresa ? ` de ${escapeHtml(f.empresa)}` : ''}"><img src="${escapeHtml(f.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false" /></button>` : ''}
      </figcaption>
    </figure>`;
}

function renderFalas(list, prints) {
  const block = document.getElementById('falas-block');
  const grid = document.getElementById('falas-grid');
  if (!block || !grid) return false;
  const falas = [];
  list
    .filter((t) => !t.registroConcedido && cleanQuote(t.texto))
    .forEach((t) => {
      const own = safeImageUrl(t.logo);
      const found = own ? null : findBrandLogo(list, t.empresa);
      falas.push({ texto: cleanQuote(t.texto), nome: t.nome, empresa: [t.cargo, t.empresa].filter(Boolean).join(' • '), logo: own || (found && found.logo), estrelas: t.estrelas });
    });
  const printList = (prints || []).filter((p) => safeImageUrl(p.imagem));
  printList.forEach((p, i) => {
    // "Bárbara Albuquerque - Um Celular e Um Sonho": antes do traço é a pessoa, depois a empresa.
    const parts = String(p.cliente || '').split(/\s+[-–—]\s+/);
    const found = findBrandLogo(list, p.cliente);
    const nome = parts.length > 1 ? parts[0] : found ? '' : p.cliente;
    const empresa = parts.length > 1 ? parts.slice(1).join(' - ') : found ? p.cliente : '';
    falas.push({ texto: cleanQuote(p.legenda), nome, empresa, logo: found && found.logo, print: i, imagem: safeImageUrl(p.imagem) });
  });
  if (!falas.length) {
    block.classList.add('hidden');
    return false;
  }
  grid.innerHTML = falas.map(falaCard).join('');
  grid.onclick = (e) => {
    const b = e.target.closest('[data-print]');
    if (!b) return;
    const items = printList.map((p) => ({
      src: safeImageUrl(p.imagem),
      alt: 'Print de mensagem enviada por cliente',
      caption: [p.cliente, p.legenda].filter(Boolean).join(' · '),
    }));
    openGallery(items, Number(b.dataset.print), 'Mensagens de clientes');
  };
  block.classList.remove('hidden');
  return true;
}

const TOP_LOGOS_MIN = 3;

function fillLogoTrack(track, logos, minItems, minLoop) {
  const html = logos
    .map((t) => `<img src="${escapeHtml(t.logo)}" alt="${escapeHtml(t.empresa || t.nome || 'Cliente')}"${t.registroConcedido ? ' class="logo-registrada" title="Registro concedido"' : ''} loading="lazy" referrerpolicy="no-referrer" draggable="false" />`)
    .join('');
  if (logos.length < minLoop) {
    // Poucas logos: cada uma aparece uma vez só, paradas e centralizadas.
    track.innerHTML = html;
    track.classList.add('is-static');
    track.style.removeProperty('--logos-duration');
    return;
  }
  track.classList.remove('is-static');
  // A lista é repetida até encher a faixa e depois duplicada para girar sem emenda.
  const reps = Math.max(1, Math.ceil(minItems / logos.length));
  const half = Array.from({ length: reps }, (_, i) => (i ? html.replace(/<img /g, '<img aria-hidden="true" ') : html)).join('');
  track.innerHTML = half + half.replace(/<img (?!aria-hidden)/g, '<img aria-hidden="true" ');
  track.style.setProperty('--logos-duration', `${Math.max(24, logos.length * reps * 4)}s`);
}

// Faixa do topo: as logos andam em fila, uma posição a cada 2 segundos, sem parar.
// O movimento é feito em JavaScript para funcionar também quando o Windows ou o
// celular estão com as animações desligadas. Pausa com o mouse em cima e quando a aba está escondida.
const TOP_LOGOS_STEP_MS = 2000;
const TOP_LOGOS_MOVE_MS = 700;
let topLogosTimer = null;

function startTopLogos(track, logos) {
  const one = logos
    .map((t) => `<img src="${escapeHtml(t.logo)}" alt="${escapeHtml(t.empresa || t.nome || 'Cliente')}" referrerpolicy="no-referrer" draggable="false" />`)
    .join('');
  // Repete a lista até a fila passar da largura da tela, para nunca abrir buraco.
  const reps = Math.max(2, Math.ceil(16 / logos.length));
  track.innerHTML = Array.from({ length: reps }, (_, i) => (i ? one.replace(/<img /g, '<img aria-hidden="true" ') : one)).join('');

  let paused = false;
  let moving = false;
  const marquee = track.parentElement;
  marquee.addEventListener('mouseenter', () => { paused = true; });
  marquee.addEventListener('mouseleave', () => { paused = false; });

  function step() {
    if (paused || moving || document.hidden || track.children.length < 2) return;
    const first = track.children[0];
    const dist = track.children[1].offsetLeft - first.offsetLeft;
    if (!dist) return;
    moving = true;
    track.style.transition = `transform ${TOP_LOGOS_MOVE_MS}ms ease-in-out`;
    track.style.transform = `translateX(-${dist}px)`;
    setTimeout(() => {
      track.style.transition = 'none';
      track.appendChild(first);
      track.style.transform = 'translateX(0)';
      moving = false;
    }, TOP_LOGOS_MOVE_MS + 30);
  }

  clearInterval(topLogosTimer);
  topLogosTimer = setInterval(step, TOP_LOGOS_STEP_MS);
}

function renderLogos(list) {
  const seen = new Set();
  const logos = list.filter((t) => {
    const url = safeImageUrl(t.logo);
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
  if (!logos.length) return false;
  if (logos.length >= TOP_LOGOS_MIN) {
    startTopLogos(document.getElementById('top-logos-track'), logos);
    document.getElementById('top-logos').classList.remove('hidden');
    return false;
  }
  fillLogoTrack(document.getElementById('logos-track'), logos, 8, Infinity);
  document.getElementById('logos-block').classList.remove('hidden');
  return true;
}

function formatDateBR(iso) {
  const p = String(iso || '').split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : '';
}

function clientLinks(t) {
  const links = [];
  const site = safeImageUrl(t.site);
  if (site) links.push(`<a href="${escapeHtml(site)}" target="_blank" rel="noopener noreferrer nofollow" class="cliente-link"><i data-lucide="globe" class="w-4 h-4"></i>Site</a>`);
  if (/^[A-Za-z0-9._]{1,30}$/.test(String(t.instagram || ''))) {
    links.push(`<a href="https://www.instagram.com/${escapeHtml(t.instagram)}/" target="_blank" rel="noopener noreferrer nofollow" class="cliente-link"><i data-lucide="instagram" class="w-4 h-4"></i>Instagram</a>`);
  }
  if (/^\d{12,13}$/.test(String(t.whatsappCliente || ''))) {
    links.push(`<a href="https://wa.me/${t.whatsappCliente}" target="_blank" rel="noopener noreferrer nofollow" class="cliente-link is-whatsapp"><svg class="w-4 h-4 wa-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>WhatsApp</a>`);
  }
  return links.join('');
}

function imagesBlock(t, index) {
  const imgs = (t.imagens || []).filter((im) => safeImageUrl(im.url));
  if (!imgs.length) return '';
  const name = escapeHtml(t.empresa || t.nome || 'cliente');
  return `<button type="button" class="cliente-images" data-gallery="${index}" aria-label="Ver as imagens de ${name}">
      <span class="cliente-images-thumb"><img src="${escapeHtml(safeImageUrl(imgs[0].url))}" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false" /></span>
      <span class="flex items-center gap-2 font-semibold text-sm text-antero-dark"><i data-lucide="images" class="w-4 h-4 text-antero-teal"></i>Imagens${imgs.length > 1 ? ` (${imgs.length})` : ''}</span>
    </button>`;
}

// Casos de sucesso: cartões compactos (logo e nome). Ao clicar, abre uma janela só da empresa,
// com a experiência, o processo, as imagens e os links.
function casoDetail(t, index) {
  const logo = safeImageUrl(t.logo);
  const name = escapeHtml(t.empresa || t.nome);
  const meta = [
    t.numeroProcesso ? `Processo INPI nº ${escapeHtml(t.numeroProcesso)}` : '',
    t.dataConcessao ? `Concedido em ${formatDateBR(t.dataConcessao)}` : '',
  ].filter(Boolean).join(' · ');
  const links = clientLinks(t);
  return `
    <div class="flex flex-col sm:flex-row gap-5 sm:items-center">
      <div class="caso-detail-logo">${logo ? `<img src="${escapeHtml(logo)}" alt="Marca ${name}" referrerpolicy="no-referrer" draggable="false" />` : `<span class="font-display font-extrabold text-xl text-antero-dark text-center">${name}</span>`}</div>
      <div class="min-w-0">
        <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1">
          <i data-lucide="badge-check" class="w-3.5 h-3.5"></i>Registro concedido pelo INPI
        </span>
        <h3 id="caso-modal-title" class="font-display font-bold text-2xl text-antero-dark mt-3">${name}</h3>
        ${t.nome && t.empresa ? `<p class="text-sm text-antero-muted">${escapeHtml(t.nome)}${t.cargo ? `, ${escapeHtml(t.cargo)}` : ''}</p>` : ''}
        ${meta ? `<p class="text-xs text-antero-muted mt-1">${meta}</p>` : ''}
      </div>
    </div>
    ${t.texto ? `<blockquote class="caso-detail-texto">“${escapeHtml(cleanQuote(t.texto))}”</blockquote>` : ''}
    <div class="mt-6 flex flex-col gap-3">
      ${imagesBlock(t, index)}
      ${links ? `<div class="flex flex-wrap gap-2">${links}</div>` : ''}
    </div>`;
}

let casosList = [];

function openCaso(index) {
  const t = casosList[index];
  if (!t) return;
  const modal = document.getElementById('caso-modal');
  document.getElementById('caso-modal-body').innerHTML = casoDetail(t, index);
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  refreshIcons();
  const closeBtn = modal.querySelector('[data-close-caso].carousel-btn');
  if (closeBtn) closeBtn.focus();
}

function closeCaso() {
  document.getElementById('caso-modal').classList.add('hidden');
  document.body.style.overflow = '';
}

function openCasoImages(index) {
  const t = casosList[index];
  if (!t) return;
  const name = t.empresa || t.nome || 'cliente';
  const items = (t.imagens || []).filter((im) => safeImageUrl(im.url)).map((im) => ({
    src: safeImageUrl(im.url),
    caption: im.legenda || '',
    alt: im.legenda ? `${im.legenda}, ${name}` : `Imagem de ${name}`,
  }));
  openGallery(items, 0, `Imagens de ${name}`);
}

function setupCasoModal() {
  const modal = document.getElementById('caso-modal');
  if (!modal || modal.dataset.ready) return;
  modal.dataset.ready = '1';
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-caso]')) return closeCaso();
    const g = e.target.closest('[data-gallery]');
    if (g) openCasoImages(Number(g.dataset.gallery));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || modal.classList.contains('hidden')) return;
    // Com a galeria aberta por cima, o Esc fecha só a galeria.
    if (!document.getElementById('cert-modal').classList.contains('hidden')) return;
    closeCaso();
  });
}

function renderRegisteredClients(list) {
  const clients = list.filter((t) => t.registroConcedido);
  if (!clients.length) return false;
  casosList = clients;
  const grid = document.getElementById('clientes-grid');
  grid.innerHTML = clients
    .map((t, index) => {
      const logo = safeImageUrl(t.logo);
      const name = escapeHtml(t.empresa || t.nome);
      return `
      <button type="button" class="caso-card" data-caso="${index}" aria-label="Ver o caso de ${name}">
        <span class="caso-card-logo">${logo ? `<img src="${escapeHtml(logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false" />` : `<span class="font-display font-extrabold text-lg text-antero-dark text-center">${name}</span>`}</span>
        <span class="p-4 flex flex-col gap-1 text-left">
          <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700"><i data-lucide="badge-check" class="w-3.5 h-3.5"></i>Registro concedido</span>
          <span class="font-display font-bold text-base text-antero-dark leading-tight">${name}</span>
          <span class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-antero-teal">Ver o caso<i data-lucide="arrow-right" class="w-3.5 h-3.5"></i></span>
        </span>
      </button>`;
    })
    .join('');
  document.getElementById('clientes').classList.remove('hidden');
  document.querySelectorAll('[data-clientes-link]').forEach((a) => a.classList.remove('hidden'));
  setupCasoModal();
  grid.onclick = (e) => {
    const btn = e.target.closest('[data-caso]');
    if (btn) openCaso(Number(btn.dataset.caso));
  };
  return true;
}

// Visualização de imagens (vitrine e prints). Sem botão de baixar e sem menu do botão direito.
// Isso não impede um print de tela: por isso o site só recebe cópias reduzidas com marca d'água,
// e os originais ficam na Área do Cliente.
const gallery = { items: [], index: 0, ready: false };

function setupImageModal() {
  if (gallery.ready) return;
  gallery.ready = true;
  const modal = document.getElementById('cert-modal');
  const img = document.getElementById('cert-modal-img');
  const close = () => {
    modal.classList.add('hidden');
    img.removeAttribute('src');
    const caso = document.getElementById('caso-modal');
    document.body.style.overflow = caso && !caso.classList.contains('hidden') ? 'hidden' : '';
  };
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-cert]')) return close();
    if (e.target.closest('[data-gallery-prev]')) return showGalleryItem(gallery.index - 1);
    if (e.target.closest('[data-gallery-next]')) return showGalleryItem(gallery.index + 1);
  });
  modal.addEventListener('contextmenu', (e) => e.preventDefault());
  modal.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('keydown', (e) => {
    if (modal.classList.contains('hidden')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') showGalleryItem(gallery.index - 1);
    if (e.key === 'ArrowRight') showGalleryItem(gallery.index + 1);
  });
}

function showGalleryItem(i) {
  const n = gallery.items.length;
  if (!n) return;
  gallery.index = (i + n) % n;
  const it = gallery.items[gallery.index];
  const img = document.getElementById('cert-modal-img');
  img.src = it.src;
  img.alt = it.alt;
  document.getElementById('cert-modal-caption').textContent = it.caption || '';
  document.getElementById('cert-modal-count').textContent = n > 1 ? `${gallery.index + 1} de ${n}` : '';
  document.querySelectorAll('[data-gallery-prev],[data-gallery-next]').forEach((b) => b.classList.toggle('hidden', n < 2));
}

function openGallery(items, start, title) {
  setupImageModal();
  gallery.items = items;
  document.getElementById('cert-modal-title').textContent = title;
  showGalleryItem(start || 0);
  document.getElementById('cert-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function openImageModal(src, title, alt) {
  openGallery([{ src, alt, caption: '' }], 0, title);
}

// ---------------------------------------------------------------- CARROSSEL DO TOPO (SERVIÇOS)
// Os slides vêm do painel (aba "Carrossel do topo"). Enquanto não houver slides lá, o site usa estes.

const HERO_STEP_MS = 5000;
const HERO_ICONS = ['globe-2', 'shield-check', 'plane-takeoff', 'fingerprint', 'trending-up', 'badge-check',
  'file-check', 'sparkles', 'scale', 'handshake', 'rocket', 'search-check'];
const DEFAULT_HERO_SLIDES = [
  { imagem: 'https://images.unsplash.com/photo-1600880292203-757bb62b4baf?auto=format&fit=crop&w=900&q=80',
    selo: 'Diagnóstico Exclusivo', titulo: 'Viabilidade INPI + Plano de Expansão', texto: '',
    destaque: 'Grátis', link: '#agendar', icone: 'globe-2', alt: 'Reunião estratégica de aceleração e internacionalização de marcas' },
  { imagem: 'assets/img/servicos/registro.svg', selo: 'Registro de marca no INPI',
    titulo: 'Sua marca é só sua. Registre antes que outro registre.',
    texto: 'Busca de anterioridade, protocolo por classe e acompanhamento até o certificado.',
    destaque: 'Proteger', link: '#agendar', icone: 'shield-check' },
  { imagem: 'assets/img/servicos/internacional.svg', selo: 'Internacionalização Brasil–Mercosul',
    titulo: 'Leve sua marca para além das fronteiras.',
    texto: 'Registro internacional, regime de Maquila no Paraguai e conexões comerciais B2B.',
    destaque: 'Expandir', link: '#agendar', icone: 'plane-takeoff' },
  { imagem: 'assets/img/servicos/provas.svg', selo: 'Preservação de provas digitais',
    titulo: 'Copiaram sua marca? Guarde a prova do jeito certo.',
    texto: 'Coleta de WhatsApp, redes sociais e sites com integridade e cadeia de custódia.',
    destaque: 'Agir agora', link: '#agendar', icone: 'fingerprint' },
  { imagem: 'assets/img/servicos/aceleracao.svg', selo: 'Aceleração & Mediação Empresarial',
    titulo: 'Menos conflito, mais negócio fechado.',
    texto: 'Estruturação comercial B2B e mediação extrajudicial para resolver conflitos com agilidade.',
    destaque: 'Acelerar', link: '#agendar', icone: 'trending-up' },
];

// Aceita as imagens do Drive (https) e as imagens prontas que vêm com o site (assets/img/...).
function heroImageUrl(url) {
  const v = String(url || '');
  if (/^assets\/img\/[a-z0-9_\/-]+\.(svg|png|jpe?g|webp)$/i.test(v) && !v.includes('..')) return v;
  return safeImageUrl(v);
}

function heroLink(link) {
  const v = String(link || '');
  return /^#[\w-]+$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v) ? v : '';
}

const heroState = { timer: null, index: 0, count: 0, paused: false };

function heroSlideHtml(s, i) {
  const icon = HERO_ICONS.includes(s.icone) ? s.icone : 'sparkles';
  const link = heroLink(s.link);
  const external = link.startsWith('https://');
  const badge = s.destaque
    ? link
      ? `<a href="${escapeHtml(link)}" class="hero-slide-badge hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-antero-teal/25 text-cyan-300 text-xs font-bold shrink-0 transition-colors"${external ? ' target="_blank" rel="noopener noreferrer"' : ''} tabindex="${i === 0 ? '0' : '-1'}">${escapeHtml(s.destaque)}<i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i></a>`
      : `<span class="hidden sm:inline-flex px-2.5 py-1 rounded-md bg-antero-teal/25 text-cyan-300 text-xs font-bold shrink-0">${escapeHtml(s.destaque)}</span>`
    : '';
  return `<div class="hero-slide${i === 0 ? ' is-active' : ''}" role="group" aria-roledescription="slide" aria-label="${i + 1} de ${heroState.count}"${i === 0 ? '' : ' aria-hidden="true"'}>
    <img src="${escapeHtml(heroImageUrl(s.imagem))}" alt="${escapeHtml(s.alt || s.titulo || '')}" class="hero-slide-img" ${i === 0 ? '' : 'loading="lazy"'} referrerpolicy="no-referrer" draggable="false" />
    <div class="glass-card hero-slide-card">
      <div class="flex items-center gap-3.5 min-w-0">
        <div class="w-11 h-11 rounded-lg bg-antero-teal/20 border border-antero-teal/40 flex items-center justify-center shrink-0"><i data-lucide="${icon}" class="w-6 h-6 text-cyan-300"></i></div>
        <div class="min-w-0">
          ${s.selo ? `<p class="text-xs font-medium text-slate-400 uppercase tracking-wider">${escapeHtml(s.selo)}</p>` : ''}
          <p class="text-sm sm:text-base font-bold text-white leading-snug">${escapeHtml(s.titulo)}</p>
          ${s.texto ? `<p class="hidden sm:block text-xs text-slate-300 mt-1 leading-relaxed">${escapeHtml(s.texto)}</p>` : ''}
        </div>
      </div>
      ${badge}
    </div>
  </div>`;
}

function showHeroSlide(n) {
  const slides = document.querySelectorAll('#hero-slides .hero-slide');
  if (!slides.length) return;
  heroState.index = (n + slides.length) % slides.length;
  slides.forEach((el, i) => {
    const on = i === heroState.index;
    el.classList.toggle('is-active', on);
    if (on) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', 'true');
    el.querySelectorAll('a').forEach((a) => a.setAttribute('tabindex', on ? '0' : '-1'));
  });
  document.querySelectorAll('#hero-dots button').forEach((b, i) => b.setAttribute('aria-current', i === heroState.index ? 'true' : 'false'));
}

function restartHeroTimer() {
  clearInterval(heroState.timer);
  heroState.timer = null;
  if (heroState.count < 2) return;
  heroState.timer = setInterval(() => {
    if (heroState.paused || document.hidden) return;
    showHeroSlide(heroState.index + 1);
  }, HERO_STEP_MS);
}

function renderHeroSlides(list) {
  const box = document.getElementById('hero-slides');
  const dots = document.getElementById('hero-dots');
  if (!box || !dots) return;
  const slides = (Array.isArray(list) ? list : DEFAULT_HERO_SLIDES).filter((s) => s && s.titulo && heroImageUrl(s.imagem));
  if (!slides.length) return; // sem slides válidos: fica a foto que já está na página
  heroState.count = slides.length;
  heroState.index = 0;
  box.innerHTML = slides.map(heroSlideHtml).join('');
  dots.innerHTML = slides.length > 1
    ? slides.map((s, i) => `<button type="button" data-hero-dot="${i}" aria-label="Ver ${escapeHtml(s.selo || s.titulo)}" aria-current="${i === 0 ? 'true' : 'false'}"></button>`).join('')
    : '';
  refreshIcons();
  restartHeroTimer();
}

function setupHeroCarousel() {
  const root = document.getElementById('hero-carousel');
  if (!root) return;
  root.addEventListener('mouseenter', () => { heroState.paused = true; });
  root.addEventListener('mouseleave', () => { heroState.paused = false; });
  root.addEventListener('focusin', () => { heroState.paused = true; });
  root.addEventListener('focusout', () => { heroState.paused = false; });
  document.getElementById('hero-dots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hero-dot]');
    if (!b) return;
    showHeroSlide(Number(b.dataset.heroDot));
    restartHeroTimer();
  });
  renderHeroSlides(null);
}

async function loadClientsSection() {
  if (!anteroApi.isConfigured()) return;
  try {
    const data = await anteroApi.get('public');
    if (Array.isArray(data.slides)) renderHeroSlides(data.slides);
    const list = Array.isArray(data.testimonials) ? data.testimonials : [];
    document.getElementById('resultados').classList.remove('hidden');
    const hasClients = renderRegisteredClients(list);
    const hasFalas = renderFalas(list, data.prints);
    const hasLogos = renderLogos(list);
    if (hasClients) refreshIcons();
    if (hasFalas || hasLogos) {
      document.querySelectorAll('[data-resultados-link]').forEach((a) => a.classList.remove('hidden'));
      refreshIcons();
    } else {
      document.getElementById('resultados').classList.add('hidden');
    }
  } catch (err) {
    console.warn('Depoimentos indisponíveis:', err);
  }
}

// ---------------------------------------------------------------- MENU, FAQ E ANIMAÇÕES

function closeMobileMenu() {
  document.getElementById('mobile-menu-btn').setAttribute('aria-expanded', 'false');
  document.getElementById('mobile-menu').classList.add('hidden');
  document.getElementById('menu-icon-open').classList.remove('hidden');
  document.getElementById('menu-icon-close').classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
  refreshIcons();
  setupHeroCarousel();
  initBookingForm();

  document.getElementById('current-year').textContent = new Date().getFullYear();
  document.getElementById('client-date').min = todayISO();
  if (CONFIG.cnpj) document.getElementById('footer-cnpj').textContent = ` CNPJ ${CONFIG.cnpj}.`;

  const menuBtn = document.getElementById('mobile-menu-btn');
  menuBtn.addEventListener('click', () => {
    if (menuBtn.getAttribute('aria-expanded') === 'true') {
      closeMobileMenu();
    } else {
      menuBtn.setAttribute('aria-expanded', 'true');
      document.getElementById('mobile-menu').classList.remove('hidden');
      document.getElementById('menu-icon-open').classList.add('hidden');
      document.getElementById('menu-icon-close').classList.remove('hidden');
    }
  });
  document.querySelectorAll('.mobile-link').forEach((link) => link.addEventListener('click', closeMobileMenu));

  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach((item) => {
    const trigger = item.querySelector('.faq-trigger');
    trigger.addEventListener('click', () => {
      const isOpen = item.getAttribute('data-open') === 'true';
      faqItems.forEach((other) => {
        other.setAttribute('data-open', 'false');
        other.querySelector('.faq-trigger').setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.setAttribute('data-open', 'true');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  });

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

  loadClientsSection();
});
