/* MOOKI — buildless, no user accounts or analytics. */
'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const text = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const icon = id => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const compact = matchMedia('(max-width: 839px)');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const storage = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem('mooki.' + key)) ?? fallback; }
    catch { return fallback; }
  },
  save(key, value) {
    try { localStorage.setItem('mooki.' + key, JSON.stringify(value)); }
    catch { /* Still usable in memory if browser storage is disabled. */ }
  }
};
const labels = {
  fa: {
    title:'منوی کافه موکی | MOOKI Café', skip:'رفتن به منو', categories:'دسته‌بندی منو', index:'همهٔ دسته‌ها',
    featured:'ویژه‌ها', signatures:'امضای موکی', search:'جست‌وجو در منو', clear:'پاک کردن',
    hint:'نام یا یکی از ترکیبات…', results:'نتیجه', noResults:'چیزی پیدا نشد. نام یا ترکیب دیگری را امتحان کن.',
    saved:'علاقه‌مندی‌ها', empty:'برای ذخیرهٔ یک آیتم، روی قلب کنار آن بزن.',
    list:'نمای فهرستی', grid:'نمای شبکه‌ای', layout:'نحوهٔ نمایش',
    add:'افزودن به علاقه‌مندی‌ها', remove:'حذف از علاقه‌مندی‌ها', close:'بستن',
    ingredients:'ترکیبات اصلی', unspecified:'ترکیبات را از باریستا بپرسید.',
    price:'قیمت', ask:'استعلام از باریستا', out:'ناموجود', available:'موجود',
    contact:'کافه موکی', map:'نمایش روی نقشه', instagram:'اینستاگرام', top:'بازگشت به بالا',
    allergy:'در صورت حساسیت غذایی، پیش از سفارش ترکیبات را با باریستا بررسی کنید.',
    error:'منو بارگذاری نشد. اتصال اینترنت را بررسی کنید.', retry:'تلاش دوباره'
  },
  en: {
    title:'MOOKI Café | Menu', skip:'Go to menu', categories:'Menu categories', index:'All categories',
    featured:'Specials', signatures:'Signatures', search:'Search menu', clear:'Clear search',
    hint:'Search by name or ingredient…', results:'results', result:'result', noResults:'No matches. Try another name or ingredient.',
    saved:'Favourites', empty:'Tap the heart next to an item to save it here.',
    list:'List view', grid:'Grid view', layout:'Menu layout',
    add:'Add to favourites', remove:'Remove from favourites', close:'Close',
    ingredients:'Key ingredients', unspecified:'Please ask the barista about ingredients.',
    price:'Price', ask:'Ask the barista', out:'Sold out', available:'Available',
    contact:'MOOKI Café', map:'View on map', instagram:'Instagram', top:'Back to top',
    allergy:'If you have a food allergy, please check the ingredients with our barista before ordering.',
    error:'The menu could not load. Check your connection.', retry:'Try again'
  }
};
const queryLanguage = new URLSearchParams(location.search).get('lang');
let lang = (queryLanguage || storage.read('language','fa')) === 'en' ? 'en' : 'fa';
let copy = labels[lang];
const locale = () => lang === 'fa' ? 'fa-IR' : 'en-US';
const local = field => text(field[lang]);
const number = n => new Intl.NumberFormat(locale()).format(n);
const altName = field => text(field[lang === 'fa' ? 'en' : 'fa']);
const panel = $('#panel'), detail = $('#detail'), rail = $('.categories');
const smallScreen = matchMedia('(max-width: 700px)');
const layoutPreference = () => smallScreen.matches ? 'layoutPhone' : 'layoutWide';
const getLayout = () => storage.read(layoutPreference(),smallScreen.matches ? 'list' : 'grid') === 'list' ? 'list' : 'grid';
const previous = storage.read('favourites', []);
const saved = new Set(Array.isArray(previous) ? previous : []);
const items = new Map();
let cafe, categories, sections, active, ticking = false;
const normalize = s => String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
  .replace(/[أإآ]/g,'ا').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/ة/g,'ه')
  .replace(/فندوق/g,'فندق').replace(/شوکولات/g,'شکلات').replace(/لاته/g,'لته')
  .replace(/موکی/g,'mooki')
  .replace(/[^\p{Letter}\p{Number}]/gu,'');
const cleanURL = url => /^https:\/\//.test(url) ? text(url) : '#';
const picture = (url, cls = '') => url && /^(?:\.\/)?[a-z0-9_./-]+\.(?:webp|jpe?g|png|avif)$/i.test(url)
  ? `<img alt="" class="${cls}" src="${text(url)}" loading="lazy" decoding="async">` : '';
const button = (action, symbol, label, cls = '') =>
  `<button type="button" class="round ${cls}" data-action="${action}" aria-label="${text(label)}">${icon(symbol)}</button>`;

function heart(item) {
  const fav = saved.has(item.id);
  return `<button type="button" class="round save" data-heart="${text(item.id)}" aria-pressed="${fav}"
    aria-label="${fav ? copy.remove : copy.add} · ${local(item.name)}">${icon('heart')}</button>`;
}
function price(item, fallback = false) {
  if (item.available === false) return `<span class="unavailable">${copy.out}</span>`;
  if (Number.isFinite(item.price))
    return `<span class="price">${number(item.price)} <small>${local(cafe.currency)}</small></span>`;
  return fallback ? copy.ask : '';
}
// Main menu and search use the same product data. Changing the view never fetches it twice.
function productImage(item) {
  return item.image ? picture(item.image, 'photo') : picture(item.category?.image, 'drawing');
}
function row(item) {
  return `<div class="row">
    <button class="item" type="button" data-item="${text(item.id)}" aria-haspopup="dialog">
      ${picture(item.image,'thumbnail')}
      <span class="item-copy">
        <span class="item-name">${local(item.name)}</span>
        <span class="description">${local(item.description)}</span>
        ${price(item)}
      </span>
    </button>
    ${heart(item)}
  </div>`;
}
function card(item, featured = false) {
  const alternate = lang === 'fa' ? 'en' : 'fa';
  return `<article class="product${featured ? ' feature' : ''}">
    <button type="button" class="view-item" data-item="${text(item.id)}" aria-haspopup="dialog">
      <span class="product-image">${productImage(item)}</span>
      <span class="copy">
        <strong>${local(item.name)}</strong>
        <span class="translation" lang="${alternate}" dir="auto">${altName(item.name)}</span>
        <span class="note">${local(item.description)}</span>
        ${price(item)}
      </span>
    </button>
    ${heart(item)}
  </article>`;
}
function viewPicker() {
  return `<div class="view-picker" role="group" aria-label="${copy.layout}">
    <button type="button" data-layout="list" aria-label="${copy.list}">${icon('lines')}</button>
    <button type="button" data-layout="grid" aria-label="${copy.grid}">${icon('grid')}</button>
  </div>`;
}
function updateLayout(layout, origin) {
  const top = origin?.getBoundingClientRect().top;
  $('#sections').dataset.layout = layout;
  for (const control of $$('button[data-layout]'))
    control.setAttribute('aria-pressed',String(control.dataset.layout === layout));
  // Preserve the reader's place when products above this group change height.
  if (origin) {
    const y = window.scrollY + origin.getBoundingClientRect().top - top;
    window.scrollTo({top:y, behavior:'instant'});
  }
  scheduleSync();
}
function section(category) {
  return `<section class="category wrap" id="${category.id}" aria-labelledby="heading-${category.id}">
    <div class="section-top">
      <h2 id="heading-${category.id}">${local(category.name)}</h2>
      ${viewPicker()}
    </div>
    <div class="catalog">${category.items.map(item => card(items.get(item.id))).join('')}</div>
  </section>`;
}

function contactLinks() {
  const dial = cafe.phone.replace(/[^0-9+]/g,'').replace(/^0/,'+98');
  return `<address>${local(cafe.address)}</address>
    <div class="contact-links">
      <a href="${cleanURL(cafe.map)}" target="_blank" rel="noopener noreferrer">${icon('pin')}${copy.map}</a>
      <a href="tel:${dial}">${icon('phone')}<bdi dir="ltr">${text(cafe.phone)}</bdi></a>
      <a href="${cleanURL(cafe.instagram)}" target="_blank" rel="noopener noreferrer">${icon('instagram')}${copy.instagram}</a>
    </div>`;
}
function render() {
  const fa = lang === 'fa';
  copy = labels[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = fa ? 'rtl' : 'ltr';
  document.title = copy.title;
  $('#skip').textContent = copy.skip;
  $('#menu').ariaLabel = copy.categories;
  $('#language').lang = fa ? 'en' : 'fa';
  $('#language').ariaLabel = fa ? 'English' : 'فارسی';
  $('#language span').textContent = fa ? 'EN' : 'فا';
  $('#place').dir = document.documentElement.dir;
  $('#place span').textContent = cafe.neighborhood[lang];
  $('#place').ariaLabel = cafe.neighborhood[lang];
  $('#open-index').ariaLabel = copy.index;
  $('#open-search span').textContent = copy.search;
  $('.tools').dir = fa ? 'rtl' : 'ltr';
  for (const btn of $$('button[data-view]')) btn.ariaLabel = copy[btn.dataset.view];
  updateSavedState();
  const specials = [...items.values()].filter(item => item.signature);
  rail.innerHTML = (specials.length ? `<a href="#signatures">${icon('shine')}<span>${copy.featured}</span></a>` : '') +
    categories.map(c => `<a href="#${c.id}">${picture(c.image)}<span>${local(c.name)}</span></a>`).join('');
  $('#sections').innerHTML = (specials.length ? `<section aria-labelledby="featured-title" id="signatures">
    <div class="wrap">
      <h2 class="heading" id="featured-title">${copy.signatures}${icon('rays')}</h2>
      <div class="specials">${specials.map(item => card(item,true)).join('')}</div>
    </div>
  </section>` : '') + categories.map(section).join('');
  updateLayout(getLayout());
  $('#contact').innerHTML = `<div class="wrap"><a href="#top" aria-label="${copy.top}">
    <img alt="MOOKI" width="132" height="41" src="./assets/wordmark.svg"></a>
    ${contactLinks()}<p>${copy.allergy}</p></div>`;
  sections = $$('#sections section');
  active = '';
  syncScroll();
}

function categoryIndex() {
  const links = [...rail.children].map(link => {
    const id = link.hash.slice(1);
    const category = categories.find(c => c.id === id);
    const thumbnail = category ? picture(category.image) : icon('shine');
    const label = category ? local(category.name) : copy.signatures;
    return `<a href="#${id}"${active === id ? ' aria-current="location"' : ''}>
      <span class="index-photo">${thumbnail}</span><span>${label}</span></a>`;
  });
  return `<div class="index-grid">${links.join('')}</div>`;
}

// Update only the horizontal strip, without stealing page focus or changing the URL.
function syncScroll() {
  ticking = false;
  if (!sections?.length) return;
  const offset = $('#menu').offsetHeight;
  const pinned = $('#menu').getBoundingClientRect().top <= 0;
  if ($('#menu').classList.contains('pinned') !== pinned) {
    $('#menu').classList.toggle('pinned',pinned);
    active = '';
  }
  const last = window.innerHeight + scrollY >= document.documentElement.scrollHeight - 3;
  // Short final sections may share the same end-of-page scroll position.
  const selected = last && sections.find(s => '#' + s.id === location.hash &&
    s.getBoundingClientRect().top >= offset - 2);
  const current = selected || (last ? sections.at(-1) : sections.reduce((before, el) =>
    el.getBoundingClientRect().top <= offset + 75 ? el : before, sections[0]));
  if (active !== current.id) {
    active = current.id;
    for (const link of rail.children) {
      if (link.hash !== '#' + active) { link.removeAttribute('aria-current'); continue; }
      link.setAttribute('aria-current','location');
      const area = rail.getBoundingClientRect(), box = link.getBoundingClientRect();
      if (box.left < area.left + 5 || box.right > area.right - 5)
        rail.scrollBy({left:box.left - area.left + (box.width - area.width) / 2, behavior:motion.matches?'instant':'smooth'});
    }
  }
  showEdges();
}
function showEdges() {
  const area = rail.getBoundingClientRect();
  const nodes = [...rail.children];
  const links = nodes.map(c => c.getBoundingClientRect());
  // Keep the text at either end of the swipeable list legible.
  links.forEach((rect,i) => {
    const shown = Math.min(area.right,rect.right) - Math.max(area.left,rect.left);
    nodes[i].classList.toggle('cut', shown < rect.width * .7);
  });
  rail.parentElement.classList.toggle('left', links.some(b => b.left < area.left - 2));
  rail.parentElement.classList.toggle('right', links.some(b => b.right > area.right + 2));
}
function scheduleSync() {
  if (!ticking) { ticking = true; requestAnimationFrame(syncScroll); }
}

function showPanel(view) {
  const search = view === 'search';
  panel.dataset.view = view;
  panel.innerHTML = `<div class="panel-top"><h2 id="panel-title">${copy[view]}</h2>
    ${view === 'index' ? button('saved','heart',copy.saved,'saved-link') : ''}
    ${button('close','x',copy.close)}</div>` +
    (view === 'index' ? categoryIndex() : view === 'contact' ? contactLinks() :
    `${search ? `<div class="field">${icon('search')}<input type="search" dir="auto" id="query" autofocus
      aria-label="${copy.search}" autocomplete="off" placeholder="${copy.hint}">
      ${button('clear','x',copy.clear)}</div>` : ''}
      <div id="count" aria-live="polite"></div><div class="matches"></div>`);
  if (search) $('#query').addEventListener('input', updateResults);
  if (search || view === 'saved') updateResults();
  if (view === 'index') {
    $('.index-grid').onclick = event => {
      const target = event.target.closest('a');
      if (!target) return;
      panel.close();
    };
  }
  panel.showModal();
  panel.scrollTop = 0;
  if (search) { sizeSearch(); $('#query').focus({preventScroll:true}); }
}
function updateResults() {
  const isSearch = panel.dataset.view === 'search';
  const query = normalize($('#query')?.value || '');
  const filtered = [...items.values()].filter(item =>
    isSearch ? item.key.includes(query) : saved.has(item.id));
  $('#count').textContent = number(filtered.length) + ' ' + (lang === 'en' && filtered.length === 1 ? copy.result : copy.results);
  $('.matches').innerHTML = filtered.map(row).join('') ||
    `<p class="empty">${isSearch ? copy.noResults : copy.empty}</p>`;
  $('.matches').scrollTop = 0;
}
function showItem(item) {
  const ingredients = item.ingredients[lang];
  detail.innerHTML = `<div class="detail-cover">${picture(item.image)}
    ${button('close','x',copy.close)}${heart(item)}</div>
    <div class="detail-content">
      <div class="detail-type">${item.signature ? icon('spark') + copy.signatures : local(item.category.name)}</div>
      <h2 id="detail-title">${local(item.name)}</h2><span class="other" dir="auto">${altName(item.name)}</span>
      <p>${local(item.description)}</p>
      <h3>${copy.ingredients}</h3>
      <div>${ingredients.length ? text(ingredients.join(lang === 'fa' ? '، ' : ', ')) : copy.unspecified}</div>
      <div class="detail-price"><span>${item.available === true ? copy.available : item.available === false ? (lang === 'fa' ? 'وضعیت' : 'Availability') : copy.price}</span>${price(item,true)}</div>
      <small>${copy.allergy}</small>
    </div>`;
  detail.showModal();
  detail.scrollTop = 0;
}
function updateSavedState() {
  for (const button of $$('button[data-view="saved"]')) button.classList.toggle('has-saved', saved.size > 0);
}
function toggleHeart(id) {
  if (saved.has(id)) saved.delete(id); else saved.add(id);
  storage.save('favourites',[...saved]);
  updateSavedState();
  for (const el of $$('[data-heart]')) {
    if (el.dataset.heart !== id) continue;
    el.setAttribute('aria-pressed',String(saved.has(id)));
    el.ariaLabel = (saved.has(id) ? copy.remove : copy.add) + ' · ' + items.get(id).name[lang];
  }
  if (panel.open && panel.dataset.view === 'saved') updateResults();
}
// Resize the search sheet to stay above the virtual keyboard.
function sizeSearch() {
  const vv = window.visualViewport;
  if (!panel.open || !compact.matches || !vv || vv.scale > 1.01 || panel.dataset.view !== 'search') return;
  panel.style.setProperty('--visible-height', vv.height + 'px');
  panel.style.setProperty('--visible-top', vv.offsetTop + 'px');
}

function bind() {
  window.visualViewport?.addEventListener('resize',sizeSearch);
  window.visualViewport?.addEventListener('scroll',sizeSearch);
  compact.addEventListener('change',() => {
    if (panel.open && panel.dataset.view === 'index') panel.close();
    sizeSearch();
  });
  $('#language').onclick = () => {
    lang = lang === 'fa' ? 'en' : 'fa';
    storage.save('language',lang);
    if (queryLanguage) {
      const url = new URL(location.href);
      url.searchParams.set('lang',lang);
      try { history.replaceState(null,'',url); }
      catch { /* Offline viewers may restrict history updates. */ }
    }
    render();
  };
  $('#place').onclick = () => showPanel('contact');
  $('#open-index').onclick = () => showPanel('index');
  smallScreen.addEventListener('change', () => updateLayout(getLayout()));
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      const destination = document.getElementById(link.hash.slice(1));
      if (destination) {
        event.preventDefault();
        if (link.hash !== location.hash) {
          try { history.pushState(null,'',link.hash); }
          catch { location.hash = link.hash; }
        }
        if (link.id === 'skip') destination.focus({preventScroll:true});
        destination.scrollIntoView({behavior:motion.matches ? 'instant' : 'smooth'});
        scheduleSync();
      }
      return;
    }
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.view) showPanel(target.dataset.view);
    if (target.dataset.layout) {
      storage.save(layoutPreference(),target.dataset.layout);
      updateLayout(target.dataset.layout,target.closest('section'));
    }
    if (target.dataset.item) showItem(items.get(target.dataset.item));
    if (target.dataset.heart) toggleHeart(target.dataset.heart);
    if (target.dataset.action === 'saved') {
      panel.close();
      showPanel('saved');
    }
    if (target.dataset.action === 'close') target.closest('dialog').close();
    if (target.dataset.action === 'clear') {
      $('#query').value = ''; updateResults(); $('#query').focus();
    }
  });
  for (const dialog of [panel,detail]) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
        dialog.close();
    });
  }
  document.addEventListener('error', event => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || img.loading !== 'lazy') return;
    if (img.classList.contains('photo')) {
      const item = items.get(img.closest('[data-item]')?.dataset.item);
      if (item?.category.image) {
        img.className = 'drawing';
        img.src = item.category.image;
        return;
      }
    }
    img.remove();
  },true);
  let railWidth = rail.clientWidth;
  rail.addEventListener('scroll',showEdges,{passive:true});
  window.addEventListener('scroll',scheduleSync,{passive:true});
  window.addEventListener('hashchange',scheduleSync);
  window.addEventListener('resize', () => {
    if (rail.clientWidth !== railWidth) {
      railWidth = rail.clientWidth;
      active = '';
    }
    scheduleSync();
  });
  document.fonts.ready.then(() => {
    active = '';
    scheduleSync();
  });
}

async function start() {
  try {
    const response = await fetch('./menu.json');
    if (!response.ok) throw new Error('Menu data unavailable');
    ({cafe,categories} = await response.json());
    const unique = new Set(['signatures','top','menu']);
    for (const c of categories) {
      if (unique.has(c.id) || !/^[a-z][a-z0-9-]*$/.test(c.id)) throw new Error('Invalid category ID');
      unique.add(c.id);
      for (const item of c.items) {
        if (items.has(item.id)) throw new Error('Duplicate menu item ID');
        const key = [c.name,item.name,item.ingredients,item.description,...(item.signature ? [{fa:'امضای موکی ویژه',en:'Mooki signature specials'}] : [])]
          .flatMap(field => Object.values(field)).flat().map(normalize).join('|');
        items.set(item.id,{...item,category:c,key});
      }
    }
    for (const id of saved) if (!items.has(id)) saved.delete(id);
    render();
    bind();
    $('#status').hidden = true;
    const dest = sections.find(s => '#' + s.id === location.hash);
    if (dest) dest.scrollIntoView({behavior:'instant'});
  } catch (error) {
    console.error(error);
    $('#status').innerHTML = `<p>${copy.error}</p><button>${copy.retry}</button>`;
    $('#status button').onclick = () => location.reload();
  }
}
start();
