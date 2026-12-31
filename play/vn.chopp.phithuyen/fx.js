/* Chợ Fx: thư viện dùng chung cho game HTML5 của Chợ App.
 * - Âm thanh tự tổng hợp bằng WebAudio (không cần tệp âm thanh), nhạc nền theo nhịp, nút bật/tắt lưu trên máy.
 * - Thành tựu: Fx.unlock(id) hiện thông báo; Fx.achButton() mở danh sách.
 * - Số liệu cộng dồn: Fx.add("an", 1), Fx.get("an").
 * - Fx.loop(step) giới hạn 60 khung hình/giây (màn 120–240Hz không phải vẽ gấp 2–4 lần).
 * Dùng: Fx.init({pkg, accent, music:{bpm, root, scale, wave}, ach:[{id, name, desc, icon}]}).
 */
(function () {
  "use strict";
  var Fx = {}, cfg = { pkg: "game", accent: "#4dffd2", ach: [] }, KEY = "", st = { snd: 1, mus: 1, ach: {}, stats: {} };
  function load() { try { var j = JSON.parse(localStorage.getItem(KEY)); if (j) { st = j; st.ach = st.ach || {}; st.stats = st.stats || {}; } } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------------- âm thanh ---------------- */
  var AC = window.AudioContext || window.webkitAudioContext, ac = null, sfxBus = null, musBus = null, noiseBuf = null, lastPlay = {};
  function ctx() {
    if (!AC) return null;
    if (!ac) {
      try { ac = new AC(); } catch (e) { AC = null; return null; }
      var comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = st.snd ? .55 : 0; sfxBus.connect(comp);
      musBus = ac.createGain(); musBus.gain.value = 0; musBus.connect(comp);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  function unlock() { ctx(); }
  ["pointerdown", "touchstart", "keydown"].forEach(function (e) { addEventListener(e, unlock, { passive: true }); });

  function tone(f, dur, o) {
    o = o || {}; var a = ctx(); if (!a) return;
    var t = a.currentTime + (o.at || 0), osc = a.createOscillator(), gn = a.createGain(), v = o.vol == null ? .2 : o.vol;
    osc.type = o.type || "square"; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(v, t + (o.atk || .008));
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gn); gn.connect(o.bus || sfxBus); osc.start(t); osc.stop(t + dur + .02);
  }
  function noise(dur, o) {
    o = o || {}; var a = ctx(); if (!a) return;
    var t = a.currentTime + (o.at || 0), src = a.createBufferSource(), flt = a.createBiquadFilter(), gn = a.createGain();
    src.buffer = noiseBuf; flt.type = o.ft || "lowpass"; flt.frequency.setValueAtTime(o.f || 1200, t);
    if (o.fto) flt.frequency.exponentialRampToValueAtTime(o.fto, t + dur);
    gn.gain.setValueAtTime(o.vol == null ? .3 : o.vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(gn); gn.connect(sfxBus); src.start(t, Math.random() * .5); src.stop(t + dur + .02);
  }
  function arp(notes, step, o) { notes.forEach(function (f, i) { tone(f, (o && o.len) || step * 1.6, Object.assign({}, o, { at: i * step })); }); }
  var SFX = {
    click: function () { tone(1100, .03, { vol: .08 }); },
    blip: function () { tone(660, .06, { vol: .12 }); },
    eat: function () { tone(520, .09, { type: "triangle", to: 990, vol: .25 }); },
    coin: function () { tone(988, .07, { vol: .12 }); tone(1319, .16, { vol: .12, at: .07 }); },
    power: function () { arp([523, 659, 784, 1047, 1319], .05, { type: "square", vol: .1 }); },
    hit: function () { noise(.18, { vol: .35, f: 1800 }); tone(220, .22, { type: "sawtooth", to: 60, vol: .2 }); },
    boom: function () { noise(.55, { vol: .55, f: 1400, fto: 120 }); tone(130, .45, { type: "sine", to: 35, vol: .5 }); },
    pop: function () { noise(.12, { vol: .25, f: 3000, fto: 400 }); tone(300, .1, { type: "triangle", to: 80, vol: .2 }); },
    jump: function () { tone(330, .12, { type: "square", to: 660, vol: .07 }); },
    spring: function () { tone(260, .32, { type: "triangle", to: 1400, vol: .25 }); },
    crack: function () { noise(.22, { vol: .3, ft: "highpass", f: 1500 }); },
    flip: function () { noise(.06, { vol: .18, ft: "bandpass", f: 2600 }); tone(880, .03, { vol: .05 }); },
    match: function () { tone(784, .1, { type: "triangle", vol: .25 }); tone(1175, .22, { type: "triangle", vol: .22, at: .08 }); },
    miss: function () { tone(330, .16, { type: "triangle", to: 220, vol: .18 }); },
    shoot: function () { tone(1400, .06, { type: "square", to: 320, vol: .035 }); },
    zap: function () { tone(180, .35, { type: "sawtooth", to: 1800, vol: .12 }); },
    level: function () { arp([392, 523, 659, 784, 1047], .07, { type: "triangle", vol: .22 }); },
    win: function () { arp([523, 659, 784, 1047, 784, 1047, 1319], .09, { type: "triangle", vol: .24 }); },
    lose: function () { tone(440, .7, { type: "sawtooth", to: 90, vol: .14 }); noise(.4, { vol: .15, f: 600 }); },
    ach: function () { arp([880, 1109, 1319, 1760], .07, { type: "triangle", vol: .2, len: .3 }); },
    warn: function () { tone(220, .18, { type: "square", vol: .1 }); tone(220, .18, { type: "square", vol: .1, at: .26 }); }
  };
  Fx.sfx = function (name) {
    if (!st.snd || !SFX[name]) return;
    var now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < 45) return;
    lastPlay[name] = now;
    try { SFX[name](); } catch (e) {}
  };
  Fx.tone = function (f, dur, o) { if (st.snd) tone(f, dur, o); };

  /* ---------------- nhạc nền: giai điệu sinh theo hạt giống, xếp lịch trước 0.2s ---------------- */
  var mus = { on: false, timer: 0, next: 0, step: 0, pat: null, intense: 0 };
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function makePattern() {
    var M = cfg.music || {}, sc = M.scale || [0, 2, 4, 7, 9], root = M.root || 57, seed = 0, i;
    for (i = 0; i < cfg.pkg.length; i++) seed = (seed * 31 + cfg.pkg.charCodeAt(i)) >>> 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var mel = [], bass = [], prog = [0, 3, 4, 2].map(function (k) { return sc[k % sc.length]; });
    for (i = 0; i < 64; i++) {
      var bar = Math.floor(i / 16), r = rnd();
      mel.push(i % 4 === 0 || r < .45 ? root + 12 + sc[Math.floor(rnd() * sc.length)] + (rnd() < .2 ? 12 : 0) : null);
      bass.push(i % 4 === 0 ? root - 12 + prog[bar] : (i % 4 === 2 && rnd() < .5 ? root + prog[bar] : null));
    }
    return { mel: mel, bass: bass };
  }
  function schedule() {
    var a = ac; if (!a || !mus.on) return;
    var M = cfg.music || {}, spb = 60 / (M.bpm || 112) / 4;
    while (mus.next < a.currentTime + .2) {
      var i = mus.step % 64, at = mus.next - a.currentTime, n = mus.pat.mel[i], b = mus.pat.bass[i];
      if (n != null) tone(mtof(n), spb * 1.8, { type: M.wave || "triangle", vol: .07, at: at, bus: musBus });
      if (b != null) tone(mtof(b), spb * 3.2, { type: "sine", vol: .16, at: at, bus: musBus });
      if (mus.intense && i % 4 === 0) { /* trống nhẹ khi gay cấn */
        var t = a.currentTime + at, s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
        s.buffer = noiseBuf; f.type = "highpass"; f.frequency.value = 6000; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + .05);
        s.connect(f); f.connect(g); g.connect(musBus); s.start(t); s.stop(t + .06);
      }
      mus.next += spb; mus.step++;
    }
  }
  function musGain() { if (musBus) musBus.gain.setTargetAtTime(st.mus && mus.on && !document.hidden ? .5 : 0, ac.currentTime, .15); }
  Fx.music = function (on, intense) {
    mus.intense = intense ? 1 : 0;
    if (!!on === mus.on) return;
    mus.on = !!on;
    var a = ctx();
    if (!a) return;
    if (mus.on) {
      if (!mus.pat) mus.pat = makePattern();
      mus.next = a.currentTime + .05; mus.step = 0;
      clearInterval(mus.timer); mus.timer = setInterval(schedule, 60);
    } else clearInterval(mus.timer);
    musGain();
  };
  document.addEventListener("visibilitychange", function () { if (ac) { musGain(); if (document.hidden) ac.suspend(); else if (mus.on || st.snd) ac.resume(); } });

  /* ---------------- rung ---------------- */
  Fx.vib = function (ms) { if (st.snd && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };

  /* ---------------- số liệu + thành tựu ---------------- */
  Fx.get = function (k) { return st.stats[k] || 0; };
  Fx.add = function (k, n) { st.stats[k] = (st.stats[k] || 0) + (n == null ? 1 : n); save(); return st.stats[k]; };
  Fx.max = function (k, v) { if (v > (st.stats[k] || 0)) { st.stats[k] = v; save(); return true; } return false; };
  Fx.set = function (k, v) { st.stats[k] = v; save(); };
  Fx.has = function (id) { return !!st.ach[id]; };
  Fx.achCount = function () { return cfg.ach.filter(function (a) { return st.ach[a.id]; }).length + "/" + cfg.ach.length; };
  Fx.unlock = function (id) {
    if (st.ach[id]) return false;
    var a = cfg.ach.filter(function (x) { return x.id === id; })[0];
    if (!a) return false;
    st.ach[id] = Date.now(); save();
    Fx.sfx("ach"); Fx.toast(a.name, a.icon || "🏅", "Thành tựu mới");
    if (Fx.onUnlock) Fx.onUnlock(id);
    return true;
  };

  /* ---------------- giao diện: thông báo, nút cài đặt, danh sách thành tựu ---------------- */
  var css = document.createElement("style");
  css.textContent =
    ".fx-toast{position:fixed;left:50%;top:calc(54px + env(safe-area-inset-top,0px));transform:translate(-50%,-30px);opacity:0;z-index:60;display:flex;gap:10px;align-items:center;" +
    "background:rgba(14,16,28,.92);color:#fff;border:1px solid var(--fx-acc);border-radius:14px;padding:8px 14px 8px 10px;font:600 14px/1.3 system-ui,'Segoe UI',Roboto,sans-serif;" +
    "box-shadow:0 8px 28px rgba(0,0,0,.45);transition:transform .35s cubic-bezier(.2,1.4,.4,1),opacity .3s;pointer-events:none;max-width:86vw}" +
    ".fx-toast.on{transform:translate(-50%,0);opacity:1}.fx-toast i{font-style:normal;font-size:26px}.fx-toast small{display:block;font-size:11px;color:var(--fx-acc);text-transform:uppercase;letter-spacing:.08em}" +
    ".fx-bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;pointer-events:auto}" +
    ".fx-bar button{font:700 13px system-ui,'Segoe UI',Roboto,sans-serif;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.3);color:#fff;border-radius:999px;padding:7px 13px;box-shadow:none;cursor:pointer;text-shadow:none}" +
    ".fx-bar button.off{opacity:.5;text-decoration:line-through}" +
    ".fx-modal{position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:18px}" +
    ".fx-card{background:#151827;color:#eef2ff;border-radius:18px;width:100%;max-width:380px;max-height:82vh;overflow:auto;padding:16px;font:14px/1.4 system-ui,'Segoe UI',Roboto,sans-serif;text-align:left}" +
    ".fx-card h3{margin:0 0 10px;font-size:19px;display:flex;justify-content:space-between;align-items:center}.fx-card h3 button{font:inherit;background:none;border:0;color:#fff;font-size:22px;box-shadow:none;padding:0 4px;cursor:pointer}" +
    ".fx-a{display:flex;gap:12px;align-items:center;padding:9px 0;border-top:1px solid rgba(255,255,255,.08)}.fx-a i{font-style:normal;font-size:26px;width:34px;text-align:center}" +
    ".fx-a.lock{opacity:.42}.fx-a.lock i{filter:grayscale(1)}.fx-a b{display:block}.fx-a span{color:#a8b0cc;font-size:12.5px}" +
    ".fx-prog{height:6px;border-radius:9px;background:rgba(255,255,255,.1);margin:2px 0 8px;overflow:hidden}.fx-prog div{height:100%;background:var(--fx-acc)}";
  document.head.appendChild(css);
  var toastQ = [], toastBusy = false;
  Fx.toast = function (text, icon, label) { toastQ.push([text, icon, label]); if (!toastBusy) nextToast(); };
  function nextToast() {
    var x = toastQ.shift(); if (!x) { toastBusy = false; return; }
    toastBusy = true;
    var el = document.createElement("div"); el.className = "fx-toast";
    el.innerHTML = "<i>" + esc(x[1] || "✨") + "</i><div>" + (x[2] ? "<small>" + esc(x[2]) + "</small>" : "") + esc(x[0]) + "</div>";
    document.body.appendChild(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("on"); }); });
    setTimeout(function () { el.classList.remove("on"); setTimeout(function () { el.remove(); nextToast(); }, 350); }, 2300);
  }
  Fx.achList = function (extra) {
    var m = document.createElement("div"); m.className = "fx-modal";
    var got = cfg.ach.filter(function (a) { return st.ach[a.id]; }).length;
    m.innerHTML = '<div class="fx-card"><h3>🏅 Thành tựu ' + got + "/" + cfg.ach.length + '<button aria-label="Đóng">×</button></h3>' +
      '<div class="fx-prog"><div style="width:' + Math.round(got / Math.max(1, cfg.ach.length) * 100) + '%"></div></div>' +
      cfg.ach.map(function (a) {
        var on = st.ach[a.id];
        return '<div class="fx-a' + (on ? "" : " lock") + '"><i>' + esc(on ? a.icon || "🏅" : "🔒") + "</i><div><b>" + esc(a.name) + "</b><span>" + esc(a.desc) + "</span></div></div>";
      }).join("") + (extra || "") + "</div>";
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest("h3 button")) { Fx.sfx("click"); m.remove(); } });
    document.body.appendChild(m);
  };
  /* Hàng nút Âm thanh / Nhạc / Thành tựu, gắn vào màn hình chờ hoặc tạm dừng. */
  Fx.bar = function (host) {
    if (!host) return;
    var b = document.createElement("div"); b.className = "fx-bar";
    function paint() {
      b.innerHTML = '<button data-k="snd" class="' + (st.snd ? "" : "off") + '">🔊 Âm thanh</button><button data-k="mus" class="' + (st.mus ? "" : "off") + '">🎵 Nhạc</button>' +
        (cfg.ach.length ? '<button data-k="ach">🏅 ' + Fx.achCount() + "</button>" : "") + (cfg.barExtra ? cfg.barExtra() : "");
    }
    b.addEventListener("click", function (e) {
      var k = e.target.closest("button"); if (!k) return; e.stopPropagation(); k = k.dataset.k;
      if (k === "snd") { st.snd = st.snd ? 0 : 1; save(); if (sfxBus) sfxBus.gain.value = st.snd ? .55 : 0; Fx.sfx("click"); }
      else if (k === "mus") { st.mus = st.mus ? 0 : 1; save(); ctx(); musGain(); Fx.sfx("click"); }
      else if (k === "ach") { Fx.sfx("click"); Fx.achList(); }
      else if (cfg.onBar) cfg.onBar(k);
      paint();
    });
    paint(); host.appendChild(b); return b;
  };

  /* ---------------- vòng lặp giới hạn 60fps ---------------- */
  Fx.loop = function (step) {
    var last = performance.now(), acc = 0;
    function f(now) {
      requestAnimationFrame(f);
      var el = now - last;
      if (el < 15.5) return;   // màn 120/240Hz: bỏ bớt khung, giữ ~60fps
      last = now; acc = Math.min(.05, el / 1000);
      step(acc, now);
    }
    requestAnimationFrame(f);
    return { reset: function () { last = performance.now(); } };
  };

  /* ---------------- tiện ích vẽ ---------------- */
  Fx.rand = function (a, b) { return a + Math.random() * (b - a); };
  Fx.ease = { out: function (t) { return 1 - Math.pow(1 - t, 3); }, back: function (t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };
  /* ảnh phát sáng vẽ sẵn: thay cho shadowBlur (rất tốn GPU khi vẽ mỗi khung) */
  var glowCache = {};
  Fx.glow = function (color, r) {
    var k = color + r; if (glowCache[k]) return glowCache[k];
    var c = document.createElement("canvas"), s = Math.ceil(r * 2); c.width = c.height = s;
    var g = c.getContext("2d"), gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, color); gr.addColorStop(.35, color.replace(/,\s*[\d.]+\)$/, ",.35)")); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, s, s); glowCache[k] = c; return c;
  };

  Fx.init = function (o) {
    cfg = Object.assign(cfg, o || {}); KEY = "chofx-" + cfg.pkg; load();
    document.documentElement.style.setProperty("--fx-acc", cfg.accent);
    if (sfxBus) sfxBus.gain.value = st.snd ? .55 : 0;
    return Fx;
  };
  window.Fx = Fx;
})();
