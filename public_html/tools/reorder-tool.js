// ── Asset path helper (tool está en tools/, assets en ../) ─────────────────
function assetPath(src) {
  if (!src || src.startsWith('http') || src.startsWith('data:') || src.startsWith('../')) return src;
  return '../' + src;
}

// ── State ────────────────────────────────────────────────────────────────────

const state = {
  'brand-collection':   { handle: null, data: null, dirty: false, key: 'tiles' },
  'featured-projects':  { handle: null, data: null, dirty: false, key: 'featuredProjects' },
  'product-design':     { handle: null, data: null, dirty: false, key: 'productDesign' },
  'general':            { handle: null, data: null, dirty: false, key: 'texts' },
};

let activeTab = 'brand-collection';
let selectedIdx = null;
let dirHandle = null;
let generalLoadedFromDir = false;
let imgCatalog = { backgrounds: [], logos: [], visuals: [], videos: [], productDesign: [] };
let dragSrc = null;

const SVG_EYE = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
const SVG_EYE_CLOSED = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
const SVG_TRASH = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;
const SVG_DRAG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/></svg>`;

const FILE_MAP = {
  'brand-collection':   'brand-collection.json',
  'featured-projects':  'featured-projects.json',
  'product-design':     'product-design.json',
  'general':            'general.json',
};

const FILE_DIR = {
  'brand-collection':   'data',
  'featured-projects':  'data',
  'product-design':     'data',
  'general':            'data',
};

async function getFileHandleFromDir(root, tab, create = false) {
  const subdir = FILE_DIR[tab];
  const filename = FILE_MAP[tab];
  if (subdir) {
    const dirH = await root.getDirectoryHandle(subdir, { create });
    return dirH.getFileHandle(filename, { create });
  }
  return root.getFileHandle(filename, { create });
}

// ── IndexedDB ────────────────────────────────────────────────────────────────

function openDB() {
  return new Promise((res, rej) => {
    const req = indexedDB.open('reorder-tool', 2);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
    };
    req.onsuccess = e => res(e.target.result);
    req.onerror = e => rej(e.target.error);
  });
}

async function dbPut(key, val) {
  const db = await openDB();
  const tx = db.transaction('handles', 'readwrite');
  tx.objectStore('handles').put(val, key);
}

async function dbGet(key) {
  const db = await openDB();
  return new Promise(res => {
    const tx = db.transaction('handles', 'readonly');
    const req = tx.objectStore('handles').get(key);
    req.onsuccess = e => res(e.target.result || null);
    req.onerror = () => res(null);
  });
}

// ── Directory picker ─────────────────────────────────────────────────────────

document.getElementById('btn-open-dir').addEventListener('click', pickDir);

async function pickDir() {
  if (!window.showDirectoryPicker) { toast('Usá Chrome o Edge.', 'error'); return; }
  try {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    await initFromDir(handle);
    await dbPut('dir', handle);
  } catch(e) {
    if (e.name !== 'AbortError') toast('Error: ' + e.message, 'error');
  }
}

async function initFromDir(handle) {
  dirHandle = handle;
  await buildImgCatalog(handle);
  await loadAllJSONs(handle);
  toast('Carpeta cargada', 'success');
}

async function loadAllJSONs(root) {
  for (const [tab, filename] of Object.entries(FILE_MAP)) {
    try {
      const fileHandle = await getFileHandleFromDir(root, tab);
      const file = await fileHandle.getFile();
      const parsed = JSON.parse(await file.text());
      state[tab].handle = fileHandle;
      state[tab].data = parsed;
      state[tab].dirty = false;
      if (tab === 'general') generalLoadedFromDir = true;
      document.querySelector('[data-tab="' + tab + '"]').classList.remove('not-loaded');
    } catch(e) {
      console.warn('No se pudo cargar', filename, e);
    }
  }
  updateCounts();
  renderGrid(activeTab);
}

function updateCounts() {
  const map = { 'brand-collection': 'count-bc', 'featured-projects': 'count-fp', 'product-design': 'count-pd', 'general': 'count-general' };
  for (const [tab, id] of Object.entries(map)) {
    const s = state[tab];
    const el = document.getElementById(id);
    if (s.data) {
      if (tab !== 'general') {
        el.textContent = (s.data[s.key] || []).length;
      }
      document.querySelector('[data-tab="' + tab + '"]').classList.remove('not-loaded');
    }
  }
}

// ── Image catalog ─────────────────────────────────────────────────────────────

async function walkDir(handle, path) {
  const IMG = new Set(['.webp','.png','.jpg','.jpeg','.svg','.gif']);
  const VID = new Set(['.mp4','.webm']);
  for await (const [name, entry] of handle.entries()) {
    if (entry.kind === 'directory') {
      await walkDir(entry, path + '/' + name);
    } else {
      const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
      const full = path + '/' + name;
      if (VID.has(ext)) { imgCatalog.videos.push(full); }
      else if (IMG.has(ext)) {
        if (path.includes('/brands/backgrounds')) imgCatalog.backgrounds.push(full);
        else if (path.includes('/brands/logos')) imgCatalog.logos.push(full);
        else if (path.includes('/product')) imgCatalog.productDesign.push(full);
        else imgCatalog.visuals.push(full);
      }
    }
  }
}

async function buildImgCatalog(root) {
  imgCatalog = { backgrounds: [], logos: [], visuals: [], videos: [], productDesign: [] };
  try {
    const imgDir = await root.getDirectoryHandle('img');
    await walkDir(imgDir, 'img');
  } catch(e) { console.warn('No se encontró img/', e); }
  Object.keys(imgCatalog).forEach(k => imgCatalog[k].sort((a, b) => a.split('/').pop().localeCompare(b.split('/').pop())));
}

function imgsForProject(projectId) {
  if (!projectId) return imgCatalog.productDesign;
  const prefix = 'img/product/' + projectId + '/';
  const filtered = imgCatalog.productDesign.filter(img => img.startsWith(prefix));
  return filtered.length > 0 ? filtered : imgCatalog.productDesign;
}

// ── Restore on load ───────────────────────────────────────────────────────────

window.addEventListener('load', async () => {
  console.log('LOAD fired, dirHandle:', dirHandle);
  if (dirHandle) return;
  const saved = await dbGet('dir');
  if (!saved) return;
  try {
    const perm = await saved.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') { await initFromDir(saved); }
    else {
      document.getElementById('btn-open-dir').textContent = 'Reconectar carpeta';
    }
  } catch(e) { /* ignorar */ }
});

// ── Tabs ──────────────────────────────────────────────────────────────────────

const workspaceEl = document.querySelector('.workspace');

function setWorkspaceSplit(split) {
  workspaceEl.classList.toggle('workspace--split', split);
}

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.panel-wrap').forEach(p => p.classList.remove('active'));
    document.getElementById('panel-' + activeTab).classList.add('active');
    const isGeneral = activeTab === 'general';
    document.getElementById('editor-panel').style.display = isGeneral ? 'none' : '';
    workspaceEl.classList.toggle('workspace--general', isGeneral);
    setWorkspaceSplit(!isGeneral && (activeTab === 'featured-projects' || activeTab === 'product-design'));
    closePanel();
    renderGrid(activeTab);
    updateSaveBtn();
  });
});

// Aplicar estado inicial según pestaña activa
setWorkspaceSplit(activeTab === 'featured-projects' || activeTab === 'product-design');

// ── Save ──────────────────────────────────────────────────────────────────────

document.getElementById('btn-save').addEventListener('click', saveAll);

async function saveAll() {
  if (dirHandle) {
    const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      const req = await dirHandle.requestPermission({ mode: 'readwrite' });
      if (req !== 'granted') { toast('Permiso denegado. Reabrí la carpeta.', 'error'); return 0; }
    }
  }
  let saved = 0;
  for (const [tab, s] of Object.entries(state)) {
    if (!s.dirty || !s.data) continue;
    try {
      let handle = s.handle;
      if (!handle && dirHandle) {
        try {
          handle = await getFileHandleFromDir(dirHandle, tab, true);
          s.handle = handle;
        } catch(e) {
          toast('No se pudo crear ' + FILE_MAP[tab] + ' en la carpeta: ' + e.message, 'error');
        }
      }
      if (!handle) continue;
      if (tab !== 'general' && Array.isArray(s.data[s.key])) {
        s.data[s.key].forEach((item, i) => { item.order = i + 1; });
      }
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(s.data, null, 2) + '\n');
      await writable.close();
      s.dirty = false;
      saved++;
    } catch(e) {
      toast('Error guardando ' + FILE_MAP[tab] + ': ' + e.message, 'error');
    }
  }
  if (saved) { updateSaveBtn(); toast('Guardado', 'success'); }
  return saved;
}

function markDirty() {
  state[activeTab].dirty = true;
  updateSaveBtn();
}

function updateSaveBtn() {
  const anyDirty = Object.values(state).some(s => s.dirty);
  const anyLoaded = Object.values(state).some(s => s.handle);
  const btn = document.getElementById('btn-save');
  const status = document.getElementById('save-status');
  btn.disabled = !anyLoaded;
  if (!anyLoaded) { status.textContent = ''; status.className = 'save-status'; }
  else if (anyDirty) { status.textContent = '● cambios sin guardar'; status.className = 'save-status unsaved'; }
  else { status.textContent = '✓ guardado'; status.className = 'save-status'; }
}

// ── WebP Conversion ──────────────────────────────────────────────────

document.getElementById('btn-convert-webp').addEventListener('click', convertWebP);

let conversionOverlay = null;

async function convertWebP() {
  let images = [];
  if (dirHandle) {
    try {
      images = await findImages(await dirHandle.getDirectoryHandle('img'), 'img');
    } catch(e) { /* img/ no existe bajo dirHandle */ }
    if (images.length === 0) {
      try {
        images = await findImages(await dirHandle.getDirectoryHandle('public_html'), 'public_html');
      } catch(e) { /* public_html no existe bajo dirHandle */ }
    }
  }
  showConversionPopup(images);
}

async function findImages(dir, basePath) {
  const images = [];
  for await (const [name, entry] of dir.entries()) {
    const relPath = basePath ? basePath + '/' + name : name;
    if (entry.kind === 'directory') {
      images.push(...await findImages(entry, relPath));
    } else {
      const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
      if (['.png', '.jpg', '.jpeg'].includes(ext)) {
        images.push([entry, relPath]);
      }
    }
  }
  return images;
}

async function imageToWebP(fileHandle, opts = {}) {
  const { lossless = true, quality = 85, maxWidth = 0, doResize = false } = opts;
  const file = await fileHandle.getFile();
  return imageToWebPFromFile(file, opts);
}

async function imageToWebPFromFile(file, opts = {}) {
  const { lossless = true, quality = 85, maxWidth = 0, doResize = false } = opts;
  const url = URL.createObjectURL(file);

  const img = new Image();
  img.src = url;
  await new Promise(resolve => img.onload = resolve);

  let w = img.naturalWidth, h = img.naturalHeight;
  if (doResize && maxWidth > 0 && w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }

  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);

  const q = lossless ? 1.0 : quality / 100;
  const webpBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', q));
  URL.revokeObjectURL(url);
  return webpBlob;
}

async function estimateWebP(fileHandle, opts) {
  return imageToWebP(fileHandle, opts);
}

async function updateJsonReferences(conversions) {
  const ok = conversions.filter(c => c.ok);
  if (ok.length === 0) return;

  const pathMap = new Map();
  for (const c of ok) {
    pathMap.set(c.original, c.webp);
  }

  for (const [tab, filename] of Object.entries(FILE_MAP)) {
    const s = state[tab];
    if (!s.data || !s.handle) continue;

    replacePathsInObject(s.data, pathMap);

    const writable = await s.handle.createWritable();
    await writable.write(JSON.stringify(s.data, null, 2) + '\n');
    await writable.close();
    s.dirty = true;
  }
}

function replacePathsInObject(obj, pathMap) {
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      replacePathsInObject(obj[i], pathMap);
    }
  } else if (obj && typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (typeof val === 'string') {
        for (const [original, webp] of pathMap) {
          if (val === original) {
            obj[key] = webp;
            break;
          }
        }
      } else if (val && typeof val === 'object') {
        replacePathsInObject(val, pathMap);
      }
    }
  }
}

async function showConversionPopup(images) {
  if (conversionOverlay) document.body.removeChild(conversionOverlay);

  const overlay = document.createElement('div');
  overlay.className = 'webp-overlay';
  conversionOverlay = overlay;
  overlay.onclick = (e) => { if (e.target === overlay) { document.body.removeChild(overlay); conversionOverlay = null; } };

  const modal = document.createElement('div');
  modal.className = 'webp-modal';

  // ── Title ──
  const title = document.createElement('h2');
  title.textContent = 'Convertir imágenes a WebP';
  title.className = 'webp-modal__title';

  // ── Settings bar ──
  const settings = document.createElement('div');
  settings.className = 'webp-settings';
  settings.innerHTML = `
    <div class="webp-setting">
      <label>Max width (px)</label>
      <input type="number" id="wt-maxWidth" value="1600" min="100" max="8000" step="100">
    </div>
    <div class="webp-setting">
      <label>Quality (lossy)</label>
      <input type="number" id="wt-quality" value="85" min="1" max="100" disabled>
    </div>
    <div class="webp-setting webp-setting--toggle">
      <label class="webp-toggle-label">
        <label class="toggle"><input type="checkbox" id="wt-lossless" checked><span class="toggle-slider"></span></label>
        Lossless
      </label>
    </div>
    <div class="webp-setting webp-setting--toggle">
      <label class="webp-toggle-label">
        <label class="toggle"><input type="checkbox" id="wt-resize"><span class="toggle-slider"></span></label>
        Resize si supera max width
      </label>
    </div>
    <button type="button" class="btn" id="wt-estimate" style="display:none">Estimar</button>
  `;

  // ── Drop zone ──
  const dropZone = document.createElement('div');
  dropZone.className = 'webp-drop-zone';
  dropZone.innerHTML = `<span>Arrastrá imágenes acá para agregar</span><input type="file" multiple accept="image/*" style="display:none">`;
  const fileInput = dropZone.querySelector('input');
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('webp-drop-zone--over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('webp-drop-zone--over'));
  dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('webp-drop-zone--over'); addExternalFiles(e.dataTransfer.files); });
  fileInput.addEventListener('change', e => addExternalFiles(e.target.files));

  // ── Subtitle ──
  const subtitle = document.createElement('p');
  subtitle.className = 'webp-modal__subtitle';

  // ── Progress bar ──
  const progressWrap = document.createElement('div');
  progressWrap.className = 'webp-progress';
  progressWrap.style.display = 'none';
  progressWrap.innerHTML = '<div class="webp-progress__fill" id="wt-progress-fill" style="width:0%"></div>';

  // ── Table ──
  // Cada entrada: { handle: FileSystemFileHandle|null, file: File|null, relPath: string, external: bool }
  // handle = FileSystemFileHandle para archivos del árbol
  // file   = File object para archivos externos (drag & drop)
  const queue = images.map(([handle, relPath]) => ({ handle, file: null, relPath, external: false }));
  const rowEls = {}; // keyed by relPath

  const tableWrap = document.createElement('div');
  tableWrap.className = 'webp-table-wrap';
  tableWrap.style.display = 'none';
  const table = document.createElement('table');
  table.className = 'webp-table';
  table.innerHTML = '<thead><tr>' +
    '<th class="webp-table__th webp-table__th--center webp-table__th--w40">Nº</th>' +
    '<th class="webp-table__th webp-table__th--left">Imagen</th>' +
    '<th class="webp-table__th webp-table__th--center webp-table__th--w60">Fuente</th>' +
    '<th class="webp-table__th webp-table__th--right webp-table__th--w80">Original</th>' +
    '<th class="webp-table__th webp-table__th--right webp-table__th--w80">Estimado</th>' +
    '<th class="webp-table__th webp-table__th--center webp-table__th--w70">Ahorro</th>' +
    '<th class="webp-table__th webp-table__th--center webp-table__th--w100">Estado</th>' +
    '</tr></thead><tbody id="wt-tbody"></tbody>';
  tableWrap.appendChild(table);

  const addRow = async (entry) => {
    const tbody = table.querySelector('#wt-tbody');
    const idx = queue.indexOf(entry) + 1;
    const beforeSize = entry.external
      ? entry.file.size
      : await entry.handle.getFile().then(f => f.size);
    entry.beforeSize = beforeSize;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="webp-table__td-num">${idx}</td>
      <td class="webp-table__td-name">${entry.relPath}</td>
      <td class="webp-table__td-status"><span class="webp-source-badge ${entry.external ? 'webp-source--ext' : 'webp-source--tree'}">${entry.external ? 'externo' : 'árbol'}</span></td>
      <td class="webp-table__td-size">${fmtKB(beforeSize)}</td>
      <td class="webp-table__td-size wt-est">—</td>
      <td class="webp-table__td-status wt-saving">—</td>
      <td class="webp-table__td-status"><span class="webp-status--pending">Pendiente</span></td>
    `;
    tbody.appendChild(tr);
    rowEls[entry.relPath] = {
      tr,
      estCell: tr.querySelector('.wt-est'),
      savingCell: tr.querySelector('.wt-saving'),
      statusCell: tr.querySelectorAll('td')[6],
      beforeSize
    };
  };

  const updateSubtitle = () => {
    const n = queue.length;
    subtitle.textContent = n + ' imagen' + (n !== 1 ? 'es' : '') + ' en cola.';
    tableWrap.style.display = n ? 'block' : 'none';
  };

  // Render filas iniciales
  for (const entry of queue) await addRow(entry);
  updateSubtitle();

  // Agregar archivos externos
  const addExternalFiles = async (fileList) => {
    const newEntries = [];
    for (const f of fileList) {
      if (!f.type.startsWith('image/')) continue;
      if (queue.find(e => e.relPath === f.name && e.beforeSize === f.size)) continue;
      const entry = { handle: null, file: f, relPath: f.name, external: true };
      queue.push(entry);
      await addRow(entry);
      newEntries.push(entry);
    }
    updateSubtitle();
    if (newEntries.length) runEstimate(newEntries);
  };

  // ── Buttons ──
  const btnContainer = document.createElement('div');
  btnContainer.className = 'webp-btn-container';

  const btnClose = document.createElement('button');
  btnClose.type = 'button'; btnClose.textContent = 'Cerrar'; btnClose.className = 'btn';
  btnClose.onclick = () => { document.body.removeChild(overlay); conversionOverlay = null; };

  const btnConvert = document.createElement('button');
  btnConvert.type = 'button'; btnConvert.textContent = 'Convertir'; btnConvert.className = 'btn btn-primary';

  btnContainer.appendChild(btnConvert);
  btnContainer.appendChild(btnClose);

  modal.appendChild(title);
  modal.appendChild(settings);
  modal.appendChild(dropZone);
  modal.appendChild(subtitle);
  modal.appendChild(progressWrap);
  modal.appendChild(tableWrap);
  modal.appendChild(btnContainer);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // ── Helpers ──
  const getOpts = () => ({
    lossless: modal.querySelector('#wt-lossless').checked,
    quality: parseInt(modal.querySelector('#wt-quality').value) || 85,
    maxWidth: parseInt(modal.querySelector('#wt-maxWidth').value) || 1600,
    doResize: modal.querySelector('#wt-resize').checked
  });

  // Convierte usando FileHandle o File object según origen
  const convertEntry = async (entry, opts) => {
    if (entry.external) return imageToWebPFromFile(entry.file, opts);
    return imageToWebP(entry.handle, opts);
  };

  const runEstimate = async (entries) => {
    const opts = getOpts();
    for (const entry of entries) {
      const row = rowEls[entry.relPath];
      if (!row) continue;
      try {
        const blob = await convertEntry(entry, opts);
        if (!blob) continue;
        const saving = row.beforeSize - blob.size;
        const pct = Math.round(saving / row.beforeSize * 100);
        row.estCell.textContent = fmtKB(blob.size);
        row.savingCell.innerHTML = `<span class="webp-saving ${saving >= 0 ? 'webp-saving--pos' : 'webp-saving--neg'}">${saving >= 0 ? '-' : '+'}${Math.abs(pct)}%</span>`;
      } catch(e) { row.estCell.textContent = 'Error'; }
    }
  };

  let estimateTimer = null;
  const scheduleEstimate = () => { clearTimeout(estimateTimer); estimateTimer = setTimeout(() => runEstimate(queue), 400); };

  modal.querySelector('#wt-lossless').addEventListener('change', e => {
    modal.querySelector('#wt-quality').disabled = e.target.checked;
    if (queue.length) runEstimate(queue);
  });
  modal.querySelector('#wt-quality').addEventListener('input', () => { if (queue.length) scheduleEstimate(); });
  modal.querySelector('#wt-maxWidth').addEventListener('input', () => { if (queue.length) scheduleEstimate(); });
  modal.querySelector('#wt-resize').addEventListener('change', () => { if (queue.length) runEstimate(queue); });

  modal.querySelector('#wt-estimate').addEventListener('click', async () => {
    const btn = modal.querySelector('#wt-estimate');
    btn.disabled = true; btn.textContent = 'Estimando…';
    await runEstimate(queue);
    btn.disabled = false; btn.textContent = 'Estimar';
  });

  // Estimación automática al abrir
  if (queue.length) runEstimate(queue);

  // ── Convert ──
  btnConvert.onclick = async () => {
    btnConvert.disabled = true; btnClose.disabled = true;
    progressWrap.style.display = 'block';
    const fill = modal.querySelector('#wt-progress-fill');
    const opts = getOpts();
    const results = [];
    let doneCount = 0, errorCount = 0;

    for (let idx = 0; idx < queue.length; idx++) {
      const entry = queue[idx];
      const row = rowEls[entry.relPath];
      fill.style.width = (idx / queue.length * 100) + '%';
      row.statusCell.innerHTML = '<span class="webp-status--converting">🔄 Convirtiendo…</span>';
      row.tr.classList.add('webp-row--converting');

      try {
        const webpBlob = await convertEntry(entry, opts);
        if (!webpBlob || webpBlob.size === 0) throw new Error('toBlob devolvió null o vacío');

        if (entry.external) {
          // Archivo externo: descargar
          const baseName = entry.relPath.replace(/\.[^.]+$/, '');
          const a = document.createElement('a');
          a.href = URL.createObjectURL(webpBlob);
          a.download = baseName + '.webp';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        } else {
          // Archivo del árbol: escribir a disco
          const webpPath = entry.relPath.replace(/\.(png|jpg|jpeg)$/i, '.webp');
          const parts = webpPath.split('/');
          let parentHandle = dirHandle;
          for (let i = 0; i < parts.length - 1; i++) {
            parentHandle = await parentHandle.getDirectoryHandle(parts[i], { create: true });
          }
          const webpHandle = await parentHandle.getFileHandle(parts[parts.length - 1], { create: true });
          const writable = await webpHandle.createWritable();
          await writable.write(webpBlob);
          await writable.close();
          results.push({ original: entry.relPath, webp: webpPath, before: entry.beforeSize, after: webpBlob.size, ok: true });
        }

        const saving = entry.beforeSize - webpBlob.size;
        const pct = Math.round(saving / entry.beforeSize * 100);
        row.estCell.textContent = fmtKB(webpBlob.size);
        row.savingCell.innerHTML = `<span class="webp-saving ${saving >= 0 ? 'webp-saving--pos' : 'webp-saving--neg'}">${saving >= 0 ? '-' : '+'}${Math.abs(pct)}%</span>`;
        doneCount++;
        row.statusCell.innerHTML = '<span class="webp-status--done">✓ Hecho</span>';
        row.tr.classList.remove('webp-row--converting');
        row.tr.classList.add('webp-row--done');
      } catch (e) {
        if (!entry.external) results.push({ original: entry.relPath, error: e.message, ok: false });
        errorCount++;
        row.statusCell.innerHTML = '<span class="webp-status--error">⚠ Error</span>';
        row.tr.classList.remove('webp-row--converting');
        row.tr.classList.add('webp-row--error');
        console.error('Error convirtiendo', entry.relPath, e);
      }
    }

    fill.style.width = '100%';
    if (results.length > 0) await updateJsonReferences(results);

    btnConvert.textContent = errorCount > 0 ? 'Finalizado con errores' : 'Finalizado';
    btnClose.disabled = false;
    btnClose.focus();
    toast(`${doneCount} convertida${doneCount !== 1 ? 's' : ''}${errorCount > 0 ? ', ' + errorCount + ' error' + (errorCount !== 1 ? 'es' : '') : ''}`, errorCount > 0 ? 'error' : 'success');
  };
}

function fmtKB(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return Math.round(bytes / 1024) + ' KB';
}

// ── Render grid ───────────────────────────────────────────────────────────────

function renderGrid(tab) {
  const wrap = document.getElementById('panel-' + tab);
  const s = state[tab];

  // General tab: render form siempre, incluso si aún no hay datos cargados
  if (tab === 'general') {
    if (!s.data) {
      s.data = { texts: {}, resources: {} };
    }
    wrap.innerHTML = '';
    wrap.appendChild(buildGeneralForm(s.data));
    return;
  }

  if (!s.data) {
    wrap.innerHTML = '<div class="empty-state"><div class="icon">◆</div><p>Abrí la carpeta <strong>public_html/</strong> para empezar.</p></div>';
    return;
  }

  const items = s.data[s.key] || [];

  const hint = document.createElement('p');
  hint.className = 'grid-hint';
  hint.textContent = 'Arrastrá para reordenar · click para editar · ' + items.length + ' tiles';

  const grid = document.createElement('div');
  grid.className = 'cards-grid';

  items.forEach((item, i) => grid.appendChild(makeCard(item, i, tab)));

  const addCard = document.createElement('div');
  addCard.className = 'card card-add';
  addCard.innerHTML = '<span>+</span>';
  addCard.addEventListener('click', () => addNewItem(tab));
  grid.appendChild(addCard);

  wrap.innerHTML = '';
  wrap.appendChild(hint);
  wrap.appendChild(grid);
}

function makeCard(item, idx, tab) {
  const card = document.createElement('div');
  card.className = 'card';
  if (item.enabled === false) card.classList.add('card-disabled');
  card.draggable = true;
  card.dataset.tab = tab;
  card.dataset.idx = idx;
  if (idx === selectedIdx) card.classList.add('selected');

  const bg = document.createElement('div');
  bg.className = 'card-bg';
  const bgSrc = item.bgImage || '';
  const logoSrc = item.src || '';
  if (bgSrc && !bgSrc.endsWith('.mp4')) {
    bg.style.backgroundImage = 'url(' + assetPath(bgSrc) + ')';
  } else if (!bgSrc && item.bgColor) {
    bg.style.backgroundColor = item.bgColor;
  }
  card.appendChild(bg);

  if (!bgSrc && !logoSrc) {
    const ph = document.createElement('div');
    ph.className = 'card-placeholder';
    ph.textContent = '◆';
    card.appendChild(ph);
  }

  const logoWrap = document.createElement('div');
  logoWrap.className = 'card-logo-wrap';
  if (!logoSrc) logoWrap.classList.add('card-logo-wrap--hidden');
  const logoImg = document.createElement('img');
  logoImg.src = logoSrc ? assetPath(logoSrc) : '';
  logoImg.className = 'card-logo-img';
  logoWrap.appendChild(logoImg);
  card.appendChild(logoWrap);

  const order = document.createElement('div');
  order.className = 'card-order';
  order.textContent = idx + 1;
  card.appendChild(order);

  const info = document.createElement('div');
  info.className = 'card-info';
  const name = document.createElement('div');
  name.className = 'card-name';
  name.textContent = getItemName(item);
  const meta = document.createElement('div');
  meta.className = 'card-meta';
  meta.textContent = getItemMeta(item, tab);
  info.appendChild(name);
  info.appendChild(meta);
  card.appendChild(info);

  const actions = document.createElement('div');
  actions.className = 'card-actions';

  const eyeBtn = document.createElement('button');
  eyeBtn.className = 'card-action-btn card-eye' + (item.enabled === false ? ' eye-closed' : '');
  eyeBtn.title = item.enabled === false ? 'No publicado' : 'Publicado';
  eyeBtn.innerHTML = item.enabled === false ? SVG_EYE_CLOSED : SVG_EYE;
  eyeBtn.addEventListener('click', async e => {
    e.stopPropagation();
    const nowEnabled = item.enabled !== false;
    item.enabled = !nowEnabled;
    markDirty();
    const saved = await saveAll();
    if (saved > 0) {
      eyeBtn.innerHTML = item.enabled ? SVG_EYE : SVG_EYE_CLOSED;
      eyeBtn.title = item.enabled ? 'Publicado' : 'No publicado';
      eyeBtn.classList.toggle('eye-closed', !item.enabled);
      card.classList.toggle('card-disabled', !item.enabled);
    } else {
      item.enabled = nowEnabled;
      markDirty();
      toast('No se pudo guardar. Reintentá o verificá el permiso de la carpeta.', 'error');
    }
  });

  const trashBtn = document.createElement('button');
  trashBtn.className = 'card-action-btn card-trash';
  trashBtn.title = 'Eliminar tile';
  trashBtn.innerHTML = SVG_TRASH;
  trashBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (!confirm('¿Eliminar este tile?')) return;
    const t = card.dataset.tab;
    const i = parseInt(card.dataset.idx);
    state[t].data[state[t].key].splice(i, 1);
    if (selectedIdx === i) closePanel();
    selectedIdx = null;
    markDirty();
    renderGrid(t);
    updateCounts();
  });

  actions.appendChild(eyeBtn);
  actions.appendChild(trashBtn);
  card.appendChild(actions);

  card.addEventListener('click', (e) => {
    if (card.classList.contains('dragging')) return;
    selectedIdx = idx;
    document.querySelectorAll('.card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    openPanel(item, idx, tab);
  });

  card.addEventListener('dragstart', onDragStart);
  card.addEventListener('dragover', onDragOver);
  card.addEventListener('dragleave', onDragLeave);
  card.addEventListener('drop', onDrop);
  card.addEventListener('dragend', onDragEnd);

  return card;
}

function getItemName(item) {
  return item.label?.name || item.label?.es?.name || item.alt || item.title?.es || '—';
}

function getItemMeta(item, tab) {
  if (tab === 'product-design') return item.subtitle?.es || item.year || '';
  return [item.workType || item.title?.es || '', item.year || ''].filter(Boolean).join(' · ');
}

// ── Drag & Drop ───────────────────────────────────────────────────────────────

function onDragStart(e) {
  dragSrc = this;
  setTimeout(() => this.classList.add('dragging'), 0);
  e.dataTransfer.effectAllowed = 'move';
}
function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  if (this !== dragSrc) this.classList.add('drag-over');
}
function onDragLeave() { this.classList.remove('drag-over'); }
function onDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-over');
  if (this === dragSrc) return;
  const from = parseInt(dragSrc.dataset.idx);
  const to = parseInt(this.dataset.idx);
  const items = state[activeTab].data[state[activeTab].key];
  const [moved] = items.splice(from, 1);
  items.splice(to, 0, moved);
  selectedIdx = null;
  closePanel();
  markDirty();
  renderGrid(activeTab);
  updateCounts();
}
function onDragEnd() {
  document.querySelectorAll('.card').forEach(c => c.classList.remove('dragging', 'drag-over'));
}

// ── Editor Panel ──────────────────────────────────────────────────────────────

document.getElementById('grid-area').addEventListener('click', e => {
  if (document.getElementById('editor-panel').classList.contains('open') && !e.target.closest('.card')) closePanel();
});

function closePanel() {
  document.getElementById('panel-body').innerHTML = '';
  document.getElementById('panel-title').textContent = 'Seleccioná un tile para editar';
  document.querySelectorAll('.card').forEach(c => c.classList.remove('selected'));
  selectedIdx = null;
}

function openPanel(item, idx, tab) {
  const title = document.getElementById('panel-title');
  const body = document.getElementById('panel-body');
  title.textContent = getItemName(item) || 'Tile ' + (idx + 1);
  body.innerHTML = '';
  if (tab === 'brand-collection') body.appendChild(buildBCForm(item, idx));
  else if (tab === 'featured-projects') body.appendChild(buildBDForm(item, idx));
  else body.appendChild(buildPDForm(item, idx));
}

function onChange(item, key, value) {
  item[key] = value;
  markDirty();
}

function onChangeRoot(item, key, value) {
  item[key] = value;
  markDirty();
  updateCardFromItem(item);
}

function updateCardFromItem(item) {
  const card = document.querySelector('.card.selected');
  if (!card) return;
  const nameEl = card.querySelector('.card-name');
  if (nameEl) nameEl.textContent = getItemName(item);
  const bgEl = card.querySelector('.card-bg');
  if (bgEl) {
    if (item.bgImage) {
      bgEl.style.backgroundImage = 'url(' + assetPath(item.bgImage) + ')';
      bgEl.style.backgroundColor = '';
    } else if (item.bgColor) {
      bgEl.style.backgroundImage = '';
      bgEl.style.backgroundColor = item.bgColor;
    } else {
      bgEl.style.backgroundImage = '';
      bgEl.style.backgroundColor = '';
    }
  }
  const logoWrap = card.querySelector('.card-logo-wrap');
  if (logoWrap) {
    if (item.src) {
      logoWrap.style.display = 'flex';
      const img = logoWrap.querySelector('img');
      if (img) img.src = assetPath(item.src);
    } else {
      logoWrap.style.display = 'none';
    }
  }
}

// ── Field builders ────────────────────────────────────────────────────────────

function field(label, input, hint) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  if (hint) {
    const help = document.createElement('span');
    help.className = 'field-help';
    help.textContent = '?';
    const tip = document.createElement('span');
    tip.className = 'tooltip';
    tip.textContent = hint;
    help.appendChild(tip);
    lbl.appendChild(help);
  }
  wrap.appendChild(lbl);
  wrap.appendChild(input);
  return wrap;
}

function textInput(item, key, label, placeholder, hint, changeFn) {
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.value = item[key] || '';
  if (placeholder) inp.placeholder = placeholder;
  inp.addEventListener('input', () => (changeFn || onChange)(item, key, inp.value));
  return field(label, inp, hint);
}

function textareaInput(item, key, label, placeholder, hint, rows, changeFn) {
  const hlWrap = makeHlWrap(
    () => item[key] || '',
    v => { (changeFn || onChange)(item, key, v); },
    rows || 3,
    placeholder
  );
  return field(label, hlWrap, hint);
}

// Dos campos (es / en) que juntos ocupan el ancho de un solo campo.
// item es ya el objeto { es, en }; cada input escribe su propia clave.
function timelineBilingualField(timeline, label, hint) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  if (hint) {
    const help = document.createElement('span');
    help.className = 'field-help';
    help.textContent = '?';
    const tip = document.createElement('span');
    tip.className = 'tooltip';
    tip.textContent = hint;
    help.appendChild(tip);
    lbl.appendChild(help);
  }
  const fields = document.createElement('div');
  fields.className = 'field-bilingual';
  const inEs = document.createElement('input');
  inEs.type = 'text';
  inEs.value = timeline.es || '';
  inEs.placeholder = 'Español';
  inEs.ariaLabel = 'Duración (español)';
  inEs.addEventListener('input', () => onChange(timeline, 'es', inEs.value));
  const inEn = document.createElement('input');
  inEn.type = 'text';
  inEn.value = timeline.en || '';
  inEn.placeholder = 'Inglés';
  inEn.ariaLabel = 'Duration (English)';
  inEn.addEventListener('input', () => onChange(timeline, 'en', inEn.value));
  fields.appendChild(inEs);
  fields.appendChild(inEn);
  wrap.appendChild(lbl);
  wrap.appendChild(fields);
  return wrap;
}

function numberInput(item, key, label, hint, changeFn) {
  const control = document.createElement('div');
  control.className = 'number-spinner';

  const btnMinus = document.createElement('button');
  btnMinus.type = 'button';
  btnMinus.className = 'number-spinner__btn';
  btnMinus.textContent = '−';

  const inp = document.createElement('input');
  inp.type = 'number';
  inp.value = item[key] || 0;
  inp.addEventListener('input', () => (changeFn || onChange)(item, key, parseFloat(inp.value) || 0));

  const btnPlus = document.createElement('button');
  btnPlus.type = 'button';
  btnPlus.className = 'number-spinner__btn';
  btnPlus.textContent = '+';

  control.appendChild(btnMinus);
  control.appendChild(inp);
  control.appendChild(btnPlus);

  btnMinus.addEventListener('click', () => {
    const step = parseFloat(inp.step) || 1;
    const min = parseFloat(inp.min) || 0;
    let v = parseFloat(inp.value) || min;
    v = Math.max(min, v - step);
    inp.value = v;
    (changeFn || onChange)(item, key, v);
  });

  btnPlus.addEventListener('click', () => {
    const step = parseFloat(inp.step) || 1;
    const max = parseFloat(inp.max) || Infinity;
    let v = parseFloat(inp.value) || 0;
    v = Math.min(max, v + step);
    inp.value = v;
    (changeFn || onChange)(item, key, v);
  });

  return field(label, control, hint);
}

let _toggleId = 0;

function toggle(item, key, label, hint) {
  const wrap = document.createElement('div');
  wrap.className = 'field';

  const row = document.createElement('div');
  row.className = 'toggle-inline';

  const tog = document.createElement('label');
  tog.className = 'toggle';
  const inp = document.createElement('input');
  inp.type = 'checkbox';
  inp.id = 'toggle-' + (++_toggleId);
  inp.checked = !!item[key];
  inp.addEventListener('change', () => { onChange(item, key, inp.checked); });
  const slider = document.createElement('span');
  slider.className = 'toggle-slider';
  tog.appendChild(inp);
  tog.appendChild(slider);
  row.appendChild(tog);

  const lbl = document.createElement('label');
  lbl.className = 'toggle-inline__label';
  lbl.htmlFor = inp.id;
  lbl.textContent = label;
  if (hint) {
    const help = document.createElement('span');
    help.className = 'field-help';
    help.textContent = '?';
    const tip = document.createElement('span');
    tip.className = 'tooltip';
    tip.textContent = hint;
    help.appendChild(tip);
    lbl.appendChild(document.createTextNode(' '));
    lbl.appendChild(help);
  }
  row.appendChild(lbl);

  wrap.appendChild(row);
  return wrap;
}

function imgPicker(item, key, label, catalog, rootItem, hint) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  if (hint) {
    const help = document.createElement('span');
    help.className = 'field-help';
    help.textContent = '?';
    const tip = document.createElement('span');
    tip.className = 'tooltip';
    tip.textContent = hint;
    help.appendChild(tip);
    lbl.appendChild(help);
  }
  wrap.appendChild(lbl);

  const picker = document.createElement('div');
  picker.className = 'img-picker';

  const preview = document.createElement('div');
  preview.className = 'img-preview';
  updatePreview(preview, item[key]);

  const row = document.createElement('div');
  row.className = 'img-picker-row';

  const sel = document.createElement('select');
  const emptyOpt = document.createElement('option');
  emptyOpt.value = '';
  emptyOpt.textContent = '— ninguna —';
  sel.appendChild(emptyOpt);
  catalog.forEach(path => {
    const opt = document.createElement('option');
    opt.value = path;
    opt.textContent = path.split('/').pop();
    opt.selected = path === item[key];
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => {
    item[key] = sel.value;
    markDirty();
    updatePreview(preview, sel.value);
    // solo actualizar card si es el item raíz
    if (!rootItem) updateCardFromItem(item);
  });

  const clearBtn = document.createElement('button');
  clearBtn.className = 'btn btn-sm';
  clearBtn.textContent = '✕';
  clearBtn.addEventListener('click', () => {
    sel.value = '';
    item[key] = '';
    markDirty();
    updatePreview(preview, '');
    if (!rootItem) updateCardFromItem(item);
  });

  row.appendChild(sel);
  row.appendChild(clearBtn);
  picker.appendChild(row);
  picker.appendChild(preview);
  wrap.appendChild(picker);
  return wrap;
}

function updatePreview(el, src) {
  el.innerHTML = '';
  el.style.backgroundImage = '';
  if (!src) { el.textContent = 'sin imagen'; return; }
  if (src.endsWith('.mp4') || src.endsWith('.webm')) {
    el.textContent = '▶ ' + src.split('/').pop();
    return;
  }
  const img = document.createElement('img');
  img.src = assetPath(src);
  el.appendChild(img);
}

function i18nField(item, key, label) {
  const wrap = document.createElement('div');
  wrap.className = 'field-group';
  const title = document.createElement('div');
  title.className = 'field-group-title';
  title.textContent = label;
  wrap.appendChild(title);
  if (!item[key]) item[key] = { es: '', en: '' };

  const fieldsWrap = document.createElement('div');
  fieldsWrap.className = 'field-group__fields--fixed';

  ['es', 'en'].forEach(lang => {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = item[key][lang] || '';
    inp.placeholder = lang.toUpperCase();
    inp.addEventListener('input', () => { item[key][lang] = inp.value; markDirty(); });
    const f = document.createElement('div');
    f.className = 'field';
    const lbl = document.createElement('label');
    lbl.textContent = lang.toUpperCase();
    f.appendChild(lbl);
    f.appendChild(inp);
    fieldsWrap.appendChild(f);
  });
  wrap.appendChild(fieldsWrap);
  return wrap;
}

function tagsField(item) {
  const wrap = document.createElement('div');
  wrap.className = 'field-group';
  const title = document.createElement('div');
  title.className = 'field-group-title';
  title.textContent = 'Tags';
  wrap.appendChild(title);
  if (!item.tag) item.tag = { es: [], en: [] };

  ['es', 'en'].forEach(lang => {
    const lbl = document.createElement('label');
    lbl.className = 'field';
    lbl.style.marginBottom = '4px';
    lbl.textContent = lang.toUpperCase();
    wrap.appendChild(lbl);

    const list = document.createElement('div');
    list.className = 'tags-list';
    const renderTags = () => {
      list.innerHTML = '';
      (item.tag[lang] || []).forEach((tag, i) => {
        const chip = document.createElement('div');
        chip.className = 'tag-chip';
        chip.textContent = tag;
        const del = document.createElement('button');
        del.textContent = '×';
        del.addEventListener('click', () => {
          item.tag[lang].splice(i, 1);
          markDirty();
          renderTags();
        });
        chip.appendChild(del);
        list.appendChild(chip);
      });
    };
    renderTags();

    const addRow = document.createElement('div');
    addRow.className = 'tag-add-row';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Nuevo tag...';
    const addBtn = document.createElement('button');
    addBtn.className = 'btn btn-sm';
    addBtn.textContent = '+';
    addBtn.addEventListener('click', () => {
      const val = inp.value.trim();
      if (!val) return;
      if (!item.tag[lang]) item.tag[lang] = [];
      item.tag[lang].push(val);
      inp.value = '';
      markDirty();
      renderTags();
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') addBtn.click(); });
    addRow.appendChild(inp);
    addRow.appendChild(addBtn);
    wrap.appendChild(list);
    wrap.appendChild(addRow);
  });
  return wrap;
}

function sectionTitle(text) {
  const el = document.createElement('div');
  el.className = 'field-group-title';
  el.textContent = text;
  return el;
}

function group(title, ...children) {
  const wrap = document.createElement('div');
  wrap.className = 'field-group';
  // Supportar opciones: { twoCols: true|'fixed' }
  // true = responsive, 'fixed' = 2 columnas fijas en todos los breakpoints
  const opts = children.length && typeof children[children.length - 1] === 'object' && !children[children.length - 1].tagName
    ? children.pop()
    : {};

  wrap.appendChild(sectionTitle(title));

  if (opts.twoCols) {
    const fieldsWrap = document.createElement('div');
    fieldsWrap.className = opts.twoCols === 'fixed' ? 'field-group__fields--fixed' : 'field-group__fields';
    children.forEach(c => c && fieldsWrap.appendChild(c));
    wrap.appendChild(fieldsWrap);
  } else {
    children.forEach(c => c && wrap.appendChild(c));
  }
  return wrap;
}

// ── HL textarea helper ──────────────────────────────────────────────────────

function makeHlWrap(getValue, setValue, rows, placeholder, taClass) {
  const ta = document.createElement('textarea');
  if (taClass) ta.className = taClass;
  ta.value = getValue();
  ta.rows = rows || 4;
  if (placeholder) ta.placeholder = placeholder;
  const back = document.createElement('div');
  back.className = 'hl-back';
  function syncBack() {
    back.innerHTML = ta.value
      .replace(/&/g, '&amp;')
      .replace(/</g, '\x00L').replace(/>/g, '\x00G')
      .replace(/\x00L(\/?)([a-zA-Z][a-zA-Z0-9]*)([^\x00]*)\x00G/g, (_, slash, tag, rest) => {
        const attrs = rest.replace(/([ \t][a-zA-Z][\w-]*)(?:(=)("[^"]*"|'[^']*'|[^\s\x00]*))?/g,
          (m, name, eq, v) => eq ? `<span class="ha">${name}</span>=<span class="hv">${v}</span>` : `<span class="ha">${name}</span>`);
        return `<span class="ht">&lt;${slash}${tag}${attrs}&gt;</span>`;
      })
      .replace(/\x00L/g, '&lt;').replace(/\x00G/g, '&gt;') + '\n';
    back.scrollTop = ta.scrollTop;
  }
  ta.addEventListener('input', () => { setValue(ta.value); markDirty(); syncBack(); });
  ta.addEventListener('scroll', () => { back.scrollTop = ta.scrollTop; });
  syncBack();
  requestAnimationFrame(syncBack);
  const hlWrap = document.createElement('div');
  hlWrap.className = 'hl-wrap';
  hlWrap.appendChild(back);
  hlWrap.appendChild(ta);
  return hlWrap;
}

// ── General tab form ────────────────────────────────────────────────────────

function buildGeneralForm(data) {
  const frag = document.createDocumentFragment();
  const texts = data.texts || {};
  const resources = data.resources || {};

  // Asegurar claves de texto con estructura bilingüe
  ['intro', 'featuredProjectsIntro', 'productDesignIntro', 'brandCollection', 'featuredProjects', 'productDesign', 'whatsapp', 'linkedin', 'cv'].forEach(key => {
    if (!texts[key]) texts[key] = { es: '', en: '' };
  });
  if (texts.langES === undefined) texts.langES = 'es';
  if (texts.langEN === undefined) texts.langEN = 'en';

  // Asegurar estructura de footerQuotes
  if (!texts.footerQuotes) texts.footerQuotes = {};
  ['brand-collection', 'featured-projects', 'product-design'].forEach(cat => {
    if (!texts.footerQuotes[cat]) texts.footerQuotes[cat] = [];
  });

  // Asegurar claves de recursos
  if (!resources.logo) resources.logo = '';
  if (!resources.favicon) resources.favicon = '';
  if (!resources.primaryColor) resources.primaryColor = '#FF7518';

  // Helper: campo bilingüe (input) como .field con ES|EN lado a lado
  function biInput(obj, key, label, hideLangLabels, fullWidth = false, hint) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    if (hint) {
      const help = document.createElement('span');
      help.className = 'field-help';
      help.textContent = '?';
      const tip = document.createElement('span');
      tip.className = 'tooltip';
      tip.textContent = hint;
      help.appendChild(tip);
      lbl.appendChild(help);
    }
    wrap.appendChild(lbl);
    const fields = document.createElement('div');
    fields.className = 'field-group__fields--fixed' + (fullWidth ? ' bi-full' : '');
    ['es', 'en'].forEach(lang => {
      const f = document.createElement('div');
      f.className = 'field';
      if (!hideLangLabels) {
        const fl = document.createElement('label');
        fl.textContent = lang.toUpperCase();
        f.appendChild(fl);
      }
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = obj[key]?.[lang] || '';
      inp.placeholder = lang.toUpperCase();
      inp.addEventListener('input', () => { obj[key][lang] = inp.value; markDirty(); });
      f.appendChild(inp);
      fields.appendChild(f);
    });
    wrap.appendChild(fields);
    return wrap;
  }

  // Helper: campo bilingüe (textarea) como .field con ES|EN lado a lado
  function biTextarea(obj, key, label, rows, hint) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    if (hint) {
      const help = document.createElement('span');
      help.className = 'field-help';
      help.textContent = '?';
      const tip = document.createElement('span');
      tip.className = 'tooltip';
      tip.textContent = hint;
      help.appendChild(tip);
      lbl.appendChild(help);
    }
    wrap.appendChild(lbl);
    const row = document.createElement('div');
    row.className = 'bi-row';
    ['es', 'en'].forEach(lang => {
      row.appendChild(makeHlWrap(
        () => obj[key]?.[lang] || '',
        v => { obj[key][lang] = v; },
        rows,
        lang.toUpperCase(),
        'bi-input'
      ));
    });
    wrap.appendChild(row);
    return wrap;
  }

  // ── Grupo 1: Recursos generales ──
  const g3 = group('Recursos generales',
    imgPicker(resources, 'logo', 'Logo principal', imgCatalog.logos, false, 'Logo del sitio (sidebar, móvil).'),
    textInput(resources, 'favicon', 'Favicon', '', 'Ruta del favicon del sitio.'),
    textInput(resources, 'primaryColor', 'Color primario', '#FF7518', 'Color del tema (botones, acentos).'),
    { twoCols: true },
  );
  g3.classList.add('panel');
  frag.appendChild(g3);

  // ── Grupo 2: Enlaces y CV ──
  // Input único para enlaces (mismo valor en es y en)
  function linkInput(obj, key, label, placeholder, hint) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    if (hint) {
      const help = document.createElement('span');
      help.className = 'field-help';
      help.textContent = '?';
      const tip = document.createElement('span');
      tip.className = 'tooltip';
      tip.textContent = hint;
      help.appendChild(tip);
      lbl.appendChild(help);
    }
    wrap.appendChild(lbl);
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = obj[key]?.es || obj[key]?.en || '';
    inp.placeholder = placeholder || 'Link';
    inp.addEventListener('input', () => {
      const val = inp.value;
      obj[key].es = val;
      obj[key].en = val;
      markDirty();
    });
    wrap.appendChild(inp);
    return wrap;
  }

  const g2 = group('Enlaces y CV',
    linkInput(texts, 'whatsapp', 'WhatsApp', 'Enlace WhatsApp', 'URL completa del chat de WhatsApp. Ej: https://wa.me/549...'),
    linkInput(texts, 'linkedin', 'LinkedIn', 'Enlace LinkedIn', 'URL del perfil de LinkedIn.'),
    biInput(texts, 'cv', 'CV', true, true, 'Ruta al PDF del CV. Puede variar por idioma (es/en).'),
    { twoCols: 'fixed' },
  );
  g2.classList.add('panel');
  frag.appendChild(g2);

  // ── Grupo 3: Textos principales ──
  const g1 = group('Textos principales',
    biTextarea(texts, 'intro', 'Intro (página de inicio)', 5, 'Texto de presentación que aparece en la página principal, debajo del nombre.'),
    biTextarea(texts, 'featuredProjectsIntro', 'Intro – Featured Projects', 3, 'Texto introductorio del tab Featured Projects.'),
    biTextarea(texts, 'productDesignIntro', 'Intro – Product Design', 3, 'Texto introductorio del tab Product Design.'),
  );
  g1.classList.add('panel');

  // ── Grupo: Navegación ──
  const gNav = group('Navegación',
    biInput(texts, 'brandCollection', 'Brand Collection', true, false, 'Etiqueta del tab Brand Collection en la navegación.'),
    biInput(texts, 'featuredProjects', 'Featured Projects', true, false, 'Etiqueta del tab Featured Projects en la navegación.'),
    biInput(texts, 'productDesign', 'Product Design', true, false, 'Etiqueta del tab Product Design en la navegación.'),
  );
  gNav.classList.add('panel');

  // Row: Navegación (1/3) + Textos principales (2/3) lado a lado
  const row = document.createElement('div');
  row.className = 'general-row';
  row.appendChild(gNav);
  row.appendChild(g1);
  frag.appendChild(row);

  // ── Grupo: Footer ──
  const gFooter = group('Quotes');
  gFooter.classList.add('panel');

  const footerFieldsWrap = document.createElement('div');
  footerFieldsWrap.className = 'field-group__fields field-group__fields--three-col';

  ['brand-collection', 'featured-projects', 'product-design'].forEach((cat) => {
    const quotes = texts.footerQuotes[cat] || [];
    quotes.forEach((q) => {

      // Entrada: Autor y Frase en el mismo grupo visual
      const entry = document.createElement('div');
      entry.className = 'footer-entry';

      // Autor (único, no varía por idioma)
      const aWrap = document.createElement('div');
      aWrap.className = 'field';
      const aLabel = document.createElement('label');
      aLabel.textContent = 'Autor';
      aWrap.appendChild(aLabel);
      const aTa = document.createElement('input');
      aTa.type = 'text';
      aTa.className = 'bi-input';
      aTa.value = q && q.author ? q.author : '';
      aTa.placeholder = 'Autor';
      aTa.addEventListener('input', () => {
        if (!q) return;
        q.author = aTa.value;
        markDirty();
      });
      aWrap.appendChild(aTa);
      entry.appendChild(aWrap);

      // Frase (es/en)
      const qWrap = document.createElement('div');
      qWrap.className = 'field';
      const qLabel = document.createElement('label');
      qLabel.textContent = 'Frase';
      qWrap.appendChild(qLabel);
      const qRow = document.createElement('div');
      qRow.className = 'bi-row';
      ['es', 'en'].forEach((lang) => {
        qRow.appendChild(makeHlWrap(
          () => (q && q[lang] && q[lang].quote) || '',
          v => { if (!q) return; if (!q[lang]) q[lang] = {}; q[lang].quote = v; },
          2, lang.toUpperCase(), 'bi-input'
        ));
      });
      qWrap.appendChild(qRow);
      entry.appendChild(qWrap);

      footerFieldsWrap.appendChild(entry);
    });
  });

  gFooter.appendChild(footerFieldsWrap);
  frag.appendChild(gFooter);

  return frag;
}

// ── Brand Collection form ───────────────────────────────────────────────────────

function buildBCForm(item, idx) {
  const frag = document.createDocumentFragment();
  const bgImgs = [...imgCatalog.backgrounds, ...imgCatalog.videos].sort((a, b) => a.split('/').pop().localeCompare(b.split('/').pop()));

  frag.appendChild(group('General',
    textInput(item, 'year', 'Año', '', 'Año del proyecto. Aparece en el hover overlay.', onChangeRoot),
    textInput(item, 'project', 'Project ID', '', 'Si está definido, el tile es clickeable y navega a project.html?p=ID.'),
    textInput(item, 'projectLink', 'Project link', '', 'URL directa. Activa la flecha ↗ en el hover overlay.'),
  ));

  // Bajada / subtítulo (i18n)
  if (typeof item.subtitle === 'string') item.subtitle = { es: item.subtitle, en: item.subtitle || '' };
  if (!item.subtitle) item.subtitle = { es: '', en: '' };
  frag.appendChild(group('Bajada',
    textInput(item.subtitle, 'es', 'Español', '', 'Bajada / subtítulo en español. Aparece debajo del nombre del proyecto.'),
    textInput(item.subtitle, 'en', 'Inglés', '', 'Bajada / subtítulo en inglés. Aparece debajo del nombre del proyecto.'),
    { twoCols: 'fixed' },
  ));

  frag.appendChild(group('Tamaño',
    (() => {
      const sel = document.createElement('select');
      ['tile-xl', 'tile'].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = v; o.selected = item.size === v;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChangeRoot(item, 'size', sel.value));
      return field('Size', sel, 'Altura del tile. tile-xl es más alto.');
    })(),
    (() => {
      const sel = document.createElement('select');
      [4, 6, 8].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = 'span ' + v; o.selected = item.span === v;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChangeRoot(item, 'span', parseInt(sel.value)));
      return field('Span', sel, 'Ancho en columnas. 4 = mitad, 6 = dos tercios, 8 = completo.');
    })(),
  ));

  frag.appendChild(group('Fondo',
    textInput(item, 'bgColor', 'BG color', '#1a1a2e', 'Color de fondo cuando no hay bgImage. Acepta hex, rgb() o var(--variable).'),
    imgPicker(item, 'bgImage', 'Background image', bgImgs, false, 'Imagen de fondo del tile.'),
    imgPicker(item, 'bgVideo', 'Background video', imgCatalog.videos, false, 'Video en loop. Reemplaza bgImage si está definido.'),
    toggle(item, 'overlay', 'Overlay negro', 'Aplica un overlay negro sobre el fondo (imagen, video o color).'),
    (() => {
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = 0; inp.max = 100; inp.step = 1;
      inp.value = item.overlayOpacity ?? 50;
      inp.style.width = '100%';
      const val = document.createElement('span');
      val.textContent = inp.value + '%';
      val.className = 'field-value';
      inp.addEventListener('input', () => { val.textContent = inp.value + '%'; onChange(item, 'overlayOpacity', parseInt(inp.value)); });
      const wrap = document.createElement('div');
      wrap.className = 'field';
      const lbl = document.createElement('label');
      lbl.textContent = 'Overlay opacidad';
      const row = document.createElement('div');
      row.className = 'field-row';
      row.appendChild(inp);
      row.appendChild(val);
      wrap.appendChild(lbl);
      wrap.appendChild(row);
      return wrap;
    })(),
    textInput(item, 'bgPosition', 'BG position', 'center', 'Posición CSS del fondo. Ej: center, top, 50% 20%.'),
  ));

  frag.appendChild(group('Logo principal',
    imgPicker(item, 'src', 'Logo src', imgCatalog.logos, false, 'Logo principal del tile.'),
    imgPicker(item, 'darkSrc', 'Logo dark src', imgCatalog.logos, false, 'Versión alternativa del logo para dark mode.'),
    textInput(item, 'alt', 'Alt text', '', 'Texto alternativo del logo. Usado por lectores de pantalla.', onChangeRoot),
    numberInput(item, 'logoSize', 'Logo size (px)', 'Ancho máximo del logo en píxeles.'),
    toggle(item, 'invertLogo', 'Invertir logo', 'Aplica filter: brightness(0) al logo, convirtiéndolo en negro. En dark mode se invierte a blanco automáticamente.'),
    toggle(item, 'noFilterDark', 'No filtrar en dark mode', 'Evita la inversión automática en dark mode. Usalo cuando el logo ya tiene color propio.'),
  ));

  frag.appendChild(group('Logo secundario',
    imgPicker(item, 'multi', 'Multi logo src', imgCatalog.logos, false, 'Segundo logo para tiles con dos marcas.'),
    numberInput(item, 'multiLogoSize', 'Multi logo size (px)', 'Ancho máximo del segundo logo.'),
  ));

  frag.appendChild(group('Pixel / Hover',
    textInput(item, 'pixelColor', 'Pixel color', 'ej: #ff7518', 'Color del pixel grid en hover. Sobreescribe el default por tema.'),
    textInput(item, 'hoverColor', 'Hover color', 'ej: var(--main-color)', 'Color alternativo para el efecto hover.'),
  ));

  if (!item.label) item.label = { name: '', src: '', invertLogo: false, logoSize: 80, es: { industry: '', workType: '' }, en: { industry: '', workType: '' } };
  const labelGroup = document.createElement('div');
  labelGroup.className = 'field-group';
  labelGroup.appendChild(sectionTitle('Label (hover overlay)'));
  labelGroup.appendChild(textInput(item.label, 'name', 'Nombre', '', 'Nombre visible en el overlay de hover.'));
  labelGroup.appendChild(imgPicker(item.label, 'src', 'Logo', imgCatalog.logos, true, 'Logo que aparece en el overlay de hover.'));
  labelGroup.appendChild(numberInput(item.label, 'logoSize', 'Logo size', 'Tamaño del logo en el overlay de hover.'));
  labelGroup.appendChild(toggle(item.label, 'invertLogo', 'Invertir logo', 'Aplica filter: brightness(0) al logo, convirtiéndolo en negro.'));
  if (!item.label.es) item.label.es = { industry: '', workType: '' };
  if (!item.label.en) item.label.en = { industry: '', workType: '' };
  ['es', 'en'].forEach(lang => {
    labelGroup.appendChild(textInput(item.label[lang], 'industry', 'Industry (' + lang + ')', '', 'Descripción de la industria. Aparece en el overlay de hover.'));
    labelGroup.appendChild(textInput(item.label[lang], 'workType', 'Work type (' + lang + ')', '', 'Tipo de trabajo realizado. Aparece en el overlay de hover.'));
  });
  frag.appendChild(labelGroup);

  return frag;
}

// ── Featured Projects form ────────────────────────────────────────────────────

function buildBDForm(item, idx) {
  const frag = document.createDocumentFragment();
  const bgImgs = [...imgCatalog.backgrounds, ...imgCatalog.videos].sort((a, b) => a.split('/').pop().localeCompare(b.split('/').pop()));

  frag.appendChild(group('Tile — General',
    textInput(item, 'alt', 'Alt text', '', 'Texto alternativo del logo. Usado por lectores de pantalla.'),
    textInput(item, 'project', 'Project ID', '', 'ID del proyecto. Se usa para navegar a project.html?p=ID.'),
    textInput(item, 'projectName', 'Project name', '', 'Nombre del proyecto. Se muestra en el detalle del proyecto.'),
    textInput(item, 'hoverColor', 'Hover color', 'var(--main-color)', 'Color CSS para el efecto hover del tile. Ej: var(--main-color)'),
    toggle(item, 'hideProjectMeta', 'Ocultar project meta', 'Oculta la metainformación del proyecto en la página de detalle.'),
    { twoCols: true },
  ));

  frag.appendChild(i18nField(item, 'title', 'Tile — Título (tipo de trabajo)'));

  frag.appendChild(group('Tile — Tamaño',
    (() => {
      const sel = document.createElement('select');
      ['tile-xl', 'tile'].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = v; o.selected = item.size === v;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChange(item, 'size', sel.value));
      return field('Size', sel, 'Altura del tile. tile-xl es más alto.');
    })(),
    (() => {
      const sel = document.createElement('select');
      [4, 6, 8].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = 'span ' + v; o.selected = item.span === v;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChange(item, 'span', parseInt(sel.value)));
      return field('Span', sel, 'Ancho en columnas. 4 = mitad, 6 = dos tercios, 8 = completo.');
    })(),
    { twoCols: true },
  ));

  frag.appendChild(group('Tile — Fondo',
    imgPicker(item, 'bgImage', 'Background image', bgImgs, false, 'Imagen de fondo del tile.'),
  ));

  frag.appendChild(group('Tile — Logo',
    imgPicker(item, 'src', 'Logo src', imgCatalog.logos, false, 'Logo principal del tile.'),
    numberInput(item, 'logoSize', 'Logo size (px)', 'Ancho máximo del logo en píxeles.'),
    toggle(item, 'invertLogo', 'Invertir logo', 'Aplica filter: brightness(0) al logo, convirtiéndolo en negro.'),
    { twoCols: true },
  ));

  // Description
  if (!item.description) item.description = { es: '', en: '' };
  frag.appendChild(group('Descripción',
    (() => {
      const wrap = document.createElement('div');
      wrap.className = 'field';
      const lbl = document.createElement('label');
      lbl.textContent = 'ES / EN';
      wrap.appendChild(lbl);
      const row = document.createElement('div');
      row.className = 'bi-row';
      ['es', 'en'].forEach(lang => {
        row.appendChild(makeHlWrap(
          () => item.description[lang] || '',
          v => { item.description[lang] = v; },
          6, lang.toUpperCase(), 'bi-input'
        ));
      });
      wrap.appendChild(row);
      return wrap;
    })(),
  ));

  // Label — sin campo Nombre (se toma de projectName)
  if (!item.label) item.label = { es: { name: '', industry: '' }, en: { name: '', industry: '' } };
  ['es', 'en'].forEach(lang => {
    if (!item.label[lang]) item.label[lang] = { name: '', industry: '' };
    // Sincronizar name con projectName silenciosamente
    if (!item.label[lang].name) item.label[lang].name = item.projectName || '';
  });
  frag.appendChild(group('Label',
    textInput(item.label.es, 'industry', 'Industry (es)', '', 'Industria del proyecto en español. Aparece en el detalle.'),
    textInput(item.label.en, 'industry', 'Industry (en)', '', 'Industry description in English. Appears in the detail.'),
    { twoCols: 'fixed' },
  ));

  // Gallery editor
  frag.appendChild(buildGalleryEditor(item));

  return frag;
}

// ── Product Design form ───────────────────────────────────────────────────────

function buildPDForm(item, idx) {
  const frag = document.createDocumentFragment();
  const projectImgs = imgsForProject(item.project);
  const bgImgs = [...projectImgs, ...imgCatalog.videos].sort((a, b) => a.split('/').pop().localeCompare(b.split('/').pop()));

  frag.appendChild(group('tile — General',
    textInput(item, 'alt', 'Alt text', '', 'Texto alternativo del logo. Usado por lectores de pantalla.'),
    textInput(item, 'project', 'Project ID', '', 'ID del proyecto. Se usa para navegar a project.html?p=ID.'),
    textInput(item, 'projectName', 'Project name', '', 'Nombre del proyecto. Se muestra en el detalle del proyecto.'),
    textInput(item, 'year', 'Año', '', 'Año del proyecto. Aparece en el tile y en el overlay de hover.'),
    textInput(item, 'hoverColor', 'Hover color', 'var(--gold-yellow)', 'Color CSS para el efecto hover del tile. Ej: var(--gold-yellow)'),
    toggle(item, 'hideProjectMeta', 'Ocultar project meta', 'Oculta la metainformación del proyecto en la página de detalle.'),
    { twoCols: true },
  ));

  // Bajada / subtítulo (i18n)
  if (typeof item.subtitle === 'string') item.subtitle = { es: item.subtitle, en: item.subtitle || '' };
  if (!item.subtitle) item.subtitle = { es: '', en: '' };
  frag.appendChild(group('tile — Bajada',
    textInput(item.subtitle, 'es', 'Español', '', 'Bajada / subtítulo en español. Aparece debajo del nombre del proyecto.'),
    textInput(item.subtitle, 'en', 'Inglés', '', 'Bajada / subtítulo en inglés. Aparece debajo del nombre del proyecto.'),
    { twoCols: 'fixed' },
  ));

  frag.appendChild(group('tile — Tamaño',
    (() => {
      const sel = document.createElement('select');
      ['tile-xl', 'tile'].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = v; o.selected = item.size === v;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChange(item, 'size', sel.value));
      return field('Size', sel, 'Altura del tile. tile-xl es más alto.');
    })(),
    (() => {
      const sel = document.createElement('select');
      [4, 6, 8].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = 'span ' + v; o.selected = item.span === v;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChange(item, 'span', parseInt(sel.value)));
      return field('Span', sel, 'Ancho en columnas. 4 = mitad, 6 = dos tercios, 8 = completo.');
    })(),
    { twoCols: true },
  ));

  const pdLogos = imgCatalog.productDesign.filter(p => p.includes('/product/logos/'));

  frag.appendChild(group('tile — Logo principal',
    imgPicker(item, 'src', 'Logo src', pdLogos, false, 'Logo principal del tile.'),
    numberInput(item, 'logoSize', 'Logo size (px)', 'Ancho máximo del logo en píxeles.'),
    toggle(item, 'invertLogo', 'Invertir logo', 'Aplica filter: brightness(0) al logo, convirtiéndolo en negro.'),
    { twoCols: true },
  ));

  frag.appendChild(group('tile — Logo secundario',
    imgPicker(item, 'secondaryLogo', 'Logo secundario', pdLogos, false, 'Segundo logo para tiles con dos marcas.'),
    numberInput(item, 'secondaryLogoSize', 'Logo secundario size (px)', 'Ancho máximo del segundo logo.'),
    { twoCols: true },
  ));

  frag.appendChild(group('Detalle del proyecto',
    (() => {
      if (typeof item.introduction === 'string') item.introduction = { es: item.introduction, en: item.introduction || '' };
      if (!item.introduction) item.introduction = { es: '', en: '' };
    })(),
    textareaInput(item.introduction, 'es', 'Español', '', 'Texto introductorio en español. Aparece debajo del subtítulo en la pantalla hero.'),
    textareaInput(item.introduction, 'en', 'Inglés', '', 'Introductory text in English. Appears below the subtitle on the hero screen.'),
    imgPicker(item, 'heroImage', 'Hero image', bgImgs, false, 'Imagen principal de la pantalla hero del proyecto.'),
    { twoCols: 'fixed' },
  ));

  frag.appendChild(group('Project Snapshot',
    (() => {
      if (typeof item.scope === 'string') item.scope = { es: item.scope, en: item.scope || '' };
      if (!item.scope) item.scope = { es: '', en: '' };
    })(),
    imgPicker(item, 'clientLogo', 'Logo del cliente', pdLogos, false, 'Logo del cliente que se muestra en Project Snapshot.'),
    (() => {
      const wrap = document.createElement('div');
      wrap.appendChild(numberInput(item, 'clientLogoSize', 'Logo client size (px)', 'Alto máximo del logo del cliente en píxeles.'));
      wrap.appendChild(toggle(item, 'clientInvertLogo', 'Invertir logo', 'Aplica filter: brightness(0) al logo del cliente, convirtiéndolo en negro.'));
      return wrap;
    })(),
    textInput(item, 'team', 'Role / Rol', '', 'Rol en el proyecto.'),
    textInput(item, 'teamMembers', 'Team / Equipo', '', 'Equipo de trabajo.'),
    (() => {
      if (typeof item.timeline === 'string') item.timeline = { es: item.timeline, en: item.timeline || '' };
      if (!item.timeline) item.timeline = { es: '', en: '' };
    })(),
    timelineBilingualField(item.timeline, 'Timeline / Duración', 'Duración del proyecto en español e inglés.'),
    textInput(item.scope, 'es', 'Alcance / Scope (ES)', '', 'Descripción del trabajo en español.'),
    textInput(item.scope, 'en', 'Scope / Alcance (EN)', '', 'Work description in English.'),
    textInput(item, 'URLFigma', 'URL Figma', '', 'Enlace al archivo de Figma.'),
    { twoCols: 'fixed' },
  ));

  frag.appendChild(group('Desafío / Challenge',
    (() => {
      if (typeof item.challenge === 'string') item.challenge = { es: item.challenge, en: item.challenge || '' };
      if (!item.challenge) item.challenge = { es: '', en: '' };
      if (typeof item.designQuestion === 'string') item.designQuestion = { es: item.designQuestion, en: item.designQuestion || '' };
      if (!item.designQuestion) item.designQuestion = { es: '', en: '' };
    })(),
    textareaInput(item.challenge, 'es', 'Desafío (ES)', '', 'Descripción del desafío en español.'),
    textareaInput(item.challenge, 'en', 'Challenge (EN)', '', 'Challenge description in English.'),
    textareaInput(item.designQuestion, 'es', 'Pregunta de diseño (ES)', '', 'Pregunta de diseño en español.'),
    textareaInput(item.designQuestion, 'en', 'Design Question (EN)', '', 'Design question in English.'),
    { twoCols: 'fixed' },
  ));

  frag.appendChild(group('Product Direction',
    (() => {
      if (typeof item.productDirection === 'string') item.productDirection = { es: item.productDirection, en: item.productDirection || '' };
      if (!item.productDirection) item.productDirection = { es: '', en: '' };
    })(),
    textareaInput(item.productDirection, 'es', 'Product Direction (ES)', '', 'Dirección del producto en español.'),
    textareaInput(item.productDirection, 'en', 'Product Direction (EN)', '', 'Product direction in English.'),
    { twoCols: 'fixed' },
  ));

  frag.appendChild(buildDecisionsEditor(item));

  frag.appendChild(buildVisualLanguageEditor(item));

  frag.appendChild(group('Delivery',
    (() => {
      if (typeof item.delivery === 'string') item.delivery = { es: item.delivery, en: '' };
      if (!item.delivery) item.delivery = { es: '', en: '' };
    })(),
    textareaInput(item.delivery, 'es', 'Español', '', 'Texto de entrega en español.'),
    textareaInput(item.delivery, 'en', 'Inglés', '', 'Delivery text in English.'),
    { twoCols: 'fixed' }
  ));

  frag.appendChild(group('Outcome',
    (() => {
      if (typeof item.outcome === 'string') item.outcome = { es: item.outcome, en: '' };
      if (!item.outcome) item.outcome = { es: '', en: '' };
    })(),
    textareaInput(item.outcome, 'es', 'Español', '', 'Resultado del proyecto en español.'),
    textareaInput(item.outcome, 'en', 'Inglés', '', 'Outcome in English.'),
    { twoCols: 'fixed' }
  ));

  frag.appendChild(group('Trabajo de marca',
    (() => {
      if (typeof item.brandExtension === 'string') item.brandExtension = { es: item.brandExtension, en: '' };
      if (!item.brandExtension) item.brandExtension = { es: '', en: '' };
    })(),
    textareaInput(item.brandExtension, 'es', 'Español', '', 'Trabajo de marca en español.'),
    textareaInput(item.brandExtension, 'en', 'Inglés', '', 'Brand work in English.'),
    { twoCols: 'fixed' }
  ));
  frag.appendChild(renderBeImageField(item));

  return frag;
}

function renderBeImageField(item) {
  const wrap = document.createElement('div');
  wrap.className = 'field';

  const lbl = document.createElement('label');
  lbl.textContent = 'Imágenes de trabajo de marca';
  wrap.appendChild(lbl);

  const container = document.createElement('div');
  container.className = 'img-picker img-picker--multi';
  wrap.appendChild(container);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-sm';
  btn.textContent = '+ Añadir imagen';
  wrap.appendChild(btn);

  const cat = [...imgCatalog.productDesign].sort((a, b) => a.split('/').pop().localeCompare(b.split('/').pop()));

  // Normaliza entradas legacy (string) a objetos { src, span } para poder elegir ancho por imagen.
  function normalize() {
    (item.brandExtensionImages || []).forEach((img, i) => {
      if (typeof img === 'string') {
        item.brandExtensionImages[i] = { src: img, span: 6 };
      } else if (img && typeof img === 'object') {
        if (!img.src) img.src = '';
        if (!img.span) img.span = 6;
      } else {
        item.brandExtensionImages[i] = { src: '', span: 6 };
      }
    });
  }

  let draggedIdx = null;

  function render() {
    normalize();
    container.innerHTML = '';
    (item.brandExtensionImages || []).forEach((img, idx) => {
      const row = document.createElement('div');
      row.className = 'img-picker-row';

      const preview = document.createElement('div');
      preview.className = 'img-preview';
      updatePreview(preview, img.src);
      preview.querySelector('img')?.setAttribute('draggable', 'false');

      const sel = document.createElement('select');
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = '— ninguna —';
      sel.appendChild(emptyOpt);
      cat.forEach(path => {
        const opt = document.createElement('option');
        opt.value = path;
        opt.textContent = path.split('/').pop();
        opt.selected = path === img.src;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        img.src = assetPath(sel.value);
        markDirty();
        updatePreview(preview, sel.value);
      });

      // Selector de ancho: 1/3 (span 4), 1/2 (span 6), 2/3 (span 8), 100% (span 12 de 12 columnas)
      const spanSel = document.createElement('select');
      spanSel.className = 'span-select';
      [4, 6, 8, 12].forEach(v => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = v === 12 ? '100%' : (v === 8 ? '2/3' : (v === 6 ? '1/2' : '1/3'));
        o.selected = img.span === v;
        spanSel.appendChild(o);
      });
      spanSel.addEventListener('change', () => {
        img.span = parseInt(spanSel.value);
        markDirty();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'gallery-item__delete';
      del.textContent = '×';
      del.title = 'Eliminar imagen';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        item.brandExtensionImages.splice(idx, 1);
        markDirty();
        render();
      });

      const dragHandle = document.createElement('div');
      dragHandle.className = 'drag-handle';
      dragHandle.innerHTML = SVG_DRAG;
      dragHandle.title = 'Arrastre para reordenar';

      const topRow = document.createElement('div');
      topRow.className = 'img-picker-row';
      topRow.appendChild(dragHandle);
      topRow.appendChild(sel);
      topRow.appendChild(spanSel);
      topRow.appendChild(del);

      const itemWrap = document.createElement('div');
      itemWrap.className = 'img-picker-item card-item';
      itemWrap.draggable = true;
      itemWrap.dataset.index = idx;

      itemWrap.addEventListener('dragstart', (e) => {
        draggedIdx = idx;
        e.dataTransfer.setData('text/plain', String(idx));
        e.dataTransfer.effectAllowed = 'move';
        itemWrap.classList.add('dragging');
      });

      itemWrap.addEventListener('dragend', () => {
        itemWrap.classList.remove('dragging');
        draggedIdx = null;
        container.querySelectorAll('.img-picker-item').forEach(el => el.classList.remove('drop-target'));
      });

      itemWrap.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        container.querySelectorAll('.img-picker-item').forEach(el => el.classList.remove('drop-target'));
        itemWrap.classList.add('drop-target');
      });

      itemWrap.addEventListener('dragleave', () => {
        itemWrap.classList.remove('drop-target');
      });

      itemWrap.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromIdx = parseInt(e.dataTransfer.getData('text/plain'));
        const toIdx = idx;
        if (fromIdx !== toIdx) {
          const [moved] = item.brandExtensionImages.splice(fromIdx, 1);
          item.brandExtensionImages.splice(toIdx, 0, moved);
          markDirty();
          render();
        }
        itemWrap.classList.remove('drop-target');
      });

      itemWrap.appendChild(topRow);
      itemWrap.appendChild(preview);

      container.appendChild(itemWrap);
    });
  }

  btn.addEventListener('click', () => {
    if (!item.brandExtensionImages) item.brandExtensionImages = [];
    item.brandExtensionImages.push({ src: '', span: 6 });
    markDirty();
    render();
  });

  render();
  return wrap;
}

// ── Design Decisions Editor (Product Design) ───────────────────────────────────
function buildDecisionsEditor(item) {
  const decisions = item.decisions || [];

  const wrap = document.createElement('div');
  wrap.className = 'field-group';

  const titleRow = document.createElement('div');
  titleRow.className = 'field-group-title';
  titleRow.textContent = 'Design Decisions';
  wrap.appendChild(titleRow);

  // Campo de texto general de la sección (vacío por ahora)
  (() => {
    if (!item.decisionsIntro) item.decisionsIntro = { es: '', en: '' };
  })();
  const introWrap = document.createElement('div');
  introWrap.className = 'field-group__fields--fixed';
  introWrap.style.marginBottom = '24px';
  introWrap.appendChild(createField('Descripción (ES)', createTextInput(item.decisionsIntro, 'es', ''), item.decisionsIntro.es));
  introWrap.appendChild(createField('Description (EN)', createTextInput(item.decisionsIntro, 'en', ''), item.decisionsIntro.en));
  wrap.appendChild(introWrap);

  const list = document.createElement('div');
  list.className = 'gallery-list gallery-list--2cols';
  wrap.appendChild(list);

  function renderDecisions() {
    list.innerHTML = '';
    decisions.forEach((d, idx) => {
      list.appendChild(renderDecisionItem(item, d, idx));
    });
    const addCard = document.createElement('div');
    addCard.className = 'gallery-item-add';
    addCard.innerHTML = '<span>+</span>';
    addCard.addEventListener('click', () => addDecisionItem(item));
    list.appendChild(addCard);
  }

  function addDecisionItem(parentItem) {
    const newItem = { title: { es: '', en: '' }, description: { es: '', en: '' }, image: '' };
    parentItem.decisions = parentItem.decisions || [];
    parentItem.decisions.push(newItem);
    markDirty();
    renderDecisions();
  }

  function deleteDecisionItem(parentItem, idx) {
    parentItem.decisions.splice(idx, 1);
    markDirty();
    renderDecisions();
  }

  function moveDecisionItem(parentItem, fromIdx, toIdx) {
    const arr = parentItem.decisions;
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    markDirty();
    renderDecisions();
  }

  function getImgOptions() {
    const opts = [];
    const imgs = imgsForProject(item.project);
    for (const child of imgs) {
      opts.push(`<option value="${child}">${child.split('/').pop()}</option>`);
    }
    return opts.join('');
  }

  function createField(label, input) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    wrap.appendChild(lbl);
    wrap.appendChild(input);
    return wrap;
  }

  function createTextInput(obj, key, placeholder) {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = obj[key] || '';
    input.placeholder = placeholder;
    input.addEventListener('input', (e) => { obj[key] = e.target.value; markDirty(); });
    return input;
  }

  function renderDecisionItem(parentItem, d, idx) {
    if (typeof d.title === 'string') d.title = { es: d.title, en: '' };
    if (!d.title || typeof d.title !== 'object') d.title = { es: '', en: '' };
    if (!d.title.es) d.title.es = '';
    if (!d.title.en) d.title.en = '';

    if (typeof d.description === 'string') d.description = { es: d.description, en: '' };
    if (!d.description || typeof d.description !== 'object') d.description = { es: '', en: '' };
    if (!d.description.es) d.description.es = '';
    if (!d.description.en) d.description.en = '';

    if (!d.image) d.image = '';

    function decisionFieldCell(labelText, input) {
      const cell = document.createElement('div');
      cell.className = 'decision-cell';
      const lab = document.createElement('label');
      lab.textContent = labelText;
      cell.appendChild(lab);
      cell.appendChild(input);
      return cell;
    }

    const itemEl = document.createElement('div');
    itemEl.className = 'gallery-item';
    itemEl.draggable = true;
    itemEl.dataset.idx = idx;

    const dragHandle = document.createElement('div');
    dragHandle.className = 'gallery-drag-handle';
    dragHandle.innerHTML = SVG_DRAG;

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'gallery-item__delete';
    deleteBtn.textContent = '×';
    deleteBtn.title = 'Eliminar';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteDecisionItem(parentItem, idx);
    });

    const header = document.createElement('div');
    header.className = 'gallery-item__header';
    const headerLeft = document.createElement('div');
    headerLeft.className = 'gallery-item__header-left';
    headerLeft.appendChild(dragHandle);
    header.appendChild(headerLeft);
    header.appendChild(deleteBtn);

    const preview = document.createElement('div');
    preview.className = 'preview-box';
    if (!d.image) preview.classList.add('preview-box--hidden');
    const previewImg = document.createElement('img');
    previewImg.className = 'preview-img';
    previewImg.alt = '';
    previewImg.onerror = () => { preview.classList.add('preview-box--hidden'); };
    preview.appendChild(previewImg);
    function updatePreview() {
      if (d.image) {
        previewImg.src = assetPath(d.image);
        preview.style.display = 'block';
      } else {
        preview.style.display = 'none';
      }
    }

    const fields = document.createElement('div');
    fields.className = 'gallery-item__fields gallery-item__fields--text';

    const imgSelect = document.createElement('select');
    imgSelect.className = 'field-control';
    imgSelect.innerHTML = '<option value="">— Seleccionar —</option>' + getImgOptions();
    imgSelect.value = d.image || '';
    imgSelect.addEventListener('change', (e) => { d.image = e.target.value || ''; markDirty(); updatePreview(); });
    fields.appendChild(createField('Imagen', imgSelect));

    const titleEsInput = document.createElement('input');
    titleEsInput.type = 'text';
    titleEsInput.value = d.title.es;
    titleEsInput.placeholder = 'Título de la decisión';
    titleEsInput.addEventListener('input', (e) => { d.title.es = e.target.value; markDirty(); });

    const titleEnInput = document.createElement('input');
    titleEnInput.type = 'text';
    titleEnInput.value = d.title.en;
    titleEnInput.placeholder = 'Título de la decisión';
    titleEnInput.addEventListener('input', (e) => { d.title.en = e.target.value; markDirty(); });

    const titleRow = document.createElement('div');
    titleRow.className = 'field flex-row';
    titleRow.appendChild(decisionFieldCell('Título (ES)', titleEsInput));
    titleRow.appendChild(decisionFieldCell('Título (EN)', titleEnInput));
    fields.appendChild(titleRow);

    const textoRow = document.createElement('div');
    textoRow.className = 'field';
    textoRow.appendChild(decisionFieldCell('Texto (ES)', makeHlWrap(() => d.description.es || '', v => { d.description.es = v; }, 3, 'Descripción')));
    textoRow.appendChild(decisionFieldCell('Texto (EN)', makeHlWrap(() => d.description.en || '', v => { d.description.en = v; }, 3, 'Descripción')));
    fields.appendChild(textoRow);

    itemEl.appendChild(header);
    itemEl.appendChild(preview);
    itemEl.appendChild(fields);

    itemEl.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'decisions', idx }));
      itemEl.classList.add('dragging');
    });
    itemEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      itemEl.classList.add('drag-over');
    });
    itemEl.addEventListener('dragleave', (e) => {
      itemEl.classList.remove('drag-over');
    });
    itemEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      if (data.type === 'decisions' && data.idx !== idx) {
        moveDecisionItem(parentItem, data.idx, idx);
      }
    });
    itemEl.addEventListener('dragend', (e) => {
      itemEl.classList.remove('dragging', 'drag-over');
    });

    updatePreview();

    return itemEl;
  }

  renderDecisions();
  return wrap;
}

// ── Visual Language Editor (Product Design) ───────────────────────────────────
function buildVisualLanguageEditor(item) {
  if (!item.visualLanguage) item.visualLanguage = { es: '', en: '', bullets: [] };

  const wrap = document.createElement('div');
  wrap.className = 'field-group';

  function createField(label, input) {
    const f = document.createElement('div');
    f.className = 'field';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    f.appendChild(lbl);
    f.appendChild(input);
    return f;
  }

  const titleRow = document.createElement('div');
  titleRow.className = 'field-group-title';
  titleRow.textContent = 'Visual Language / Lenguaje Visual';
  wrap.appendChild(titleRow);

  // Texto principal (es / en)
  const introWrap = document.createElement('div');
  introWrap.className = 'field-group__fields--fixed';
  introWrap.style.marginBottom = '24px';

  introWrap.appendChild(createField('Texto principal (ES)', makeHlWrap(() => item.visualLanguage.es || '', v => { item.visualLanguage.es = v; }, 3, 'Español')));
  introWrap.appendChild(createField('Main text (EN)', makeHlWrap(() => item.visualLanguage.en || '', v => { item.visualLanguage.en = v; }, 3, 'Inglés')));
  wrap.appendChild(introWrap);

  const bulletsList = document.createElement('div');
  bulletsList.className = 'gallery-list gallery-list--2cols';
  wrap.appendChild(bulletsList);

  function renderBullets() {
    bulletsList.innerHTML = '';
    item.visualLanguage.bullets.forEach((b, idx) => {
      bulletsList.appendChild(renderBullet(b, idx));
    });
    const addCard = document.createElement('div');
    addCard.className = 'gallery-bullet-add';
    addCard.innerHTML = '<span>+</span>';
    addCard.addEventListener('click', () => addBullet());
    bulletsList.appendChild(addCard);
  }

  function addBullet() {
    item.visualLanguage.bullets.push({ es: '', en: '' });
    markDirty();
    renderBullets();
  }

  function deleteBullet(idx) {
    item.visualLanguage.bullets.splice(idx, 1);
    markDirty();
    renderBullets();
  }

  function renderBullet(b, idx) {
    if (!b.es) b.es = '';
    if (!b.en) b.en = '';

    const itemEl = document.createElement('div');
    itemEl.className = 'bullet-item';
    itemEl.dataset.idx = idx;

    const esIn = document.createElement('input');
    esIn.type = 'text';
    esIn.value = b.es;
    esIn.placeholder = 'Bullet (ES)';
    esIn.addEventListener('input', (e) => { b.es = e.target.value; markDirty(); });

    const enIn = document.createElement('input');
    enIn.type = 'text';
    enIn.value = b.en;
    enIn.placeholder = 'Bullet (EN)';
    enIn.addEventListener('input', (e) => { b.en = e.target.value; markDirty(); });

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'gallery-item__delete';
    deleteBtn.textContent = '×';
    deleteBtn.title = 'Eliminar';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteBullet(idx);
    });

    const row = document.createElement('div');
    row.className = 'field flex-row--center';
    row.appendChild(esIn);
    row.appendChild(enIn);
    row.appendChild(deleteBtn);
    itemEl.appendChild(row);

    return itemEl;
  }

  renderBullets();
  return wrap;
}

// ── Gallery Editor (Featured Projects) ─────────────────────────────────────────

function buildGalleryEditor(item) {
  const gallery = item.gallery || [];

  const wrap = document.createElement('div');
  wrap.className = 'field-group';

  const titleRow = document.createElement('div');
  titleRow.className = 'field-group-title';
  titleRow.textContent = 'Galería / Detalle del proyecto';

  wrap.appendChild(titleRow);

  const list = document.createElement('div');
  list.className = 'gallery-list';
  wrap.appendChild(list);

  function renderGallery() {
    list.innerHTML = '';
    gallery.forEach((gItem, idx) => {
      list.appendChild(renderGalleryItem(item, gItem, idx));
    });
    // Add item card (like main tabs)
    const addCard = document.createElement('div');
    addCard.className = 'gallery-item-add';
    addCard.innerHTML = '<span>+</span>';
    addCard.addEventListener('click', () => addGalleryItem(item));
    list.appendChild(addCard);
  }

  function addGalleryItem(parentItem) {
    const newItem = { type: 'image', src: '', cols: 1, darkBg: false, accentBg: false, textSize: 'medium' };
    parentItem.gallery = parentItem.gallery || [];
    parentItem.gallery.push(newItem);
    markDirty();
    renderGallery();
  }

  function deleteGalleryItem(parentItem, idx) {
    parentItem.gallery.splice(idx, 1);
    markDirty();
    renderGallery();
  }

  function moveGalleryItem(parentItem, fromIdx, toIdx) {
    const arr = parentItem.gallery;
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    markDirty();
    renderGallery();
  }

  const typeOptions = [
    { value: 'image', label: 'Imagen' },
    { value: 'text', label: 'Texto' }
  ];

  function getImgOptions() {
    const opts = [];
    const project = item.project || '';
    const prefix = project ? `img/featured/${project}/` : '';
    for (const child of imgCatalog.visuals) {
      if (!prefix || child.startsWith(prefix)) {
        opts.push(`<option value="${child}">${child.split('/').pop()}</option>`);
      }
    }
    return opts.join('');
  }

  function renderGalleryItem(parentItem, gItem, idx) {
    if (!gItem.type) gItem.type = 'image';
    const isText = gItem.type === 'text';
    const itemEl = document.createElement('div');
    itemEl.className = `gallery-item${isText ? ' gallery-item--text' : ''}`;
    itemEl.draggable = true;
    itemEl.dataset.idx = idx;

    // Drag handle
    const dragHandle = document.createElement('div');
    dragHandle.className = 'gallery-drag-handle';
    dragHandle.innerHTML = SVG_DRAG;

    // Type selector
    const typeSelect = document.createElement('select');
    typeSelect.className = 'gallery-item__type field-control';
    typeOptions.forEach(opt => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      typeSelect.appendChild(option);
    });
    typeSelect.value = gItem.type;
    typeSelect.addEventListener('change', (e) => {
      const newType = e.target.value;
      gItem.type = newType;
      if (newType === 'text') {
        // Initialize text structure
        gItem.text = { es: '', en: '' };
        gItem.textSize = gItem.textSize || 'medium';
        // Remove image-specific properties
        delete gItem.src;
        delete gItem.darkBg;
        delete gItem.accentBg;
        delete gItem.darkSrc;
      } else {
        // Initialize image structure
        gItem.src = gItem.src || '';
        gItem.darkBg = gItem.darkBg || false;
        gItem.accentBg = gItem.accentBg || false;
        // Remove text-specific properties
        delete gItem.text;
        delete gItem.textSize;
      }
      markDirty();
      renderGallery();
    });

    // Delete button (X style like panel-close)
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'gallery-item__delete';
    deleteBtn.textContent = '×';
    deleteBtn.title = 'Eliminar';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteGalleryItem(parentItem, idx);
    });

    // Header
    const header = document.createElement('div');
    header.className = 'gallery-item__header';

    const headerLeft = document.createElement('div');
    headerLeft.className = 'gallery-item__header-left';
    headerLeft.appendChild(dragHandle);
    headerLeft.appendChild(typeSelect);

    header.appendChild(headerLeft);
    header.appendChild(deleteBtn);

    // Fields container
    const fields = document.createElement('div');
    fields.className = `gallery-item__fields${isText ? ' gallery-item__fields--text' : ''}`;

    if (isText) {
      // TEXT item - full width
      // Ensure text object exists
      if (!gItem.text) gItem.text = { es: '', en: '' };

      // Cols + Text size on same line (2 columns)
      const colsSelect = document.createElement('select');
      colsSelect.className = 'gallery-item__select--cols field-control';
      colsSelect.addEventListener('change', (e) => { gItem.cols = Number(e.target.value) || 1; markDirty(); });
      [1,2,3,4].forEach(n => {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = `${n} columna${n>1?'s':''}`;
        colsSelect.appendChild(opt);
      });
      colsSelect.value = gItem.cols || 1;

      // Text size selector - rem values
      const sizeSelect = document.createElement('select');
      sizeSelect.className = 'field-control';
      sizeSelect.addEventListener('change', (e) => { gItem.textSize = e.target.value; markDirty(); });
      ['0.875rem','1rem','1.25rem','1.5rem','2rem'].forEach(s => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        sizeSelect.appendChild(opt);
      });
      sizeSelect.value = gItem.textSize || '1rem';

      // Wrapper for 2-column layout
      const rowWrap = document.createElement('div');
      rowWrap.className = 'row-wrap';
      rowWrap.appendChild(createField('Columnas', colsSelect));
      rowWrap.appendChild(createField('Tamaño texto', sizeSelect));
      fields.appendChild(rowWrap);

      // Text es/en (full width, with hl overlay)
      const esWrap = document.createElement('div');
      esWrap.className = 'field';
      const esLbl = document.createElement('label'); esLbl.textContent = 'Texto (es)';
      esWrap.appendChild(esLbl);
      esWrap.appendChild(makeHlWrap(() => gItem.text.es || '', v => { gItem.text.es = v; }, 4));
      fields.appendChild(esWrap);

      const enWrap = document.createElement('div');
      enWrap.className = 'field';
      const enLbl = document.createElement('label'); enLbl.textContent = 'Texto (en)';
      enWrap.appendChild(enLbl);
      enWrap.appendChild(makeHlWrap(() => gItem.text.en || '', v => { gItem.text.en = v; }, 4));
      fields.appendChild(enWrap);

    } else {
      // IMAGE item - 3 columns
      // Preview (full width, larger) - declare BEFORE event listener
      const preview = document.createElement('div');
      preview.className = 'gallery-item__preview';
      preview.innerHTML = gItem.src ? `<img src="${gItem.src}" alt="">` : 'Sin imagen';

      // Src selector (full width)
      const srcSelect = document.createElement('select');
      srcSelect.className = 'gallery-item__select--full field-control';
      srcSelect.innerHTML = `<option value="">— Seleccionar —</option>` + getImgOptions();
      srcSelect.value = gItem.src || '';
      srcSelect.addEventListener('change', (e) => {
        gItem.src = e.target.value || '';
        preview.innerHTML = gItem.src ? `<img src="${gItem.src}" alt="">` : 'Sin imagen';
        markDirty();
      });
      fields.appendChild(createField('Imagen (src)', srcSelect));

      fields.appendChild(preview);

      // Cols selector (full width)
      const colsSelect = document.createElement('select');
      colsSelect.className = 'gallery-item__select--cols gallery-item__select--full field-control';
      colsSelect.addEventListener('change', (e) => { gItem.cols = Number(e.target.value) || 1; markDirty(); });
      [1,2,3,4].forEach(n => {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = `${n} columna${n>1?'s':''}`;
        colsSelect.appendChild(opt);
      });
      colsSelect.value = gItem.cols || 1;
      fields.appendChild(createField('Columnas', colsSelect));

      // Flags (darkBg / accentBg) - checkboxes reusing styles
      const flags = document.createElement('div');
      flags.className = 'gallery-item__flags';

      const darkFlag = createCheckboxFlag('Fondo oscuro', gItem.darkBg || false, (checked) => { gItem.darkBg = checked; markDirty(); });
      const accentFlag = createCheckboxFlag('Fondo acento', gItem.accentBg || false, (checked) => { gItem.accentBg = checked; markDirty(); });

      flags.appendChild(darkFlag);
      flags.appendChild(accentFlag);
      fields.appendChild(flags);
    }

    itemEl.appendChild(header);
    itemEl.appendChild(fields);

    // Drag handlers
    itemEl.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'gallery', idx }));
      itemEl.classList.add('dragging');
    });
    itemEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      itemEl.classList.add('drag-over');
    });
    itemEl.addEventListener('dragleave', (e) => {
      itemEl.classList.remove('drag-over');
    });
    itemEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      if (data.type === 'gallery' && data.idx !== idx) {
        moveGalleryItem(parentItem, data.idx, idx);
      }
    });
    itemEl.addEventListener('dragend', (e) => {
      itemEl.classList.remove('dragging', 'drag-over');
    });

    return itemEl;
  }

  function createField(label, input, value, rows, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    if (input.classList.contains('gallery-item__select--full')) {
      wrap.classList.add('field--full');
    }
    const lbl = document.createElement('label');
    lbl.textContent = label;
    wrap.appendChild(lbl);
    if (input.tagName === 'TEXTAREA') {
      input.value = value || '';
      input.rows = rows || 4;
      input.addEventListener('input', () => { onChange?.(input.value); markDirty(); });
    }
    wrap.appendChild(input);
    return wrap;
  }

  function createCheckboxFlag(label, checked, onChange) {
    const wrap = document.createElement('label');
    wrap.className = 'gallery-item__flag';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', (e) => onChange(e.target.checked));
    wrap.appendChild(input);
    wrap.appendChild(document.createTextNode(label));
    return wrap;
  }

  renderGallery();
  return wrap;
}

// ── Add new item ─────────────────────────────────────────────────────────────

function addNewItem(tab) {
  const s = state[tab];
  if (!s.data) return;
  const items = s.data[s.key];
  const newOrder = items.length + 1;

  const templates = {
    'brand-collection': {
      order: newOrder, size: 'tile-xl', span: 4, src: '', alt: '', logoSize: 200,
      invertLogo: false, darkSrc: '', noFilterDark: false, multi: '', multiLogoSize: 0,
      bgImage: '', bgPosition: 'center', bgVideo: '', workType: '', year: '',
      project: '', projectLink: '', pixelColor: '', hoverColor: '', enabled: true,
      label: { name: '', src: '', invertLogo: false, logoSize: 80,
        es: { industry: '', workType: '' }, en: { industry: '', workType: '' } }
    },
    'featured-projects': {
      order: newOrder, src: '', alt: '', size: 'tile-xl', span: 6, logoSize: 250,
      invertLogo: false, bgImage: '', hoverColor: 'var(--main-color)',
      project: '', projectName: '', title: { es: '', en: '' }, enabled: true,
      label: { es: { name: '', industry: '' }, en: { name: '', industry: '' } },
      hideProjectMeta: false, gallery: []
    },
    'product-design': {
      order: newOrder, src: '', span: 6, logoSize: 100, hoverColor: 'var(--mint)',
      title: { es: '', en: '' }, subtitle: { es: '', en: '' }, enabled: true,
      year: '', URLFigma: '', secondaryLogo: '', secondaryLogoSize: 60,
      brandExtension: { es: '', en: '' }
    }
  };

  const newItem = templates[tab];
  items.push(newItem);
  markDirty();
  renderGrid(tab);
  updateCounts();
  // abrir panel del nuevo item
  selectedIdx = items.length - 1;
  const cards = document.querySelectorAll('#panel-' + tab + ' .card');
  const lastCard = cards[cards.length - 1];
  if (lastCard) { lastCard.classList.add('selected'); lastCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  openPanel(newItem, selectedIdx, tab);
}

// ── Toast ─────────────────────────────────────────────────────────────────────

function toast(msg, type) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast ' + (type || '') + ' show';
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3000);
}

// ── Auto-load general.json para el tab general ──────────────────────────

async function loadDefaultGeneral() {
  try {
    const response = await fetch("../data/general.json");
    if (!response.ok) return;
    const parsed = await response.json();
    if (generalLoadedFromDir) return; // ya cargado desde la carpeta, no sobrescribir
    state['general'].data = parsed;
    state['general'].dirty = false;
    document.querySelector('[data-tab="general"]').classList.remove('not-loaded');
  } catch(e) {
    console.warn('No se pudo cargar general.json por defecto:', e);
  }
}

loadDefaultGeneral();
