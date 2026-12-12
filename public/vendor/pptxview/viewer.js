/* Edcore — PPTX slaydlarini saytning o'zida 16:9 ko'rsatish (pptx-preview asosida) */
(function () {
  if (window.PXV) return;
  var LIB = '/vendor/pptxview/pptx-preview.js', W = 960, libP = null;
  function lib() {
    if (window.pptxPreview) return Promise.resolve();
    if (!libP) libP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    return libP;
  }
  var css = document.createElement('style');
  css.textContent = "@font-face{font-family:Calibri;src:local('Carlito'),local('Calibri'),local('Roboto'),local('Segoe UI'),local('Helvetica Neue'),local('Arial')}" +
    ".pxv img,.pxv canvas{-webkit-touch-callout:none;pointer-events:none}.pxv{--r:16px;margin:14px 0;min-width:0;max-width:100%;user-select:none;-webkit-user-select:none}" +
    ".pxv-st{position:relative;aspect-ratio:16/9;width:100%;background:#0e1424;border-radius:var(--r);overflow:hidden;box-shadow:0 10px 30px rgba(20,30,70,.18);touch-action:pan-y}" +
    ".pxv-st .pxv-sl{position:absolute;left:0;top:0;width:" + W + "px;height:540px;transform-origin:0 0;display:none;background:#fff}" +
    ".pxv-st .pxv-sl.on{display:block}" +
    ".pxv-ld{position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;color:#cfd6ea;font:600 15px system-ui,sans-serif;text-align:center;padding:16px;background:linear-gradient(110deg,#151d33 30%,#1d2843 50%,#151d33 70%);background-size:200% 100%;animation:pxvsh 1.4s linear infinite}" +
    ".pxv-ld.err{animation:none;background:#1a2036}.pxv-ld i{width:34px;height:34px;border:3px solid #ffffff33;border-top-color:#fff;border-radius:50%;animation:pxvsp .8s linear infinite}.pxv-ld.err i{display:none}" +
    "@keyframes pxvsh{to{background-position:-200% 0}}@keyframes pxvsp{to{transform:rotate(360deg)}}" +
    ".pxv-nv{position:absolute;top:0;bottom:0;width:22%;border:0;background:transparent;cursor:pointer;z-index:3}.pxv-nv.l{left:0}.pxv-nv.r{right:0}" +
    ".pxv-bar{display:flex;align-items:center;gap:8px;margin-top:10px}.pxv-bar button{border:1px solid #dfe3ef;background:#fff;border-radius:12px;min-width:44px;height:44px;font-size:18px;cursor:pointer;color:#1b2240;padding:0 12px;font-weight:700}" +
    ".pxv-bar button:disabled{opacity:.35}.pxv-bar .n{flex:1;text-align:center;font:800 15px system-ui,sans-serif;color:#1b2240}.pxv-bar .fs{font-size:15px}" +
    ".pxv-th{max-width:100%;display:flex;gap:8px;overflow-x:auto;padding:10px 2px 4px;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch}" +
    ".pxv-th button{flex:0 0 auto;width:120px;aspect-ratio:16/9;position:relative;overflow:hidden;border:2px solid transparent;border-radius:9px;padding:0;background:#eef1f8;cursor:pointer;scroll-snap-align:start}" +
    ".pxv-th button.on{border-color:#4f5bff}.pxv-th button>div{position:absolute;left:0;top:0;width:" + W + "px;height:540px;transform-origin:0 0;pointer-events:none}" +
    ".pxv-th button b{position:absolute;right:4px;top:3px;z-index:2;background:rgba(14,20,36,.75);color:#fff;font:700 11px system-ui;padding:1px 6px;border-radius:6px}" +
    ".pxv.full{position:fixed;inset:0;z-index:99999;margin:0;background:#000;display:flex;flex-direction:column;justify-content:center;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}" +
    ".pxv.full .pxv-st{border-radius:0;box-shadow:none;width:min(100vw,calc((100vh - 64px) * 16 / 9));margin:0 auto}" +
    ".pxv.full .pxv-th{display:none}.pxv.full .pxv-bar{width:min(100%,520px);margin:10px auto 0;padding:0 10px}.pxv.full .pxv-bar .n{color:#fff}.pxv.full .pxv-bar button{background:#1d2335;color:#fff;border-color:#2d3550}" +
    "@media(max-width:600px){.pxv-th button{width:96px}}";
  document.head.appendChild(css);

  function mount(root) {
    if (!root || root._pxv) return; root._pxv = 1; var H = 540;
    var src = root.getAttribute('data-src'), dl = root.getAttribute('data-dl') || src, isPdf = root.getAttribute('data-type') === 'pdf', nodl = root.hasAttribute('data-nodl');
    root.classList.add('pxv');
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); }); // "rasmni saqlash" menyusi chiqmasin
    root.addEventListener('dragstart', function (e) { e.preventDefault(); });
    root.innerHTML = '<div class="pxv-st"><div class="pxv-ld"><i></i><span>Slaydlar tayyorlanmoqda…</span></div></div>';
    var st = root.firstChild, ld = st.firstChild, cur = 0, sl = [], th = [], bar, nEl, pv, nx;
    function fail() { ld.className = 'pxv-ld err'; ld.innerHTML = '<span>Slaydlarni bu yerda ko‘rsatib bo‘lmadi.</span>' + (nodl ? '<span style="font-weight:500">Sahifani yangilab ko‘ring.</span>' : '<a href="' + dl + '" style="color:#9fb0ff;font-weight:800">⬇️ Faylni yuklab oling</a>'); }
    function pdfLib() { return window.pdfjsLib ? Promise.resolve() : new Promise(function (ok, no) { var s = document.createElement('script'); s.src = '/vendor/pdfjs/pdf.min.js'; s.onload = function () { pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js'; ok(); }; s.onerror = no; document.head.appendChild(s); }); }
    // PDF: har bir bet — slayd (kanvasga chiziladi, sahifa nisbatiga moslanadi)
    function loadPdf() {
      return pdfLib().then(function () { return pdfjsLib.getDocument({ url: src, withCredentials: true }).promise; }).then(function (doc) {
        var n = Math.min(doc.numPages, 80), out = [];
        return doc.getPage(1).then(function (p1) {
          var v = p1.getViewport({ scale: 1 }); H = Math.round(W * v.height / v.width); st.style.aspectRatio = W + '/' + H;
          var chain = Promise.resolve();
          for (var i = 1; i <= n; i++) (function (i) { chain = chain.then(function () { return doc.getPage(i).then(function (pg) {
            var vp = pg.getViewport({ scale: (W * 1.6) / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas');
            c.width = vp.width; c.height = vp.height; c.style.cssText = 'width:' + W + 'px;height:' + H + 'px;display:block';
            return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { var w = document.createElement('div'); w.className = 'pptx-preview-slide-wrapper'; w.appendChild(c); out.push(w); });
          }); }); })(i);
          return chain.then(function () { return out; });
        });
      });
    }
    function fit() {
      var k = st.clientWidth / W; for (var i = 0; i < sl.length; i++) sl[i].style.transform = 'scale(' + k + ')';
      for (var j = 0; j < th.length; j++) { var b = th[j].parentNode; th[j].style.transform = 'scale(' + (b.clientWidth / W) + ')'; }
    }
    function go(i) {
      if (!sl.length) return; i = Math.max(0, Math.min(sl.length - 1, i));
      sl[cur].classList.remove('on'); th[cur] && th[cur].parentNode.classList.remove('on');
      cur = i; sl[cur].classList.add('on');
      var tb = th[cur] && th[cur].parentNode; if (tb) { tb.classList.add('on'); var c = tb.parentNode; c.scrollTo({ left: tb.offsetLeft - c.clientWidth / 2 + tb.clientWidth / 2, behavior: 'smooth' }); }
      nEl.textContent = (cur + 1) + ' / ' + sl.length; pv.disabled = cur === 0; nx.disabled = cur === sl.length - 1;
    }
    function full(on) {
      root.classList.toggle('full', on); document.documentElement.style.overflow = on ? 'hidden' : '';
      try { if (on && root.requestFullscreen) root.requestFullscreen().then(function () { try { screen.orientation.lock('landscape').catch(function () {}); } catch (e) {} }).catch(function () {}); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
      bar.querySelector('.fs').textContent = on ? '✕ Yopish' : '⛶ To‘liq ekran';
      setTimeout(fit, 60); setTimeout(fit, 400);
    }
    var tmp = document.createElement('div');
    (isPdf ? loadPdf() : Promise.all([lib(), fetch(src, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })]).then(function (a) {
      tmp.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + W + 'px';
      document.body.appendChild(tmp);
      var p = window.pptxPreview.init(tmp, { width: W, height: H, mode: 'list' });
      return Promise.resolve(p.preview(a[1])).catch(function () {}).then(function () { return tmp.querySelectorAll('.pptx-preview-slide-wrapper'); });
    })).then(function (ws) {
      {
        if (!ws.length) { tmp.remove(); throw 0; }
        for (var i = 0; i < ws.length; i++) { var d = document.createElement('div'); d.className = 'pxv-sl'; d.style.height = H + 'px'; ws[i].style.margin = '0'; d.appendChild(ws[i]); st.appendChild(d); sl.push(d); }
        tmp.remove(); ld.remove();
        st.insertAdjacentHTML('beforeend', '<button class="pxv-nv l" aria-label="Oldingi slayd"></button><button class="pxv-nv r" aria-label="Keyingi slayd"></button>');
        st.querySelector('.l').onclick = function () { go(cur - 1); }; st.querySelector('.r').onclick = function () { go(cur + 1); };
        bar = document.createElement('div'); bar.className = 'pxv-bar';
        bar.innerHTML = '<button class="pv" aria-label="Oldingi">‹</button><span class="n"></span><button class="nx" aria-label="Keyingi">›</button><button class="fs">⛶ To‘liq ekran</button>';
        root.appendChild(bar); nEl = bar.querySelector('.n'); pv = bar.querySelector('.pv'); nx = bar.querySelector('.nx');
        pv.onclick = function () { go(cur - 1); }; nx.onclick = function () { go(cur + 1); };
        bar.querySelector('.fs').onclick = function () { full(!root.classList.contains('full')); };
        var tw = document.createElement('div'); tw.className = 'pxv-th'; root.appendChild(tw);
        sl.forEach(function (s, i) {
          var b = document.createElement('button'), c = s.firstChild.cloneNode(true), box = document.createElement('div'); box.style.height = H + 'px'; b.style.aspectRatio = W + '/' + H;
          if (isPdf) { var oc = s.querySelector('canvas'), tc = document.createElement('canvas'); tc.width = 240; tc.height = Math.round(240 * H / W); tc.getContext('2d').drawImage(oc, 0, 0, tc.width, tc.height); tc.style.cssText = 'width:' + W + 'px;height:' + H + 'px;display:block'; c = tc; }
          box.appendChild(c); b.appendChild(box); b.insertAdjacentHTML('beforeend', '<b>' + (i + 1) + '</b>'); b.onclick = function () { go(i); }; tw.appendChild(b); th.push(box);
        });
        var x0 = null; st.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
        st.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); }, { passive: true });
        root.tabIndex = 0; root.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === ' ') { go(cur + 1); e.preventDefault(); } else if (e.key === 'ArrowLeft') go(cur - 1); else if (e.key === 'Escape' && root.classList.contains('full')) full(false); });
        document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && root.classList.contains('full')) full(false); });
        if (window.ResizeObserver) new ResizeObserver(fit).observe(st); window.addEventListener('resize', fit);
        fit(); go(0);
      }
    }).catch(fail);
  }
  window.PXV = { mount: mount, scan: function (r) { (r || document).querySelectorAll('[data-pxv]').forEach(mount); } };
  if (document.readyState !== 'loading') PXV.scan(); else document.addEventListener('DOMContentLoaded', function () { PXV.scan(); });
})();
