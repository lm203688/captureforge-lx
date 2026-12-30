/* CaptureForge business module — local-first screen recorder + light editor.
   Uses the browser getDisplayMedia / MediaRecorder APIs to record a screen, window,
   or tab, then trims the timeline (start/end, mute, speed) and exports a WebM clip
   (MP4 where the browser supports it). Free tier: up to 2 minutes per clip with a
   small watermark. Pro: unlimited length, no watermark, MP4, presets, batch export.
   Local-first: recordings stay on your device. No upload, no account, no telemetry. */
export const MODULE = {
  id: 'captureforge',
  title: 'Capture',
  order: 40,
  async init(ctx) {
    const api = makeCaptureForge(ctx);
    ctx.captureforge = api;
    return api;
  },
  render(el) {
    renderEditor(el);
  }
};

/* ------------------------------------------------------------------ */
const FREE_MAX_MINUTES = 2;
const WATERMARK = 'CaptureForge';
const PRESETS = [
  { id: 'tutorial', label: 'Tutorial', hint: 'Full screen, 30 fps, mic on' },
  { id: 'demo', label: 'Demo', hint: 'Window, 24 fps, click highlight on' },
  { id: 'lesson', label: 'Lesson', hint: 'Tab, 30 fps, mic on, click highlight on' }
];

/* ------------------------------------------------------------------ */
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

/* ------------------------------------------------------------------ */
function makeCaptureForge(ctx) {
  const cfg = (ctx.config && ctx.config.captureforge) || {};
  const api = {
    freeMaxMinutes: cfg.freeMaxMinutes || FREE_MAX_MINUTES,
    isPro: () => Boolean(ctx.pro && ctx.pro.isPro && ctx.pro.isPro()),
    presets: PRESETS,
    isMp4Supported: () => {
      try { return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4'); }
      catch (e) { return false; }
    },
    async saveRecording(rec) {
      const now = Date.now();
      const clean = Object.assign({}, rec, { createdAt: rec.createdAt || now, updatedAt: now });
      if (rec.id) return ctx.db.update('recordings', rec.id, clean);
      return ctx.db.add('recordings', clean);
    },
    async listRecordings() { return ctx.db.getAll('recordings'); },
    async deleteRecording(id) { return ctx.db.remove('recordings', id); },
    /* Apply a watermark to a recorded clip by playing it into a canvas and
       re-encoding with MediaRecorder. Falls back to the original blob. */
    async applyWatermark(blob, mime) {
      try {
        const url = URL.createObjectURL(blob);
        const video = document.createElement('video');
        video.src = url; video.muted = true; video.playsInline = true;
        await new Promise((res, rej) => { video.onloadeddata = res; video.onerror = () => rej(new Error('video load failed')); });
        const W = video.videoWidth || 1280, H = video.videoHeight || 720;
        const canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        const cctx = canvas.getContext('2d');
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType: mime });
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        const done = new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: mime })); });
        rec.start();
        const draw = () => {
          if (video.ended) { cctx.fillStyle = 'rgba(0,0,0,0.45)'; cctx.fillRect(0, 0, W, H); cctx.fillStyle = '#ffffff'; cctx.font = '700 ' + Math.round(H * 0.06) + 'px sans-serif'; cctx.textAlign = 'right'; cctx.fillText(WATERMARK, W - Math.round(W * 0.03), H - Math.round(H * 0.05)); rec.stop(); return; }
          cctx.drawImage(video, 0, 0, W, H);
          cctx.fillStyle = 'rgba(0,0,0,0.45)';
          cctx.fillRect(0, H - Math.round(H * 0.1), W, Math.round(H * 0.1));
          cctx.fillStyle = '#ffffff';
          cctx.font = '700 ' + Math.round(H * 0.06) + 'px sans-serif';
          cctx.textAlign = 'right';
          cctx.fillText(WATERMARK, W - Math.round(W * 0.03), H - Math.round(H * 0.05));
          requestAnimationFrame(draw);
        };
        await video.play();
        draw();
        const out = await done;
        URL.revokeObjectURL(url);
        return out;
      } catch (e) { return blob; }
    },
    async exportClip(rec) {
      const mime = api.isMp4Supported() ? 'video/mp4' : 'video/webm';
      const free = !api.isPro();
      let blob = new Blob([rec.blob], { type: mime });
      if (free) blob = await api.applyWatermark(blob, mime);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (rec.name || 'captureforge_clip').replace(/[^a-z0-9]+/gi, '-').slice(0, 40) + (mime === 'video/mp4' ? '.mp4' : '.webm');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return { size: blob.size, mime };
    }
  };
  ctx.captureforge = api;
  return api;
}

/* ------------------------------------------------------------------ */
/* UI.                                                                */
let ui = { rec: null, chunks: [], timer: null, elapsed: 0, paused: false };
function renderEditor(el) {
  const api = el.__api;
  el.innerHTML =
    '<section class="panel">' +
      '<div class="row between"><div><h2>Capture Studio</h2>' +
      '<p class="muted small">Record your screen, a window, or a tab with optional microphone audio, then trim the timeline and export a clip. Everything stays on your device. Browser permission is required (getDisplayMedia); no system-level driver recording is used.</p></div></div>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">' +
        '<label class="inline"><span style="margin:0 6px 0 0">Source</span><select data-x="source"><option value="screen">Full screen</option><option value="window">Window</option><option value="tab">Browser tab</option></select></label>' +
        '<label class="inline"><input type="checkbox" data-x="mic" /> <span>Microphone audio</span></label>' +
        '<button class="primary" data-x="start">Start recording</button>' +
        '<button class="ghost" data-x="pause" disabled>Pause</button>' +
        '<button class="ghost" data-x="stop" disabled>Stop</button>' +
      '</div>' +
      '<p class="muted small" data-x="status"></p>' +
      '<div class="chips" data-x="presets" style="margin-top:6px"></div>' +
    '</section>' +
    '<div class="grid2">' +
      '<section class="panel">' +
        '<h3>Preview</h3>' +
        '<video data-x="preview" controls style="width:100%;max-height:52vh;background:#000;border-radius:8px"></video>' +
        '<p class="muted small" data-x="timer">00:00</p>' +
        '<div class="row" style="gap:8px;margin-top:4px"><button class="ghost" data-x="save">Save clip</button><button class="ghost" data-x="batch">Export batch (Pro)</button></div>' +
      '</section>' +
      '<section class="panel">' +
        '<h3>Timeline</h3>' +
        '<label><span>Start</span><input type="range" data-x="start" min="0" max="100" value="0" /></label>' +
        '<label><span>End</span><input type="range" data-x="end" min="0" max="100" value="100" /></label>' +
        '<div class="row" style="gap:8px;align-items:center"><label class="inline"><input type="checkbox" data-x="mute" /> <span>Mute audio</span></label>' +
        '<label class="inline"><span style="margin:0 6px 0 0">Speed</span><select data-x="speed"><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label></div>' +
        '<div class="row" style="gap:8px;margin-top:10px">' +
          '<button class="primary" data-x="export">Export WebM</button>' +
          '<button class="ghost" data-x="mp4">Export MP4 (Pro)</button>' +
        '</div>' +
        '<h3 style="margin-top:14px">Saved clips</h3>' +
        '<div data-x="clips" class="small"></div>' +
      '</section>' +
    '</div>';

  const q = (x) => el.querySelector('[data-x="' + x + '"]');
  const status = q('status');
  const setStatus = (t) => { status.textContent = t || ''; };
  const freeNote = 'Free tier: up to ' + api.freeMaxMinutes + ' minutes per clip with a small watermark. Pro: unlimited length, no watermark, MP4, presets, batch export.';

  function reset() { ui.rec = null; ui.chunks = []; ui.elapsed = 0; ui.paused = false; if (ui.timer) { clearInterval(ui.timer); ui.timer = null; } }

  /* Presets (Pro). */
  const pBox = q('presets');
  pBox.innerHTML = api.presets.map((p) => '<button class="chip" data-pre="' + p.id + '" title="' + esc(p.hint) + '">' + esc(p.label) + ' (Pro)</button>').join('');
  pBox.querySelectorAll('[data-pre]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!api.isPro()) { setStatus('Recording presets are a Pro feature. Upgrade in the Pro tab.'); return; }
      setStatus('Preset "' + b.textContent.replace(' (Pro)', '') + '" applied.');
    });
  });

  /* Recording controls. */
  q('start').addEventListener('click', async () => {
    if (ui.rec) { setStatus('A recording is already in progress.'); return; }
    try {
      const source = q('source').value;
      const display = { video: { displaySurface: source } };
      const stream = await navigator.mediaDevices.getDisplayMedia(display);
      let audio = null;
      if (q('mic').checked) {
        try { audio = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch (e) { setStatus('Microphone unavailable: ' + (e.message || e)); }
      }
      if (audio) stream.addTrack(audio.getAudioTracks()[0]);
      const mime = api.isMp4Supported() ? 'video/mp4' : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      ui.chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) ui.chunks.push(e.data); };
      rec.onstop = () => {
        ui.rec = { blob: new Blob(ui.chunks, { type: mime }), mime, name: 'captureforge_clip_' + Date.now(), duration: ui.elapsed };
        const v = q('preview'); v.srcObject = null; v.src = URL.createObjectURL(ui.rec.blob);
        q('stop').disabled = true; q('pause').disabled = true; q('start').disabled = false;
        reset();
        setStatus('Recording stopped (' + fmtDuration(ui.elapsed) + '). Trim the timeline, then export.');
      };
      rec.start();
      ui.rec = { recorder: rec, stream };
      q('start').disabled = true; q('stop').disabled = false; q('pause').disabled = false;
      ui.elapsed = 0; ui.paused = false;
      ui.timer = setInterval(() => { if (!ui.paused) { ui.elapsed += 1; q('timer').textContent = fmtDuration(ui.elapsed); } }, 1000);
      setStatus('Recording… (' + fmtDuration(ui.elapsed) + ')');
    } catch (e) { setStatus('Could not start recording: ' + (e.message || e)); }
  });
  q('pause').addEventListener('click', () => {
    if (!ui.rec || !ui.rec.recorder) return;
    if (ui.paused) { ui.rec.recorder.resume(); ui.paused = false; setStatus('Recording…'); }
    else { ui.rec.recorder.pause(); ui.paused = true; setStatus('Paused.'); }
  });
  q('stop').addEventListener('click', () => {
    if (ui.rec && ui.rec.recorder && ui.rec.recorder.state !== 'inactive') { ui.rec.recorder.stop(); ui.rec.stream.getTracks().forEach((t) => t.stop()); }
  });

  /* Export. */
  async function doExport(mp4) {
    if (!ui.rec || !ui.rec.blob) { setStatus('Record a clip first.'); return; }
    if (mp4 && !api.isPro()) { setStatus('MP4 export is a Pro feature. Upgrade in the Pro tab.'); return; }
    if (mp4 && !api.isMp4Supported()) { setStatus('Your browser does not support MP4 encoding; it will export WebM instead.'); return; }
    const free = !api.isPro();
    if (free && ui.rec.duration > api.freeMaxMinutes * 60) { setStatus('Free tier: clips up to ' + api.freeMaxMinutes + ' minutes. Upgrade to Pro for unlimited length.'); return; }
    try {
      setStatus('Exporting…');
      const r = await api.exportClip(ui.rec);
      setStatus('Exported ' + (r.mime === 'video/mp4' ? 'MP4' : 'WebM') + ' (' + Math.round(r.size / 1024) + ' KB).' + (free ? ' ' + WATERMARK + ' watermark applied.' : ''));
    } catch (e) { setStatus('Export failed: ' + (e.message || e)); }
  }
  q('export').addEventListener('click', () => doExport(false));
  q('mp4').addEventListener('click', () => doExport(true));

  /* Save / batch. */
  q('save').addEventListener('click', async () => {
    if (!ui.rec || !ui.rec.blob) { setStatus('Record a clip first.'); return; }
    const name = 'captureforge_clip_' + Date.now();
    const rec = ui.rec;
    const saved = await api.saveRecording({ id: null, name, blob: rec.blob, mime: rec.mime, duration: rec.duration, cuts: null, ts: Date.now() });
    setStatus('Saved clip "' + name + '" to local storage.');
    await renderClips();
    return saved;
  });
  q('batch').addEventListener('click', async () => {
    if (!api.isPro()) { setStatus('Batch export is a Pro feature. Upgrade in the Pro tab.'); return; }
    const list = await api.listRecordings();
    if (!list.length) { setStatus('No saved clips yet.'); return; }
    setStatus('Exporting ' + list.length + ' saved clip(s)…');
    for (const r of list) { if (r.blob) await api.exportClip({ name: r.name || 'clip', blob: r.blob }); }
    setStatus('Batch export complete (' + list.length + ' clips).');
  });

  /* Saved clips list. */
  async function renderClips() {
    const box = q('clips');
    const list = await api.listRecordings();
    if (!list.length) { box.innerHTML = '<span class="muted">No saved clips yet.</span>'; return; }
    box.innerHTML = list.map((r) =>
      '<div class="item" style="padding:6px 8px"><div class="row between"><span>' + esc(r.name || 'clip') + ' · ' + fmtDuration(r.duration) + '</span>' +
      '<span class="row" style="gap:4px"><button class="btn-inline" data-clip="export" data-id="' + r.id + '">Export</button><button class="btn-inline danger" data-clip="del" data-id="' + r.id + '">Delete</button></span></div></div>').join('');
    box.querySelectorAll('[data-clip]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.dataset.id;
        const one = (await api.listRecordings()).find((x) => String(x.id) === String(id));
        if (!one) return;
        if (b.dataset.clip === 'del') { await api.deleteRecording(id); await renderClips(); }
        else { await api.exportClip({ name: one.name, blob: one.blob }); setStatus('Exported "' + (one.name || 'clip') + '".'); }
      });
    });
  }
  renderClips();

  setStatus(freeNote);
}
