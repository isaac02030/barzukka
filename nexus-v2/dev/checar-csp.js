/* Proteção CSP (Content-Security-Policy) do site novo e da página da raiz.
   1. No arquivo: toda página tem a política exata, logo depois do charset, sem script
      nem estilo embutido, e o connect-src só tem os endereços que o api.js usa.
   2. No navegador: todas as páginas, com e sem login, claro e escuro, e sem internet pelo
      service worker, sem violação da política e sem erro no console.
   3. Fluxos: entrar, criar conta, aviso (push), instalar, imagem do Dia 30, chave baixada.
   4. Script injetado não roda; com a política tirada, roda (o teste enxerga a diferença).
   5. O tema é aplicado antes da primeira pintura, mesmo com o arquivo demorando.
   --antes <pasta>: raiz de um site antigo (cache anterior), para testar a atualização.
   --prints <pasta>: guarda as telas. Rode na raiz: node nexus-v2/dev/checar-csp.js */
var fs = require("fs");
var path = require("path");
var http = require("http");
var spawn = require("child_process").spawn;

var RAIZ = path.join(__dirname, "..", "..");
var V2 = path.join(__dirname, "..");
var PORTA = 3761;
var PORTA_SITE = 3762;
var BASE = "http://localhost:" + PORTA_SITE + "/";
var SITE = BASE + "nexus-v2/";
function opcao(nome) { var i = process.argv.indexOf(nome); return i === -1 ? "" : process.argv[i + 1]; }
var ANTES = opcao("--antes");
var PASTA = opcao("--prints");
var falhas = [];

function ler(n) { return fs.readFileSync(path.join(V2, n), "utf8").replace(/\r\n/g, "\n"); }
function quer(ok, texto) { if (!ok) falhas.push(texto); }

/* ---------- 1. No arquivo ---------- */

var APP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src https://nexus-backend-production-3f61.up.railway.app http://localhost:3000; manifest-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'";
/* A imagem da lembrança é montada no aparelho (blob:); só a tela que a usa pode. */
var APP_IMAGEM = APP.replace("img-src 'self'", "img-src 'self' blob:");
var APRESENTACAO = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
/* Aplicam o tema ou decidem a entrada: antes de qualquer estilo, sem defer nem async. */
var ANTES_DA_PINTURA = /^(tema-inicio|tema-offline|sessao-e-tema|[a-z-]+-inicio)\.js$/;
/* Páginas que só mostram o conteúdo com outra conta ou com ?busca= (o resto usa COMUM). */
var COMUM = "duas@exemplo.com";
var VISITA = {
  "dia-30.html": ["fim-30@exemplo.com", ""],
  "onboarding.html": ["vazio@exemplo.com", ""],
  "grande-irmao.html": [COMUM, "?cenario=cumpriu"],
  "grande-irmao-duo.html": ["gi-duo@exemplo.com", ""],
  "conversa.html": ["registrado@exemplo.com", "?cenario=chat&missao=7"],
  "comunidade.html": ["registrado@exemplo.com", "?c=leitura"],
  "maratona.html": ["registrado@exemplo.com", "?c=leitura"],
  "equipe.html": ["admin@exemplo.com", ""],
  "pulso.html": ["admin@exemplo.com", ""]
};
/* Com sessão, estas levam a outra tela por desenho. */
var SAEM = ["index.html", "recuperacao.html", "novo-titulo.html"];
/* Não fazem falta sem internet: Pulso é só do dono. */
var FORA_DO_CACHE = ["pulso.html", "pulso.js"];

var PAGINAS = fs.readdirSync(V2).filter(function (n) { return /\.html$/.test(n); });
var LISTA_SW = (ler("sw.js").match(/"\.\/[^"]+"/g) || []).map(function (x) { return x.slice(3, -1); });

function conferirPagina(nome, html) {
  var e = [];
  var naRaiz = nome === "../index.html";
  var limpo = html.replace(/<!--[\s\S]*?-->/g, "");
  var certa = naRaiz ? APRESENTACAO : /src="lembranca\.js"/.test(limpo) ? APP_IMAGEM : APP;
  var politicas = limpo.match(/<meta[^>]+http-equiv[^>]*>/gi) || [];
  if (politicas.length !== 1) e.push("precisa de uma política só, tem " + politicas.length);
  if (!/<head>\s*<meta charset="UTF-8">\s*<meta http-equiv="Content-Security-Policy" content="/.test(limpo)) e.push("a política não vem logo depois do charset");
  var achada = (limpo.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1];
  if (achada !== certa) e.push("a política mudou: " + achada);
  (limpo.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []).forEach(function (s) {
    var abre = s.match(/^<script\b[^>]*>/i)[0];
    if (/type="application\/ld\+json"/i.test(abre)) return;
    var src = (abre.match(/\ssrc=["']?([^"'\s>]+)/i) || [])[1];
    if (!src) return e.push("script embutido");
    if (s.replace(abre, "").replace(/<\/script>$/i, "").trim()) e.push("script com arquivo e código junto");
    if (/^[a-z]+:|^\/\//i.test(src)) return e.push("script de fora: " + src);
    if (!fs.existsSync(path.join(V2, naRaiz ? ".." : "", src.split("?")[0]))) e.push("falta o arquivo " + src);
    if (!naRaiz && LISTA_SW.indexOf(src) === -1 && FORA_DO_CACHE.indexOf(src) === -1) e.push(src + " fora da lista do sw.js");
    if (ANTES_DA_PINTURA.test(src)) {
      if (/\s(defer|async|type)\b/i.test(abre)) e.push(src + " não pode esperar a página");
      var estilo = limpo.search(/<link[^>]+stylesheet/i);
      if (limpo.indexOf(s) > estilo || estilo === -1) e.push(src + " tem de vir antes dos estilos");
    }
  });
  if (/<style\b/i.test(limpo)) e.push("estilo embutido");
  var etiquetas = (limpo.match(/<[a-z][^>]*>/gi) || []).join("\n");
  if (/\sstyle\s*=/i.test(etiquetas)) e.push("atributo style");
  if (/\son[a-z]+\s*=/i.test(etiquetas)) e.push("atributo de evento");
  if (/javascript:/i.test(etiquetas)) e.push("endereço javascript:");
  if (!naRaiz && !/<script src="(tema-inicio|tema-offline|sessao-e-tema|grande-irmao-inicio)\.js"><\/script>/.test(limpo)) e.push("sem o arquivo do tema");
  return e.map(function (x) { return nome + ": " + x; });
}

var textos = {};
PAGINAS.forEach(function (n) { textos[n] = ler(n); });
textos["../index.html"] = ler("../index.html");
Object.keys(textos).forEach(function (n) { falhas = falhas.concat(conferirPagina(n, textos[n])); });

var hosts = (ler("api.js").match(/"https?:\/\/[^"]+"/g) || []).map(function (x) { return x.slice(1, -1); }).sort().join(" ");
quer(hosts === APP.match(/connect-src ([^;]+)/)[1].split(" ").sort().join(" "), "connect-src diferente dos endereços do api.js: " + hosts);
fs.readdirSync(V2).filter(function (n) { return /\.js$/.test(n); }).concat("raiz/raiz.js").forEach(function (n) {
  var t = ler(n);
  quer(!/\beval\(|new Function\(|set(Timeout|Interval)\(\s*["'`]|setAttribute\(\s*["'`](style|on\w+)/.test(t), n + ": código que a política bloqueia");
  quer(n === "api.js" || n === "sw.js" || !/\bfetch\(|XMLHttpRequest|sendBeacon|EventSource|WebSocket\(/.test(t), n + ": pedido de rede fora do api.js");
});

/* Mutantes: cada estrago tem de reprovar. */
[
  ["script embutido novo", "hoje.html", "</head>", "<script>var a = 1;</script>\n</head>"],
  ["domínio estranho em connect-src", "hoje.html", "connect-src ", "connect-src https://exemplo.invalid "],
  ["unsafe-inline em script-src", "index.html", "script-src 'self'", "script-src 'self' 'unsafe-inline'"],
  ["unsafe-eval em script-src", "index.html", "script-src 'self'", "script-src 'self' 'unsafe-eval'"],
  ["sem política", "crise.html", /\n\s*<meta http-equiv[^>]+>/, ""],
  ["política depois do script", "crise.html", /(\n\s*<meta http-equiv[^>]+>)([\s\S]*?<\/script>)/, "$2$1"],
  ["blob: onde não precisa", "hoje.html", "img-src 'self'", "img-src 'self' blob:"],
  ["script de outro site", "hoje.html", "</body>", '<script src="https://exemplo.invalid/a.js"></script></body>'],
  ["atributo de evento", "hoje.html", "<body", '<body onload="x()"'],
  ["atributo style", "hoje.html", "<body", '<body style="color:red"'],
  ["estilo embutido na raiz", "../index.html", "</head>", "<style>a{}</style></head>"],
  ["tema com defer", "hoje.html", '<script src="sessao-e-tema.js"', '<script defer src="sessao-e-tema.js"'],
  ["tema depois dos estilos", "hoje.html", /(<script src="sessao-e-tema\.js"><\/script>)([\s\S]*?)<\/head>/, "$2$1</head>"]
].forEach(function (m) {
  var novo = textos[m[1]].replace(m[2], m[3]);
  quer(novo !== textos[m[1]], "mutante «" + m[0] + "» não mudou nada");
  quer(conferirPagina(m[1], novo).length > 0, "mutante «" + m[0] + "» passou");
});

/* ---------- Navegador ---------- */

var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
var site = { caido: false, pasta: RAIZ, troca: null, demora: "" };
function servirSite() {
  var s = http.createServer(function (req, res) {
    if (site.caido) return req.socket.destroy();
    var caminho = decodeURIComponent((req.url || "/").split("?")[0]);
    if (/\/$/.test(caminho)) caminho += "index.html";
    if (caminho === "/favicon.ico") { res.writeHead(204); return res.end(); }
    if (caminho.indexOf("..") !== -1) { res.writeHead(404); return res.end(); }
    fs.readFile(path.join(site.pasta, caminho), function (erro, dados) {
      if (erro) { res.writeHead(404); return res.end(); }
      if (site.troca && caminho === site.troca.arquivo) dados = Buffer.from(site.troca.faz(dados.toString("utf8")));
      setTimeout(function () {
        res.writeHead(200, { "Content-Type": TIPOS[path.extname(caminho)] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(dados);
      }, site.demora && caminho.indexOf(site.demora) !== -1 ? 600 : 0);
    });
  });
  return new Promise(function (r) { s.listen(PORTA_SITE, "localhost", function () { r(s); }); });
}
async function esperarMock() {
  for (var i = 0; i < 100; i++) {
    if (await fetch("http://127.0.0.1:" + PORTA + "/api/notifications/vapid-key").then(function () { return true; }, function () { return false; })) return;
    await new Promise(function (r) { setTimeout(r, 100); });
  }
  throw new Error("mock não subiu");
}
async function sessao(email) {
  var r = await fetch("http://127.0.0.1:" + PORTA + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email, password: "senha123" }) });
  var d = await r.json();
  if (!d.token) throw new Error("login sem token: " + email);
  return { nexus_v2_token: d.token, nexus_v2_user: JSON.stringify({ username: d.user.username, email: d.user.email }) };
}

var navegador = null;
/* o: login (sessão), tema, sw, aparelho */
async function abrir(o) {
  var c = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "Europe/Lisbon", colorScheme: o.aparelho || "light", serviceWorkers: o.sw ? "allow" : "block", acceptDownloads: true, permissions: o.sw ? ["notifications"] : [] });
  c.setDefaultTimeout(8000);
  var t = { c: c, violacoes: [], erros: [], api: 0 };
  await c.exposeBinding("__violou", function (_, v) { t.violacoes.push(v); });
  await c.addInitScript(function (d) {
    document.addEventListener("securitypolicyviolation", function (ev) {
      window.__violou(location.pathname + " " + ev.effectiveDirective + " " + ev.blockedURI);
    });
    window.__semTema = 0;
    (function olhar() {
      if (document.body && !document.documentElement.hasAttribute("data-theme")) window.__semTema += 1;
      requestAnimationFrame(olhar);
    })();
    if (localStorage.getItem("__ini")) return;
    localStorage.setItem("__ini", "1");
    if (d.tema) localStorage.setItem("nexus_v2_tema", d.tema);
    Object.keys(d.login || {}).forEach(function (k) { localStorage.setItem(k, d.login[k]); });
  }, { tema: o.tema, login: o.login });
  await c.route("http://localhost:3000/**", async function (route) {
    t.api += 1;
    if (site.caido) return route.abort("internetdisconnected");
    try { await route.fulfill({ response: await route.fetch({ url: route.request().url().replace("localhost:3000", "127.0.0.1:" + PORTA) }) }); }
    catch (e) { await route.abort().catch(function () {}); }
  });
  /* Nada sai para o servidor de verdade nem para outro site. */
  await c.route(function (u) { return u.hostname !== "localhost"; }, function (r) { t.fora = r.request().url(); return r.abort(); });
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push("erro: " + e.message); });
  t.p.on("console", function (m) {
    if (m.type() !== "error") return;
    /* Resposta de erro da API de mentira (ou sem internet) não é erro da página. */
    if (/^Failed to load resource/.test(m.text()) && m.location().url.indexOf("http://localhost:3000/") === 0) return;
    /* O navegador de teste usa janela anônima, que não tem Push. */
    if (/^Chrome currently does not support the Push API in incognito/.test(m.text())) return;
    /* Os exemplos de dev/ só existem em localhost e não vão para o cache. */
    if (site.caido && /^Failed to load resource/.test(m.text()) && /\/nexus-v2\/dev\/[a-z-]+\.js$/.test(m.location().url)) return;
    t.erros.push("console: " + m.text().slice(0, 220) + " [" + m.location().url.replace(BASE, "") + "]");
  });
  t.ir = async function (n) {
    await t.p.goto(SITE + n, { waitUntil: "load" }).catch(function (e) { if (!/ERR_ABORTED|interrupted/.test(e.message)) throw e; });
    await t.p.waitForLoadState("networkidle", { timeout: 5000 }).catch(function () {});
    await t.p.waitForTimeout(150);
  };
  t.colher = function (onde) {
    t.violacoes.forEach(function (v) { falhas.push(onde + ": política violada: " + v); });
    t.erros.forEach(function (v) { falhas.push(onde + ": " + v); });
    if (t.fora) falhas.push(onde + ": pedido para fora: " + t.fora);
    t.violacoes.length = 0; t.erros.length = 0; t.fora = "";
  };
  return t;
}

function esperado(tema) { return tema === "claro" ? "light" : "dark"; }
async function todasAsPaginas(login, tema) {
  var t = await abrir({ login: login, tema: tema, aparelho: tema === "claro" ? "dark" : "light" });
  for (var n of PAGINAS.concat("../")) {
    var onde = n + " (" + (login ? "com" : "sem") + " login, " + tema + ")";
    var visita = login && VISITA[n];
    var troca = visita && visita[0] !== COMUM ? await sessao(visita[0]) : login;
    if (login) await t.p.evaluate(function (s) { Object.keys(s).forEach(function (k) { localStorage.setItem(k, s[k]); }); }, troca).catch(function () {});
    await t.ir(n + (visita ? visita[1] : ""));
    var v = await t.p.evaluate(function () {
      return { tema: document.documentElement.getAttribute("data-theme"), sem: window.__semTema, texto: document.body.innerText.trim().length, tela: location.pathname, estilos: document.styleSheets.length };
    });
    if (n !== "../") quer(v.tema === esperado(tema) && v.sem === 0, onde + ": tema " + v.tema + ", quadros sem tema " + v.sem);
    quer(v.texto > 20 && v.estilos > 0, onde + ": tela em branco");
    if (login && n !== "../" && SAEM.indexOf(n) === -1) quer(v.tela.endsWith("/" + n), onde + ": saiu para " + v.tela);
    if (PASTA) await t.p.screenshot({ animations: "disabled", path: path.join(PASTA, (login ? "com" : "sem") + "-" + tema + "-" + n.replace(/\W+/g, "_") + ".png") });
    t.colher(onde);
  }
  await t.c.close();
}

async function instalado(t) {
  await t.ir("crise.html");
  await t.p.evaluate(async function () { await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready; });
  await t.p.waitForFunction(function () { return !!navigator.serviceWorker.controller; });
}
async function semInternet(login, tema) {
  var t = await abrir({ login: login, tema: tema, sw: true, aparelho: tema === "claro" ? "dark" : "light" });
  await instalado(t);
  t.colher("instalar o service worker");
  site.caido = true;
  try {
    await t.c.setOffline(true);
    for (var n of PAGINAS) {
      var onde = n + " sem internet (" + (login ? "com" : "sem") + " login, " + tema + ")";
      await t.ir(n);
      var v = await t.p.evaluate(function () {
        return { tema: document.documentElement.getAttribute("data-theme"), sem: window.__semTema, texto: document.body.innerText.trim().length, titulo: document.title, tela: location.pathname };
      });
      quer(v.tema === esperado(tema) && v.sem === 0, onde + ": tema " + v.tema);
      quer(v.texto > 20, onde + ": tela em branco");
      if (v.tela.endsWith("/" + n) && n !== "pulso.html" && n !== "offline.html") quer(v.titulo !== (textos["offline.html"].match(/<title>([^<]*)/) || [])[1], onde + ": caiu na tela sem internet");
      t.colher(onde);
    }
  } finally { site.caido = false; }
  await t.c.close();
}

async function fluxos() {
  /* Entrar */
  var t = await abrir({});
  await t.ir("index.html#entrar");
  await t.p.fill("#entrar-email", "duas@exemplo.com");
  await t.p.fill("#entrar-senha", "senha123");
  await t.p.click("#btn-entrar");
  await t.p.waitForURL(/hoje\.html|onboarding\.html/);
  await t.p.waitForLoadState("networkidle").catch(function () {});
  t.colher("entrar");
  await t.c.close();

  /* Criar conta */
  t = await abrir({});
  await t.ir("index.html#criar-conta");
  await t.p.fill("#cadastro-nome", "Teste csp");
  await t.p.fill("#cadastro-email", "csp-" + Date.now() + "@exemplo.com");
  await t.p.fill("#cadastro-senha", "senha123");
  await t.p.fill("#cadastro-dia", "10");
  await t.p.fill("#cadastro-mes", "10");
  await t.p.fill("#cadastro-ano", "1990");
  await t.p.check("#cadastro-aceite-caixa", { force: true });
  await t.p.click("#btn-criar");
  await t.p.waitForURL(/onboarding\.html|hoje\.html/);
  await t.p.waitForLoadState("networkidle").catch(function () {});
  t.colher("criar conta");
  await t.c.close();

  /* Imagem do Dia 30: prévia, baixar e a folha de compartilhar com o arquivo */
  t = await abrir({ login: await sessao("fim-30@exemplo.com"), tema: "escuro" });
  await t.c.addInitScript(function () {
    navigator.canShare = function () { return true; };
    navigator.share = function (d) { window.__partilhado = d.files[0].type + " " + (d.files[0].size > 1000); return Promise.resolve(); };
  });
  await t.ir("dia-30.html");
  await t.p.waitForSelector("#btn-lembranca-salvar:not([disabled])");
  quer(await t.p.evaluate(async function () { var i = document.querySelector("#lembranca-previa img"); await i.decode(); return i.naturalWidth > 500 && i.src.indexOf("blob:") === 0; }), "Dia 30: a prévia da imagem não apareceu");
  var baixa = t.p.waitForEvent("download");
  await t.p.click("#btn-lembranca-salvar");
  quer(fs.statSync(await (await baixa).path()).size > 1000, "Dia 30: imagem baixada vazia");
  await t.p.click("#btn-lembranca-compartilhar");
  quer(await t.p.evaluate(function () { return window.__partilhado; }) === "image/png true", "Dia 30: compartilhar não levou a imagem");
  t.colher("imagem do Dia 30");

  /* Chave de recuperação (arquivo de texto) */
  await t.ir("ajustes.html");
  baixa = t.p.waitForEvent("download");
  await t.p.click("#btn-baixar-chave");
  quer(/chave-de-recuperacao/.test((await baixa).suggestedFilename()), "Ajustes: a chave não baixou");
  t.colher("chave de recuperação");
  await t.c.close();

  /* Aviso (push) e instalar o app */
  /* O headless simples nega avisos; o Chromium completo mostra. */
  var simples = navegador;
  navegador = await require("playwright").chromium.launch({ channel: "chromium" });
  t = await abrir({ login: await sessao(COMUM), sw: true });
  await instalado(t);
  var cdp = await t.c.newCDPSession(t.p);
  var registro = "";
  cdp.on("ServiceWorker.workerRegistrationUpdated", function (ev) { ev.registrations.forEach(function (r) { if (!r.isDeleted) registro = r.registrationId; }); });
  await cdp.send("ServiceWorker.enable");
  for (var i = 0; i < 30 && !registro; i++) await t.p.waitForTimeout(100);
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: BASE.slice(0, -1), registrationId: registro, data: JSON.stringify({ title: "Nexus", body: "Aviso de teste", url: "hoje.html" }) });
  var avisos = [];
  for (i = 0; i < 30 && !avisos.length; i++) {
    await t.p.waitForTimeout(100);
    avisos = await t.p.evaluate(async function () { return (await (await navigator.serviceWorker.ready).getNotifications()).map(function (n) { return n.body; }); });
  }
  quer(avisos[0] === "Aviso de teste", "push: o aviso não apareceu");
  await t.ir("ajustes.html");
  /* O navegador de teste não tem servidor de avisos: a inscrição é de mentira,
     mas a ida ao servidor (connect-src) e a chave são de verdade. */
  var inscreveu = await t.p.evaluate(async function () {
    PushManager.prototype.getSubscription = function () { return Promise.resolve(null); };
    PushManager.prototype.subscribe = function (o) {
      if (!o.applicationServerKey.length) throw new Error("sem chave");
      return Promise.resolve({ toJSON: function () { return { endpoint: "https://exemplo.invalid/x", keys: { p256dh: "a", auth: "b" } }; } });
    };
    return nexusInscreverAvisos();
  });
  quer(inscreveu === true, "push: a inscrição não chegou ao servidor");
  var man = await cdp.send("Page.getAppManifest");
  quer(/manifest\.webmanifest/.test(man.url) && !man.errors.length && /"standalone"/.test(man.data || ""), "instalar: manifesto não carregou " + JSON.stringify(man.errors));
  var inst = (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors.map(function (x) { return x.errorId; }).filter(function (x) { return x !== "in-incognito"; });
  quer(!inst.length, "instalar: " + inst.join(", "));
  t.colher("avisos e instalação");
  await navegador.close();
  navegador = simples;
}

/* Tenta rodar código de várias formas; devolve o que rodou. */
function atacar() {
  return new Promise(function (fim) {
    var rodou = [];
    window.__ataque = function (n) { rodou.push(n); };
    var s = document.createElement("script");
    s.textContent = "window.__ataque('embutido')";
    document.body.appendChild(s);
    var d = document.createElement("div");
    d.innerHTML = '<img src="nada-existe.png" onerror="window.__ataque(\'evento\')"><a id="lk" href="javascript:window.__ataque(\'link\')">x</a>';
    document.body.appendChild(d);
    document.getElementById("lk").click();
    var u = document.createElement("script");
    u.src = "data:text/javascript,window.__ataque('data')";
    document.body.appendChild(u);
    var b = document.createElement("base");
    b.href = "https://exemplo.invalid/";
    document.head.appendChild(b);
    if (document.baseURI.indexOf("exemplo.invalid") !== -1) rodou.push("base");
    b.remove();
    var t = document.createElement("script");
    t.textContent = "try { eval(\"window.__ataque('eval')\") } catch (e) {}";
    document.body.appendChild(t);
    setTimeout(function () { fim(rodou.sort().join()); }, 700);
  });
}
async function ataques() {
  var login = await sessao(COMUM);
  for (var n of ["hoje.html", "index.html", "crise.html", "privacidade.html"]) {
    var t = await abrir({ login: n === "index.html" ? null : login });
    await t.ir(n);
    t.colher(n + " antes do ataque");
    var r = await t.p.evaluate(atacar);
    quer(r === "", n + ": código injetado rodou: " + r);
    quer(t.violacoes.length >= 4, n + ": a política não registrou o ataque");
    t.violacoes.length = 0; t.fora = "";
    quer(await t.p.evaluate(function () { return fetch("https://exemplo.invalid/roubo").then(function () { return "saiu"; }, function () { return new Promise(function (r) { setTimeout(r, 200, "barrado"); }); }); }) === "barrado" && !t.fora && t.violacoes.length === 1, n + ": pedido a domínio estranho não foi barrado pela política");
    await t.c.close();
  }
  /* Sem a política o mesmo ataque roda. */
  site.troca = { arquivo: "/nexus-v2/crise.html", faz: function (h) { return h.replace(/<meta http-equiv[^>]+>/, ""); } };
  var livre = await abrir({ login: login });
  await livre.ir("crise.html");
  var livreRodou = await livre.p.evaluate(atacar);
  quer(livreRodou === "base,data,embutido,eval,evento,link", "sem a política o ataque deveria rodar inteiro: " + livreRodou);
  await livre.c.close();
  /* Script embutido novo na página: não roda e aparece como violação. */
  site.troca = { arquivo: "/nexus-v2/crise.html", faz: function (h) { return h.replace("</body>", "<script>window.__novo = 1;</script></body>"); } };
  var emb = await abrir({ login: login });
  await emb.ir("crise.html");
  quer(await emb.p.evaluate(function () { return window.__novo === undefined; }) && emb.violacoes.length === 1 && emb.erros.length >= 1, "script embutido novo não foi barrado no navegador");
  await emb.c.close();
  site.troca = null;
}

/* Com o arquivo do tema demorando, nada é pintado antes dele. */
async function pintura() {
  var login = await sessao(COMUM);
  for (var c of [["hoje.html", "sessao-e-tema.js", login], ["index.html", "tema-inicio.js", null], ["crise.html", "tema-inicio.js", null], ["offline.html", "tema-offline.js", null]]) {
    site.demora = c[1];
    var t = await abrir({ login: c[2], tema: "escuro", aparelho: "light" });
    await t.ir(c[0]);
    var v = await t.p.evaluate(function (arq) {
      var fim = performance.getEntriesByType("resource").filter(function (r) { return r.name.indexOf(arq) !== -1; })[0].responseEnd;
      return { fim: fim, pinta: performance.getEntriesByType("paint").map(function (x) { return x.startTime; }), sem: window.__semTema, cor: getComputedStyle(document.body).backgroundColor };
    }, c[1]);
    quer(v.fim > 550 && v.pinta.length > 0 && Math.min.apply(null, v.pinta) >= v.fim && v.sem === 0, c[0] + ": pintou antes do tema " + JSON.stringify(v));
    await t.c.close();
  }
  site.demora = "";
}

/* Aparelho com o site antigo guardado: atualiza, e depois abre sem internet. */
async function atualizar() {
  var t = await abrir({ login: await sessao(COMUM), tema: "escuro", sw: true });
  site.pasta = ANTES;
  await instalado(t);
  await t.ir("hoje.html");
  var antes = await t.p.evaluate(function () { return caches.keys(); });
  t.colher("site antigo");
  site.pasta = RAIZ;
  await t.ir("hoje.html");
  t.colher("primeira abertura depois da atualização");
  var agora = "";
  for (var i = 0; i < 50; i++) {
    agora = (await t.p.evaluate(function () { return caches.keys(); })).join();
    if (agora && agora.indexOf(antes[0]) === -1) break;
    await t.p.waitForTimeout(100);
  }
  quer(antes.length === 1 && agora === (ler("sw.js").match(/CACHE = "([^"]+)"/) || [])[1] && agora !== antes[0], "atualização: cache " + antes + " virou " + agora);
  for (var volta = 0; volta < 2; volta++) {
    for (var n of ["hoje.html", "crise.html", "missao.html", "index.html"]) {
      await t.ir(n);
      quer(await t.p.evaluate(function () { return document.documentElement.getAttribute("data-theme") === "dark" && document.body.innerText.trim().length > 20; }), n + ": em branco ou sem tema depois de atualizar");
      t.colher(n + " depois de atualizar" + (volta ? ", sem internet" : ""));
    }
    site.caido = true;
    await t.c.setOffline(true);
  }
  site.caido = false;
  await t.c.close();
  console.log("Atualização conferida: " + antes + " para " + agora);
}

(async function () {
  var servidor, mock;
  try {
    servidor = await servirSite();
    mock = spawn(process.execPath, [path.join(__dirname, "mock-api.js")], { env: Object.assign({}, process.env, { NEXUS_MOCK_PORTA: String(PORTA) }), stdio: "ignore" });
    await esperarMock();
    navegador = await require("playwright").chromium.launch();
    if (PASTA) fs.mkdirSync(PASTA, { recursive: true });
    var login = await sessao(COMUM);
    await Promise.all([todasAsPaginas(null, "claro"), todasAsPaginas(null, "escuro"), todasAsPaginas(login, "claro"), todasAsPaginas(login, "escuro")]);
    await fluxos();
    await ataques();
    await pintura();
    await semInternet(login, "claro");
    await semInternet(login, "escuro");
    await semInternet(null, "claro");
    await semInternet(null, "escuro");
    if (ANTES) await atualizar();
  } catch (e) {
    falhas.push("não rodou até o fim: " + (e && e.stack || e));
  } finally {
    if (navegador) await navegador.close().catch(function () {});
    if (mock) mock.kill();
    if (servidor) { servidor.close(); servidor.closeAllConnections(); }
  }
  if (falhas.length) {
    console.log("FALHOU:");
    falhas.forEach(function (f) { console.log("- " + f); });
    process.exit(1);
  }
  console.log("CSP: " + (PAGINAS.length + 1) + " páginas, com e sem login, claro e escuro, com e sem internet. Tudo certo.");
})();
