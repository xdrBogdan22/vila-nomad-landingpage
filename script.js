const language = document.documentElement.lang;
const text = (ro, en, de, hu, it) => ({ro, en, de, hu, it})[language] ?? ro;
const languages = document.querySelector('details.lang');
languages?.addEventListener('toggle', () => {
  if (languages.open) toggleNav(false);
});
document.addEventListener('click', event => {
  if (languages?.open && !languages.contains(event.target)) languages.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && languages?.open) {
    languages.open = false;
    languages.querySelector('summary').focus();
  }
});
const menu = document.querySelector('#menu');
const nav = document.querySelector('#nav');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function toggleNav(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => toggleNav(!nav.classList.contains('open')));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleNav(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleNav(false);
    menu.focus();
  }
});

// Keep campaign tags on internal page changes. Never attach guest details to events.
const params = new URLSearchParams(location.search);
const campaign = {};
for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
  const value = params.get(key);
  if (value && /^[\w.-]{1,64}$/.test(value)) campaign[key] = value;
}
if (Object.keys(campaign).length) {
  document.querySelectorAll('a[href]').forEach(link => {
    const url = new URL(link.href);
    if (url.origin !== location.origin || !url.pathname.endsWith('/') || url.pathname === location.pathname) return;
    for (const [key, value] of Object.entries(campaign)) url.searchParams.set(key, value);
    link.href = url.href;
  });
}
const counting = document.body.hasAttribute('data-contact-counter');
if (!counting && ['www.vilanomad.ro','vilanomad.ro'].includes(location.hostname)) {
  const insights = document.createElement('script');
  insights.src = '/_vercel/insights/script.js';
  document.head.append(insights);
}

// Never send arbitrary campaign strings, referrers, room choices or stay details.
function contactSource() {
  const source = campaign.utm_source?.toLowerCase();
  if (['ppc','cpc','paid','paid_social','display'].includes(campaign.utm_medium?.toLowerCase())) return 'other';
  if (source === 'google' && campaign.utm_campaign === 'business_profile') return 'maps';
  const labels = new Map([
    ['google','google'], ['maps','maps'], ['google_maps','maps'], ['facebook','facebook'],
    ['instagram','instagram'], ['whatsapp','whatsapp'], ['tiktok','tiktok'],
    ['ai','ai'], ['chatgpt','ai'], ['chatgpt.com','ai'], ['perplexity','ai'], ['qr','qr'],
    ['print','qr'], ['partner','partner']
  ]);
  if (source) return labels.get(source) || 'other';
  const host = document.referrer && new URL(document.referrer).hostname;
  if (/(^|\.)google\.(com|ro)$/.test(host)) return 'google';
  if (/(^|\.)(chatgpt\.com|perplexity\.ai|claude\.ai)$/.test(host)) return 'ai';
  for (const site of ['facebook','instagram','tiktok','whatsapp']) {
    if (host === site+'.com' || host.endsWith('.'+site+'.com')) return site;
  }
  return 'other';
}
// Preserve a known organic referral when the guest opens an internal guide.
// Only tag that navigation, so static links stay clean for search crawlers.
const referral = contactSource();
if (counting && !campaign.utm_source && referral !== 'other') {
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.pathname === location.pathname || !url.pathname.endsWith('/')) return;
    url.searchParams.set('utm_source',referral);
    link.href=url.href;
  });
}
const lastClick = new Map();
function track(action, placement) {
  if (!counting || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  const now = Date.now();
  if (now - (lastClick.get(action) || 0) < 1500) return;
  lastClick.set(action,now);
  const page = language === 'en' ? 'en' : document.body.classList.contains('home') ? 'home' : 'guide';
  const body = JSON.stringify({action, placement, page, source:referral});
  fetch('/api/contact', {
    method:'POST', body, keepalive:true, credentials:'omit', referrerPolicy:'no-referrer'
  }).catch(() => {}); // Counting must never delay opening the phone or WhatsApp.
}

const request = document.querySelector('.request');
const form = request.querySelector('form');
const room = form.querySelector('#room');
const start = form.querySelector('#start');
const end = form.querySelector('#end');
const adults = form.querySelector('#adults');
const children = form.querySelector('#children');
const direct = request.querySelector('[data-place="direct"]');
const contactURL = direct.href;
const guideQuestion = document.querySelector('[data-question]')?.dataset.question;
const singleNight = location.pathname === '/cazare-brasov-o-noapte/';
let placement = '';
const feeNote = document.createElement('small');
feeNote.setAttribute('role','status');
feeNote.hidden = true;
form.querySelector('button').before(feeNote);

// Shortcuts use the property's time zone even when the guest is travelling.
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' });
const choices = document.createElement('div');
choices.className = 'date-choices';
choices.setAttribute('role','group');
choices.setAttribute('aria-label', text('Sejur de o noapte', 'One-night stay', 'Eine Übernachtung', 'Egy éjszaka', 'Una notte'));
start.closest('.pair').before(choices);
const shortcuts = [
  text('O noapte de azi', 'Tonight', 'Heute Nacht', 'Ma éjjel', 'Stanotte'),
  text('O noapte de mâine', 'Tomorrow night', 'Morgen Nacht', 'Holnap éjjel', 'Domani notte')
];
for (const [offset, label] of shortcuts.entries()) {
  const shortcut = document.createElement('button');
  shortcut.type = 'button';
  shortcut.textContent = label;
  shortcut.addEventListener('click', () => {
    const today = localDay.format(new Date());
    const arrival = offset ? nextDay(today) : today;
    const same = start.value === arrival && end.value === nextDay(arrival);
    start.value = same ? '' : arrival;
    end.value = same ? '' : nextDay(arrival);
    setDates();
  });
  choices.append(shortcut);
}

function nextDay(iso) {
  const date = new Date(iso);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
function setDates() {
  const today = localDay.format(new Date());
  start.min = today;
  end.min = nextDay(start.value || today);
  const oneNight = start.value && end.value === end.min;
  choices.firstElementChild.setAttribute('aria-pressed', String(!!oneNight && start.value === today));
  choices.lastElementChild.setAttribute('aria-pressed', String(!!oneNight && start.value === nextDay(today)));
  start.required = !!end.value;
  end.required = !!start.value;
  adults.required = children.value !== '0';
  const nextYear = start.value >= '2027-01-01' || end.value > '2027-01-01';
  feeNote.hidden = !nextYear;
  feeNote.textContent = nextYear ? text(
    'Taxele afișate sunt pentru 2026. Gazda îți confirmă totalul pentru perioada aleasă.',
    'The local charges shown apply to 2026. Your host will confirm the total for your dates.',
    'Die angegebenen Abgaben gelten für 2026. Wir bestätigen den Gesamtpreis für Ihre Reisedaten.',
    'A feltüntetett helyi adó 2026-ra vonatkozik. A pontos összeget a választott időszakra visszaigazoljuk.',
    'Le tasse indicate si riferiscono al 2026. Ti confermiamo il totale per le tue date.'
  ) : '';
}
function displayDate(input) {
  return new Date(input.value).toLocaleDateString(text('ro-RO','en-GB','de-DE','hu-HU','it-IT'), {
    day:'numeric', month:'long', year:'numeric', timeZone:'UTC'
  });
}
if (singleNight) {
  start.addEventListener('change', () => {
    if (start.value) end.value = nextDay(start.value);
    setDates();
  });
}
form.addEventListener('input', setDates);
room.addEventListener('change', () => {
  const url = new URL(contactURL);
  if (room.value) {
    url.searchParams.set('text', url.searchParams.get('text') + ' ' + room.selectedOptions[0].textContent + '.');
  }
  direct.href = url.href;
});
document.querySelectorAll('.inquiry').forEach(link => {
  link.addEventListener('click', event => {
    if (!request.showModal || event.ctrlKey || event.metaKey || event.shiftKey) {
      track('whatsapp_click', link.dataset.place);
      return;
    }
    event.preventDefault();
    placement = link.dataset.place;
    room.value = link.dataset.room;
    direct.href = link.href;
    track('inquiry_open', placement);
    setDates();
    request.showModal();
  });
});
form.addEventListener('submit', event => {
  event.preventDefault();
  setDates();
  if (!form.reportValidity()) return;
  const message = [text(
    'Bună ziua! Vă scriu de pe site-ul Vila Nomad. Aș dori să verific disponibilitatea.',
    'Hello! I’m contacting you from the Vila Nomad website. I’d like to check availability.',
    'Hallo! Ich habe die Website der Vila Nomad besucht. Haben Sie ein Zimmer frei?',
    'Jó napot! A Vila Nomad honlapjáról írok. Érdeklődnék, van-e szabad szobájuk.',
    'Buongiorno! Vi scrivo dal sito di Vila Nomad. Avete una camera disponibile?'
  )];
  if (guideQuestion && !(singleNight && start.value)) message.push(guideQuestion);
  if (room.value) message.push(text('Preferință: ', 'Room: ', 'Zimmer: ', 'Szoba: ', 'Camera: ') + room.selectedOptions[0].textContent + '.');
  if (start.value) message.push(displayDate(start) + ' – ' + displayDate(end).replace(/\.$/, '') + '.');
  if (adults.value) message.push(text('Adulți: ', 'Adults: ', 'Erwachsene: ', 'Felnőttek: ', 'Adulti: ') + adults.value +
    text('. Copii: ', '. Children: ', '. Kinder: ', '. Gyerekek: ', '. Bambini: ') + children.value + '.');
  if (form.querySelector('#extend')?.checked) message.push('Dacă este nevoie, aș putea prelungi sejurul cu o noapte?');
  message.push(text('Care este prețul total cu toate taxele incluse?', 'What is the total price including all charges?',
    'Wie hoch ist der Gesamtpreis inklusive aller Abgaben?', 'Mennyi a teljes ár az összes adóval együtt?',
    'Qual è il prezzo totale, tasse incluse?'));
  track('whatsapp_click', placement);
  const url = new URL(direct.href);
  url.searchParams.set('text', message.join(' '));
  window.open(url.href, '_blank', 'noopener,noreferrer');
  request.close();
});
direct.addEventListener('click', () => track('whatsapp_click', 'direct'));
document.querySelectorAll('.quick').forEach(link => {
  link.addEventListener('click', () => track('whatsapp_click', link.dataset.place));
});
document.querySelectorAll('a[href^="tel:"]').forEach(link => {
  link.addEventListener('click', () => track('phone_click', link.dataset.place));
});
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
});

const sticky = document.querySelector('.sticky');
const firstAction = document.querySelector('main .btn');
const footer = document.querySelector('footer');
function updateSticky() {
  document.body.classList.toggle('scrolled', window.scrollY > 28);
  sticky.hidden = firstAction.getBoundingClientRect().bottom > 64 || footer.getBoundingClientRect().top < innerHeight;
}
window.addEventListener('scroll', updateSticky, { passive: true });
window.addEventListener('resize', updateSticky);
updateSticky();

for (const id of ['arrival','payment']) {
  const target = document.getElementById(id);
  document.querySelector('a[href="#'+id+'"]')?.addEventListener('click', () => { target.open = true; });
  if (target && location.hash === '#' + id) target.open = true;
}

function controls(container, move) {
  container.querySelector('.prev').onclick = () => move(-1);
  container.querySelector('.next').onclick = () => move(1);
  container.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  let origin;
  container.addEventListener('touchstart', event => { origin = event.touches[0]; }, { passive: true });
  container.addEventListener('touchend', event => {
    if (!origin) return;
    const dx = event.changedTouches[0].clientX - origin.clientX;
    const dy = event.changedTouches[0].clientY - origin.clientY;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy)*1.5)) move(dx > 0 ? -1 : 1);
  });
}
function setupGallery() {
  const photos = Array.from(document.querySelectorAll('#photos a'));
  const box = document.querySelector('.lightbox');
  const showcase = document.querySelector('.showcase');
  const slides = showcase.dataset.slides.split(',').map(Number);
  const cover = showcase.querySelector('[data-photo]');
  let position = 0;
  let group, index;
  function show(container, id, order, count) {
    const photo = photos[id-1];
    const image = container.querySelector('img');
    image.removeAttribute('srcset');
    image.src = photo.href;
    image.alt = photo.textContent;
    container.querySelector('.arrows span').textContent =
      String(order+1).padStart(2,'0') + ' / ' + String(count).padStart(2,'0');
  }
  const pause = showcase.querySelector('.pause');
  let playing = !reducedMotion.matches;
  let visible = true;
  let timer;
  let sequence = 0;
  function schedule() {
    clearTimeout(timer);
    const active = playing && visible && !document.hidden && !document.querySelector('dialog[open]');
    showcase.classList.toggle('frozen', !active);
    pause.setAttribute('aria-label', playing
      ? text('Oprește prezentarea', 'Pause slideshow', 'Diashow anhalten', 'Diavetítés szüneteltetése', 'Pausa presentazione')
      : text('Pornește prezentarea', 'Play slideshow', 'Diashow starten', 'Diavetítés indítása', 'Avvia presentazione'));
    const symbol = pause.querySelector('use');
    symbol.setAttribute('href', symbol.getAttribute('href').split('#')[0] + (playing ? '#pause' : '#play'));
    if (active) timer = setTimeout(() => changeCover(1), 9000);
  }
  async function changeCover(direction) {
    const attempt = ++sequence;
    position = (position + slides.length + direction) % slides.length;
    const id = slides[position];
    const image = new Image();
    image.alt = photos[id-1].textContent;
    if (matchMedia('(max-width: 700px)').matches) {
      image.src = new URL('../previews/' + String(id).padStart(2,'0') + '.webp', photos[id-1].href).href;
    } else {
      image.src = photos[id-1].href;
    }
    try {
      await image.decode();
    } catch {
      if (attempt === sequence) schedule();
      return;
    }
    if (attempt !== sequence) return;
    const previous = cover.querySelector('img');
    // Retain the selected mobile source during the crossfade outside <picture>.
    if (previous.currentSrc && previous.srcset) {
      previous.src = previous.currentSrc;
      previous.removeAttribute('srcset');
    }
    cover.replaceChildren(image);
    if (!reducedMotion.matches) {
      previous.alt = '';
      previous.classList.add('outgoing');
      cover.append(previous);
      setTimeout(() => previous.remove(), 950);
    }
    cover.dataset.photo = id;
    cover.href = photos[id-1].href;
    showcase.querySelector('.arrows span').textContent =
      String(position+1).padStart(2,'0') + ' / ' + String(slides.length).padStart(2,'0');
    schedule();
  }
  controls(showcase, direction => {
    playing = false;
    schedule();
    changeCover(direction);
  });
  pause.addEventListener('click', () => { playing = !playing; schedule(); });
  reducedMotion.addEventListener('change', () => { playing = !reducedMotion.matches; schedule(); });
  document.addEventListener('visibilitychange', schedule);
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('toggle', schedule));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(showcase);
  }
  schedule();
  function move(direction) {
    index = (index + group.length + direction) % group.length;
    show(box, group[index], index, group.length);
    box.querySelector('p').textContent = photos[group[index]-1].textContent;
  }
  controls(box, move);
  document.querySelectorAll('[data-photo]').forEach(link => {
    link.addEventListener('click', event => {
      if (!box.showModal || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      group = link.dataset.group ? link.dataset.group.split(',').map(Number) : photos.map((_,i) => i+1);
      index = group.indexOf(Number(link.dataset.photo));
      move(0);
      box.showModal();
    });
  });
}
if (document.querySelector('.showcase')) setupGallery();

if ('IntersectionObserver' in window && !reducedMotion.matches) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('revealed');
      reveal.unobserve(entry.target);
    }
  });
  document.querySelectorAll('.heading, .rooms article, .quotes figure, .local-map, .gallery a, .directory, .direct, .guide .location').forEach(element => reveal.observe(element));
}
