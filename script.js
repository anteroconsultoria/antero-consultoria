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

function renderTestimonials(list) {
  const withText = list.filter((t) => t.texto);
  if (!withText.length) return false;
  const track = document.getElementById('testimonials-track');

  track.innerHTML = withText
    .map((t) => {
      const logo = safeImageUrl(t.logo);
      const who = [t.cargo, t.empresa].filter(Boolean).map(escapeHtml).join(' • ');
      return `
      <article class="testimonial-card">
        <div>
          <div class="flex items-start justify-between gap-4">
            ${starsHtml(t.estrelas)}
            ${logo ? `<img src="${escapeHtml(logo)}" alt="Logomarca ${escapeHtml(t.empresa || t.nome)}" class="testimonial-logo ml-auto mb-4" loading="lazy" referrerpolicy="no-referrer" />` : ''}
          </div>
          <p class="text-slate-700 text-sm sm:text-base leading-relaxed italic">"${escapeHtml(t.texto)}"</p>
        </div>
        <div class="mt-6 pt-5 border-t border-slate-100">
          ${t.nome ? `<p class="font-display font-bold text-sm text-antero-dark">${escapeHtml(t.nome)}</p>` : ''}
          ${who ? `<p class="text-xs text-antero-muted">${who}</p>` : ''}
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
    timer = setInterval(() => goTo(currentPage() + 1), 7000);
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

function renderLogos(list) {
  const seen = new Set();
  const logos = list.filter((t) => {
    const url = safeImageUrl(t.logo);
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
  if (!logos.length) return false;

  const track = document.getElementById('logos-track');
  const html = logos
    .map((t) => `<img src="${escapeHtml(t.logo)}" alt="${escapeHtml(t.empresa || t.nome || 'Cliente')}" loading="lazy" referrerpolicy="no-referrer" />`)
    .join('');

  if (logos.length < 4) {
    // Poucas logos: ficam paradas e centralizadas.
    track.innerHTML = html;
    track.classList.add('is-static');
  } else {
    // A lista é repetida para a faixa girar sem emenda.
    track.innerHTML = html + html.replace(/<img /g, '<img aria-hidden="true" ');
    track.style.setProperty('--logos-duration', `${Math.max(20, logos.length * 5)}s`);
  }
  document.getElementById('logos-block').classList.remove('hidden');
  return true;
}

async function loadClientsSection() {
  if (!anteroApi.isConfigured()) return;
  try {
    const data = await anteroApi.get('public');
    const list = Array.isArray(data.testimonials) ? data.testimonials : [];
    // A seção precisa aparecer antes de medir o carrossel.
    document.getElementById('resultados').classList.remove('hidden');
    const hasTestimonials = renderTestimonials(list);
    const hasLogos = renderLogos(list);
    if (hasTestimonials || hasLogos) {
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
