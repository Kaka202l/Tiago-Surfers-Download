/* Tiago Surfers — site de distribuição
 * Lê as releases públicas do repositório de distribuição (sem token) e monta o botão de download e o histórico.
 * Só entram arquivos .apk. JavaScript puro, sem dependências. Efeitos de canvas ficam em fx.js. */
(() => {
  "use strict";

  const REPO = "Kaka202l/Tiago-Surfers-Download";
  const API = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
  const RELEASES_URL = `https://github.com/${REPO}/releases`;
  const CACHE_KEY = "tsDist.releases.v1";
  const CACHE_MS = 10 * 60 * 1000;   // 10 min: evita estourar o limite de 60 consultas/hora por IP
  const TIMEOUT_MS = 12000;

  const $ = (s) => document.querySelector(s);
  const dlBox = $("#dlBox"), history = $("#history");
  const isAndroid = /Android/i.test(navigator.userAgent);
  const fxSet = (n, l) => { if (window.TSFX) window.TSFX.setVersion(n, l); else (fxSet.q = [n, l]); };
  addEventListener("load", () => { if (fxSet.q && window.TSFX) window.TSFX.setVersion(...fxSet.q); });

  /* ---------- utilidades ---------- */
  const el = (tag, cls, txt) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined) n.textContent = txt;
    return n;
  };
  const SVGNS = "http://www.w3.org/2000/svg";
  const svg = (d, stroke, w) => {
    const s = document.createElementNS(SVGNS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVGNS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "none"); p.setAttribute("stroke", stroke || "currentColor");
    p.setAttribute("stroke-width", w || "2.4"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  };
  const ICON = {
    dl: "M12 3v12m0 0-5-5m5 5 5-5M4 20h16",
    cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    box: "M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10",
    share: "M18 8a3 3 0 1 0-2.8-4M6 15a3 3 0 1 0 0 .01M18 21a3 3 0 1 0 0-.01M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"
  };
  const fmtDate = (iso) => {
    try { return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); }
    catch (e) { return String(iso).slice(0, 10); }
  };
  const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  const cleanVer = (t) => String(t || "").replace(/^v(?=\d)/i, "");

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("on");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2400);
  }

  /* botão 3D pequeno (o navBtn do jogo) */
  function btn3d(href, label, opts = {}) {
    const a = el("a", "btn3d" + (opts.hot ? " btn3d--hot" : "") + (opts.lil ? " btn3d--lil" : ""));
    a.href = href; a.rel = "noopener";
    if (opts.download) a.setAttribute("download", "");
    if (opts.aria) a.setAttribute("aria-label", opts.aria);
    const i = el("span", "btn3d__in");
    if (opts.icon) i.appendChild(svg(opts.icon));
    i.appendChild(el("span", "", label));
    a.appendChild(i);
    return a;
  }
  function nav3d(label, tone, onClick, href) {
    const a = el(href ? "a" : "button", "nav3d nav3d--" + tone);
    if (href) { a.href = href; a.rel = "noopener"; } else { a.type = "button"; a.addEventListener("click", onClick); }
    const i = el("span", "nav3d__in");
    i.appendChild(el("span", "", label));
    a.appendChild(i);
    return a;
  }

  /* ---------- dados ---------- */
  function normalize(list) {
    if (!Array.isArray(list)) throw new Error("Resposta inesperada da API.");
    const out = [];
    for (const r of list) {
      if (!r || r.draft) continue;
      const apks = (r.assets || [])
        .filter((a) => a && /\.apk$/i.test(a.name || "") && a.browser_download_url && a.state !== "uploading")
        .map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size || 0, count: a.download_count || 0 }));
      if (!apks.length) continue;
      apks.sort((x, y) => /debug/i.test(x.name) - /debug/i.test(y.name));   // prefere o que não é "debug"
      out.push({
        tag: r.tag_name || r.name || "", name: r.name || r.tag_name || "", date: r.published_at || r.created_at || "",
        pre: !!r.prerelease, body: typeof r.body === "string" ? r.body : "", url: r.html_url || RELEASES_URL, apks
      });
    }
    out.sort((a, b) => new Date(b.date) - new Date(a.date));
    return out;
  }
  const readCache = (fresh) => {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (c && Array.isArray(c.data) && (!fresh || Date.now() - c.t < CACHE_MS)) return c.data;
    } catch (e) { /* sem cache */ }
    return null;
  };
  const writeCache = (data) => { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data })); } catch (e) { /* ok */ } };

  async function fetchReleases() {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" }, signal: ctl.signal });
      if (!res.ok) {
        const e = new Error("HTTP " + res.status);
        e.status = res.status;
        e.limited = res.status === 403 || res.status === 429;   // sem token, 403/429 = limite de consultas da API
        throw e;
      }
      return normalize(await res.json());
    } finally { clearTimeout(to); }
  }

  /* ---------- carregando: a tela de boot do jogo (mensagem do Andre + barra segmentada com travadinhas) ---------- */
  const BOOT_MSGS = [   // trechos reais da tela de carregamento do jogo
    "Andre é tão magro que a catraca nem sentiu", "Procurando o Andre. Ele está de lado, por isso não aparece", "Andre não faz sombra, faz rabisco",
    "O vento do trem levou o Andre. De novo. Ninguém foi atrás", "Tiago tem 3 pernas e continua chegando atrasado. Talento",
    "A perna do meio do Tiago nunca ajuda, só opina", "Três pernas e o Tiago ainda tropeça. Impressionante",
    "Dica: o trem é maior que você. Evite discutir", "Dica: o Guloso Andre tem fome. Não seja o lanche",
    "Calabresa é a moeda oficial do Tiago: inflação zero, gordura cem", "Moeda girando de graça. É a única coisa que não cobra passagem"
  ];
  const N_SEG = 24;
  const mix = (a, b, u) => {
    const pa = [1, 3, 5].map((i) => parseInt(a.substr(i, 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.substr(i, 2), 16));
    return "rgb(" + pa.map((v, i) => Math.round(v + (pb[i] - v) * u)).join(",") + ")";
  };
  const loader = {
    segs: [], p: 0, stall: 0, idx: 0, stalls: [], target: .9, raf: 0, last: 0, msgT: 0, done: false,
    start() {
      const bar = $("#bar"), msg = $("#loadMsg"), pct = $("#loadPct");
      if (!bar) return;
      this.done = false; this.p = 0; this.idx = 0; this.stall = 0; this.target = .9;
      const n = 3 + Math.floor(Math.random() * 3), pts = [];
      for (let i = 0; i < n; i++) pts.push(.08 + Math.random() * .8);
      pts.sort((a, b) => a - b);
      this.stalls = pts.map((p, i) => ({ p, dur: (i === pts.length - 1 ? .3 : .15) + Math.random() * .4 }));
      bar.replaceChildren(); this.segs = [];
      for (let i = 0; i < N_SEG; i++) { const s = el("i"); s.style.setProperty("--col", mix("#ff6a2e", "#ffd23a", i / (N_SEG - 1))); bar.appendChild(s); this.segs.push(s); }
      let k = Math.floor(Math.random() * BOOT_MSGS.length);
      msg.textContent = BOOT_MSGS[k]; this.msgT = 0;
      this.msg = msg; this.pct = pct; this.k = k;
      this.last = performance.now();
      cancelAnimationFrame(this.raf);
      const tick = (now) => {
        const dt = Math.min(.1, (now - this.last) / 1000); this.last = now;
        this.step(dt);
        if (!this.done) this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    },
    step(dt) {
      this.msgT += dt;
      if (this.msgT > 2.5 && this.msg) { this.msgT = 0; this.k = (this.k + 1) % BOOT_MSGS.length; this.msg.textContent = BOOT_MSGS[this.k]; }
      if (this.stall > 0) { this.stall = Math.max(0, this.stall - dt); }
      else {
        const st = this.stalls[this.idx], cap = st ? st.p : 1, tg = Math.min(this.target, cap);
        this.p += (tg - this.p) * Math.min(1, 6 * dt);
        if (tg - this.p < .003) { this.p = tg; if (st && this.p >= st.p - .0005 && this.p < this.target) { this.stall = st.dur; this.idx++; } }
        this.target = Math.min(.9, this.target + dt * .06);   // enquanto a rede não responde, a barra segura em ~90%
      }
      this.paint();
    },
    paint() {
      this.segs.forEach((s, i) => { const f = Math.max(0, Math.min(1, this.p * N_SEG - i)); s.style.setProperty("--f", (f * 100).toFixed(1) + "%"); });
      if (this.pct) this.pct.textContent = Math.round(this.p * 100) + "%";
    },
    /* resposta chegou: destrava tudo e enche rápido */
    finish(cb) {
      this.target = 1; this.stall = 0; this.idx = this.stalls.length;
      const t0 = performance.now();
      const wait = () => {
        if (this.p >= .995 || performance.now() - t0 > 450) { this.p = 1; this.paint(); this.done = true; cancelAnimationFrame(this.raf); setTimeout(cb, 120); }
        else requestAnimationFrame(wait);
      };
      wait();
    }
  };

  /* ---------- notas da versão (markdown mínimo, sem innerHTML) ---------- */
  function notes(body) {
    const box = el("div", "rel__n");
    const lines = body.replace(/\r/g, "").split("\n").map((l) => l.trim())
      .filter((l) => l && !/^\*\*?full changelog\*\*?/i.test(l) && !/^what's changed$/i.test(l));
    if (!lines.length) return null;
    let ul = null, count = 0;
    for (const raw of lines) {
      if (++count > 40) break;
      const li = /^[-*+]\s+(.*)/.exec(raw);
      const text = (li ? li[1] : raw.replace(/^#{1,6}\s*/, "")).replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      if (li) { if (!ul) { ul = el("ul"); box.appendChild(ul); } ul.appendChild(el("li", "", text)); }
      else {
        ul = null;
        const p = el("p");
        if (/^#{1,6}\s/.test(raw)) p.appendChild(el("strong", "", text)); else p.textContent = text;
        box.appendChild(p);
      }
    }
    return box;
  }

  /* ---------- renderização ---------- */
  const setBusy = (n, b) => n.setAttribute("aria-busy", b ? "true" : "false");

  function goButton(rel) {
    const apk = rel.apks[0];
    const go = el("div", "go");
    go.append(el("i", "go__sh"), el("i", "go__lip"));
    const face = el("div", "go__face");
    face.appendChild(el("i", "go__hl"));
    const txt = el("span", "go__txt");
    txt.appendChild(document.createTextNode("BAIXAR APK"));
    txt.appendChild(el("small", "", "v" + cleanVer(rel.tag) + " · " + fmtSize(apk.size)));
    face.appendChild(txt);
    const ext = el("button", "go__ext"); ext.type = "button"; ext.setAttribute("aria-label", "Compartilhar o link do site");
    ext.appendChild(el("i")); ext.appendChild(svg(ICON.share, "#2a0f3a", "2.3")); ext.addEventListener("click", share);
    face.appendChild(ext);
    go.appendChild(face);
    const a = el("a", "go__mainlink");
    a.href = apk.url; a.rel = "noopener"; a.setAttribute("download", "");
    a.setAttribute("aria-label", `Baixar o APK da versão ${cleanVer(rel.tag)} (${fmtSize(apk.size)})`);
    go.appendChild(a);
    return go;
  }

  function renderLatest(rel) {
    const apk = rel.apks[0];
    fxSet("v" + cleanVer(rel.tag), rel.pre ? "VERSÃO BETA" : "VERSÃO ATUAL");
    const box = el("div");
    box.appendChild(goButton(rel));
    const meta = el("div", "meta");
    const d = el("span", "mplate"); d.append(svg(ICON.cal, "#59e0d0", "2.2"), document.createTextNode("Publicada em " + fmtDate(rel.date)));
    const s = el("span", "mplate"); s.append(svg(ICON.box, "#59e0d0", "2.2"), document.createTextNode(fmtSize(apk.size) + " · APK Android"));
    meta.append(d, s);
    box.appendChild(meta);
    if (!isAndroid) box.appendChild(el("p", "hint", "Este jogo instala só em Android. Abra este site no seu celular ou toque no botão de compartilhar para enviar o link."));
    dlBox.replaceChildren(box);
    setBusy(dlBox, false);
  }

  const MAX_OLD = 4;   // histórico: a versão atual + no máximo 4 antigas
  function renderHistory(all) {
    const list = all.slice(0, 1 + MAX_OLD);
    history.replaceChildren();
    list.forEach((rel, i) => {
      const apk = rel.apks[0];
      const card = el("article", "card rel" + (i === 0 ? " is-now" : ""));
      const f = el("div", "card__f");
      const h = el("div", "rel__h");
      h.appendChild(el("span", "rel__v", "v" + cleanVer(rel.tag)));
      if (i === 0) h.appendChild(el("span", "tagc tagc--now", "ATUAL"));
      if (rel.pre) h.appendChild(el("span", "tagc tagc--beta", "BETA"));
      h.appendChild(el("span", "rel__d", fmtDate(rel.date)));
      f.appendChild(h);
      const extra = rel.apks.length > 1 ? ` · ${rel.apks.length} arquivos` : "";
      f.appendChild(el("p", "rel__m", `${fmtSize(apk.size)}${apk.count ? " · " + apk.count.toLocaleString("pt-BR") + " downloads" : ""}${extra}`));
      const n = notes(rel.body);
      if (n) f.appendChild(n);
      const row = el("div", "rel__f");
      rel.apks.forEach((a, k) => row.appendChild(btn3d(a.url, k === 0 ? "BAIXAR APK" : a.name, { download: true, icon: ICON.dl, hot: i === 0 && k === 0, lil: !(i === 0 && k === 0), aria: `Baixar ${a.name}` })));
      f.appendChild(row);
      card.appendChild(f);
      history.appendChild(card);
      revealObserve(card);
    });
    if (all.length > list.length) {
      const more = el("p", "msg msg--soft");
      const l = el("a", "", "Ver todas as versões no GitHub"); l.href = RELEASES_URL; l.rel = "noopener";
      more.appendChild(l); history.appendChild(more);
    }
    setBusy(history, false);
  }

  /* erro e vazio: a placa de mensagem de morte do jogo */
  const DM = ["Fim da linha", "Bateu as botas", "Tchau, Tiago", "Pediu pra sair", "Virou história"];
  function plateState(kind, title, text, actions) {
    const s = el("div", "dmsg dmsg--" + kind);
    const p = el("div", "dmsg__plate"); p.appendChild(el("div", "dmsg__t", title));
    s.appendChild(p); s.appendChild(el("p", "", text));
    if (actions) s.appendChild(actions);
    return s;
  }
  function renderEmpty() {
    fxSet("—", "SEM VERSÃO");
    dlBox.replaceChildren(plateState("empty", "Sem versão ainda", "Ainda não há nenhum APK publicado. Volte em breve!"));
    history.replaceChildren(el("p", "msg msg--soft", "Nenhuma versão publicada até agora."));
    setBusy(dlBox, false); setBusy(history, false);
  }
  function renderError(err) {
    let text = "Verifique sua conexão e tente de novo.";
    if (err && err.limited) text = "O GitHub limitou as consultas deste endereço. Tente em alguns minutos ou baixe direto pela página de Releases.";
    else if (err && err.name === "AbortError") text = "O GitHub não respondeu a tempo. Tente de novo.";
    else if (err && err.status === 404) text = "Não achamos o repositório de distribuição. Tente pela página de Releases.";
    const row = el("div", "dmsg__row");
    row.append(nav3d("TENTAR DE NOVO", "orange", () => load(true)), nav3d("ABRIR RELEASES", "teal", null, RELEASES_URL));
    fxSet("—", "SEM CONEXÃO");
    dlBox.replaceChildren(plateState("err", DM[Math.floor(Math.random() * DM.length)], text, row));
    history.replaceChildren(el("p", "msg msg--soft", "Não foi possível carregar o histórico agora."));
    setBusy(dlBox, false); setBusy(history, false);
  }

  const render = (list) => { if (!list.length) return renderEmpty(); renderLatest(list[0]); renderHistory(list); };

  /* ---------- carregar ---------- */
  function showLoading() {
    setBusy(dlBox, true); setBusy(history, true);
    const w = el("div", "load"); w.setAttribute("role", "status");
    const m = el("p", "load__msg"); m.id = "loadMsg";
    const b = el("div", "bar"); b.id = "bar"; b.setAttribute("aria-hidden", "true");
    const p = el("span", "load__pct", "0%"); p.id = "loadPct";
    w.append(m, b, p);
    dlBox.replaceChildren(w);
    history.replaceChildren(el("p", "msg msg--soft", "Carregando versões…"));
    fxSet("…", "BUSCANDO");
  }
  async function load(force) {
    if (!force) { const c = readCache(true); if (c) return render(c); }
    else showLoading();
    loader.start();
    try {
      const list = await fetchReleases();
      writeCache(list);
      loader.finish(() => render(list));
    } catch (err) {
      loader.done = true; cancelAnimationFrame(loader.raf);
      const stale = readCache(false);   // se a rede falhar, mostra a última lista conhecida
      if (stale) render(stale); else renderError(err);
    }
  }

  /* ---------- compartilhar ---------- */
  async function share() {
    const data = { title: "Tiago Surfers", text: "Baixe o Tiago Surfers para Android:", url: location.href.split("#")[0] };
    try { if (navigator.share) { await navigator.share(data); return; } }
    catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(data.url); toast("LINK COPIADO!"); }
    catch (e) {
      const t = el("textarea"); t.value = data.url; t.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (x) { /* ok */ }
      t.remove();
      if (ok) toast("LINK COPIADO!"); else window.prompt("Copie o link:", data.url);
    }
  }

  /* ---------- entrada das seções ---------- */
  let io = null;
  function revealObserve(n) {
    if (!("IntersectionObserver" in window)) { n.classList.add("in"); return; }
    n.classList.add("rv");
    if (!io) io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    io.observe(n);
  }
  document.querySelectorAll(".rv").forEach(revealObserve);

  load(false);
})();
