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

function renderTestimonials(list) {
  // Depoimentos: só os que não são casos de sucesso (esses ficam na seção própria).
  const withText = list.filter((t) => !t.registroConcedido && cleanQuote(t.texto));
  if (!withText.length) return false;
  const track = document.getElementById('testimonials-track');

  track.innerHTML = withText
    .map((t) => {
      const logo = safeImageUrl(t.logo);
      const marca = escapeHtml(t.empresa || t.nome || 'Cliente');
      const who = [t.cargo, t.empresa].filter(Boolean).map(escapeHtml).join(' • ');
      return `
      <article class="testimonial-card">
        <div class="case-logo">
          ${logo
            ? `<img src="${escapeHtml(logo)}" alt="Logomarca ${marca}" referrerpolicy="no-referrer" />`
            : `<span class="font-display font-extrabold text-2xl text-antero-dark text-center px-4">${marca}</span>`}
        </div>
        <div class="flex flex-col justify-between min-w-0">
          <div>
            ${starsHtml(t.estrelas)}
            <i data-lucide="quote" class="w-8 h-8 text-antero-teal/30 mb-2"></i>
            <p class="text-slate-700 text-base sm:text-lg leading-relaxed italic">${escapeHtml(cleanQuote(t.texto))}</p>
          </div>
          <div class="mt-6 pt-5 border-t border-slate-100">
            ${t.nome ? `<p class="font-display font-bold text-antero-dark">${escapeHtml(t.nome)}</p>` : ''}
            ${who ? `<p class="text-sm text-antero-muted">${who}</p>` : ''}
          </div>
        </div>
      </article>`;
    })
    .join('');

  document.getElementById('testimonials-block').classList.remove('hidden');
  setupCarousel(track, document.getElementById('testimonials-dots'));
  return true;
}

function setupCarousel(track, dotsEl) {
  const prev = document.getElementById('testimonials-prev');
  const next = document.getElementById('testimonials-next');
  const cards = Array.from(track.children);

  const perView = () => {
    const first = cards[0];
    const w = first ? first.getBoundingClientRect().width : 0;
    return w ? Math.max(1, Math.round(track.clientWidth / w)) : 1;
  };
  const pages = () => Math.max(1, Math.ceil(cards.length / perView()));
  const currentPage = () => Math.min(pages() - 1, Math.round(track.scrollLeft / (track.clientWidth || 1)));
  const goTo = (page) => {
    const total = pages();
    const target = ((page % total) + total) % total;
    track.scrollTo({ left: target * track.clientWidth, behavior: 'smooth' });
  };
  const updateDots = () => {
    const page = currentPage();
    dotsEl.querySelectorAll('.carousel-dot').forEach((d, i) => d.setAttribute('aria-current', i === page ? 'true' : 'false'));
  };
  const renderDots = () => {
    const total = pages();
    const showNav = total > 1;
    prev.classList.toggle('hidden', !showNav);
    next.classList.toggle('hidden', !showNav);
    dotsEl.innerHTML = showNav
      ? Array.from({ length: total }, (_, i) => `<button type="button" class="carousel-dot" aria-label="Ir para o grupo ${i + 1}" data-page="${i}"></button>`).join('')
      : '';
    updateDots();
  };

  // Avança sozinho a cada 7 segundos e pausa quando a pessoa interage.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer = null;
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const start = () => {
    stop();
    if (reduceMotion || pages() < 2) return;
    timer = setInterval(() => goTo(currentPage() + 1), 6000);
  };

  prev.onclick = () => { goTo(currentPage() - 1); start(); };
  next.onclick = () => { goTo(currentPage() + 1); start(); };
  dotsEl.onclick = (e) => {
    const btn = e.target.closest('[data-page]');
    if (btn) { goTo(Number(btn.dataset.page)); start(); }
  };
  track.addEventListener('scroll', () => window.requestAnimationFrame(updateDots), { passive: true });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { goTo(currentPage() + 1); start(); }
    if (e.key === 'ArrowLeft') { goTo(currentPage() - 1); start(); }
  });
  track.addEventListener('mouseenter', stop);
  track.addEventListener('mouseleave', start);
  track.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('resize', () => { renderDots(); start(); });

  renderDots();
  start();
}

// Com 3 logos ou mais, a faixa vai para o topo da página, pequena e discreta.
// Com menos, ficam só as logos paradas perto dos depoimentos, uma vez cada (no topo ficaria vazia).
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

function renderRegisteredClients(list) {
  const clients = list.filter((t) => t.registroConcedido);
  if (!clients.length) return false;
  const grid = document.getElementById('clientes-grid');
  grid.innerHTML = clients
    .map((t, index) => {
      const logo = safeImageUrl(t.logo);
      const name = escapeHtml(t.empresa || t.nome);
      const meta = [
        t.numeroProcesso ? `Processo INPI nº ${escapeHtml(t.numeroProcesso)}` : '',
        t.dataConcessao ? `Concedido em ${formatDateBR(t.dataConcessao)}` : '',
      ].filter(Boolean).join(' · ');
      const links = clientLinks(t);
      return `
      <article class="cliente-card">
        <div class="cliente-logo">
          ${logo ? `<img src="${escapeHtml(logo)}" alt="Marca ${name}" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="font-display font-extrabold text-2xl text-antero-dark text-center">${name}</span>`}
        </div>
        <div class="p-6 flex flex-col flex-1 gap-4">
          <div>
            <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1">
              <i data-lucide="badge-check" class="w-3.5 h-3.5"></i>Registro concedido pelo INPI
            </span>
            <h3 class="font-display font-bold text-xl text-antero-dark mt-3">${name}</h3>
            ${t.nome && t.empresa ? `<p class="text-sm text-antero-muted">${escapeHtml(t.nome)}${t.cargo ? `, ${escapeHtml(t.cargo)}` : ''}</p>` : ''}
            ${meta ? `<p class="text-xs text-antero-muted mt-1">${meta}</p>` : ''}
          </div>
          ${t.texto ? `<p class="text-sm text-slate-700 leading-relaxed">"${escapeHtml(t.texto)}"</p>` : ''}
          <div class="mt-auto flex flex-col gap-3">
            ${imagesBlock(t, index)}
            ${links ? `<div class="flex flex-wrap gap-2">${links}</div>` : ''}
          </div>
        </div>
      </article>`;
    })
    .join('');
  document.getElementById('clientes').classList.remove('hidden');
  document.querySelectorAll('[data-clientes-link]').forEach((a) => a.classList.remove('hidden'));
  grid.onclick = (e) => {
    const btn = e.target.closest('[data-gallery]');
    if (!btn) return;
    const t = clients[Number(btn.dataset.gallery)];
    const name = t.empresa || t.nome || 'cliente';
    const items = (t.imagens || []).filter((im) => safeImageUrl(im.url)).map((im) => ({
      src: safeImageUrl(im.url),
      caption: im.legenda || '',
      alt: im.legenda ? `${im.legenda}, ${name}` : `Imagem de ${name}`,
    }));
    openGallery(items, 0, `Imagens de ${name}`);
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
    document.body.style.overflow = '';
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

function renderPrints(prints) {
  const block = document.getElementById('prints-block');
  const grid = document.getElementById('prints-grid');
  if (!block || !grid) return false;
  const list = (prints || []).filter((p) => safeImageUrl(p.imagem));
  if (!list.length) {
    block.classList.add('hidden');
    return false;
  }
  grid.innerHTML = list
    .map((p, i) => {
      const who = p.cliente ? escapeHtml(p.cliente) : '';
      return `<figure class="print-card">
        <button type="button" class="print-thumb" data-print="${i}" aria-label="Ampliar mensagem${who ? ` de ${who}` : ''}">
          <img src="${escapeHtml(safeImageUrl(p.imagem))}" alt="Mensagem enviada por cliente${who ? ` (${who})` : ''}" loading="lazy" referrerpolicy="no-referrer" />
        </button>
        ${who || p.legenda ? `<figcaption class="text-xs text-antero-muted mt-2 px-1">${who ? `<strong class="text-antero-dark">${who}</strong>` : ''}${who && p.legenda ? ' · ' : ''}${p.legenda ? escapeHtml(p.legenda) : ''}</figcaption>` : ''}
      </figure>`;
    })
    .join('');
  grid.onclick = (e) => {
    const b = e.target.closest('[data-print]');
    if (!b) return;
    const items = list.map((p) => ({
      src: safeImageUrl(p.imagem),
      alt: 'Print de mensagem enviada por cliente',
      caption: [p.cliente, p.legenda].filter(Boolean).join(' · '),
    }));
    openGallery(items, Number(b.dataset.print), 'Mensagens de clientes');
  };
  block.classList.remove('hidden');
  return true;
}

async function loadClientsSection() {
  if (!anteroApi.isConfigured()) return;
  try {
    const data = await anteroApi.get('public');
    const list = Array.isArray(data.testimonials) ? data.testimonials : [];
    // A seção precisa aparecer antes de medir o carrossel.
    document.getElementById('resultados').classList.remove('hidden');
    const hasClients = renderRegisteredClients(list);
    const hasTestimonials = renderTestimonials(list);
    const hasLogos = renderLogos(list);
    const hasPrints = renderPrints(data.prints);
    if (hasClients) refreshIcons();
    if (hasTestimonials || hasLogos || hasPrints) {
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
