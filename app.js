/* Tiago Surfers — site de distribuição
 * Lê as releases públicas do repositório de distribuição (sem token) e monta o botão de download e o histórico.
 * Só entram arquivos .apk. JavaScript puro, sem dependências. */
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

  /* ---------- utilidades ---------- */
  const el = (tag, cls, txt) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined) n.textContent = txt;
    return n;
  };
  const svg = (d) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2.4");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  };
  const ICON = {
    dl: "M12 3v12m0 0-5-5m5 5 5-5M4 20h16",
    cal: "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
    box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
    hot: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"
  };

  const fmtDate = (iso) => {
    try {
      return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
    } catch (e) { return String(iso).slice(0, 10); }
  };
  const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  const cleanVer = (t) => String(t || "").replace(/^v(?=\d)/i, "");

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove("on"), 2400);
  }

  /* botão 3D: <span.b><a.b__o><span.b__i> (a sombra "dura" fica no span de fora, por causa do clip-path) */
  function button(href, label, opts = {}) {
    const wrap = el("span", "b " + (opts.cls || "b--go"));
    const a = el("a", "b__o");
    a.href = href;
    a.rel = "noopener";
    if (opts.download) a.setAttribute("download", "");
    if (opts.aria) a.setAttribute("aria-label", opts.aria);
    const i = el("span", "b__i");
    if (opts.icon) i.appendChild(svg(opts.icon));
    const txt = el("span");
    txt.appendChild(document.createTextNode(label));
    if (opts.small) txt.appendChild(el("span", "b__small", opts.small));
    i.appendChild(txt);
    a.appendChild(i);
    wrap.appendChild(a);
    return wrap;
  }

  /* ---------- dados ---------- */
  /* Reduz a resposta da API ao que o site usa. Só releases publicadas que tenham pelo menos um .apk. */
  function normalize(list) {
    if (!Array.isArray(list)) throw new Error("Resposta inesperada da API.");
    const out = [];
    for (const r of list) {
      if (!r || r.draft) continue;
      const apks = (r.assets || [])
        .filter((a) => a && /\.apk$/i.test(a.name || "") && a.browser_download_url && a.state !== "uploading")
        .map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size || 0, count: a.download_count || 0 }));
      if (!apks.length) continue;
      /* se houver mais de um APK, prefere o que não é "debug" */
      apks.sort((x, y) => /debug/i.test(x.name) - /debug/i.test(y.name));
      out.push({
        tag: r.tag_name || r.name || "",
        name: r.name || r.tag_name || "",
        date: r.published_at || r.created_at || "",
        pre: !!r.prerelease,
        body: typeof r.body === "string" ? r.body : "",
        url: r.html_url || RELEASES_URL,
        apks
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
  const writeCache = (data) => {
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data })); } catch (e) { /* ok */ }
  };

  async function fetchReleases() {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" }, signal: ctl.signal });
      if (!res.ok) {
        const e = new Error("HTTP " + res.status);
        e.status = res.status;
        e.limited = res.status === 403 || res.status === 429;   // sem token, 403/429 = limite de consultas da API
        throw e;
      }
      return normalize(await res.json());
    } finally {
      clearTimeout(to);
    }
  }

  /* ---------- notas da versão (markdown mínimo, sem innerHTML) ---------- */
  function notes(body) {
    const box = el("div", "rel__n");
    const lines = body.replace(/\r/g, "").split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !/^\*\*?full changelog\*\*?/i.test(l) && !/^what's changed$/i.test(l));
    if (!lines.length) return null;
    let ul = null, count = 0;
    for (const raw of lines) {
      if (++count > 40) break;
      const li = /^[-*+]\s+(.*)/.exec(raw);
      const text = (li ? li[1] : raw.replace(/^#{1,6}\s*/, "")).replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      if (li) {
        if (!ul) { ul = el("ul"); box.appendChild(ul); }
        ul.appendChild(el("li", "", text));
      } else {
        ul = null;
        const p = el("p");
        if (/^#{1,6}\s/.test(raw)) p.appendChild(el("strong", "", text)); else p.textContent = text;
        box.appendChild(p);
      }
    }
    return box;
  }

  /* ---------- renderização ---------- */
  function setBusy(node, busy) { node.setAttribute("aria-busy", busy ? "true" : "false"); }

  function stateBox(kind, title, text, actions) {
    const s = el("div", "state state--" + kind);
    s.appendChild(el("span", "state__ic", kind === "err" ? "!" : "?"));
    s.appendChild(el("h3", "", title));
    s.appendChild(el("p", "", text));
    if (actions) s.appendChild(actions);
    return s;
  }

  function renderLatest(rel) {
    const apk = rel.apks[0];
    const box = el("div");
    const ver = el("div", "ver");
    ver.appendChild(el("span", "ver__n", "v" + cleanVer(rel.tag)));
    ver.appendChild(el("span", "tag" + (rel.pre ? " tag--beta" : ""), rel.pre ? "BETA" : "VERSÃO ATUAL"));
    box.appendChild(ver);

    const meta = el("div", "meta");
    const d = el("span"); d.appendChild(svg(ICON.cal)); d.appendChild(document.createTextNode("Publicada em " + fmtDate(rel.date)));
    const s = el("span"); s.appendChild(svg(ICON.box)); s.appendChild(document.createTextNode(fmtSize(apk.size) + " · APK Android"));
    meta.append(d, s);
    box.appendChild(meta);

    box.appendChild(button(apk.url, "BAIXAR APK", { cls: "b--go b--big", download: true, icon: ICON.dl, small: apk.name + " · " + fmtSize(apk.size), aria: `Baixar o APK da versão ${cleanVer(rel.tag)}` }));
    if (!isAndroid) {
      const h = el("p", "hint", "Este jogo instala só em Android. Abra este site no seu celular, ou compartilhe o link com ele pelo botão abaixo.");
      box.appendChild(h);
    }
    dlBox.replaceChildren(box);
    setBusy(dlBox, false);
  }

  function renderHistory(list) {
    history.replaceChildren();
    list.forEach((rel, i) => {
      const apk = rel.apks[0];
      const card = el("article", "pn rel" + (i === 0 ? " is-now" : ""));
      const o = el("div", "pn__o"), inn = el("div", "pn__i");
      const h = el("div", "rel__h");
      h.appendChild(el("span", "rel__v", "v" + cleanVer(rel.tag)));
      if (i === 0) h.appendChild(el("span", "tag", "ATUAL"));
      if (rel.pre) h.appendChild(el("span", "tag tag--beta", "BETA"));
      h.appendChild(el("span", "rel__d", fmtDate(rel.date)));
      inn.appendChild(h);
      const extra = rel.apks.length > 1 ? ` · ${rel.apks.length} arquivos` : "";
      inn.appendChild(el("p", "rel__m", `${fmtSize(apk.size)}${apk.count ? " · " + apk.count.toLocaleString("pt-BR") + " downloads" : ""}${extra}`));
      const n = notes(rel.body);
      if (n) inn.appendChild(n);
      const f = el("div", "rel__f");
      rel.apks.forEach((a, k) => {
        f.appendChild(button(a.url, k === 0 ? "BAIXAR APK" : a.name, { cls: i === 0 ? "b--go b--sm" : "b--alt b--sm", download: true, icon: ICON.dl, aria: `Baixar ${a.name}` }));
      });
      inn.appendChild(f);
      o.appendChild(inn);
      card.appendChild(o);
      history.appendChild(card);
    });
    setBusy(history, false);
  }

  function renderEmpty() {
    const t = "Ainda não há nenhum APK publicado. Volte em breve!";
    dlBox.replaceChildren(stateBox("empty", "SEM VERSÃO AINDA", t));
    history.replaceChildren(el("p", "msg msg--soft", "Nenhuma versão publicada até agora."));
    setBusy(dlBox, false); setBusy(history, false);
  }

  function renderError(err) {
    let title = "NÃO FOI POSSÍVEL CARREGAR", text = "Verifique sua conexão e tente de novo.";
    if (err && err.limited) { title = "MUITAS CONSULTAS"; text = "O GitHub limitou as consultas deste endereço. Tente novamente em alguns minutos ou baixe direto pela página de Releases."; }
    else if (err && err.name === "AbortError") { title = "DEMOROU DEMAIS"; text = "O GitHub não respondeu a tempo. Tente de novo."; }
    else if (err && err.status === 404) { title = "REPOSITÓRIO NÃO ENCONTRADO"; text = "Não achamos o repositório de distribuição. Tente pela página de Releases."; }
    const act = el("div", "dl__row");
    const retry = el("button", "chip", "TENTAR DE NOVO");
    retry.type = "button";
    retry.addEventListener("click", () => load(true));
    const rel = el("a", "chip", "ABRIR RELEASES");
    rel.href = RELEASES_URL; rel.rel = "noopener";
    act.append(retry, rel);
    dlBox.replaceChildren(stateBox("err", title, text, act));
    history.replaceChildren(el("p", "msg msg--soft", "Não foi possível carregar o histórico agora."));
    setBusy(dlBox, false); setBusy(history, false);
  }

  function render(list) {
    if (!list.length) return renderEmpty();
    renderLatest(list[0]);
    renderHistory(list);
  }

  /* ---------- carregar ---------- */
  let loading = false;

  async function load(force, silent = false) {
    if (loading) return;

    if (!force) {
      const c = readCache(true);
      if (c) return render(c);
    }

    const previous = readCache(false);
    loading = true;

    if (!silent) {
      setBusy(dlBox, true);
      setBusy(history, true);
      if (force) {
        dlBox.replaceChildren(el("p", "skel__t", "BUSCANDO A VERSÃO MAIS RECENTE…"));
        history.replaceChildren(el("p", "msg msg--soft", "Carregando versões…"));
      }
    }

    try {
      const list = await fetchReleases();
      writeCache(list);
      if (!silent || JSON.stringify(list) !== JSON.stringify(previous)) render(list);
    } catch (err) {
      const stale = readCache(false);
      if (stale) {
        if (!silent) render(stale);
      } else {
        renderError(err);
      }
    } finally {
      loading = false;
    }
  }

  /* ---------- compartilhar ---------- */
  async function share() {
    const data = { title: "Tiago Surfers", text: "Baixe o Tiago Surfers para Android:", url: location.href.split("#")[0] };
    try {
      if (navigator.share) { await navigator.share(data); return; }
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(data.url);
      toast("LINK COPIADO!");
    } catch (e) {
      const t = el("textarea"); t.value = data.url; t.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (x) { /* ok */ }
      t.remove();
      if (ok) toast("LINK COPIADO!"); else window.prompt("Copie o link:", data.url);
    }
  }
  $("#shareBtn").addEventListener("click", share);

  load(false);

  // Consulta novas versões a cada 2 minutos, em segundo plano.
  setInterval(() => {
    if (document.visibilityState === "visible") load(true, true);
  }, 2 * 60 * 1000);

  // Atualiza assim que a pessoa volta para a página.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") load(true, true);
  });
})();
