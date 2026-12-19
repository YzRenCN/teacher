/* =========================================================
   江都实验初中 · 初二教师资源整合 · 前端逻辑
   ========================================================= */

/* ---------- 小工具 ---------- */
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2400);
}

window.handleImgError = (img) => {
  const d = document.createElement('div');
  d.className = 'avatar-fallback';
  d.textContent = img.dataset.fallback || '师';
  img.replaceWith(d);
};

/* ---------- 解析数据 ---------- */
function parseTeachers(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((line) => {
      const p = line.split('|').map((s) => s.trim());
      const [name, gender, age, status, subject, classes, photo, location, bio] = p;
      return {
        name: name || '未知',
        gender: gender || '',
        age: Number(age) || null,
        status: status || '在职',
        subject: subject || '',
        classes: classes ? classes.split('/').map((s) => s.trim()).filter(Boolean) : [],
        photo: photo || '',
        location: location || '',
        bio: bio || '',
      };
    });
}

function parseCampus(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((line) => {
      const [building, floor, room, klass] = line.split('|').map((s) => s.trim());
      return { building, floor, room, klass: klass || '' };
    })
    .filter((c) => c.building && c.room);
}

/* ---------- 全局状态 ---------- */
const state = {
  teachers: [],
  campus: [],
  ratings: {},
  buildings: [],
  filter: {
    name: '',
    klass: '',
    subject: '',
    status: '',
    building: '',
    floor: '',
  },
};

/* ---------- 初始化 ---------- */
async function init() {
  try {
    const [tRes, cRes] = await Promise.all([
      fetch('data/teachers.txt', { cache: 'no-store' }),
      fetch('data/campus.txt', { cache: 'no-store' }),
    ]);
    if (!tRes.ok) throw new Error('teachers.txt 读取失败');
    state.teachers = parseTeachers(await tRes.text());
    state.campus = cRes.ok ? parseCampus(await cRes.text()) : [];
  } catch (e) {
    console.error(e);
    toast('数据加载失败，请检查 data 目录文件');
  }

  state.buildings = [...new Set(state.campus.map((c) => c.building))];
  if (state.buildings.length) state.filter.building = state.buildings[0];
  const floors = floorsOf(state.filter.building);
  if (floors.length) state.filter.floor = floors[0];

  buildFilterOptions();
  buildCampusUI();
  renderList();
  loadRatings();
  loadAmap();

  document.getElementById('stat-count').textContent =
    `共 ${state.teachers.length} 位老师 · ${state.campus.length} 个班级`;
}

function floorsOf(building) {
  return [...new Set(
    state.campus.filter((c) => c.building === building).map((c) => c.floor)
  )].sort((a, b) => Number(a) - Number(b));
}

/* ---------- 筛选下拉 ---------- */
function buildFilterOptions() {
  const classSet = new Set();
  state.teachers.forEach((t) => t.classes.forEach((c) => classSet.add(c)));
  state.campus.forEach((c) => c.klass && classSet.add(c.klass));

  const subjectSet = new Set(state.teachers.map((t) => t.subject).filter(Boolean));
  const statusSet = new Set(state.teachers.map((t) => t.status).filter(Boolean));

  const fill = (id, arr, label) => {
    const sel = document.getElementById(id);
    sel.innerHTML =
      `<option value="">${label}</option>` +
      arr.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  };

  fill('q-class', [...classSet].sort(), '全部班级');
  fill('q-subject', [...subjectSet].sort(), '全部学科');
  fill('q-status', [...statusSet].sort(), '全部状态');

  document.getElementById('q-class').addEventListener('change', (e) => {
    state.filter.klass = e.target.value;
    renderList();
  });
  document.getElementById('q-subject').addEventListener('change', (e) => {
    state.filter.subject = e.target.value;
    renderList();
  });
  document.getElementById('q-status').addEventListener('change', (e) => {
    state.filter.status = e.target.value;
    renderList();
  });

  let debounce;
  document.getElementById('q-name').addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.filter.name = e.target.value;
      renderList();
    }, 180);
  });

  document.getElementById('q-reset').addEventListener('click', () => {
    state.filter = {
      name: '', klass: '', subject: '', status: '',
      building: state.buildings[0] || '',
      floor: floorsOf(state.buildings[0] || '')[0] || '',
    };
    document.getElementById('q-name').value = '';
    document.getElementById('q-class').value = '';
    document.getElementById('q-subject').value = '';
    document.getElementById('q-status').value = '';
    buildCampusUI();
    renderList();
  });
}

/* ---------- 高德地图 ---------- */
function loadAmap() {
  const cfg = window.APP_CONFIG || {};
  const amap = cfg.amap || {};

  if (!amap.key || amap.key === 'YOUR_AMAP_KEY') {
    showMapFallback();
    return;
  }

  // JS API 2.0 需要先注入安全密钥配置
  window._AMapSecurityConfig = {
    securityJsCode: amap.securityCode || '',
  };

  const script = document.createElement('script');
  script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(amap.key)}`;
  script.onload = () => {
    try {
      initAmap(cfg);
    } catch (e) {
      console.error('高德地图初始化失败', e);
      showMapFallback();
    }
  };
  script.onerror = () => showMapFallback();
  document.head.appendChild(script);
}

function showMapFallback() {
  const el = document.getElementById('amap-fallback');
  if (el) el.hidden = false;
  const hint = document.getElementById('map-hint');
  if (hint && window.APP_CONFIG?.school?.name) {
    hint.textContent = window.APP_CONFIG.school.name;
  }
}

function initAmap(cfg) {
  const school = cfg.school || {};
  const map = new AMap.Map('amap', {
    zoom: cfg.amap.zoom || 17,
    center: [school.lng, school.lat],
    viewMode: '2D',
    mapStyle: 'amap://styles/normal',
  });

  const marker = new AMap.Marker({
    position: [school.lng, school.lat],
    title: school.name,
    map,
    label: {
      content: `<div class="amap-label">${esc(school.name)}</div>`,
      direction: 'top',
    },
  });

  const info = new AMap.InfoWindow({
    content: `<div style="padding:6px 10px;font-size:13px;line-height:1.5;">
      <b>${esc(school.name)}</b><br/>
      <span style="color:#6b7280;">初二 · 北楼 / 南楼</span>
    </div>`,
    offset: new AMap.Pixel(0, -34),
  });

  marker.on('click', () => info.open(map, marker));
  info.open(map, marker);

  // 加比例尺
  map.addControl(new AMap.Scale());
}

/* ---------- 楼层可视化 ---------- */
function buildCampusUI() {
  const bTabs = document.getElementById('building-tabs');
  bTabs.innerHTML = state.buildings
    .map(
      (b) =>
        `<button class="tab ${b === state.filter.building ? 'active' : ''}" data-building="${esc(b)}">${esc(b)}</button>`
    )
    .join('');

  const floors = floorsOf(state.filter.building);
  const fTabs = document.getElementById('floor-tabs');
  fTabs.innerHTML = floors
    .map(
      (f) =>
        `<button class="tab ${f === state.filter.floor ? 'active' : ''}" data-floor="${esc(f)}">${esc(f)} 层</button>`
    )
    .join('');

  renderRooms();
}

function renderRooms() {
  const rooms = state.campus
    .filter((c) => c.building === state.filter.building && c.floor === state.filter.floor)
    .sort((a, b) => String(a.room).localeCompare(String(b.room)));

  const box = document.getElementById('rooms');
  if (!rooms.length) {
    box.innerHTML = `<div class="room room-empty"><div class="room-name">暂无数据</div></div>`;
    return;
  }
  box.innerHTML = rooms
    .map(
      (r) => `
      <div class="room ${r.klass && r.klass === state.filter.klass ? 'active' : ''}"
           data-class="${esc(r.klass)}">
        <div class="room-no">${esc(r.room)}</div>
        <div class="room-name">${esc(r.klass || '—')}</div>
      </div>`
    )
    .join('');
}

document.addEventListener('click', (e) => {
  const bTab = e.target.closest('#building-tabs .tab');
  if (bTab) {
    state.filter.building = bTab.dataset.building;
    state.filter.floor = floorsOf(state.filter.building)[0] || '';
    buildCampusUI();
    return;
  }
  const fTab = e.target.closest('#floor-tabs .tab');
  if (fTab) {
    state.filter.floor = fTab.dataset.floor;
    buildCampusUI();
    return;
  }
  const room = e.target.closest('.room');
  if (room && !room.classList.contains('room-empty')) {
    const k = room.dataset.class;
    if (k) {
      state.filter.klass = state.filter.klass === k ? '' : k;
      document.getElementById('q-class').value = state.filter.klass;
      buildCampusUI();
      renderList();
    }
    return;
  }
  const chip = e.target.closest('.chip');
  if (chip) {
    state.filter.klass = chip.dataset.class;
    document.getElementById('q-class').value = state.filter.klass;
    buildCampusUI();
    renderList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const fchip = e.target.closest('.f-chip');
  if (fchip) {
    const key = fchip.dataset.key;
    state.filter[key] = '';
    if (key === 'klass') document.getElementById('q-class').value = '';
    if (key === 'subject') document.getElementById('q-subject').value = '';
    if (key === 'status') document.getElementById('q-status').value = '';
    if (key === 'name') document.getElementById('q-name').value = '';
    buildCampusUI();
    renderList();
  }
});

/* ---------- 渲染列表 ---------- */
function renderList() {
  const f = state.filter;
  const kw = f.name.trim().toLowerCase();

  const list = state.teachers.filter((t) => {
    if (kw) {
      const hay = `${t.name} ${t.subject} ${t.bio} ${t.location}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    if (f.klass && !t.classes.includes(f.klass)) return false;
    if (f.subject && t.subject !== f.subject) return false;
    if (f.status && t.status !== f.status) return false;
    return true;
  });

  document.getElementById('list-count').textContent =
    `显示 ${list.length} / ${state.teachers.length} 位`;

  renderActiveFilters();

  const box = document.getElementById('teacher-list');
  box.innerHTML = list.length
    ? list.map(teacherCard).join('')
    : `<p class="empty">没有匹配的老师，试试调整筛选条件</p>`;

  renderRatings();
}

function renderActiveFilters() {
  const f = state.filter;
  const items = [];
  if (f.name) items.push({ key: 'name', label: `关键词：${f.name}` });
  if (f.klass) items.push({ key: 'klass', label: `班级：${f.klass}` });
  if (f.subject) items.push({ key: 'subject', label: `学科：${f.subject}` });
  if (f.status) items.push({ key: 'status', label: `状态：${f.status}` });

  document.getElementById('active-filters').innerHTML = items
    .map(
      (i) =>
        `<span class="f-chip" data-key="${i.key}">${esc(i.label)} <b>✕</b></span>`
    )
    .join('');
}

function teacherCard(t) {
  const photoHtml = t.photo
    ? `<img src="photos/${esc(t.photo)}" alt="${esc(t.name)}" loading="lazy"
            data-fallback="${esc(t.name[0] || '师')}" onerror="handleImgError(this)" />`
    : `<div class="avatar-fallback">${esc(t.name[0] || '师')}</div>`;

  const classesHtml = t.classes.length
    ? `<div class="classes">${t.classes
        .map((c) => `<button class="chip" data-class="${esc(c)}">${esc(c)}</button>`)
        .join('')}</div>`
    : '';

  return `
  <article class="t-card" data-name="${esc(t.name)}">
    <div class="t-photo">${photoHtml}</div>
    <div class="t-body">
      <h3>${esc(t.name)}
        <span class="tag status-${esc(t.status)}">${esc(t.status || '未知')}</span>
      </h3>
      <p class="meta">${esc(t.gender || '—')} · ${t.age ? t.age + ' 岁' : '年龄未填'} · ${esc(t.subject || '学科未填')}</p>
      ${classesHtml}
      <p class="loc">📍 ${esc(t.location || '位置未填写')}</p>
      ${t.bio ? `<p class="bio">${esc(t.bio)}</p>` : ''}
      <div class="rating" data-name="${esc(t.name)}">
        <div class="stars">
          ${[1, 2, 3, 4, 5].map((n) => `<span class="star" data-score="${n}">★</span>`).join('')}
        </div>
        <span class="rating-text">暂无评分</span>
      </div>
    </div>
  </article>`;
}

/* ---------- 评分 ---------- */
async function loadRatings() {
  try {
    const res = await fetch('/api/ratings');
    if (!res.ok) return;
    state.ratings = await res.json();
    renderRatings();
  } catch { /* KV 未绑定则静默 */ }
}

function renderRatings() {
  document.querySelectorAll('.rating').forEach((box) => {
    const name = box.dataset.name;
    const r = state.ratings[name] || { avg: 0, count: 0 };
    const filled = Math.round(r.avg || 0);
    box.querySelectorAll('.star').forEach((s, i) => {
      s.classList.toggle('on', i < filled);
    });
    box.querySelector('.rating-text').textContent = r.count
      ? `${Number(r.avg).toFixed(1)} 分 · ${r.count} 人评`
      : '暂无评分';
  });
}

async function submitRating(name, score) {
  try {
    const res = await fetch('/api/rate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      toast('评分已提交，感谢反馈');
      loadRatings();
    } else {
      toast(data.error || '评分失败，请稍后再试');
    }
  } catch {
    toast('网络异常，评分未提交');
  }
}

document.getElementById('teacher-list').addEventListener('mouseover', (e) => {
  const star = e.target.closest('.star');
  if (!star) return;
  const box = star.closest('.rating');
  const n = Number(star.dataset.score);
  box.querySelectorAll('.star').forEach((s, i) => s.classList.toggle('hover', i < n));
});
document.getElementById('teacher-list').addEventListener('mouseout', (e) => {
  const star = e.target.closest('.star');
  if (!star) return;
  star.closest('.rating').querySelectorAll('.star').forEach((s) => s.classList.remove('hover'));
});
document.getElementById('teacher-list').addEventListener('click', (e) => {
  const star = e.target.closest('.star');
  if (star) {
    const name = star.closest('.rating').dataset.name;
    submitRating(name, Number(star.dataset.score));
  }
});

/* ---------- 提交弹窗 ---------- */
const modal = document.getElementById('submit-modal');
document.getElementById('open-submit').addEventListener('click', () => { modal.hidden = false; });
document.getElementById('close-submit').addEventListener('click', () => { modal.hidden = true; });
document.getElementById('cancel-submit').addEventListener('click', () => { modal.hidden = true; });
modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });

document.getElementById('submit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const payload = Object.fromEntries(fd.entries());
  if (!payload.name?.trim()) return toast('请填写姓名');

  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true;
  btn.textContent = '提交中…';

  try {
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      toast('提交成功，管理员审核后会更新到页面');
      form.reset();
      modal.hidden = true;
    } else {
      toast(data.error || '提交失败');
    }
  } catch {
    toast('网络异常，请稍后再试');
  } finally {
    btn.disabled = false;
    btn.textContent = '提交';
  }
});

/* ---------- 启动 ---------- */
init();