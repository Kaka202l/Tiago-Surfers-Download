/* Tiago Surfers — site de distribuição
 * Efeitos portados do próprio código de desenho do jogo (src/ui/MainMenu.js, src/ui/HUD.js, src/render/Particles.js):
 *  - wordWave(): letras do título com onda, extrusão 3D, brilho que varre e faixa de luz
 *  - letreiro SURFERS com faixa de alerta e flutuação
 *  - placa de recorde (aqui: placa de VERSÃO) com número dourado e brilho
 *  - holofotes giratórios, calabresas flutuando e girando, palco com borda tracejada animada, estrelinhas
 * As fórmulas (frequências, amplitudes, cores) são as do jogo; só trocamos o canvas fixo 360x640 por unidades escaláveis. */
(() => {
  "use strict";

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FONT = "'Bangers',Impact,'Arial Black',cursive";
  const $ = (id) => document.getElementById(id);
  const logoCv = $("logoCv"), verCv = $("verCv"), fxCv = $("fx"), hero = document.querySelector(".hero"), anchor = $("stageAnchor");
  if (!logoCv || !verCv || !fxCv || !hero) return;

  /* ---------- helpers copiados do jogo ---------- */
  const toRGB = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
  const hexA = (h, a) => { const c = toRGB(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  /* rr(): retângulo de cantos CORTADOS (octógono), como no jogo */
  function rr(g, x, y, w, h, r) {
    const c = Math.max(0, Math.min(r * 0.75, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c);
    g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath();
  }
  function star4(g, x, y, r, c) {
    g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * .28, y - r * .28); g.lineTo(x + r, y); g.lineTo(x + r * .28, y + r * .28);
    g.lineTo(x, y + r); g.lineTo(x - r * .28, y + r * .28); g.lineTo(x - r, y); g.lineTo(x - r * .28, y - r * .28); g.closePath(); g.fill();
  }
  const glowCache = new Map();
  function glow(g, x, y, r, c, a) {
    const key = c;
    let s = glowCache.get(key);
    if (!s) {
      const n = 128, cn = document.createElement("canvas"); cn.width = cn.height = n;
      const q = cn.getContext("2d"), gr = q.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      gr.addColorStop(0, hexA(c, .66)); gr.addColorStop(.5, hexA(c, .4)); gr.addColorStop(1, hexA(c, 0));
      q.fillStyle = gr; q.fillRect(0, 0, n, n); glowCache.set(key, cn); s = cn;
    }
    const ga = g.globalAlpha; g.globalAlpha = ga * a; g.drawImage(s, x - r, y - r, r * 2, r * 2); g.globalAlpha = ga;
  }

  /* wordWave: idêntico ao do jogo (CX vira parâmetro) */
  function wordWave(g, t, CX, txt, cy, fs, ph, amp, ext, c0, c1, ol, cx0) {
    const cx = cx0 === undefined ? CX : cx0;
    g.font = fs + "px " + FONT; g.textAlign = "left"; g.lineJoin = "round";
    const ws = [...txt].map((ch) => g.measureText(ch).width + 2), tot = ws.reduce((a, b) => a + b, 0);
    let x = cx - tot / 2;
    [...txt].forEach((ch, i) => {
      const w = ws[i], y = cy + Math.sin(t * 3 + ph + i * .75) * amp, rot = Math.sin(t * 2.1 + ph + i * 1.1) * .06;
      g.save(); g.translate(x + w / 2, y); g.rotate(rot); g.textAlign = "center";
      for (let k = ext; k >= 1; k--) { g.strokeStyle = k > ext * .45 ? "#1a0a38" : "#3d1a70"; g.lineWidth = ol; g.strokeText(ch, 0, k * 1.5); }
      g.strokeStyle = "#0e0820"; g.lineWidth = ol + 1; g.strokeText(ch, 0, 0);
      const gr = g.createLinearGradient(0, -fs * .75, 0, fs * .05); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillText(ch, 0, 0);
      const sx = ((t * .8 + ph * .1) % 1.6 - .3) * tot - tot / 2 - (x + w / 2 - cx), sg = g.createLinearGradient(sx - 22, 0, sx + 22, 0);
      sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(.5, "rgba(255,255,255,.85)"); sg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = sg; g.fillText(ch, 0, 0);
      g.save(); g.beginPath(); g.rect(-w, -fs, w * 2, fs * .36); g.clip(); g.fillStyle = "rgba(255,255,255,.22)"; g.fillText(ch, 0, 0); g.restore();
      g.restore(); x += w;
    });
    g.textAlign = "center";
  }

  /* ---------- canvas: tamanho e escala ---------- */
  function fit(c, vw, vh) {
    const r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    if (vw) g.setTransform(w / vw, 0, 0, h / vh, 0, 0);
    return g;
  }

  /* ---------- LOGO: virtual 480x200, o jogo ocupa x 60..420 (CX=180+60) ---------- */
  function drawLogo(t) {
    const g = fit(logoCv, 480, 200);
    g.save(); g.translate(60, 20); g.textAlign = "center"; g.lineJoin = "round";
    const CX = 180;
    glow(g, CX, 76, 150, "#ff8f3a", .28 + .08 * Math.sin(t * 2));
    wordWave(g, t, CX, "TIAGO", 80, 84, 0, 3.2, 9, "#fff1d0", "#ff7a2e", 13);
    {
      const sy = 122 + Math.sin(t * 2) * 1.5; g.save(); g.translate(CX, sy); g.rotate(-.045);
      g.fillStyle = "#06031a"; g.beginPath(); g.moveTo(-158, -16 + 5); g.lineTo(158, -16 + 5); g.lineTo(148, 5 + 5); g.lineTo(158, 26 + 5); g.lineTo(-158, 26 + 5); g.lineTo(-148, 5 + 5); g.closePath(); g.fill();
      g.fillStyle = "#5a36b0"; g.beginPath(); g.moveTo(-158, -16); g.lineTo(158, -16); g.lineTo(148, 5); g.lineTo(158, 26); g.lineTo(-158, 26); g.lineTo(-148, 5); g.closePath(); g.fill();
      g.strokeStyle = "#0e0820"; g.lineWidth = 3.5; g.stroke();
      g.save(); g.clip(); g.fillStyle = "#ff8f3a"; g.fillRect(-160, -16, 320, 5); g.fillRect(-160, 21, 320, 5); g.fillStyle = "#0e0820";
      for (let i = -8; i < 18; i++) {
        const x0 = -160 + i * 22;
        g.beginPath(); g.moveTo(x0, -16); g.lineTo(x0 + 9, -16); g.lineTo(x0 - 1, -11); g.lineTo(x0 - 10, -11); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(x0, 21); g.lineTo(x0 + 9, 21); g.lineTo(x0 - 1, 26); g.lineTo(x0 - 10, 26); g.closePath(); g.fill();
      }
      g.restore();
      wordWave(g, t, CX, "SURFERS", 12, 38, 1.7, 1.8, 4, "#ffffff", "#c9a4ff", 8, 0);
      g.restore();
    }
    for (let i = 0; i < 5; i++) { const s = Math.sin(t * 4 + i * 2.3); if (s > 0) star4(g, [44, 318, 70, 296, 186][i], [52, 68, 132, 140, 34][i] + 8, 3 + 7 * s, i % 2 ? "#ffffff" : "#ffe27a"); }
    g.restore();
  }

  /* ---------- PLACA DE VERSÃO: virtual 280x96; é a "placa de recorde" do menu ---------- */
  let verTxt = "…", verLab = "BUSCANDO";
  const coinImg = new Image(); coinImg.src = "assets/calabresa.svg";
  function drawVer(t) {
    const g = fit(verCv, 280, 96), CX = 140, PW = 210, ry = 52 + Math.sin(t * 2.4) * 1.5;
    g.save(); g.translate(CX, ry); g.rotate(-.03); g.textAlign = "center"; g.lineJoin = "round";
    glow(g, 0, 0, 90, "#ffb21f", .18 + .07 * Math.sin(t * 3));
    g.fillStyle = "#06031a"; rr(g, -PW / 2, -17 + 5, PW, 42, 14); g.fill();
    { const bg = g.createLinearGradient(0, -17, 0, 25); bg.addColorStop(0, "#6a42c8"); bg.addColorStop(1, "#3a2080"); g.fillStyle = bg; } rr(g, -PW / 2, -17, PW, 42, 14); g.fill();
    g.strokeStyle = "#0e0820"; g.lineWidth = 3.5; g.stroke();
    g.save(); g.strokeStyle = "#ffb21f"; g.lineWidth = 1.4; g.globalAlpha = .8; rr(g, -PW / 2 + 4, -13, PW - 8, 34, 11); g.stroke(); g.restore();
    g.fillStyle = "rgba(255,255,255,.18)"; rr(g, -PW / 2 + 10, -14, PW - 20, 7, 3); g.fill();
    /* etiqueta */
    g.font = "bold 11px 'Baloo 2',sans-serif";
    const lw = Math.max(80, g.measureText(verLab).width + 28);
    g.fillStyle = "#0e0820"; rr(g, -lw / 2, -30 + 2, lw, 17, 8); g.fill(); g.fillStyle = "#ff8f3a"; rr(g, -lw / 2, -30, lw, 16, 8); g.fill();
    g.strokeStyle = "#0e0820"; g.lineWidth = 2.5; g.stroke(); g.fillStyle = "#2a0f3a"; g.fillText(verLab, 0, -18);
    /* calabresas dos lados (no jogo são troféus) */
    if (coinImg.complete && coinImg.naturalWidth) {
      g.imageSmoothingEnabled = false;
      for (const sx of [-1, 1]) { const yy = 3 + Math.sin(t * 3 + (sx > 0 ? 1.5 : 0)) * 1.5; g.drawImage(coinImg, sx * 80 - 11, yy - 2, 22, 22); }
      g.imageSmoothingEnabled = true;
    }
    /* número com extrusão, gradiente dourado e brilho */
    const txt = verTxt, maxW = 112;
    g.font = "34px " + FONT; const k = Math.min(1, maxW / g.measureText(txt).width), fs = Math.round(34 * k);
    g.font = fs + "px " + FONT; const tw = g.measureText(txt).width, ty = 17;
    for (let i = 4; i >= 1; i--) { g.strokeStyle = i > 2 ? "#2a0a40" : "#4a1060"; g.lineWidth = 7; g.strokeText(txt, 0, ty + i * 1.1); }
    g.strokeStyle = "#0e0820"; g.lineWidth = 7; g.strokeText(txt, 0, ty);
    { const gr = g.createLinearGradient(0, ty - fs * .75, 0, ty + fs * .05); gr.addColorStop(0, "#fff6c8"); gr.addColorStop(.45, "#ffd23a"); gr.addColorStop(1, "#ff6a1f"); g.fillStyle = gr; g.fillText(txt, 0, ty); }
    { const sx = ((t * .9) % 1.8 - .4) * tw - tw / 2, gr = g.createLinearGradient(sx - 22, 0, sx + 22, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.5, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillText(txt, 0, ty); }
    g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 1; g.strokeText(txt, 0, ty);
    g.restore();
    for (let i = 0; i < 4; i++) { const a = Math.sin(t * 5 + i * 2.1); if (a > 0) star4(g, CX + [-92, 94, -34, 38][i], ry + [-18, -14, -26, 20][i], 2.5 + 5 * a, i % 2 ? "#ffffff" : "#ffe27a"); }
  }

  /* ---------- FUNDO: holofotes, calabresas girando, palco ---------- */
  function drawFx(t) {
    const g = fit(fxCv, 0, 0), W = fxCv.width, H = fxCv.height, rect = fxCv.getBoundingClientRect(), s = W / rect.width;
    const menuEl = document.querySelector(".menu"), u = (menuEl ? menuEl.getBoundingClientRect().width : 360) / 360;   // 1 unidade do jogo em px CSS
    const U = u * s;                                                              // ...em px do canvas
    const a = anchor ? anchor.getBoundingClientRect() : null;
    const sx = a ? (a.left + a.width / 2 - rect.left) * s : W / 2, sy = a ? (a.top + a.height / 2 - rect.top) * s : H * .6;
    g.lineJoin = "round";
    /* holofotes giratórios saindo do palco */
    g.save(); g.beginPath(); g.rect(0, 0, W, Math.min(H, sy + 60 * U)); g.clip(); g.translate(sx, sy); g.rotate(t * .18);
    const L = Math.max(W, H) * 1.1;
    for (let i = 0; i < 10; i++) {
      const an = i * Math.PI / 5; g.fillStyle = i % 2 ? "rgba(255,140,60,.10)" : "rgba(160,110,255,.12)";
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(an) * L, Math.sin(an) * L); g.lineTo(Math.cos(an + .17) * L, Math.sin(an + .17) * L); g.closePath(); g.fill();
    }
    g.restore();
    /* calabresas flutuando e girando (a mesma conta do menu) */
    if (coinImg.complete && coinImg.naturalWidth) {
      const n = Math.min(30, Math.max(9, Math.round(9 * (W / U) * (H / U) / (360 * 640))));
      g.imageSmoothingEnabled = false;
      for (let i = 0; i < n; i++) {
        const sz = (14 + (i * 7) % 9) * U * 1.15, x = ((i * 61 + 17) % 330) / 330 * W + 10 * U, y = H + 20 * U - ((t * (24 + (i % 4) * 9) * U + i * 83 * U) % (H + 60 * U)), cs = Math.abs(Math.cos(t * 2.2 + i * 1.3));
        g.save(); g.globalAlpha = .55; g.translate(x, y); g.scale(Math.max(.18, cs), 1); g.drawImage(coinImg, -sz / 2, -sz / 2, sz, sz); g.restore();
      }
      g.imageSmoothingEnabled = true;
    }
    /* palco: elipse com borda tracejada âmbar que anda */
    if (a) {
      g.save(); g.translate(sx, sy);
      glow(g, 0, 0, 160 * U, "#ffa860", .5);
      g.fillStyle = "rgba(10,6,28,.55)"; g.beginPath(); g.ellipse(0, 0, 138 * U, 17 * U, 0, 0, 7); g.fill();
      g.lineWidth = 7 * U; g.strokeStyle = "#0e0820"; g.beginPath(); g.ellipse(0, 0, 138 * U, 17 * U, 0, 0, 7); g.stroke();
      g.save(); g.setLineDash([13 * U, 11 * U]); g.lineDashOffset = -t * 18 * U; g.lineWidth = 4 * U; g.strokeStyle = "#ffb21f"; g.beginPath(); g.ellipse(0, 0, 138 * U, 17 * U, 0, 0, 7); g.stroke(); g.restore();
      g.fillStyle = "rgba(255,160,80,.16)"; g.beginPath(); g.ellipse(0, 0, 112 * U, 12 * U, 0, 0, 7); g.fill();
      g.restore();
    }
  }

  /* ---------- loop ---------- */
  let T0 = performance.now(), vis = true, raf = 0, fontsOk = false;
  function frame(now) {
    raf = 0;
    const t = reduce ? 2.3 : (now - T0) / 1000;
    drawFx(t); drawLogo(t); drawVer(t);
    if (!reduce && vis && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver((e) => { vis = e[0].isIntersecting; if (vis) kick(); }, { rootMargin: "100px" }).observe(hero);
  document.addEventListener("visibilitychange", kick);
  addEventListener("resize", kick);
  coinImg.addEventListener("load", kick);

  /* a fonte Bangers precisa estar pronta antes de desenhar o título (o jogo também espera por ela na tela de carregamento) */
  const ready = () => { fontsOk = true; kick(); };
  if (document.fonts && document.fonts.load) {
    Promise.race([document.fonts.load("40px Bangers", "TIAGO SURFERS0123456789v."), new Promise((r) => setTimeout(r, 4000))]).then(ready, ready);
  } else ready();

  window.TSFX = {
    setVersion(num, label) { verTxt = num; verLab = label; kick(); }
  };
  kick();
})();
