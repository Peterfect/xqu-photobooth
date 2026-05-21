// ══════════════════════════════════════════════════════════
//  LAYOUT CONSTANTS  (all in display px)
// ══════════════════════════════════════════════════════════
const CARD_W   = 300;
let   CARD_H   = 840;
const SLOT_W   = 234;   // 4:3 landscape
const SLOT_H   = 176;
const SLOT_X   = (CARD_W - SLOT_W) / 2;   // 33
const PAD_TOP  = 58;
const GAP      = 11;

const BG = '#E2DDD0';   // sage-beige paper

// ══════════════════════════════════════════════════════════
//  CROP DIMENSIONS  (4:3 landscape)
// ══════════════════════════════════════════════════════════
const CW = Math.min(300, window.innerWidth - 40);
const CH = Math.round(CW * 3 / 4);

// ══════════════════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════════════════
const NUM   = 4;
const data  = Array(NUM).fill(null);   // stored data URLs (B&W JPEG)
const imgs  = Array(NUM).fill(null);   // loaded Image objects
let curSlot = -1;
let cropSt  = null;
let drag    = null;
let pinch   = null;
let customTmpl = null;   // user-uploaded PNG Image
let slotRects  = defaultRects();

// ══════════════════════════════════════════════════════════
//  DOM
// ══════════════════════════════════════════════════════════
const card      = document.getElementById('card');
const photoC    = document.getElementById('photoLayer');
const tmplC     = document.getElementById('tmplLayer');
const pCtx      = photoC.getContext('2d');
const tCtx      = tmplC.getContext('2d');
const cropCv    = document.getElementById('cropCanvas');
const cropWrap  = document.getElementById('cropWrap');
const fileIn    = document.getElementById('fileIn');
const tmplIn    = document.getElementById('tmplIn');
const btnDL     = document.getElementById('btnDL');
const gen       = document.getElementById('gen');
const zVal      = document.getElementById('zVal');
const prog      = document.getElementById('prog');
const modal     = document.getElementById('modal');

// ══════════════════════════════════════════════════════════
//  INIT
// ══════════════════════════════════════════════════════════
function defaultRects() {
  return Array.from({ length: NUM }, (_, i) => ({
    x: SLOT_X,
    y: PAD_TOP + i * (SLOT_H + GAP),
    w: SLOT_W,
    h: SLOT_H
  }));
}

function resizeCard(newH) {
  CARD_H = newH;
  card.style.height = CARD_H + 'px';
  [photoC, tmplC].forEach(c => { c.height = CARD_H; });
}
card.style.width  = CARD_W + 'px';
resizeCard(CARD_H);

cropCv.width  = CW;
cropCv.height = CH;
cropWrap.style.width  = CW + 'px';
cropWrap.style.height = CH + 'px';
cropWrap.querySelector('.crop-grid').style.backgroundSize = `${CW/3}px ${CH/3}px`;

renderTemplate();
buildSlots();

// Auto-load template.png from project folder
(function autoLoad() {
  const img = new Image();
  img.onload = async () => {
    customTmpl = img;
    resizeCard(Math.round(CARD_W * img.naturalHeight / img.naturalWidth));
    const found = await detectSlots(img);
    if (found && found.length === 4) slotRects = found;
    renderTemplate();
    renderPhotos();
    buildSlots();
  };
  img.onerror = () => {};
  img.src = 'template.png?' + Date.now();
}());

// ══════════════════════════════════════════════════════════
//  TEMPLATE LAYER
// ══════════════════════════════════════════════════════════
function renderTemplate() {
  tCtx.clearRect(0, 0, CARD_W, CARD_H);

  if (customTmpl) {
    tCtx.drawImage(customTmpl, 0, 0, CARD_W, CARD_H);
  } else {
    tCtx.fillStyle = BG;
    tCtx.fillRect(0, 0, CARD_W, CARD_H);
    addGrain(tCtx, CARD_W, CARD_H);

    tCtx.globalCompositeOperation = 'destination-out';
    for (const r of slotRects) {
      tCtx.fillStyle = '#000';
      tCtx.fillRect(r.x, r.y, r.w, r.h);
    }
    tCtx.globalCompositeOperation = 'source-over';
  }
}

function addGrain(ctx, w, h) {
  const id = ctx.getImageData(0, 0, w, h);
  const d  = id.data;
  let s = 0xdeadbeef;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000; };
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 18;
    d[i]   = n < -d[i]   ? 0 : n + d[i]   > 255 ? 255 : d[i]   + n;
    d[i+1] = n < -d[i+1] ? 0 : n + d[i+1] > 255 ? 255 : d[i+1] + n;
    d[i+2] = n < -d[i+2] ? 0 : n + d[i+2] > 255 ? 255 : d[i+2] + n;
  }
  ctx.putImageData(id, 0, 0);
}

// ══════════════════════════════════════════════════════════
//  PHOTO LAYER
// ══════════════════════════════════════════════════════════
function renderPhotos() {
  pCtx.clearRect(0, 0, CARD_W, CARD_H);
  for (let i = 0; i < NUM; i++) {
    if (!imgs[i]) continue;
    const r = slotRects[i];
    pCtx.drawImage(imgs[i], r.x, r.y, r.w, r.h);
  }
}

// ══════════════════════════════════════════════════════════
//  SLOT TARGETS (clickable overlays)
// ══════════════════════════════════════════════════════════
function buildSlots() {
  card.querySelectorAll('.slot-hit').forEach(e => e.remove());

  slotRects.forEach((r, i) => {
    const div = document.createElement('div');
    div.className = 'slot-hit';
    div.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
    div.dataset.i = i;

    div.innerHTML = `
      <div class="slot-ph${imgs[i] ? ' gone' : ''}">
        <div class="plus-ring">
          <svg viewBox="0 0 16 16">
            <line x1="8" y1="2" x2="8" y2="14" stroke-width="1.4" stroke-linecap="round"/>
            <line x1="2" y1="8" x2="14" y2="8" stroke-width="1.4" stroke-linecap="round"/>
          </svg>
        </div>
        <span class="slot-lbl">Photo ${i + 1}</span>
      </div>
      <div class="slot-hover"><span>Retake</span></div>`;

    div.addEventListener('click', () => pickPhoto(i));
    card.appendChild(div);
  });
}

function setSlotFilled(i) {
  const hit = card.querySelectorAll('.slot-hit')[i];
  if (hit) hit.querySelector('.slot-ph').classList.add('gone');
}

// ══════════════════════════════════════════════════════════
//  FILE UPLOAD
// ══════════════════════════════════════════════════════════
function pickPhoto(i) {
  curSlot = i;
  if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
    document.getElementById('pickSheet').classList.add('open');
  } else {
    fileIn.click();
  }
}

document.getElementById('pickLibrary').addEventListener('click', () => {
  document.getElementById('pickSheet').classList.remove('open');
  fileIn.click();
});
document.getElementById('pickCamera').addEventListener('click', () => {
  document.getElementById('pickSheet').classList.remove('open');
  document.getElementById('cameraIn').click();
});
document.getElementById('pickCancel').addEventListener('click', () => {
  document.getElementById('pickSheet').classList.remove('open');
  curSlot = -1;
});

function handleFile(f) {
  if (!f) return;
  const fr = new FileReader();
  fr.onload = ev => openCrop(ev.target.result);
  fr.readAsDataURL(f);
}

fileIn.addEventListener('change', e => { const f = e.target.files[0]; fileIn.value = ''; handleFile(f); });
document.getElementById('cameraIn').addEventListener('change', e => {
  const f = e.target.files[0];
  document.getElementById('cameraIn').value = '';
  handleFile(f);
});

// ══════════════════════════════════════════════════════════
//  EXTRA ACTIONS
// ══════════════════════════════════════════════════════════
document.getElementById('btnShare').addEventListener('click', async () => {
  if (navigator.share) {
    try { await navigator.share({ title: 'XQU PhotoBooth', url: location.href }); } catch(e) {}
  } else {
    await navigator.clipboard.writeText(location.href).catch(() => {});
    alert('链接已复制到剪贴板');
  }
});

document.getElementById('btnPrint').addEventListener('click', () => window.print());

document.getElementById('btnReset').addEventListener('click', () => {
  if (!confirm('清空所有照片重新开始？')) return;
  for (let i = 0; i < NUM; i++) { data[i] = null; imgs[i] = null; }
  renderPhotos();
  buildSlots();
  updateProgress();
});

// ══════════════════════════════════════════════════════════
//  TEMPLATE PNG UPLOAD
// ══════════════════════════════════════════════════════════
document.getElementById('btnTmpl').addEventListener('click', () => tmplIn.click());

tmplIn.addEventListener('change', e => {
  const f = e.target.files[0];
  if (!f) return;
  tmplIn.value = '';
  const fr = new FileReader();
  fr.onload = ev => {
    const img = new Image();
    img.onload = async () => {
      customTmpl = img;
      resizeCard(Math.round(CARD_W * img.naturalHeight / img.naturalWidth));
      const found = await detectSlots(img);
      if (found && found.length === 4) slotRects = found;
      renderTemplate();
      renderPhotos();
      buildSlots();
    };
    img.src = ev.target.result;
  };
  fr.readAsDataURL(f);
});

// ── Transparent-area detection via BFS ──────────────────
async function detectSlots(img) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const tmp = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const tc  = tmp.getContext('2d');
  tc.drawImage(img, 0, 0);
  const { data } = tc.getImageData(0, 0, W, H);

  const mask    = new Uint8Array(W * H);
  const visited = new Uint8Array(W * H);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 64) mask[i >> 2] = 1;
  }

  const regions = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (!mask[idx] || visited[idx]) continue;

      const reg = { minX: x, maxX: x, minY: y, maxY: y, size: 0 };
      const stk = [idx];
      visited[idx] = 1;

      while (stk.length) {
        const c  = stk.pop();
        const cx = c % W, cy = c / W | 0;
        if (cx < reg.minX) reg.minX = cx;
        if (cx > reg.maxX) reg.maxX = cx;
        if (cy < reg.minY) reg.minY = cy;
        if (cy > reg.maxY) reg.maxY = cy;
        reg.size++;

        const nb = [c - 1, c + 1, c - W, c + W];
        for (const n of nb) {
          if (n < 0 || n >= mask.length) continue;
          if (n === c - 1 && cx === 0) continue;
          if (n === c + 1 && cx === W - 1) continue;
          if (mask[n] && !visited[n]) { visited[n] = 1; stk.push(n); }
        }
      }
      regions.push(reg);
    }
  }

  regions.sort((a, b) => b.size - a.size);
  const top4 = regions.slice(0, 4).sort((a, b) => a.minY - b.minY);

  const sx = CARD_W / W, sy = CARD_H / H;
  return top4.map(r => ({
    x: Math.round(r.minX * sx),
    y: Math.round(r.minY * sy),
    w: Math.round((r.maxX - r.minX + 1) * sx),
    h: Math.round((r.maxY - r.minY + 1) * sy)
  }));
}

// ══════════════════════════════════════════════════════════
//  CROP MODAL
// ══════════════════════════════════════════════════════════
function openCrop(src) {
  const img = new Image();
  img.onload = () => {
    const sc = Math.max(CW / img.naturalWidth, CH / img.naturalHeight);
    cropSt = {
      img, scale: sc, min: sc,
      ox: (CW - img.naturalWidth * sc) / 2,
      oy: (CH - img.naturalHeight * sc) / 2
    };
    drawCrop();
    modal.classList.add('open');
  };
  img.src = src;
}

function drawCrop() {
  const ctx = cropCv.getContext('2d');
  ctx.clearRect(0, 0, CW, CH);
  ctx.drawImage(cropSt.img, cropSt.ox, cropSt.oy,
    cropSt.img.naturalWidth * cropSt.scale,
    cropSt.img.naturalHeight * cropSt.scale);
  zVal.textContent = Math.round(cropSt.scale / cropSt.min * 100) + '%';
}

function clampCrop() {
  const iw = cropSt.img.naturalWidth * cropSt.scale;
  const ih = cropSt.img.naturalHeight * cropSt.scale;
  cropSt.ox = Math.min(0, Math.max(CW - iw, cropSt.ox));
  cropSt.oy = Math.min(0, Math.max(CH - ih, cropSt.oy));
}

function applyZoom(ratio, cx, cy) {
  const rect = cropWrap.getBoundingClientRect();
  const lx = cx - rect.left, ly = cy - rect.top;
  const ns = Math.max(cropSt.min, cropSt.scale * ratio);
  const r  = ns / cropSt.scale;
  cropSt.ox = lx - (lx - cropSt.ox) * r;
  cropSt.oy = ly - (ly - cropSt.oy) * r;
  cropSt.scale = ns;
  clampCrop(); drawCrop();
}

// — Mouse —
cropWrap.addEventListener('mousedown', e => {
  drag = { x: e.clientX - cropSt.ox, y: e.clientY - cropSt.oy };
});
window.addEventListener('mousemove', e => {
  if (!drag) return;
  cropSt.ox = e.clientX - drag.x;
  cropSt.oy = e.clientY - drag.y;
  clampCrop(); drawCrop();
});
window.addEventListener('mouseup', () => drag = null);
cropWrap.addEventListener('wheel', e => {
  e.preventDefault();
  applyZoom(e.deltaY > 0 ? 0.91 : 1.10, e.clientX, e.clientY);
}, { passive: false });

// — Touch —
cropWrap.addEventListener('touchstart', e => {
  e.preventDefault();
  if (e.touches.length === 1) {
    drag  = { x: e.touches[0].clientX - cropSt.ox, y: e.touches[0].clientY - cropSt.oy };
    pinch = null;
  } else if (e.touches.length === 2) {
    drag  = null;
    pinch = pd(e.touches);
  }
}, { passive: false });

cropWrap.addEventListener('touchmove', e => {
  e.preventDefault();
  if (e.touches.length === 1 && drag) {
    cropSt.ox = e.touches[0].clientX - drag.x;
    cropSt.oy = e.touches[0].clientY - drag.y;
    clampCrop(); drawCrop();
  } else if (e.touches.length === 2 && pinch) {
    const d  = pd(e.touches);
    const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    applyZoom(d / pinch, cx, cy);
    pinch = d;
  }
}, { passive: false });

cropWrap.addEventListener('touchend', () => { drag = pinch = null; });
const pd = t => Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY);

document.getElementById('zIn').addEventListener('click',  () => applyZoom(1.15, CW/2, CH/2));
document.getElementById('zOut').addEventListener('click', () => applyZoom(0.87, CW/2, CH/2));

document.getElementById('mCancel').addEventListener('click', () => {
  modal.classList.remove('open'); curSlot = -1;
});

document.getElementById('mOk').addEventListener('click', confirmCrop);

function confirmCrop() {
  const sr = slotRects[curSlot];
  const OW = sr.w * 2, OH = sr.h * 2;
  const s  = OW / CW;
  const cv = Object.assign(document.createElement('canvas'), { width: OW, height: OH });
  const cx = cv.getContext('2d');
  cx.drawImage(cropSt.img,
    cropSt.ox * s, cropSt.oy * s,
    cropSt.img.naturalWidth * cropSt.scale * s,
    cropSt.img.naturalHeight * cropSt.scale * s);

  // B&W conversion
  const id = cx.getImageData(0, 0, OW, OH);
  const d  = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i+1] + 0.114 * d[i+2];
    d[i] = d[i+1] = d[i+2] = g;
  }
  cx.putImageData(id, 0, 0);

  data[curSlot] = cv.toDataURL('image/jpeg', 0.93);

  const loaded = new Image();
  loaded.onload = () => {
    imgs[curSlot] = loaded;
    setSlotFilled(curSlot);
    renderPhotos();
    updateProgress();
  };
  loaded.src = data[curSlot];
  modal.classList.remove('open');
}

function updateProgress() {
  const n = imgs.filter(Boolean).length;
  prog.textContent = n < NUM ? `${n} / 4 photos added` : 'Ready to download';
}

// ══════════════════════════════════════════════════════════
//  DOWNLOAD
// ══════════════════════════════════════════════════════════
btnDL.addEventListener('click', exportJPG);

async function exportJPG() {
  const filled = imgs.filter(Boolean).length;
  if (filled === 0) { alert('请先上传照片'); return; }
  gen.classList.add('show');
  await new Promise(r => setTimeout(r, 60));

  const S  = 3;   // 3× hi-res: 900 × 2520
  const W  = CARD_W * S, H = CARD_H * S;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const cx = cv.getContext('2d');

  // Photos
  for (let i = 0; i < NUM; i++) {
    if (!imgs[i]) continue;
    const r = slotRects[i];
    cx.drawImage(imgs[i], r.x*S, r.y*S, r.w*S, r.h*S);
  }

  // Template overlay
  if (customTmpl) {
    cx.drawImage(customTmpl, 0, 0, W, H);
  } else {
    const tc = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const tx = tc.getContext('2d');
    tx.fillStyle = BG;
    tx.fillRect(0, 0, W, H);
    tx.globalCompositeOperation = 'destination-out';
    for (const r of slotRects) {
      tx.fillStyle = '#000';
      tx.fillRect(r.x*S, r.y*S, r.w*S, r.h*S);
    }
    cx.drawImage(tc, 0, 0);
  }

  // Text labels
  const PAD = 18 * S;
  cx.font = `italic ${11*S}px Georgia, serif`;
  cx.fillStyle = '#2A2620';
  cx.textBaseline = 'alphabetic';

  cx.textAlign = 'left';
  cx.fillText('XQU', PAD, 34 * S);

  cx.textAlign = 'right';
  cx.fillText('PhotoBooth', W - PAD, 34 * S);

  const bl = document.getElementById('inBL').value.trim();
  const br = document.getElementById('inBR').value.trim();
  if (bl) { cx.textAlign = 'left';  cx.fillText(bl, PAD, H - 14*S); }
  if (br) { cx.textAlign = 'right'; cx.fillText(br, W - PAD, H - 14*S); }

  const a = Object.assign(document.createElement('a'), {
    download: 'XQU-photobooth.jpg',
    href: cv.toDataURL('image/jpeg', 0.95)
  });
  a.click();
  gen.classList.remove('show');
}
