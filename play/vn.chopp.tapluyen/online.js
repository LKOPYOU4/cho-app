/* Chợ Online: chơi online bằng tài khoản Chợ.
 * - Android: gọi app Thư Chợ (ChoAndroid.signIn) để người chơi bấm Chấp nhận.
 * - Chơi trên trình duyệt trong Chợ App: nhờ trang chợ hỏi Chấp nhận (postMessage).
 * Không đăng nhập vẫn chơi offline bình thường; chỉ bảng xếp hạng online cần tài khoản.
 * Dùng: <html data-pkg="vn.chopp.xxx">, ChoOnline.panel(el) ở màn hình đầu, ChoOnline.over(điểm, el) khi hết lượt. */
(function () {
  "use strict";
  var PKG = document.documentElement.getAttribute("data-pkg") || "";
  var KEY = "cho-online-" + PKG;
  var AND = window.ChoAndroid || null;
  var IN_FRAME = window.parent !== window;
  var S = {};
  try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
  function save() { try { S.token ? localStorage.setItem(KEY, JSON.stringify(S)) : localStorage.removeItem(KEY); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  var css = document.createElement("style");
  css.textContent = ".cho-ol{margin-top:6px;width:100%;max-width:330px;background:rgba(0,0,0,.38);color:#fff;border-radius:16px;padding:12px 14px;font:14px/1.45 system-ui,'Segoe UI',Roboto,sans-serif;text-align:left;box-sizing:border-box;pointer-events:auto}" +
    ".cho-ol b{font-weight:800}.cho-ol .h{display:flex;align-items:center;gap:8px;justify-content:space-between}" +
    ".cho-ol button.ol{font:inherit;font-weight:800;font-size:15px;border:0;border-radius:999px;padding:9px 16px;background:#fff;color:#1d2433;cursor:pointer;box-shadow:none}" +
    ".cho-ol button.lk{font:inherit;font-size:12px;border:0;background:none;color:rgba(255,255,255,.75);text-decoration:underline;padding:0;cursor:pointer;box-shadow:none}" +
    ".cho-ol .r{display:flex;gap:8px;padding:3px 0;border-top:1px solid rgba(255,255,255,.12)}.cho-ol .r .s{margin-left:auto;font-variant-numeric:tabular-nums;font-weight:700}" +
    ".cho-ol .me{color:#ffd84d}.cho-ol .m{color:rgba(255,255,255,.75);font-size:12.5px}";
  document.head.appendChild(css);

  function signIn() {
    return new Promise(function (resolve, reject) {
      function done(r) {
        if (!r || !r.ok) { reject(new Error((r && r.error) || "Không đăng nhập được.")); return; }
        S = { token: r.token, server: String(r.server || "").replace(/\/+$/, ""), user: r.user, discovery: r.discovery || "" };
        save(); resolve(S.user);
      }
      if (AND && AND.signIn) {
        window.__choSignInResult = function (j) { var r; try { r = JSON.parse(j); } catch (e) { r = { ok: false, error: "Kết quả đăng nhập lỗi." }; } done(r); };
        AND.signIn(); return;
      }
      if (IN_FRAME) {
        var h = function (e) { if (e.data && e.data.type === "chapp-signin-result") { window.removeEventListener("message", h); done(e.data); } };
        window.addEventListener("message", h);
        window.parent.postMessage({ type: "chapp-signin", pkg: PKG }, "*"); return;
      }
      reject(new Error("Cài app Thư Chợ trên Android (hoặc chơi trong Chợ App) để chơi online."));
    });
  }
  function signOut() { S = {}; save(); }
  // Máy chủ chợ đổi địa chỉ mỗi lần chủ chợ mở lại máy: hỏi live.json trên trang tĩnh để tìm địa chỉ mới.
  function rediscover() {
    if (!S.discovery) return Promise.resolve(false);
    return fetch(S.discovery + "?" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.url && j.url !== S.server) { S.server = j.url.replace(/\/+$/, ""); save(); return true; }
      return false;
    }).catch(function () { return false; });
  }
  function call(path, opt, retried) {
    opt = opt || {};
    var headers = { "Content-Type": "application/json" };
    if (S.token) headers.Authorization = "Bearer " + S.token;
    return fetch(S.server + path, { method: opt.method || "GET", headers: headers, body: opt.body ? JSON.stringify(opt.body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (r.status === 401) signOut(); return j; }); })
      .catch(function () {
        if (retried) return { ok: false, error: "Máy chủ chợ đang tắt. Điểm chỉ lưu trên máy." };
        return rediscover().then(function (moved) { return moved ? call(path, opt, true) : { ok: false, error: "Máy chủ chợ đang tắt. Điểm chỉ lưu trên máy." }; });
      });
  }
  function submit(score) { return S.token ? call("/chapp-gapi/score", { method: "POST", body: { score: Math.max(0, Math.floor(score)) } }) : Promise.resolve(null); }
  var cached = null;   // bảng xếp hạng gần nhất, để game hiện "đối thủ kế tiếp" ngay khi đang chơi
  function top(n) { return call("/chapp-gapi/top?pkg=" + encodeURIComponent(PKG) + "&n=" + (n || 20)).then(function (r) { if (r && r.ok) cached = r; return r; }); }
  function refresh() { return S.server ? top(20) : Promise.resolve(null); }
  /* Người gần nhất trên bảng có điểm cao hơn `score` (không tính chính mình): {rank, display, score} hoặc null. */
  function target(score) {
    if (!cached || !cached.top) return null;
    var best = null;
    cached.top.forEach(function (x) { if (!x.me && x.score > score && (!best || x.score < best.score)) best = x; });
    return best;
  }
  function leader() { return cached && cached.top && cached.top[0] || null; }

  function board(r) {
    if (!r || !r.ok) return '<div class="m">' + esc((r && r.error) || "Chưa tải được bảng xếp hạng.") + "</div>";
    if (!r.top.length) return '<div class="m">Chưa ai ghi điểm. Bạn là người đầu tiên!</div>';
    var rows = r.top.slice(0, 5).map(function (x) { return '<div class="r' + (x.me ? " me" : "") + '"><span>' + x.rank + ".</span><span>" + esc(x.display) + '</span><span class="s">' + x.score.toLocaleString("vi-VN") + "</span></div>"; }).join("");
    if (r.me && r.me.rank > 5) rows += '<div class="r me"><span>' + r.me.rank + ".</span><span>Bạn</span><span class=\"s\">" + r.me.score.toLocaleString("vi-VN") + "</span></div>";
    return rows + '<div class="m">' + r.players + " người chơi</div>";
  }
  function bindBtns(el, after) {
    var b = el.querySelector("[data-ol-in]");
    if (b) b.onclick = function (e) {
      e.stopPropagation(); b.disabled = true; b.textContent = "Đang chờ chấp nhận…";
      signIn().then(function () { after(); }, function (err) { el.querySelector(".m").textContent = err.message; b.disabled = false; b.textContent = "🏆 Chơi online"; });
    };
    var o = el.querySelector("[data-ol-out]");
    if (o) o.onclick = function (e) { e.stopPropagation(); signOut(); panel(el); };
  }
  function signedHead() { return '<div class="h"><span>🏆 Online: <b>' + esc(S.user && S.user.display) + '</b></span><button class="lk" data-ol-out>Thoát</button></div>'; }
  function panel(el) {
    if (!el) return;
    el.className = "cho-ol";
    if (!S.token) {
      el.innerHTML = '<div class="h"><span>Bảng xếp hạng online</span><button class="ol" data-ol-in>🏆 Chơi online</button></div><div class="m">Đăng nhập bằng tài khoản Chợ để ghi điểm. Không đăng nhập vẫn chơi được.</div>';
      bindBtns(el, function () { panel(el); });
      return;
    }
    el.innerHTML = signedHead() + '<div class="m">Đang tải bảng xếp hạng…</div>';
    bindBtns(el);
    top().then(function (r) { if (S.token) { el.innerHTML = signedHead() + board(r); bindBtns(el); } else panel(el); });
  }
  function over(score, el) {
    if (!el) return;
    if (!S.token) { panel(el); return; }
    el.className = "cho-ol";
    el.innerHTML = signedHead() + '<div class="m">Đang gửi điểm…</div>';
    submit(score).then(function (r) {
      if (!S.token) { panel(el); return; }
      var head = signedHead() + (r && r.ok ? '<div class="m">' + (r.new_best ? "Điểm cao nhất mới! " : "") + "Hạng #" + r.rank + " / " + r.players + "</div>" : '<div class="m">' + esc(r && r.error) + "</div>");
      top().then(function (t) { el.innerHTML = head + board(t); bindBtns(el); });
    });
  }
  window.ChoOnline = { signIn: signIn, signOut: signOut, submit: submit, top: top, refresh: refresh, target: target, leader: leader, panel: panel, over: over, user: function () { return S.user || null; } };
})();
