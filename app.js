/* =========================================================
   ДИСЦИПЛИНА v2 — логика приложения
   ========================================================= */

const STORAGE_KEY = 'discipline_app_v2';

/* ---------- Состояние ---------- */
const defaultState = {
  home:  [],          // [{id, text, doneDate?}]
  gym:   [],          // [{id, name, sets, reps, doneDate?}]
  water: [],          // [{id, time, ml}]
  sleep: [],          // [{id, date, hours}]
  waterNormMl: 2000,
  sleepNormH: 8,
  theme: 'dark',
  notifications: false,
  vibe: true,
  drunkToday: {},
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('discipline_app_v1');
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return { ...structuredClone(defaultState), ...parsed };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- Утилиты ---------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const todayKey = () => new Date().toISOString().slice(0, 10);

function vibe() {
  if (state.vibe && navigator.vibrate) navigator.vibrate(10);
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function escapeAttr(s) {
  return String(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
}

/* ---------- Роутинг ---------- */
function switchScreen(name) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  $(`#screen-${name}`)?.classList.add('active');
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.screen === name));

  // Перезапуск stagger-анимаций
  const container = $(`#screen-${name}`);
  if (container) {
    const animEls = $$('.anim-fade-up', container);
    animEls.forEach(el => {
      el.style.animation = 'none';
      el.offsetHeight; // reflow
      el.style.animation = '';
    });
  }

  if (name === 'sleep') requestAnimationFrame(drawSleepChart);
  if (name === 'water') requestAnimationFrame(drawWaterChart);
  vibe();
}

$$('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
});

/* =========================================================
   РЕНДЕР СПИСКОВ
   ========================================================= */

const ICON_EDIT = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICON_DEL  = '<svg class="ic" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>';

function rowHTML(item, section) {
  const isDone = section === 'gym' ? item.doneDate === todayKey() : false;

  const actions = `
    <div class="row-actions">
      <button class="icon-btn edit" data-action="edit" data-section="${section}" data-id="${item.id}">${ICON_EDIT}</button>
      <button class="icon-btn del"  data-action="del"  data-section="${section}" data-id="${item.id}">${ICON_DEL}</button>
    </div>`;

  let content = '';
  let checkbox = '';

  if (section === 'gym') {
    checkbox = `<div class="row-checkbox" data-action="toggle-gym" data-id="${item.id}">${ICON_CHECK}</div>`;
    content = `<div>
      <div class="row-text">${escapeHTML(item.name)}</div>
      <div class="row-sub">${item.sets} × ${item.reps}</div>
    </div>`;
  } else if (section === 'home') {
    content = `<div class="row-text">${escapeHTML(item.text)}</div>`;
  } else if (section === 'water') {
    content = `<div>
      <div class="row-text">${escapeHTML(item.time)}</div>
      <div class="row-sub">${item.ml} мл</div>
    </div>`;
  } else if (section === 'sleep') {
    content = `<div>
      <div class="row-text">${formatDate(item.date)}</div>
      <div class="row-sub">${item.hours} ч</div>
    </div>`;
  }

  return `<div class="row ${isDone ? 'done' : ''}">
    <div class="row-main">${checkbox}${content}</div>
    ${actions}
  </div>`;
}

function renderList(section) {
  const el = $(`#${section}-list`);
  if (!el) return;
  const items = state[section] || [];
  if (!items.length) {
    el.innerHTML = `<div class="empty">Пока пусто — добавьте пункт</div>`;
    return;
  }
  el.innerHTML = items.map(i => rowHTML(i, section)).join('');
}

function renderAll() {
  ['home', 'gym', 'water', 'sleep'].forEach(renderList);
  renderSummary();
  renderWaterProgress();
  renderNorms();
  renderSleepStats();
  applyTheme();
}

/* ---------- Сводка дня ---------- */
function renderSummary() {
  const key = todayKey();
  const drunk = state.drunkToday[key] || 0;
  const goal = state.waterNormMl || 0;
  $('#sum-water').textContent = `${(drunk/1000).toFixed(1)} / ${(goal/1000).toFixed(1)} л`;

  const sleepRec = state.sleep.find(s => s.date === key);
  $('#sum-sleep').textContent = sleepRec ? `${sleepRec.hours} ч` : '— ч';

  const gymTotal = state.gym.length;
  const gymDone = state.gym.filter(g => g.doneDate === key).length;
  $('#sum-gym').textContent = `${gymDone} / ${gymTotal}`;
}

/* ---------- Прогресс воды ---------- */
function renderWaterProgress() {
  const key = todayKey();
  const drunk = state.drunkToday[key] || 0;
  const goal = state.waterNormMl || 0;
  
  $('#water-drunk').textContent = drunk;
  $('#water-goal').textContent = goal;
  const pct = goal ? Math.min(100, (drunk / goal) * 100) : 0;
  $('#water-bar').style.width = pct + '%';

  // Подсказка по времени
  const hint = $('#water-hint');
  if (goal && drunk < goal) {
    const now = new Date();
    const hoursLeft = Math.max(0, 22 - now.getHours()); 
    const remaining = goal - drunk;
    if (hoursLeft > 0) {
      hint.textContent = `Осталось ${remaining} мл (по ${Math.ceil(remaining/hoursLeft)} мл/час)`;
    } else {
      hint.textContent = `Осталось ${remaining} мл`;
    }
  } else if (drunk >= goal && goal > 0) {
    hint.textContent = `🎉 Норма выполнена!`;
  } else {
    hint.textContent = '';
  }
}

/* ---------- Прогресс зала ---------- */
function renderGymProgress() {
  const key = todayKey();
  const total = state.gym.length;
  const done = state.gym.filter(g => g.doneDate === key).length;
  $('#gym-progress-text').textContent = `${done} / ${total}`;
  const pct = total ? (done / total) * 100 : 0;
  $('#gym-bar').style.width = pct + '%';
}

/* ---------- Статистика сна ---------- */
function renderSleepStats() {
  const days = getLast7Days();
  const values = days.map(date => {
    const rec = state.sleep.filter(s => s.date === date);
    return rec.length ? rec[rec.length - 1].hours : 0;
  });
  
  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / 7;
  $('#sleep-avg').textContent = avg ? avg.toFixed(1) + ' ч' : '0';
  
  const norm = state.sleepNormH || 8;
  const deficit = Math.max(0, (norm * 7) - sum);
  $('#sleep-deficit').textContent = deficit ? deficit.toFixed(1) + ' ч' : '0';
}

function renderNorms() {
  $('#water-norm').textContent = state.waterNormMl
    ? (state.waterNormMl / 1000).toFixed(2).replace(/\.?0+$/, '') + ' л'
    : '— л';
  $('#sleep-norm').textContent = state.sleepNormH
    ? state.sleepNormH + ' ч'
    : '— ч';
}

/* =========================================================
   ДЕЙСТВИЯ СО СПИСКАМИ
   ========================================================= */

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, section, id } = btn.dataset;

  if (action === 'del') {
    const item = state[section].find(i => i.id === id);
    if (!item) return;
    if (section === 'water' && item.__counted) {
      const key = todayKey();
      state.drunkToday[key] = Math.max(0, (state.drunkToday[key] || 0) - item.ml);
    }
    state[section] = state[section].filter(i => i.id !== id);
    saveState();
    renderAll();
    vibe();
  } else if (action === 'edit') {
    openEditModal(section, id);
  } else if (action === 'toggle-gym') {
    const item = state.gym.find(i => i.id === id);
    if (!item) return;
    const key = todayKey();
    item.doneDate = (item.doneDate === key) ? null : key;
    saveState();
    renderAll();
    vibe();
  }
});

/* ---------- Быстрая вода ---------- */
$$('[data-quick-water]').forEach(btn => {
  btn.addEventListener('click', () => {
    const ml = parseInt(btn.dataset.quickWater, 10);
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    
    const newItem = { id: uid(), time, ml, __counted: true };
    state.water.push(newItem);
    
    const key = todayKey();
    state.drunkToday[key] = (state.drunkToday[key] || 0) + ml;
    
    saveState();
    renderAll();
    vibe();
  });
});

/* =========================================================
   МОДАЛЬНОЕ ОКНО
   ========================================================= */

const overlay = $('#modal-overlay');
const modalTitle = $('#modal-title');
const modalForm = $('#modal-form');
let modalMode = null;

function openModal(title, fieldsHTML, mode) {
  modalTitle.textContent = title;
  modalForm.innerHTML = fieldsHTML;
  modalMode = mode;
  overlay.classList.add('open');
}
function closeModal() {
  overlay.classList.remove('open');
  modalForm.innerHTML = '';
  modalMode = null;
}

$('#modal-cancel').addEventListener('click', closeModal);
overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

$('#modal-save').addEventListener('click', () => {
  if (!modalMode) return;
  const data = readFormValues();
  if (data === null) return;
  handleSave(modalMode, data);
  closeModal();
});

function readFormValues() {
  const vals = {};
  const inputs = $$('input, select', modalForm);
  for (const inp of inputs) {
    if (inp.required && !inp.value.trim()) {
      inp.focus();
      inp.style.borderColor = 'var(--danger)';
      return null;
    }
    vals[inp.name] = inp.type === 'number' ? parseFloat(inp.value) : inp.value;
  }
  return vals;
}

/* ---------- Формы ---------- */

function formHome(item) {
  return `
    <div class="field">
      <label>Пункт расписания</label>
      <input type="text" name="text" placeholder="Например: Тренировка в 18:00" required value="${item ? escapeAttr(item.text) : ''}">
    </div>`;
}

function formGym(item) {
  return `
    <div class="field">
      <label>Упражнение</label>
      <input type="text" name="name" placeholder="Например: Отжимания" required value="${item ? escapeAttr(item.name) : ''}">
    </div>
    <div class="field-row">
      <div class="field">
        <label>Подходы</label>
        <input type="number" name="sets" min="1" required value="${item ? item.sets : 3}">
      </div>
      <div class="field">
        <label>Повторы</label>
        <input type="number" name="reps" min="1" required value="${item ? item.reps : 10}">
      </div>
    </div>`;
}

function formWater(item) {
  return `
    <div class="field-row">
      <div class="field">
        <label>Время</label>
        <input type="time" name="time" required value="${item ? item.time : '08:00'}">
      </div>
      <div class="field">
        <label>Объём (мл)</label>
        <input type="number" name="ml" min="50" step="50" required value="${item ? item.ml : 250}">
      </div>
    </div>
    <p class="hint">Добавленный объём автоматически засчитывается в «выпито сегодня».</p>`;
}

function formSleep(item) {
  const today = new Date().toISOString().slice(0, 10);
  return `
    <div class="field-row">
      <div class="field">
        <label>Дата</label>
        <input type="date" name="date" required value="${item ? item.date : today}">
      </div>
      <div class="field">
        <label>Часов сна</label>
        <input type="number" name="hours" min="0" max="24" step="0.5" required value="${item ? item.hours : 8}">
      </div>
    </div>`;
}

function openAddModal(section) {
  const map = {
    home:  { title: 'Новый пункт',      form: formHome  },
    gym:   { title: 'Новое упражнение', form: formGym   },
    water: { title: 'Приём воды',       form: formWater },
    sleep: { title: 'Запись сна',       form: formSleep },
  };
  const cfg = map[section];
  if (!cfg) return;
  openModal(cfg.title, cfg.form(null), { section, type: 'add' });
}

function openEditModal(section, id) {
  const item = state[section].find(i => i.id === id);
  if (!item) return;
  const map = {
    home:  { title: 'Изменить пункт',   form: formHome  },
    gym:   { title: 'Изменить упражнение', form: formGym },
    water: { title: 'Изменить приём воды', form: formWater },
    sleep: { title: 'Изменить запись сна', form: formSleep },
  };
  const cfg = map[section];
  openModal(cfg.title, cfg.form(item), { section, type: 'edit', id });
}

$$('[data-add]').forEach(btn => {
  btn.addEventListener('click', () => {
    vibe();
    openAddModal(btn.dataset.add);
  });
});

/* ---------- Сохранение ---------- */
function handleSave(mode, data) {
  const { section, type, id } = mode;

  if (section === 'water') {
    const key = todayKey();
    const old = type === 'edit' ? state.water.find(i => i.id === id) : null;

    if (type === 'edit' && old && old.__counted) {
      state.drunkToday[key] = Math.max(0, (state.drunkToday[key] || 0) - old.ml);
    }
    const newItem = { id: id || uid(), time: data.time, ml: data.ml, __counted: true };
    state.drunkToday[key] = (state.drunkToday[key] || 0) + data.ml;

    if (type === 'edit') state.water = state.water.map(i => i.id === id ? newItem : i);
    else state.water.push(newItem);

  } else if (section === 'home') {
    const item = { id: id || uid(), text: data.text };
    if (type === 'edit') state.home = state.home.map(i => i.id === id ? item : i);
    else state.home.push(item);

  } else if (section === 'gym') {
    const old = type === 'edit' ? state.gym.find(i => i.id === id) : null;
    const item = { 
      id: id || uid(), 
      name: data.name, 
      sets: data.sets, 
      reps: data.reps,
      doneDate: old ? old.doneDate : null
    };
    if (type === 'edit') state.gym = state.gym.map(i => i.id === id ? item : i);
    else state.gym.push(item);

  } else if (section === 'sleep') {
    const item = { id: id || uid(), date: data.date, hours: data.hours };
    if (type === 'edit') state.sleep = state.sleep.map(i => i.id === id ? item : i);
    else state.sleep.push(item);
    state.sleep.sort((a, b) => a.date.localeCompare(b.date));
  }

  saveState();
  renderAll();
  vibe();
}

/* =========================================================
   РАСЧЁТ НОРМ
   ========================================================= */

$('#btn-calc-water').addEventListener('click', () => {
  openModal('Расчёт нормы воды', `
    <div class="field">
      <label>Вес (кг)</label>
      <input type="number" name="weight" min="30" max="200" step="0.1" required placeholder="70">
    </div>
    <div class="field">
      <label>Пол</label>
      <select name="sex">
        <option value="m">Мужской</option>
        <option value="f">Женский</option>
      </select>
    </div>
    <div class="field">
      <label>Активность</label>
      <select name="activity">
        <option value="1.0">Низкая</option>
        <option value="1.1" selected>Средняя</option>
        <option value="1.2">Высокая</option>
      </select>
    </div>
    <div class="field">
      <label>Климат</label>
      <select name="climate">
        <option value="1.0">Умеренный</option>
        <option value="1.1">Жаркий</option>
      </select>
    </div>
  `, { section: 'waterNorm', type: 'calc' });
});

$('#btn-calc-sleep').addEventListener('click', () => {
  openModal('Расчёт нормы сна', `
    <div class="field">
      <label>Возраст</label>
      <input type="number" name="age" min="10" max="100" required placeholder="25">
    </div>
    <div class="field">
      <label>Физическая активность</label>
      <select name="activity">
        <option value="0">Низкая</option>
        <option value="0.5" selected>Средняя</option>
        <option value="1">Высокая</option>
      </select>
    </div>
    <div class="field">
      <label>Уровень стресса</label>
      <select name="stress">
        <option value="0">Низкий</option>
        <option value="0.3" selected>Средний</option>
        <option value="0.5">Высокий</option>
      </select>
    </div>
  `, { section: 'sleepNorm', type: 'calc' });
});

const _origHandleSave = handleSave;
handleSave = function (mode, data) {
  if (mode.section === 'waterNorm') {
    const ml = Math.round(data.weight * 30 * parseFloat(data.activity) * parseFloat(data.climate) / 50) * 50;
    state.waterNormMl = ml;
    saveState();
    renderNorms();
    renderWaterProgress();
    renderSummary();
    vibe();
    return;
  }
  if (mode.section === 'sleepNorm') {
    let h;
    if (data.age < 18)      h = 9;
    else if (data.age < 65) h = 8;
    else                    h = 7.5;
    h += parseFloat(data.activity) * 0.3 + parseFloat(data.stress) * 0.3;
    state.sleepNormH = Math.round(h * 2) / 2;
    saveState();
    renderNorms();
    renderSleepStats();
    vibe();
    return;
  }
  return _origHandleSave(mode, data);
};

/* ---------- Калькулятор сна (лечь/встать) ---------- */
$('#btn-calc-wake').addEventListener('click', () => {
  const wakeTime = $('#wake-time').value;
  if (!wakeTime) return;
  
  const [h, m] = wakeTime.split(':').map(Number);
  const resultBox = $('#wake-result');
  
  const cycles = [6, 5, 4]; // 9ч, 7.5ч, 6ч
  resultBox.innerHTML = cycles.map(c => {
    const minsToFallAsleep = 15;
    const totalMins = c * 90 + minsToFallAsleep;
    let sleepH = h;
    let sleepM = m - totalMins;
    while (sleepM < 0) { sleepM += 60; sleepH -= 1; }
    while (sleepH < 0) { sleepH += 24; }
    
    const timeStr = `${String(sleepH).padStart(2, '0')}:${String(sleepM).padStart(2, '0')}`;
    return `<span class="calc-time-pill">${timeStr} (${c} циклов)</span>`;
  }).join('');
});

/* =========================================================
   ГРАФИКИ
   ========================================================= */

function getLast7Days() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function drawSleepChart() {
  const canvas = $('#sleep-chart');
  if (!canvas) return;
  const wrap = canvas.parentElement;
  const dpr = window.devicePixelRatio || 1;
  const W = wrap.clientWidth - 20;
  const H = wrap.clientHeight - 26;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const days = getLast7Days();
  const values = days.map(date => {
    const rec = state.sleep.filter(s => s.date === date);
    return rec.length ? rec[rec.length - 1].hours : 0;
  });

  drawLineChart(ctx, W, H, days, values, 'ч');
}

function drawWaterChart() {
  const canvas = $('#water-chart');
  if (!canvas) return;
  const wrap = canvas.parentElement;
  const dpr = window.devicePixelRatio || 1;
  const W = wrap.clientWidth - 20;
  const H = wrap.clientHeight - 26;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const days = getLast7Days();
  const values = days.map(date => state.drunkToday[date] || 0);
  
  drawLineChart(ctx, W, H, days, values, 'мл', true);
}

function drawLineChart(ctx, W, H, days, values, unit, isBar = false) {
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--accent').trim() || '#9aa0a6';
  const dim    = css.getPropertyValue('--text-dim').trim() || '#7d8494';
  const border = css.getPropertyValue('--border').trim() || '#3f4147';

  const padL = 32, padR = 8, padT = 10, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(unit === 'мл' ? 2000 : 12, ...values);

  // Сетка
  ctx.strokeStyle = border;
  ctx.fillStyle = dim;
  ctx.font = '10px sans-serif';
  ctx.lineWidth = 1;
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const y = padT + (plotH * i) / steps;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();
    const val = Math.round(maxVal - (maxVal * i) / steps);
    ctx.fillText(val, 2, y + 3);
  }

  const barW = plotW / days.length;
  const xFor = idx => padL + barW * (idx + 0.5);
  const yFor = v => padT + plotH - (v / maxVal) * plotH;

  if (isBar) {
    // Столбцы для воды
    values.forEach((v, i) => {
      const x = xFor(i) - (barW * 0.3);
      const y = yFor(v);
      const w = barW * 0.6;
      const h = padT + plotH - y;
      ctx.fillStyle = hexA(accent, 0.6);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, [4, 4, 0, 0]);
      ctx.fill();
    });
  } else {
    // Линия для сна
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, hexA(accent, 0.35));
    grad.addColorStop(1, hexA(accent, 0));
    ctx.beginPath();
    ctx.moveTo(xFor(0), yFor(values[0]));
    values.forEach((v, i) => ctx.lineTo(xFor(i), yFor(v)));
    ctx.lineTo(xFor(days.length - 1), padT + plotH);
    ctx.lineTo(xFor(0), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    values.forEach((v, i) => {
      const x = xFor(i), y = yFor(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    values.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(xFor(i), yFor(v), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = css.getPropertyValue('--bg-card').trim() || '#2b2d31';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  // Подписи X (дни)
  ctx.fillStyle = dim;
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  days.forEach((date, i) => {
    const d = new Date(date + 'T00:00:00');
    const label = d.toLocaleDateString('ru-RU', { weekday: 'short' });
    ctx.fillText(label, xFor(i), H - 6);
  });
  ctx.textAlign = 'start';
}

// Полифилл для roundRect если не поддерживается
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}

window.addEventListener('resize', () => {
  if ($('#screen-sleep').classList.contains('active')) drawSleepChart();
  if ($('#screen-water').classList.contains('active')) drawWaterChart();
});

/* =========================================================
   НАСТРОЙКИ
   ========================================================= */

function applyTheme() {
  document.body.classList.toggle('light', state.theme === 'light');
  $('#toggle-theme').checked = state.theme === 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.theme === 'light' ? '#e8eaed' : '#1e1f22');
  
  if ($('#screen-sleep').classList.contains('active')) drawSleepChart();
  if ($('#screen-water').classList.contains('active')) drawWaterChart();
}

$('#toggle-theme').addEventListener('change', e => {
  state.theme = e.target.checked ? 'dark' : 'light';
  saveState();
  applyTheme();
  vibe();
});

$('#toggle-notif').addEventListener('change', async e => {
  if (e.target.checked) {
    if (!('Notification' in window)) { e.target.checked = false; return; }
    const p = await Notification.requestPermission();
    if (p !== 'granted') { e.target.checked = false; return; }
    state.notifications = true;
  } else {
    state.notifications = false;
  }
  saveState();
  vibe();
});

$('#toggle-vibe').addEventListener('change', e => {
  state.vibe = e.target.checked;
  saveState();
});

$('#toggle-notif').checked = !!state.notifications;
$('#toggle-vibe').checked  = !!state.vibe;

/* ---------- Экспорт / импорт / сброс ---------- */
$('#btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `discipline-${todayKey()}.json`;
  a.click();
});

$('#btn-import').addEventListener('click', () => {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/json';
  inp.onchange = () => {
    const file = inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        state = { ...structuredClone(defaultState), ...data };
        saveState();
        renderAll();
        $('#toggle-notif').checked = !!state.notifications;
        $('#toggle-vibe').checked  = !!state.vibe;
        alert('Данные успешно импортированы');
      } catch {
        alert('Ошибка: некорректный JSON');
      }
    };
    reader.readAsText(file);
  };
  inp.click();
});

$('#btn-reset').addEventListener('click', () => {
  if (!confirm('Точно удалить все данные? Это необратимо.')) return;
  state = structuredClone(defaultState);
  saveState();
  renderAll();
  $('#toggle-notif').checked = false;
  $('#toggle-vibe').checked  = true;
  alert('Все данные сброшены');
});

/* =========================================================
   СТАРТ
   ========================================================= */

renderAll();
renderGymProgress();
switchScreen('home');