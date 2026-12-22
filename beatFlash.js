// NAME: Beat Flash
// AUTHOR: gergiooooo
// DESCRIPTION: A glowing screen edge that flashes on the beat of the current Spotify song.
// VERSION: 7
// LICENSE: MIT
// When Spotify is not in front (second screen) it keeps running at 30 fps; you can also choose full speed or off.
(function BeatFlash() {
  if (!(window.Spicetify?.Player && Spicetify?.Platform && document.body)) {
    setTimeout(BeatFlash, 200);
    return;
  }
  if (window.__beatFlashLoaded) return;
  window.__beatFlashLoaded = true;

  const log = (...a) => console.log("[BeatFlash]", ...a);
  const notify = (msg, isError = false) => {
    log(msg);
    try { Spicetify.showNotification("Beat Flash: " + msg, isError); } catch (_) {}
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const KEY = "beat-flash-v4";
  const DEFAULTS = {
    enabled: true,
    bgMode: "slow",
    mode: "hammer",
    colorMode: "palette",
    strength: 100,
    width: 40,
    ambient: 10,
    offsetMs: 0,
    loudness: true,
    punch: true,
    wave: true,
  };
  let S = { ...DEFAULTS };
  try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (_) {}

  for (const k in DEFAULTS) if (typeof S[k] !== typeof DEFAULTS[k] || (typeof S[k] === "number" && !Number.isFinite(S[k]))) S[k] = DEFAULTS[k];
  if (!["slow", "full", "off"].includes(S.bgMode)) S.bgMode = DEFAULTS.bgMode;
  for (const [k, lo, hi] of [["strength", 20, 200], ["width", 10, 120], ["ambient", 0, 40], ["offsetMs", -300, 300]]) S[k] = Math.min(hi, Math.max(lo, S[k]));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} };

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  const hsl = (h, s, l) =>
    `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;

  function vivid([r, g, b]) {
    const [h, s, l] = rgbToHsl(r, g, b);
    if (s < 0.1) return { c: hsl(0.55, 0.35, 0.82), core: hsl(0.55, 0.2, 0.96) };
    return {
      c: hsl(h, Math.max(s, 0.85), Math.min(0.62, Math.max(0.52, l))),
      core: hsl(h, 0.95, 0.86),
    };
  }

  function exact([r, g, b]) {
    const [h, s, l] = rgbToHsl(r, g, b);
    return { c: `rgb(${r}, ${g}, ${b})`, core: hsl(h, s, Math.min(0.95, l + 0.35)) };
  }

  const FALLBACK = [
    { c: hsl(0.78, 0.9, 0.6), core: hsl(0.78, 0.9, 0.88) },
    { c: hsl(0.52, 0.95, 0.55), core: hsl(0.52, 0.9, 0.88) },
    { c: hsl(0.92, 0.9, 0.6), core: hsl(0.92, 0.9, 0.88) },
  ];

  let cover = null;
  let colors = FALLBACK;
  let colorIdx = 0;
  let rainbowHue = Math.random();

  function setColor({ c, core }) {
    const st = document.documentElement.style;
    st.setProperty("--bf-c", c);
    st.setProperty("--bf-core", core);
  }
  function currentColor() {
    if (S.colorMode === "rainbow")
      return { c: hsl(rainbowHue, 0.95, 0.58), core: hsl(rainbowHue, 0.9, 0.88) };
    return colors[colorIdx % colors.length];
  }
  function nextColor() {
    if (S.colorMode === "rainbow") {
      rainbowHue = (rainbowHue + 0.13) % 1;
      if (rainbowHue > 0.2 && rainbowHue < 0.44) rainbowHue = 0.44;
    }
    else if (colors.length > 1) colorIdx++;
    else return;
    setColor(currentColor());
  }
  function applyColorMode() {
    if (!cover) colors = FALLBACK;
    else if (S.colorMode === "palette")
      colors = (cover.palette.length ? cover.palette : [cover.avg]).map(vivid);
    else if (S.colorMode === "vivid") colors = [vivid(cover.avg)];
    else if (S.colorMode === "average") colors = [exact(cover.avg)];
    else colors = FALLBACK;
    colorIdx = 0;
    setColor(currentColor());
  }

  function toHttp(u) {
    if (!u || typeof u !== "string") return null;
    if (u.startsWith("spotify:image:")) return "https://i.scdn.co/image/" + u.split(":")[2];
    if (u.startsWith("http")) return u;
    return null;
  }
  function coverCandidates() {
    const item = Spicetify.Player.data?.item || Spicetify.Player.data?.track;
    const out = [];
    const imgs = item?.images || item?.album?.images;
    if (Array.isArray(imgs))
      [...imgs].sort((a, b) => (b.width || 0) - (a.width || 0)).forEach((i) => out.push(i?.url));
    const m = item?.metadata || {};
    out.push(m.image_xlarge_url, m.image_large_url, m.image_url, m.image_small_url);
    document
      .querySelectorAll('.main-nowPlayingWidget-coverArt img, [data-testid="cover-art-image"], img.cover-art-image')
      .forEach((el) => out.push(el.currentSrc || el.src));
    return [...new Set(out.map(toHttp).filter(Boolean))];
  }
  function imgFrom(src, cors) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image does not load"));
      img.src = src;
    });
  }
  async function loadImg(url) {
    try { return await imgFrom(url, true); } catch (_) {}
    const res = await fetch(url);
    const obj = URL.createObjectURL(await res.blob());
    setTimeout(() => URL.revokeObjectURL(obj), 2000);
    return imgFrom(obj, false);
  }
  function analyzeCover(img) {
    const N = 32;
    const cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, N, N);
    const d = ctx.getImageData(0, 0, N, N).data;
    let ar = 0, ag = 0, ab = 0, n = 0;
    const bins = Array.from({ length: 12 }, () => ({ r: 0, g: 0, b: 0, w: 0 }));
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      ar += r; ag += g; ab += b; n++;
      const [h, s, l] = rgbToHsl(r, g, b);
      if (s < 0.2 || l < 0.12 || l > 0.92) continue;
      const w = s * (1 - Math.abs(l - 0.5) * 1.2);
      const bin = bins[Math.floor(h * 12) % 12];
      bin.r += r * w; bin.g += g * w; bin.b += b * w; bin.w += w;
    }
    const avg = [Math.round(ar / n), Math.round(ag / n), Math.round(ab / n)];
    const sorted = bins.filter((x) => x.w > 0).sort((a, b) => b.w - a.w);
    const top = sorted[0]?.w || 0;
    const palette = sorted
      .filter((x) => x.w > top * 0.12)
      .slice(0, 3)
      .map((x) => [Math.round(x.r / x.w), Math.round(x.g / x.w), Math.round(x.b / x.w)]);
    return { avg, palette };
  }
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return null;
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  async function updateCover(tok) {
    for (let attempt = 0; attempt < 4; attempt++) {
      for (const url of coverCandidates()) {
        try {
          const img = await loadImg(url);
          const res = analyzeCover(img);
          if (tok !== token) return;
          cover = res;
          applyColorMode();
          return;
        } catch (e) {
          log("Cover-Versuch fehlgeschlagen:", url, e?.message || e);
        }
      }
      await sleep(400);
      if (tok !== token) return;
    }

    try {
      const uri = Spicetify.Player.data?.item?.uri;
      const pal = uri && (await Spicetify.colorExtractor(uri));
      const rgbs = pal
        ? [pal.VIBRANT, pal.LIGHT_VIBRANT, pal.PROMINENT, pal.DESATURATED].map(hexToRgb).filter(Boolean)
        : [];
      if (rgbs.length && tok === token) {
        cover = { avg: rgbs[0], palette: rgbs.slice(0, 3) };
        applyColorMode();
        return;
      }
    } catch (_) {}
    if (tok === token) { cover = null; applyColorMode(); }
  }

  document.getElementById("beat-flash-overlay")?.remove();
  const style = document.createElement("style");
  style.id = "bf-style";
  style.textContent = `
    :root { --bf-c: ${FALLBACK[0].c}; --bf-core: ${FALLBACK[0].core}; --bf-w: 40px; }
    #bf-root { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; }
    #bf-root > div { position: absolute; inset: 0; opacity: 0; will-change: opacity; }
    #bf-glow { box-shadow: inset 0 0 calc(var(--bf-w) * 1.6) calc(var(--bf-w) * 0.7) var(--bf-c); }
    #bf-core { box-shadow: inset 0 0 calc(var(--bf-w) * 0.35) calc(var(--bf-w) * 0.12) var(--bf-core); }
    #bf-wave { border-radius: 40px; box-shadow: inset 0 0 90px 10px var(--bf-c), inset 0 0 14px 2px var(--bf-core); }
    #bf-punch { background: radial-gradient(ellipse at center, transparent 40%, var(--bf-c) 150%); }

    #bf-panel { position: fixed; right: 24px; bottom: 110px; width: 310px; max-height: 72vh; overflow: auto;
      z-index: 2147483647; pointer-events: auto; display: none;
      background: rgba(16, 16, 20, 0.94); backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 14px 16px;
      color: #eee; font: 13px/1.4 var(--font-family, system-ui, sans-serif);
      box-shadow: 0 14px 44px rgba(0, 0, 0, 0.65), 0 0 22px -6px var(--bf-c); }
    #bf-panel.open { display: block; }
    #bf-panel * { box-sizing: border-box; }
    .bf-head { display: flex; align-items: center; gap: 8px; font-size: 15px; margin-bottom: 4px; }
    .bf-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--bf-c); box-shadow: 0 0 10px var(--bf-c); }
    .bf-x { margin-left: auto; background: none; border: 0; color: #999; cursor: pointer; font-size: 15px; }
    .bf-x:hover { color: #fff; }
    .bf-status { font-size: 12px; color: #9a9a9a; margin-bottom: 8px; min-height: 17px; }
    .bf-status.err { color: #ff7a7a; }
    .bf-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 10px 0; cursor: pointer; }
    .bf-col { flex-direction: column; align-items: stretch; gap: 4px; }
    .bf-col > span { display: flex; justify-content: space-between; }
    .bf-row em { font-style: normal; color: var(--bf-core); font-variant-numeric: tabular-nums; }
    #bf-panel select { background: #26262c; color: #eee; border: 1px solid #3a3a42; border-radius: 6px;
      padding: 4px 6px; max-width: 180px; font: inherit; cursor: pointer; }
    #bf-panel input[type=range] { width: 100%; accent-color: var(--bf-c); cursor: pointer; }
    #bf-panel input[type=checkbox] { accent-color: var(--bf-c); width: 18px; height: 18px; cursor: pointer; }
    .bf-sub { font-size: 11px; color: #777; }
    .bf-btns { display: flex; gap: 8px; margin-top: 14px; }
    .bf-btns button { flex: 1; padding: 8px; border-radius: 999px; border: 0; cursor: pointer; font-weight: 700; font: inherit; font-weight: 700; }
    .bf-btns [data-a=test] { background: var(--bf-c); color: #000; }
    .bf-btns [data-a=reset] { background: #26262c; color: #ddd; }
    .bf-hint { font-size: 11px; color: #666; margin-top: 10px; text-align: center; }
    #bf-fab { position: fixed; left: 16px; bottom: 100px; width: 36px; height: 36px; border-radius: 50%; border: 0;
      background: var(--bf-c); color: #000; box-shadow: 0 0 14px var(--bf-c); z-index: 2147483647;
      cursor: pointer; pointer-events: auto; display: grid; place-items: center; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "bf-root";
  root.innerHTML = `<div id="bf-wave"></div><div id="bf-punch"></div><div id="bf-glow"></div><div id="bf-core"></div>`;
  document.body.appendChild(root);
  const glowEl = root.querySelector("#bf-glow");
  const coreEl = root.querySelector("#bf-core");
  const punchEl = root.querySelector("#bf-punch"), waveEl = root.querySelector("#bf-wave");

  const setWidth = () => document.documentElement.style.setProperty("--bf-w", S.width + "px");
  setWidth();
  setColor(currentColor());

  let token = 0;
  let analysis = null;
  let events = [];
  let nextIdx = 0;
  let statusText = "Loading…";
  let statusErr = false;

  const currentT = () => Spicetify.Player.getProgress() - S.offsetMs;

  function resync(t) {
    let lo = 0, hi = events.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    nextIdx = lo;
  }

  function buildEvents() {
    events = [];
    if (!analysis) return;
    const beats = analysis.beats || [];
    const bars = analysis.bars || [];
    const segs = (analysis.segments || []).filter((s) => Number.isFinite(s?.loudness_max));

    let lo = -40, hi = -5;
    if (segs.length) {
      const v = segs.map((s) => s.loudness_max).sort((a, b) => a - b);
      lo = v[Math.floor(v.length * 0.1)];
      hi = v[Math.floor(v.length * 0.98)];
      if (hi - lo < 3) lo = hi - 3;
    }
    let si = 0;
    const loudAt = (t) => {
      if (!segs.length || !S.loudness) return 1;
      while (si < segs.length - 1 && segs[si + 1].start <= t) si++;
      const x = (segs[si].loudness_max - lo) / (hi - lo);
      return 0.3 + 0.7 * Math.min(1, Math.max(0, x));
    };
    let bi = 0;
    const isBar = (t) => {
      while (bi < bars.length && bars[bi].start < t - 0.07) bi++;
      return bi < bars.length && Math.abs(bars[bi].start - t) <= 0.07;
    };

    const beatW = S.mode === "every" ? 1 : S.mode === "hammer" ? 0.45 : 0;
    const barW = S.mode === "every" ? 1 : 1.15;
    const src = beats.length ? beats : bars;
    for (const b of src) {
      const bar = beats.length ? isBar(b.start) : true;
      const w = bar ? barW : beatW;
      if (w <= 0) continue;
      events.push({ t: b.start * 1000, s: w * loudAt(b.start), bar });
    }
    resync(currentT());
  }

  function setStatus(text, err = false) {
    statusText = text;
    statusErr = err;
    if (panel) {
      const el = panel.querySelector(".bf-status");
      el.textContent = text;
      el.classList.toggle("err", err);
    }
  }

  async function onSongChange() {
    const tok = ++token;
    analysis = null;
    events = [];
    nextIdx = 0;
    setStatus("Loading song…");

    updateCover(tok);

    if (typeof Spicetify.getAudioData !== "function") {
      setStatus("getAudioData missing – run 'spicetify update'", true);
      return;
    }
    try {
      const data = await Spicetify.getAudioData();
      if (tok !== token) return;
      if (data?.beats?.length || data?.bars?.length) {
        analysis = data;
        lastProg = Spicetify.Player.getProgress();
        buildEvents();
        const bpm = data.track?.tempo ? `${Math.round(data.track.tempo)} BPM · ` : "";
        setStatus(`${bpm}${(data.beats || []).length} Beats · ${(data.bars || []).length} Bars`);
      } else {
        setStatus("No beat data for this track", true);
      }
    } catch (e) {
      if (tok !== token) return;
      const reason = e?.message || (typeof e === "object" ? JSON.stringify(e) : String(e));
      setStatus("Analysis failed: " + reason, true);
      console.error("[BeatFlash]", e);
    }
  }

  let glowE = 0, coreE = 0, punchE = 0, ambientNow = 0, waveAt = -1e9, waveK = 0;
  let lastFrame = performance.now();
  let lastProg = 0;
  const written = { g: -1, c: -1, p: -1, w: -1 };

  function hit(e) {
    const k = (S.strength / 100) * e.s;
    glowE = Math.max(glowE, Math.min(1.25, k));
    coreE = Math.max(coreE, Math.min(1, k * (e.bar ? 1 : 0.55)));
    if (e.bar) {
      if (S.wave && e.s > 0.95 && lastFrame - waveAt > 900) { waveAt = lastFrame; waveK = Math.min(0.75, 0.6 * k); }
      if (S.punch) punchE = Math.max(punchE, Math.min(0.4, 0.24 * k));
      if (S.colorMode === "palette" || S.colorMode === "rainbow") nextColor();
    }
  }

  function write(el, v, key) {
    v = Math.max(0, Math.min(1, v));
    if (Math.abs(v - written[key]) < 0.004) return;
    written[key] = v;
    el.style.opacity = v.toFixed(3);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (S.bgMode === "slow" && !document.hasFocus() && now - lastFrame < 31) return;
    const dt = Math.min(100, now - lastFrame);
    lastFrame = now;

    let playing = true;
    try { playing = Spicetify.Player.isPlaying(); } catch (_) {}
    if (document.hidden || (S.bgMode === "off" && !document.hasFocus())) { playing = false; glowE = coreE = punchE = ambientNow = 0; }

    if (S.enabled && playing && events.length) {
      const prog = Spicetify.Player.getProgress();
      const t = prog - S.offsetMs;
      if (prog < lastProg - 50 || prog - lastProg > 1500) resync(t);
      lastProg = prog;
      while (nextIdx < events.length && events[nextIdx].t <= t) {
        if (t - events[nextIdx].t < 150) hit(events[nextIdx]);
        nextIdx++;
      }
    }

    glowE *= Math.exp(-dt / 150);
    coreE *= Math.exp(-dt / 70);
    punchE *= Math.exp(-dt / 120);

    const targetAmb = S.enabled && playing ? S.ambient / 100 : 0;
    ambientNow += (targetAmb - ambientNow) * Math.min(1, dt / 300);

    write(glowEl, ambientNow + glowE, "g");
    write(coreEl, coreE, "c");
    write(punchEl, punchE, "p");
    const u = playing ? Math.min(1, (now - waveAt) / 700) : 1;
    if (u < 1) waveEl.style.transform = `scale(${(1.04 - 0.5 * (1 - (1 - u) ** 2)).toFixed(4)})`;
    write(waveEl, waveK * (1 - u) ** 1.5, "w");
  }

  const panel = document.createElement("div");
  panel.id = "bf-panel";
  panel.innerHTML = `
    <div class="bf-head"><span class="bf-dot"></span><b>Beat Flash</b><button class="bf-x" title="Close">✕</button></div>
    <div class="bf-status"></div>

    <label class="bf-row"><span>Active</span><input type="checkbox" data-k="enabled"></label>
    <label class="bf-row"><span>When Spotify is not in front</span>
      <select data-k="bgMode"><option value="slow">Keep running, saver mode</option><option value="full">Keep running, full speed</option><option value="off">Off</option></select></label>

    <label class="bf-row"><span>Mode</span>
      <select data-k="mode">
        <option value="hammer">Bar hammer</option>
        <option value="every">Every beat equal</option>
        <option value="bars">Bars only</option>
      </select></label>

    <label class="bf-row"><span>Color</span>
      <select data-k="colorMode">
        <option value="palette">Cover palette</option>
        <option value="vivid">Cover average, vivid</option>
        <option value="average">Cover average, exact</option>
        <option value="rainbow">Rainbow</option>
      </select></label>

    <label class="bf-row bf-col"><span>Strength <em data-v="strength"></em></span>
      <input type="range" min="20" max="200" step="5" data-k="strength"></label>

    <label class="bf-row bf-col"><span>Glow width <em data-v="width"></em></span>
      <input type="range" min="10" max="120" step="2" data-k="width"></label>

    <label class="bf-row bf-col"><span>Base glow <em data-v="ambient"></em></span>
      <input type="range" min="0" max="40" step="1" data-k="ambient"></label>

    <label class="bf-row bf-col"><span>Timing <em data-v="offsetMs"></em></span>
      <input type="range" min="-300" max="300" step="5" data-k="offsetMs">
      <span class="bf-sub">Flash before the sound → move right. After → move left.</span></label>

    <label class="bf-row"><span>Drops hit harder</span><input type="checkbox" data-k="loudness"></label>
    <label class="bf-row"><span>Bar punch (full screen)</span><input type="checkbox" data-k="punch"></label>
    <label class="bf-row"><span>Light wave on loud bars</span><input type="checkbox" data-k="wave"></label>

    <div class="bf-btns"><button data-a="test">Test flash</button><button data-a="reset">Reset</button></div>
    <div class="bf-hint">Ctrl+Alt+B opens and closes this window</div>
  `;
  document.body.appendChild(panel);

  const FMT = {
    strength: (v) => v + " %",
    width: (v) => v + " px",
    ambient: (v) => v + " %",
    offsetMs: (v) => (v === 0 ? "0 ms" : `${v > 0 ? "+" : ""}${v} ms (${v > 0 ? "later" : "earlier"})`),
  };

  function syncUI() {
    panel.querySelectorAll("[data-k]").forEach((el) => {
      const k = el.dataset.k;
      if (el.type === "checkbox") el.checked = !!S[k];
      else el.value = S[k];
    });
    panel.querySelectorAll("[data-v]").forEach((el) => {
      const k = el.dataset.v;
      el.textContent = FMT[k] ? FMT[k](S[k]) : S[k];
    });
    setStatus(statusText, statusErr);
  }

  function applySetting(k) {
    if (k === "width") setWidth();
    if (k === "mode" || k === "loudness") buildEvents();
    if (k === "colorMode") applyColorMode();
    if (k === "offsetMs") resync(currentT());
    if (k === "enabled" && !S.enabled) { glowE = coreE = punchE = 0; }
  }

  panel.querySelectorAll("[data-k]").forEach((el) => {
    const k = el.dataset.k;
    const handler = () => {
      if (el.type === "checkbox") S[k] = el.checked;
      else if (el.type === "range") S[k] = Number(el.value);
      else S[k] = el.value;
      save();
      applySetting(k);
      const v = panel.querySelector(`[data-v="${k}"]`);
      if (v) v.textContent = FMT[k] ? FMT[k](S[k]) : S[k];
    };
    el.addEventListener(el.type === "range" ? "input" : "change", handler);

    if (k === "strength" || k === "width") el.addEventListener("change", () => hit({ s: 1, bar: true }));
  });

  panel.querySelector('[data-a="test"]').addEventListener("click", () => hit({ s: 1.2, bar: true }));
  panel.querySelector('[data-a="reset"]').addEventListener("click", () => {
    S = { ...DEFAULTS };
    save();
    ["width", "mode", "colorMode", "offsetMs"].forEach(applySetting);
    syncUI();
    hit({ s: 1, bar: true });
  });

  let openedAt = 0;
  let closedAt = 0;
  const isLauncher = (el) => !!el?.closest?.('#bf-fab, [aria-label="Beat Flash"], [title="Beat Flash"]');
  function openPanel() { syncUI(); panel.classList.add("open"); openedAt = Date.now(); }
  function closePanel() { panel.classList.remove("open"); closedAt = Date.now(); }
  function togglePanel() {
    if (panel.classList.contains("open")) return closePanel();

    if (Date.now() - closedAt < 350) return;
    openPanel();
  }

  panel.querySelector(".bf-x").addEventListener("click", closePanel);
  document.addEventListener("pointerdown", (e) => {
    if (!panel.classList.contains("open")) return;
    if (panel.contains(e.target) || isLauncher(e.target)) return;
    if (Date.now() - openedAt < 250) return;
    closePanel();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.altKey && e.code === "KeyB") { e.preventDefault(); togglePanel(); }
    else if (e.key === "Escape" && panel.classList.contains("open")) closePanel();
  }, true);

  const ICON = `<svg role="img" height="16" width="16" viewBox="0 0 16 16" fill="currentColor"><path d="M9.6 0 2 9.2h5.1L5.9 16 14 6.6H8.9L9.6 0z"/></svg>`;

  function addFab() {
    if (document.getElementById("bf-fab")) return;
    const fab = document.createElement("button");
    fab.id = "bf-fab";
    fab.title = "Beat Flash";
    fab.innerHTML = ICON;
    fab.addEventListener("click", togglePanel);
    document.body.appendChild(fab);
  }

  function addLauncher(tries = 0) {
    let made = false;
    try {
      if (Spicetify.Playbar?.Button) {
        new Spicetify.Playbar.Button("Beat Flash", ICON, () => togglePanel(), false, false, true);
        made = true;
      }
    } catch (e) { log("Playbar button failed:", e); }
    if (!made) {
      try {
        if (Spicetify.Topbar?.Button) {
          new Spicetify.Topbar.Button("Beat Flash", ICON, () => togglePanel());
          made = true;
        }
      } catch (e) { log("Topbar button failed:", e); }
    }
    if (!made && tries < 20) { setTimeout(() => addLauncher(tries + 1), 250); return; }

    setTimeout(() => {
      if (!document.querySelector('[aria-label="Beat Flash"], [title="Beat Flash"]')) addFab();
    }, 2000);
  }

  Spicetify.Player.addEventListener("songchange", onSongChange);
  Spicetify.Player.addEventListener("onplaypause", () => {
    lastProg = Spicetify.Player.getProgress();
    resync(currentT());
  });

  addLauncher();
  syncUI();
  onSongChange();
  requestAnimationFrame(frame);
  setTimeout(() => hit({ s: 1.2, bar: true }), 600);
  log("v6 geladen");
})();
