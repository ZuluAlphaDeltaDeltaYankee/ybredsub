(function(){ if (!document.querySelector("link[rel~=icon]")) { var l = document.createElement("link"); l.rel = "icon"; l.href = "data:,"; document.head.appendChild(l); } })();
// UniBridge runtime shims, learned from CATS / CF / MSM ports. Injected into every web build.
(function () {
  // Stable virtual Android ID (MSM: empty ID => "Too Many Accounts Created").
  var k = "unibridge.androidId";
  var id = localStorage.getItem(k);
  if (!id) { var a = new Uint8Array(8); crypto.getRandomValues(a); id = Array.from(a, b => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem(k, id); }
  window.UNIBRIDGE_ANDROID_ID = id; window.ARC_JNI_getAndroidID = function () { return id; };
  // Unlock Web Audio on first interaction (CF: music and PCM effects use Web Audio).
  function unlock() { (window.__audioCtxs || []).forEach(c => c.state === "suspended" && c.resume()); }
  ["pointerdown", "keydown", "touchstart"].forEach(e => addEventListener(e, unlock, { once: false, passive: true }));
  // Fit canvas to the tab, keep aspect (CF: 16:9 preserved).
  function fit() { var c = document.querySelector("canvas"); if (!c) return; var w = c.width, h = c.height; if (!w || !h) return;
    var s = Math.min(innerWidth / w, innerHeight / h); c.style.width = w * s + "px"; c.style.height = h * s + "px"; }
  addEventListener("resize", fit); setInterval(fit, 1000);
  // Block outbound network except same-origin; games talk to the local guest/relay only.
  // ---- GitHub Pages: no COOP/COEP headers, and big files must be split. (1) register coi-sw.js, which adds the headers that
  // WebAssembly threads need, and reload once; (2) rebuild files that were split into <name>.000, <name>.001... (chunks.json)
  var coiTries = +(sessionStorage.getItem("ub-coi") || 0);
  if (!window.crossOriginIsolated && "serviceWorker" in navigator && window.isSecureContext && coiTries < 4) {
    sessionStorage.setItem("ub-coi", String(coiTries + 1)); window.__ubWaitReload = true;   // hold the big downloads until the reload
    var reloaded = false, go = function () { if (!reloaded) { reloaded = true; location.reload(); } };
    navigator.serviceWorker.register("coi-sw.js").then(function () {
      if (navigator.serviceWorker.controller) return go();                  // controlled but not isolated: this load predates the worker
      navigator.serviceWorker.addEventListener("controllerchange", go);     // clients.claim() in the worker fires this
      setTimeout(go, 2500);                                                 // never stall: try again (bounded by coiTries)
    }).catch(function () { window.__ubWaitReload = false; });
  }
  var f = window.fetch, chunkMap = null;
  function loadChunkMap() {
    if (!chunkMap) chunkMap = f.call(window, "chunks.json").then(function (r) { return r.ok ? r.json() : { files: {} }; }).catch(function () { return { files: {} }; });
    return chunkMap;
  }
  async function chunked(url, o) {
    var m = await loadChunkMap(), name = url.split("?")[0].split("/").pop(), e = m.files && m.files[name];
    if (!e) return f.call(window, url, o);
    if (!window.__ubProg) { var t = 0; for (var k in m.files) t += m.files[k].size; window.__ubProg = { done: 0, total: t }; }
    var base = url.split("?")[0].replace(/[^\/]*$/, "");
    var stream = new ReadableStream({ async start(c) {
      for (var i = 0; i < e.parts.length; i++) {
        var rr = await f.call(window, base + e.parts[i]); if (!rr.ok) { c.error(new Error("missing " + e.parts[i])); return; }
        var rd = rr.body.getReader(); for (;;) { var x = await rd.read(); if (x.done) break; c.enqueue(x.value); window.__ubProg.done += x.value.length; }
      } c.close(); } });
    return new Response(stream, { status: 200, headers: { "Content-Type": e.type || "application/octet-stream", "Content-Length": String(e.size) } });
  }
  window.fetch = function (u, o) {
    var su = typeof u === "string" ? u : (u && u.url) || "";
    if (/(^|\/)index\.(data|wasm)(\?|$)/.test(su)) return window.__ubWaitReload ? new Promise(function () {}) : chunked(su, o); try { var x = new URL(u, location.href); if (x.origin !== location.origin) return Promise.reject(new TypeError("blocked by UniBridge: " + x.origin)); } catch (e) {} return f.call(this, u, o); };
  // NativeActivity input bridge: route the page's pointer/key events to the nativeactivity mod's exports.
  var bt = setInterval(function () {
    var M = window.Module; if (!M || !M._unibridge_pointer) return; clearInterval(bt);
    var kc = { 27: 4, 13: 66, 32: 62, 37: 21, 38: 19, 39: 22, 40: 20 };   // Esc->BACK, Enter, Space, arrows
    M._arecomp_input_pointer = function (a, x, y, id) { M._unibridge_pointer(a === 3 ? 2 : a, x, y, id | 0); };
    M._arecomp_input_key = function (down, code) { M._unibridge_key(down, kc[code] || code); };
  }, 200);
  // Hide the engine log pane (it covers a fifth of the screen); F2 toggles it for debugging.
  var st = document.createElement("style"); st.id = "ub-hide-log"; st.textContent = "pre#log{display:none!important}";
  (document.head || document.documentElement).appendChild(st);
  addEventListener("keydown", function (e) { if (e.key === "F2") { var x = document.getElementById("ub-hide-log"); x.disabled = !x.disabled; e.preventDefault(); } });
  // ---- audio: PCM from the AudioTrack emulation (mods/audio.c) -> WebAudio, gapless scheduling
  var actx, anext = 0;
  window.UB_audio_play = function (f, rate, ch) {
    if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: rate, latencyHint: "interactive" });
                 (window.__audioCtxs = window.__audioCtxs || []).push(actx); }
    if (actx.state !== "running") return;                       // before the first click: drop, do not pile up
    var frames = (f.length / ch) | 0, buf = actx.createBuffer(ch, frames, rate);
    for (var c = 0; c < ch; c++) { var d = buf.getChannelData(c); for (var i = 0, j = c; i < frames; i++, j += ch) d[i] = f[j]; }
    var t = actx.currentTime;
    if (anext < t + 0.02) anext = t + 0.04;                      // underrun: re-sync with a small lead
    if (anext - t > 0.5) return;                                 // too far ahead: drop to bound latency
    var s = actx.createBufferSource(); s.buffer = buf; s.connect(actx.destination); s.start(anext); anext += buf.duration;
  };
  // ---- saves: flush IndexedDB-backed /persist every few seconds and when the tab is hidden/closed
  var syncing = false;
  function flush() { var M = window.Module; if (syncing || !M || !M.FS || !M.FS.syncfs) return; syncing = true;
    try { M.FS.syncfs(false, function () { syncing = false; }); } catch (e) { syncing = false; } }
  setInterval(flush, 4000);
  addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);
  // ---- render scale: ?scale=N sets the pixel ratio (default 1.5 = sharp but fast; 2 = full retina; 1 = fastest)
  (function () {
    var q = parseFloat(new URLSearchParams(location.search).get("scale")), real = window.devicePixelRatio || 1;
    var want = q > 0 ? q : Math.min(real, 1.5);
    Object.defineProperty(window, "devicePixelRatio", { get: function () { return want; }, configurable: true });
  })();
  // ---- music: the game writes an mp3 into /persist and asks its Java MusicPlayer to play it (mods/audio.c)
  var mus = null, musPath = "", musVol = 1, musUrl = null;
  window.UB_music = function (cmd, path, vol) {
    var FS = window.Module && Module.FS;
    if (cmd === 4) { var q = parseFloat(new URLSearchParams(location.search).get("music")); musVol = q >= 0 ? Math.min(1, q) : Math.max(0, Math.min(1, vol)); if (mus) mus.volume = musVol; return; }
    if (cmd === 0) { musPath = path; return; }
    if (cmd === 1) {
      if (!mus) { mus = new Audio(); mus.loop = true; }
      try {
        var data = FS.readFile(musPath), url = URL.createObjectURL(new Blob([data], { type: "audio/mpeg" }));
        if (musUrl) URL.revokeObjectURL(musUrl); musUrl = url; mus.src = url;
      } catch (e) { if (!mus.src) return; }
      window.__mus = mus; mus.volume = musVol; var p = mus.play(); if (p && p.catch) p.catch(function () { window.__musicPending = true; });
    } else if (cmd === 2 && mus) mus.pause();
    else if (cmd === 3 && mus) { mus.pause(); mus.currentTime = 0; }
  };
  ["pointerdown", "keydown", "touchstart"].forEach(function (e) { addEventListener(e, function () {
    if (window.__musicPending && mus) { window.__musicPending = false; mus.play().catch(function () {}); } }, { passive: true }); });
  // ---- loading text, bottom centre: preparing -> downloading (MB and %) -> starting -> gone once frames are drawn
  (function () {
    var el = document.createElement("div"), bar = document.createElement("div"), fill = document.createElement("div"), txt = document.createElement("div");
    el.id = "game-loader";
    el.setAttribute("role", "status");
    el.style.cssText = "width:min(340px,78vw);margin:22px auto 0;pointer-events:none;color:#b5bdd3;" +
      "font:400 11px/1.6 ui-monospace,monospace;text-align:center;letter-spacing:.08em;transition:opacity .6s";
    bar.style.cssText = "margin-top:14px;height:2px;border-radius:2px;background:rgba(185,205,255,.13);overflow:hidden";
    fill.style.cssText = "height:100%;width:0;background:linear-gradient(90deg,#9dbaff,#eef3ff,#c7adff);box-shadow:0 0 12px #b9cdff80;border-radius:2px;transition:width .3s ease";
    bar.appendChild(fill); el.appendChild(txt); el.appendChild(bar); txt.textContent = "Loading\u2026";
    function mountLoader() {
      var intro = document.querySelector(".loading-intro");
      if (intro) intro.appendChild(el);
      else (document.body || document.documentElement).appendChild(el);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountLoader, { once: true });
    else mountLoader();
    var gone = false, frames = 0;
    function mb(n) { return (n / 1048576).toFixed(0); }
    setInterval(function () {
      if (gone) return;
      var M = window.Module, fc = 0; try { fc = M && M._unibridge_frames ? M._unibridge_frames() : (M && M._arecomp_frame_count ? M._arecomp_frame_count() : 0); } catch (e) {}
      if (fc > 60) { window.dispatchEvent(new Event("game-ready")); gone = true; el.style.opacity = "0"; setTimeout(function () { el.remove(); }, 900); return; }
      var p = window.__ubProg;
      if (window.__ubWaitReload) { txt.textContent = "Preparing\u2026"; fill.style.width = "5%"; }
      else if (p && p.done < p.total) { var pc = p.done / p.total * 100; txt.textContent = "Downloading game files\u2026 " + mb(p.done) + " / " + mb(p.total) + " MB (" + pc.toFixed(0) + "%)"; fill.style.width = pc + "%"; }
      else {   // files are here; the engine still unpacks data and compiles shaders: creep the bar, say so honestly
        if (!window.__ubT0) window.__ubT0 = Date.now();
        var t = (Date.now() - window.__ubT0) / 1000;
        txt.textContent = fc > 0 ? "Starting the game\u2026" : "Loading game data\u2026";
        fill.style.width = (fc > 0 ? 96 : 40 + 54 * (1 - Math.exp(-t / 9))) + "%";
      }
    }, 150);
  })();
})();
