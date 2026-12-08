'use strict';

const mediaRoot = new URL('media/', document.currentScript.src).href;

const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function animate(element, name = 'reveal-now') {
  if (reducedMotion.matches) return;
  element.classList.remove(name);
  void element.offsetWidth;
  element.classList.add(name);
}

for (const group of all('[data-filters]')) {
  const list = document.getElementById(group.dataset.filters);
  group.addEventListener('click', (event) => {
    const control = event.target.closest('[data-category]');
    if (!control) return;
    const category = control.dataset.category;
    for (const button of all('button', group)) button.setAttribute('aria-pressed', button === control);
    for (const item of all('[data-item]', list)) item.hidden = category !== 'Все' && item.dataset.category !== category;
    animate(list);
  });
}

if (typeof IntersectionObserver === 'function') {
  const reveal = new IntersectionObserver((items) => {
    for (const item of items) {
      if (!item.isIntersecting) continue;
      animate(item.target);
      reveal.unobserve(item.target);
    }
  }, { threshold: 0.2 });
  for (const section of all('[data-reveal]')) reveal.observe(section);
}

const navToggle = one('.menu-toggle');
if (navToggle) {
  const nav = document.getElementById(navToggle.getAttribute('aria-controls'));
  function toggleNav(open) {
    nav.classList.toggle('open', open);
    navToggle.setAttribute('aria-expanded', open);
    navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Меню');
  }
  navToggle.addEventListener('click', () => toggleNav(navToggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) toggleNav(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      toggleNav(false);
      navToggle.focus();
    }
  });
}

const rawProject = one('#project-data');
if (rawProject) initProject(JSON.parse(rawProject.textContent));

function initProject(project) {
  const dialog = one('#detail');
  const panel = one('.panel-body', dialog);
  const dialogTitle = one('#dialog-title', dialog);
  const status = one('[data-status]');
  const isShop = ['cart', 'sample'].includes(project.mode);
  const storageKey = 'praktika-basket-' + project.id;
  const basket = loadBasket();
  const money = (price) => new Intl.NumberFormat('ru-RU').format(price) + ' ₽';
  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  function loadBasket() {
    if (!isShop) return [];
    let parsed;
    try {
      parsed = JSON.parse(localStorage.getItem(storageKey));
    } catch {
      parsed = null;
    }
    return project.items.map((_, i) => {
      const value = Number(parsed?.[i]);
      return Number.isInteger(value) ? Math.max(0, Math.min(value, 99)) : 0;
    });
  }

  function announce(message) {
    status.textContent = message;
  }

  function updateCount() {
    const counter = one('[data-count]');
    if (!counter) return;
    const count = basket.reduce((sum, quantity) => sum + quantity, 0);
    counter.textContent = count;
    one('[data-basket]').setAttribute('aria-label', project.cart + ', позиций: ' + count);
  }

  function changeQuantity(index, delta) {
    const next = Math.max(0, Math.min(basket[index] + delta, 99));
    if (basket[index] === next) return false;
    basket[index] = next;
    try {
      localStorage.setItem(storageKey, JSON.stringify(basket));
    } catch {
      // The basket remains usable in this tab when storage is unavailable.
    }
    updateCount();
    return true;
  }

  function download(filename, body) {
    const url = URL.createObjectURL(new Blob([body + '\n'], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename + '.txt';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function openPanel(title, html) {
    dialogTitle.textContent = title;
    panel.innerHTML = html;
    if (!dialog.open) dialog.showModal();
  }

  function showBasket() {
    const rows = project.items.flatMap(([name, , price], index) =>
      basket[index] > 0 ? [{ name, index, price, quantity: basket[index] }] : []);
    if (!rows.length) {
      openPanel(project.cart, `<p>В подборке пока ничего нет.</p><button type="button" class="button" data-close>Вернуться к подборке</button>`);
      return;
    }
    const total = rows.reduce((sum, row) => sum + row.price * row.quantity, 0);
    openPanel(project.cart, `
      <ul>${rows.map(({ name, index, price, quantity }) => `<li class="basket-line">
        <div><strong>${esc(name)}</strong><small>${money(price * quantity)}</small></div>
        <div class="quantity"><button class="icon-button" type="button" data-quantity="${index}" data-delta="-1" aria-label="Уменьшить количество: ${esc(name)}">−</button><span>${quantity}</span><button class="icon-button" type="button" data-quantity="${index}" data-delta="1" aria-label="Увеличить количество: ${esc(name)}">+</button></div>
      </li>`).join('')}</ul>
      <p class="basket-total">Итого ${money(total)}</p>
      <p class="inline-confirm">Демонстрационная подборка. Можно сохранить её файлом.</p>
      <button type="button" class="button accent" data-export-basket>${esc(project.orderLabel)}</button>`);
  }

  function showDetail(index) {
    const [name, tag, meta, description, image] = project.items[index];
    const saved = project.mode === 'program' || project.mode === 'filter';
    openPanel(name, `
      ${image ? `<img src="${mediaRoot}${image}.jpg" width="764" height="508" alt="">` : ''}
      <p class="eyebrow">${esc(tag)} · ${isShop ? money(meta) : esc(meta)}</p>
      <p>${esc(description)}</p>
      ${isShop ? `<button type="button" class="button accent" data-add="${index}">${esc(project.cartItem)}</button><p class="inline-confirm" data-panel-status aria-live="polite"></p>` : ''}
      ${saved ? `<button type="button" class="button accent" data-export-item="${index}">Скачать ${project.mode === 'filter' ? 'описание маршрута' : 'программу вечера'}</button>` : ''}
      ${project.mode === 'compose' ? `<form class="compose-form" data-compose="${index}"><label for="shoot-note">${esc(project.formLabel)}</label><textarea id="shoot-note" name="note" rows="3" maxlength="700" placeholder="Например, нужен портрет для сайта"></textarea><button type="submit" class="button accent">${esc(project.download)}</button></form>` : ''}`);
  }

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    }
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if ('close' in d) {
      dialog.close();
    } else if ('basket' in d) {
      showBasket();
    } else if ('detail' in d) {
      showDetail(Number(d.detail));
    } else if ('add' in d) {
      const index = Number(d.add);
      const added = changeQuantity(index, 1);
      const message = added ? 'Добавлено: ' + project.items[index][0] : 'Достигнут лимит количества';
      const panelStatus = one('[data-panel-status]', panel);
      if (dialog.open && panelStatus) panelStatus.textContent = message;
      announce(message);
      const basketButton = one('[data-basket]');
      if (added) animate(basketButton);
      if (!dialog.open && added) {
        const original = button.querySelector('.feedback');
        if (original) return;
        const feedback = document.createElement('span');
        feedback.className = 'feedback';
        feedback.textContent = 'Добавлено';
        feedback.setAttribute('aria-hidden', 'true');
        button.append(feedback);
        setTimeout(() => feedback.remove(), 1300);
      }
    } else if ('quantity' in d) {
      if (changeQuantity(Number(d.quantity), Number(d.delta))) {
        showBasket();
        (one(`[data-quantity="${d.quantity}"][data-delta="${d.delta}"]`, panel) ??
          one('[data-quantity]', panel) ?? one('[data-close]', dialog)).focus();
      }
    } else if ('exportBasket' in d) {
      const rows = project.items.flatMap(([name, , price], index) => basket[index] > 0 ? [[name, price, basket[index]]] : []);
      const total = rows.reduce((sum, [, price, quantity]) => sum + price * quantity, 0);
      download(project.id + '-selection', [project.name + ' — ' + project.cart, '', ...rows.map(([name, price, qty]) => `${name} × ${qty} — ${money(price * qty)}`), '', 'Итого ' + money(total), 'Портфолио-концепт'].join('\n'));
    } else if ('exportItem' in d) {
      const item = project.items[Number(d.exportItem)];
      download(project.id + '-info', [project.name, ...item.slice(0, 4), 'Портфолио-концепт'].join('\n\n'));
    }
  });

  dialog.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-compose]');
    if (!form) return;
    event.preventDefault();
    const item = project.items[Number(form.dataset.compose)];
    const note = new FormData(form).get('note').trim();
    download('liniya-shooting-plan', [project.formTitle, ...item.slice(0, 4), note && project.formLabel + '\n' + note].filter(Boolean).join('\n\n'));
  });

  const quiz = one('[data-quiz]');
  if (quiz) quiz.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(quiz);
    const item = project.items.find(([, sun, water]) => sun === data.get('sun') && (sun === 'Полутень' || water === data.get('water')));
    const [name, sun, water, description] = item;
    one('[data-result-condition]').textContent = sun + ' · ' + water;
    one('[data-result-name]').textContent = name;
    one('[data-result-text]').textContent = description;
    animate(one('.terrain-result'));
  });

  const slider = one('[data-slider]');
  if (slider) {
    let position = 0;
    slider.addEventListener('click', (event) => {
      const control = event.target.closest('[data-slide]');
      if (!control) return;
      position = (position + Number(control.dataset.slide) + project.items.length) % project.items.length;
      const [title, tag, meta, description, image] = project.items[position];
      const visual = one('.slider-img', slider);
      visual.src = mediaRoot + image + '.jpg';
      visual.alt = 'Ландшафт проекта «' + title + '»';
      one('[data-slide-title]', slider).textContent = title;
      one('[data-slide-tag]', slider).textContent = tag;
      one('[data-slide-meta]', slider).textContent = meta;
      one('[data-slide-desc]', slider).textContent = description;
      one('[data-slide-count]', slider).textContent = String(position + 1).padStart(2, '0') + ' / ' + String(project.items.length).padStart(2, '0');
      animate(visual);
    });
  }

  const player = one('.player');
  if (player) {
    const audio = one('audio', player);
    const tracks = all('[data-track]');
    for (const [index, track] of tracks.entries()) track.addEventListener('click', () => {
      if (track.getAttribute('aria-pressed') !== 'true') {
        for (const choice of tracks) choice.setAttribute('aria-pressed', choice === track);
        audio.src = mediaRoot + 'track-' + (index + 1) + '.wav';
        one('[data-track-title]', player).textContent = project.items[index][0];
      }
      audio.play().catch(() => announce('Запустите запись через панель проигрывателя.'));
    });
    audio.addEventListener('playing', () => player.classList.add('playing'));
    for (const event of ['pause','ended','emptied','error']) audio.addEventListener(event, () => player.classList.remove('playing'));
  }

  updateCount();
}
