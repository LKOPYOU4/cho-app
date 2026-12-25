/* Mã QR cho Chợ KRINVN (không cần thư viện ngoài): chế độ byte, mức sửa lỗi M, phiên bản 1–10 (tối đa 213 byte).
 * chappQR(text) -> chuỗi SVG. Theo chuẩn ISO/IEC 18004 (cách làm như thư viện QR của Nayuki). */
(function (root) {
  "use strict";
  // mức M: [số mã sửa lỗi mỗi khối, [[số khối, số mã dữ liệu mỗi khối], ...]]
  var TBL = [null, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]],
    [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function divisor(deg) {
    var r = []; for (var i = 0; i < deg - 1; i++) r.push(0); r.push(1);
    var root = 1;
    for (i = 0; i < deg; i++) { for (var j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = mul(root, 2); }
    return r;
  }
  function remainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); });
    return r;
  }
  function utf8(s) { return Array.from(unescape(encodeURIComponent(s))).map(function (c) { return c.charCodeAt(0); }); }
  function encode(text) {
    var bytes = utf8(text), ver = 0, cap;
    for (var v = 1; v <= 10; v++) {
      cap = TBL[v][1].reduce(function (s, g) { return s + g[0] * g[1]; }, 0);
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) { ver = v; break; }
    }
    if (!ver) throw new Error("Chuỗi quá dài cho mã QR");
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }
    for (var p = 0; data.length < cap; p++) data.push(p % 2 ? 0x11 : 0xEC);
    // chia khối, tính mã sửa lỗi, xen kẽ
    var ecLen = TBL[ver][0], div = divisor(ecLen), blocks = [], eccs = [], off = 0;
    TBL[ver][1].forEach(function (g) { for (var n = 0; n < g[0]; n++) { var blk = data.slice(off, off + g[1]); off += g[1]; blocks.push(blk); eccs.push(remainder(blk, div)); } });
    var out = [], maxLen = Math.max.apply(null, blocks.map(function (x) { return x.length; }));
    for (i = 0; i < maxLen; i++) blocks.forEach(function (blk) { if (i < blk.length) out.push(blk[i]); });
    for (i = 0; i < ecLen; i++) eccs.forEach(function (e) { out.push(e[i]); });
    return draw(ver, out);
  }
  function draw(ver, cw) {
    var n = ver * 4 + 17, m = [], fn = [], dx, dy;
    for (var y = 0; y < n; y++) { m.push(new Array(n).fill(false)); fn.push(new Array(n).fill(false)); }
    function set(x, y, d) { m[y][x] = d; fn[y][x] = true; }
    for (var i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var x = c[0] + dx, yy = c[1] + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < n && yy >= 0 && yy < n) set(x, yy, d !== 2 && d !== 4);
      }
    });
    var al = ALIGN[ver], L = al.length;
    for (i = 0; i < L; i++) for (var j = 0; j < L; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === L - 1) || (i === L - 1 && j === 0)) continue;
      for (dy = -2; dy <= 2; dy++) for (dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    function format(mask) {
      var d = (0 << 3) | mask, r = d;   // mức M = 00
      for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = ((d << 10) | r) ^ 0x5412, g = function (k) { return ((b >>> k) & 1) === 1; };
      for (i = 0; i <= 5; i++) set(8, i, g(i));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (i = 0; i < 8; i++) set(n - 1 - i, 8, g(i));
      for (i = 8; i < 15; i++) set(8, n - 15 + i, g(i));
      set(8, n - 8, true);
    }
    format(0);
    if (ver >= 7) {
      var r = ver; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (ver << 12) | r;
      for (i = 0; i < 18; i++) { var bit = ((vb >>> i) & 1) === 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); }
    }
    // đặt dữ liệu theo đường zíc zắc
    var idx = 0;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, yy2 = up ? n - 1 - vert : vert;
        if (!fn[yy2][x] && idx < cw.length * 8) { m[yy2][x] = ((cw[idx >>> 3] >>> (7 - (idx & 7))) & 1) === 1; idx++; }
      }
    }
    var MASKS = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; },
      function (x, y) { return (x + y) % 3 === 0; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; },
      function (x, y) { return x * y % 2 + x * y % 3 === 0; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; },
      function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
    function apply(k) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fn[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; }
    function penalty() {   // luật 1 (chuỗi cùng màu), 2 (khối 2×2), 4 (cân bằng sáng tối)
      var p = 0, dark = 0;
      for (var y = 0; y < n; y++) for (var pass = 0; pass < 2; pass++) {
        var run = 1;
        for (var x = 1; x < n; x++) {
          var a = pass ? m[x][y] : m[y][x], b = pass ? m[x - 1][y] : m[y][x - 1];
          if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
      }
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) dark++;
      return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    }
    var best = 0, bestP = Infinity;
    for (var k = 0; k < 8; k++) { apply(k); format(k); var pp = penalty(); if (pp < bestP) { bestP = pp; best = k; } apply(k); }
    apply(best); format(best);
    return m;
  }
  function svg(text, opts) {
    opts = opts || {};
    var m = encode(text), n = m.length, q = 4, path = "";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) path += "M" + (x + q) + " " + (y + q) + "h1v1h-1z";
    var s = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + " " + s + '" width="' + (opts.size || 220) + '" height="' + (opts.size || 220) +
      '" shape-rendering="crispEdges" role="img" aria-label="' + (opts.label || "Mã QR") + '"><rect width="' + s + '" height="' + s + '" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
  }
  root.chappQR = svg;
  root.chappQRMatrix = encode;
})(typeof window !== "undefined" ? window : this);
