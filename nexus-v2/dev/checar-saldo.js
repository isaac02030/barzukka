/* Saldo no canto das 4 abas e aviso do Cantinho (spec da Clara, 27/12).
   Prova onde aparece e, um a um, onde NÃO aparece; que o conteúdo não pula e a
   ajuda não muda; e os limites do aviso com a data simulada.
   Com --prints <pasta>, guarda as imagens. Rode na raiz: node nexus-v2/dev/checar-saldo.js */
var fs = require("fs");
var path = require("path");
var http = require("http");
var spawn = require("child_process").spawn;
var AsyncLocalStorage = require("async_hooks").AsyncLocalStorage;

var raiz = path.join(__dirname, "..");
var PORTA = 3741;
var PORTA_SITE = 3742;
var iPrints = process.argv.indexOf("--prints");
var PASTA = iPrints !== -1 ? process.argv[iPrints + 1] : "";
var falhas = [];
var mutacao = new AsyncLocalStorage();

function ler(n) { return fs.readFileSync(path.join(raiz, n), "utf8").replace(/\r\n/g, "\n"); }
function quer(ok, msg) { if (!ok) falhas.push(msg); }

/* ---------- Só o código ---------- */
var ABAS = ["hoje", "minhas-missoes", "comunidades", "ajustes"];
var comSaldo = fs.readdirSync(raiz).filter(function (n) { return /\.html$/.test(n) && /saldo\.js|id="saldo-canto"/.test(ler(n)); }).sort();
quer(comSaldo.join() === ABAS.map(function (n) { return n + ".html"; }).sort().join(), "o saldo mora só nas 4 abas (crise, login, começo, exclusão, dia difícil e recuperação não): " + comSaldo);
quer(ler("sw.js").indexOf('CACHE = "nexus-v2-v129"') !== -1 && ler("sw.js").indexOf('"./saldo.js"') !== -1, "sw: cache v129 com saldo.js");
quer(!/innerHTML/.test(ler("saldo.js")), "saldo.js sem innerHTML");
/* O que fica no aparelho sai ao sair, trocar de conta e excluir: é tudo nexus_v2_. */
quer(/"nexus_v2_aviso_canto_" \+ conta/.test(ler("moedas-textos.js")), "marcas do aviso: nexus_v2_ e por conta");
quer(ler("meus-dados.js").indexOf('chave.indexOf("nexus_") === 0) area.removeItem(chave)') !== -1, "excluir a conta apaga as marcas");
quer(!/@keyframes|animation|transition/.test(ler("saldo.js") + ler("abas.css").split("Saldo no canto")[1] + ler("hoje.css").split("O número está à vista")[1]), "sem animação nova");

var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
function servirSite() {
  var s = http.createServer(function (req, res) {
    var caminho = decodeURIComponent((req.url || "/").split("?")[0]);
    if (caminho.indexOf("/nexus-v2/") !== 0 || caminho.indexOf("..") !== -1) { res.writeHead(404); return res.end(); }
    fs.readFile(path.join(raiz, "..", caminho), function (erro, dados) {
      if (erro) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": TIPOS[path.extname(caminho)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(dados);
    });
  });
  return new Promise(function (r) { s.listen(PORTA_SITE, "127.0.0.1", function () { r(s); }); });
}
function pedir(metodo, caminho, corpo) {
  return new Promise(function (resolve, reject) {
    var d = corpo ? JSON.stringify(corpo) : "";
    var req = http.request({ hostname: "127.0.0.1", port: PORTA, path: caminho, method: metodo, headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(d) } }, function (res) {
      var b = "";
      res.on("data", function (p) { b += p; });
      res.on("end", function () { try { resolve(JSON.parse(b || "{}")); } catch (e) { resolve({}); } });
    });
    req.on("error", reject);
    req.end(d);
  });
}
function esperarMock(n) {
  return pedir("GET", "/api/notifications/vapid-key").catch(function () {
    if (n <= 0) throw new Error("mock não subiu");
    return new Promise(function (r) { setTimeout(r, 100); }).then(function () { return esperarMock(n - 1); });
  });
}

var COMUM = "tres@exemplo.com";
var sessoes = {};
async function login(email) {
  if (!sessoes[email]) sessoes[email] = await pedir("POST", "/api/users/login", { email: email, password: "senha123" });
  if (!sessoes[email].token) throw new Error("login sem token: " + email);
  return sessoes[email];
}

/* ---------- O dia que o servidor conta (tudo por cima do mock) ---------- */
var COINS = /\/api\/coins(\?|$)/;
var LISTA = /\/api\/missions(\?|$)/;
var STREAK = /\/api\/checkins\/\d+\/streak/;
var PROGRESSO = /\/api\/checkins\/\d+(\?|$)/;
function moedas(n) { return { balance: n, in_use: "padrao", shapes: [{ key: "padrao", price: 0, owned: true, in_use: true, missing: 0 }], items: [] }; }
/* Calmo: sem recuperação, falta, dia difícil nem limite. «feito» marca todas. */
function calmo(j, feito) {
  j.recovery_needed = false;
  j.missed_yesterday = false;
  j.missed_days = 0;
  j.missed_days_before_today = 0;
  j.difficult_days = [];
  j.relapse_days = [];
  if (feito) { j.today_done = true; j.today_is_mission_day = true; }
  return j;
}

var navegador = null;
function chromium() { return require("playwright").chromium; }

/* o: email, saldo, feito, dia(sequência), rotas, largura, altura, fonte, escuro, local, hora, rede, semSessao */
async function abrir(pagina, o) {
  o = o || {};
  var m = mutacao.getStore();
  var s = o.semSessao ? null : await login(o.email || COMUM);
  var contexto = await navegador.newContext({ viewport: { width: o.largura || 390, height: o.altura || 844 }, deviceScaleFactor: PASTA ? 2 : 1, locale: "pt-BR", serviceWorkers: "block", colorScheme: o.escuro ? "dark" : "light" });
  contexto.setDefaultTimeout(5000);
  if (s) {
    await contexto.addInitScript(function (d) {
      if (d.fonte) document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = d.fonte; });
      if (sessionStorage.getItem("__ini")) return;
      sessionStorage.setItem("__ini", "1");
      if (localStorage.getItem("__ini")) return;
      localStorage.setItem("__ini", "1");
      localStorage.setItem("nexus_v2_token", d.token);
      localStorage.setItem("nexus_v2_user", JSON.stringify(d.user || {}));
      Object.keys(d.local || {}).forEach(function (k) { localStorage.setItem(k, d.local[k]); });
      Object.keys(d.sessao || {}).forEach(function (k) { sessionStorage.setItem(k, d.sessao[k]); });
    }, { token: s.token, user: s.user, local: o.local, sessao: o.sessao, fonte: o.fonte });
  }
  if (o.hora) await contexto.clock.setFixedTime(new Date(o.hora));
  if (m) {
    await contexto.route("**/nexus-v2/" + m.arquivo, async function (route) {
      var texto = ler(m.arquivo);
      if (texto.indexOf(m.de) !== -1) m.usado = true;
      await route.fulfill({ status: 200, contentType: TIPOS[path.extname(m.arquivo)], body: texto.replace(m.de, m.para) });
    });
  }
  var pedidos = [];
  await contexto.route("http://localhost:3000/**", async function (route) {
    var url = route.request().url().replace("http://localhost:3000", "http://127.0.0.1:" + PORTA);
    pedidos.push(url.replace(/^.*\/api/, "/api").split("?")[0]);
    var regras = o.rotas || [];
    try {
      for (var i = 0; i < regras.length; i++) if (regras[i][0].test(url)) return await regras[i][1](route, url);
      if (COINS.test(url)) return await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(moedas(o.saldo === undefined ? 12 : o.saldo)) });
      if (STREAK.test(url) && route.request().method() === "GET") return await mudar(route, url, function (j) { calmo(j, o.feito); if (o.dia) o.dia(j); });
      var resposta = await route.fetch({ url: url });
      await route.fulfill({ response: resposta });
    } catch (e) {
      await route.abort().catch(function () {});
    }
  });
  var p = await contexto.newPage();
  var erros = [];
  p.on("pageerror", function (e) { erros.push(e.message); });
  var t = { p: p, ctx: contexto, erros: erros, pedidos: pedidos };
  t.ir = async function (pg) {
    var tema = o.escuro ? "escuro" : "claro";
    await p.goto("http://127.0.0.1:" + PORTA_SITE + "/nexus-v2/" + pg + (pg.indexOf("?") === -1 ? "?" : "&") + "tema=" + tema, { waitUntil: "load" });
    await p.waitForLoadState("networkidle", { timeout: 4000 }).catch(function () {});
    await p.waitForTimeout(150);
  };
  await t.ir(pagina);
  return t;
}
async function mudar(route, url, fn) {
  var resposta = await route.fetch({ url: url });
  var j = await resposta.json();
  fn(j);
  await route.fulfill({ response: resposta, json: j });
}
function json(status, corpo) {
  return function (route) { return route.fulfill({ status: status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(corpo) }); };
}
function cair(route) { return route.abort(); }

function estado() {
  var l = document.getElementById("saldo-canto");
  var a = document.getElementById("aviso-cantinho");
  var u = document.getElementById("urso-hoje");
  var caixa = function (e) { if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, d: r.right, b: r.bottom }; };
  var ajuda = document.getElementById("link-ajuda");
  return {
    ve: !!l && getComputedStyle(l).visibility === "visible" && l.getClientRects().length > 0,
    texto: l ? l.textContent : "",
    rotulo: l ? l.getAttribute("aria-label") : null,
    href: l ? l.getAttribute("href") : "",
    pata: !!(l && l.querySelector("svg.pata[aria-hidden='true']")),
    aviso: !!a && !a.hidden,
    avisoTexto: a ? a.textContent.replace(/\s+/g, " ").trim() : "",
    ursoToca: !!u && getComputedStyle(u).pointerEvents !== "none",
    saldo: caixa(l), urso: u && u.getClientRects().length ? caixa(u) : null,
    ajuda: ajuda ? JSON.stringify([caixa(ajuda), getComputedStyle(ajuda).color, ajuda.textContent]) : "",
    largo: document.documentElement.scrollWidth <= innerWidth + 1,
    titulo: caixa(document.querySelector(".titulo-linha"))
  };
}
function ver(t) { return t.p.evaluate(estado); }
async function print(t, nome) {
  if (!PASTA) return;
  await t.p.evaluate(function () { window.scrollTo(0, 0); });
  await t.p.screenshot({ path: path.join(PASTA, nome + ".png") });
}

var PAGINAS = ["hoje.html", "minhas-missoes.html", "comunidades.html", "ajustes.html"];
var CASOS = {};

CASOS.quatroAbas = async function () {
  var e = [];
  for (var pg of PAGINAS) {
    var t = await abrir(pg, {});
    var s = await ver(t);
    if (!s.ve || s.texto !== "12" || !s.pata || s.rotulo !== "Cantinho do urso, 12 pegadas" || !/^moedas\.html/.test(s.href)) e.push(pg + ": saldo (" + [s.ve, s.texto, s.rotulo, s.href] + ")");
    if (s.saldo && (s.saldo.h < 44 || s.saldo.w < 44 || s.saldo.d < (pg === "hoje.html" ? 270 : 340))) e.push(pg + ": 44 px e à direita " + JSON.stringify(s.saldo));
    var ajuda = JSON.parse(s.ajuda)[0];
    if (s.saldo && s.saldo.y + 4 < ajuda.b - 4) e.push(pg + ": o saldo tem de ficar abaixo da ajuda");
    var sem = await abrir(pg, { rotas: [[COINS, json(500, {})]] });
    if ((await ver(sem)).ajuda !== s.ajuda) e.push(pg + ": «Precisa de ajuda agora?» mudou com o saldo");
    if (t.erros.length) e.push(pg + ": erro " + t.erros[0]);
    await sem.ctx.close();
    await t.p.click("#saldo-canto");
    await t.p.waitForURL(/moedas\.html/).catch(function () { e.push(pg + ": o toque não abriu o Cantinho"); });
    await t.ctx.close();
  }
  var um = await abrir("ajustes.html", { saldo: 1 });
  if ((await ver(um)).rotulo !== "Cantinho do urso, 1 pegada") e.push("singular no leitor de tela");
  await um.ctx.close();
  return e;
};

/* O número chega depois: a tela já está inteira e nada se mexe. */
CASOS.semPulo = async function () {
  var e = [];
  var onde = function () {
    return Array.from(document.querySelectorAll("#conteudo *")).filter(function (x) { return x.id !== "aviso-cantinho" && !x.closest(".saldo-canto, #aviso-cantinho, svg") && x.getClientRects().length; })
      .map(function (x) { var r = x.getBoundingClientRect(); return [x.tagName, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(); }).join("|");
  };
  for (var pg of PAGINAS) {
    var soltar;
    var trava = new Promise(function (r) { soltar = r; });
    var t = await abrir(pg, { rotas: [[COINS, async function (route) { await trava; return json(200, moedas(1234))(route); }]] });
    await t.p.waitForTimeout(400);
    var antes = await t.p.evaluate(onde);
    var s = await ver(t);
    if (s.ve) e.push(pg + ": saldo antes da resposta");
    if (!s.titulo || antes.length < 40) e.push(pg + ": a tela esperou o saldo");
    soltar();
    await t.p.waitForSelector(".saldo-visivel").catch(function () { e.push(pg + ": o saldo não chegou"); });
    var depois = await t.p.evaluate(onde);
    /* Em Ajustes, a linha «Cantinho do urso» (que já existia) também chega com o saldo: conta o que está acima dela. */
    var corta = function (x) { return pg === "ajustes.html" ? x.split("|").filter(function (l) { var c = l.split(","); return Number(c[2]) + Number(c[4]) < 250; }).join("|") : x; };
    if (corta(depois) !== corta(antes)) e.push(pg + ": o conteúdo pulou quando o número chegou " + corta(depois).split("|").filter(function (l) { return corta(antes).split("|").indexOf(l) === -1; }).slice(0, 4).join(" ; "));
    await t.ctx.close();
  }
  return e;
};

async function escondido(e, nome, pg, o) {
  var t = await abrir(pg, o);
  var s = await ver(t);
  if (s.ve || s.texto || s.aviso || s.ursoToca) e.push(nome + " (" + pg + "): " + JSON.stringify([s.ve, s.texto, s.aviso, s.ursoToca]));
  await t.ctx.close();
}
var HOJE = new Date();
var DIA = function (j) { return Number(j.day); };

CASOS.cuidado = async function () {
  var e = [];
  var casos = {
    "recuperação": function (j) { j.recovery_needed = true; j.missed_yesterday = true; },
    "dia difícil": function (j) { j.difficult_days = [j.day]; },
    "passei do limite": function (j) { j.relapse_days = [j.day]; }
  };
  for (var nome of Object.keys(casos)) {
    for (var pg of PAGINAS) await escondido(e, nome, pg, { dia: casos[nome], feito: true });
    /* Só numa das missões (a última): vale para qualquer uma. */
    var n = { i: 0 };
    var so = function (muda) { return [[STREAK, function (route, url) { return mudar(route, url, function (j) { calmo(j, true); if (/\/checkins\/(\d+)/.exec(url)[1] === ultima) muda(j); }); }]]; };
    var sessao = await login(COMUM);
    var ids = (await pedirLista(sessao.token));
    var ultima = String(ids[ids.length - 1]);
    for (var pg2 of ["hoje.html", "ajustes.html"]) await escondido(e, nome + " só na última missão", pg2, { rotas: so(casos[nome]) });
  }
  return e;
};
function pedirLista(token) {
  return new Promise(function (resolve) {
    http.get({ hostname: "127.0.0.1", port: PORTA, path: "/api/missions", headers: { Authorization: "Bearer " + token } }, function (res) {
      var b = "";
      res.on("data", function (p) { b += p; });
      res.on("end", function () { resolve(JSON.parse(b).filter(function (m) { return m.status === "active"; }).map(function (m) { return m.id; })); });
    });
  });
}

CASOS.semResposta = async function () {
  var e = [];
  var falhasDe = {
    "saldo 500": [[COINS, json(500, {})]],
    "saldo 503": [[COINS, json(503, { code: "coins_unavailable" })]],
    "saldo sem resposta": [[COINS, cair]],
    "saldo sem número": [[COINS, json(200, {})]],
    "sequência sem resposta": [[STREAK, cair]]
  };
  for (var nome of Object.keys(falhasDe)) for (var pg of PAGINAS) await escondido(e, nome, pg, { rotas: falhasDe[nome], feito: true });
  for (var pg2 of PAGINAS) await escondido(e, "sem internet", pg2 + "?rede=off", { feito: true });
  for (var pg3 of ["hoje.html", "minhas-missoes.html", "ajustes.html"]) await escondido(e, "erro nas missões", pg3, { rotas: [[LISTA, json(500, {})]] });
  await escondido(e, "começo (sem missão)", "hoje.html", { email: "vazio@exemplo.com" });
  await escondido(e, "comunidade com erro", "comunidades.html", { rotas: [[/\/api\/communities/, json(500, {})]] });
  await escondido(e, "consentimento de idade", "comunidades.html", { rotas: [[/\/api\/communities/, json(403, { code: "age_required" })]] });
  await escondido(e, "aceite sem resposta", "ajustes.html", { rotas: [[/\/api\/users\/me(\?|$)/, json(500, {})]] });
  /* Caiu a internet com o número na tela: ele sai. */
  var t = await abrir("hoje.html", {});
  if (!(await ver(t)).ve) e.push("controle: o Hoje calmo mostra o saldo");
  await t.ctx.setOffline(true);
  await t.p.waitForTimeout(150);
  var s = await ver(t);
  if (s.ve || s.ursoToca) e.push("caiu a internet: o saldo ficou");
  await t.ctx.close();
  return e;
};

CASOS.semSessao = async function () {
  var e = [];
  for (var pg of PAGINAS) {
    var t = await abrir(pg, { semSessao: true });
    var s = await t.p.evaluate(estado);
    if (s.ve || s.texto || t.pedidos.indexOf("/api/coins") !== -1) e.push("sem login (" + pg + "): " + JSON.stringify([s.ve, s.texto, t.pedidos]));
    await t.ctx.close();
  }
  return e;
};

CASOS.crise = async function () {
  var e = [];
  var hoje = await (async function () { var t = await abrir("hoje.html", {}); var d = await t.p.evaluate(function () { return nexusDataDeHoje(); }); await t.ctx.close(); return d; })();
  for (var pg of PAGINAS) await escondido(e, "ajuda aberta hoje nesta aba", pg, { sessao: { nexus_v2_urso_parado: hoje }, feito: true });
  /* A ajuda chega com a tela aberta, e uma resposta atrasada do saldo não volta. */
  var t = await abrir("hoje.html", { feito: true });
  var s = await ver(t);
  if (!s.ve || !s.aviso) e.push("controle: saldo e aviso antes da ajuda " + [s.ve, s.aviso]);
  await t.p.evaluate(function () { nexusAjudaApareceu(); });
  s = await ver(t);
  if (s.ve || s.aviso || s.ursoToca) e.push("ajuda com a tela aberta: " + [s.ve, s.aviso, s.ursoToca]);
  await t.ctx.close();
  var soltar;
  var trava = new Promise(function (r) { soltar = r; });
  t = await abrir("ajustes.html", { rotas: [[COINS, async function (route) { await trava; return json(200, moedas(12))(route); }]] });
  await t.p.evaluate(function () { NexusSaldo.esconder(); });
  soltar();
  await t.p.waitForTimeout(400);
  if ((await ver(t)).ve) e.push("resposta atrasada trouxe o saldo de volta");
  await t.ctx.close();
  /* A ajuda na conversa do Hoje: nem uma nova leitura traz o número ou o aviso. */
  t = await abrir("hoje.html", { feito: true });
  await t.p.evaluate(function () { document.getElementById("assistente").classList.add("crise"); });
  await t.p.evaluate(function () { return NexusSaldo.hoje([{ diaLivre: false, hojeFeito: true, registros: 9, dificeis: [], dia: 3 }]); });
  var x = await ver(t);
  if (x.ve || x.aviso) e.push("com a ajuda na conversa: " + [x.ve, x.aviso]);
  await t.p.evaluate(function () { nexusAjudaApareceu(); document.getElementById("assistente").classList.remove("crise"); sessionStorage.clear(); });
  await t.p.evaluate(function () { return NexusSaldo.aba(); });
  if ((await ver(t)).ve) e.push("depois da ajuda, o número voltou");
  await t.ctx.close();
  return e;
};

CASOS.urso = async function () {
  var e = [];
  var t = await abrir("hoje.html", {});
  var s = await ver(t);
  if (!s.ursoToca || !s.urso) e.push("Hoje: o urso é tocável junto do número");
  else {
    if (s.saldo.d > s.urso.x + 1) e.push("Hoje: o número fica à esquerda do urso " + JSON.stringify([s.saldo, s.urso]));
    await t.p.mouse.click(s.urso.x + s.urso.w / 2, s.urso.y + s.urso.h / 2);
    await t.p.waitForURL(/moedas\.html/).catch(function () { e.push("Hoje: tocar no urso não abriu o Cantinho"); });
  }
  await t.ctx.close();
  t = await abrir("hoje.html", { rotas: [[COINS, json(500, {})]] });
  s = await ver(t);
  if (s.urso) await t.p.mouse.click(s.urso.x + s.urso.w / 2, s.urso.y + s.urso.h / 2);
  await t.p.waitForTimeout(300);
  if (/moedas/.test(t.p.url())) e.push("sem saldo, o urso abriu o Cantinho");
  if (s.ursoToca) e.push("sem saldo, o urso continua tocável");
  await t.ctx.close();
  return e;
};

/* ---------- O aviso ---------- */
var TEXTO = "O urso tem um cantinhoVocê já tem 12 pegadas. Dá para experimentar as peças sem gastar.Ver o CantinhoAgora não";
function chave(s) { return "nexus_v2_aviso_canto_" + JSON.parse(Buffer.from(s.token.split(".")[1], "base64").toString()).userId; }

CASOS.aviso = async function () {
  var e = [];
  var k = chave(await login(COMUM));
  var t = await abrir("hoje.html", { feito: true, hora: "2027-01-01T15:00:00Z" });
  var s = await ver(t);
  if (!s.aviso || s.avisoTexto.replace(/ /g, "") !== TEXTO.replace(/ /g, "")) e.push("aviso: " + s.avisoTexto);
  var alvos = await t.p.evaluate(function () { return ["aviso-cantinho-ver", "aviso-cantinho-nao"].map(function (i) { return document.getElementById(i).offsetHeight; }); });
  if (alvos.some(function (h) { return h < 44; })) e.push("aviso: alvos de 44 px " + alvos);
  await t.p.click("#aviso-cantinho-nao");
  if ((await ver(t)).aviso) e.push("«Agora não» fecha na hora");
  if (await t.p.evaluate(function () { return document.activeElement.id; }) !== "titulo-hoje") e.push("«Agora não»: o foco vai para o título");
  /* 1 a cada 7 dias, 3 no total, com a data simulada. */
  var passos = [["2027-01-02T15:00:00Z", false], ["2027-01-08T14:59:00Z", false], ["2027-01-08T15:00:00Z", true], ["2027-01-15T15:00:00Z", true], ["2027-01-22T15:00:00Z", false], ["2027-03-01T15:00:00Z", false]];
  for (var p of passos) {
    await t.ctx.clock.setFixedTime(new Date(p[0]));
    await t.ir("hoje.html");
    if ((await ver(t)).aviso !== p[1]) e.push("aviso em " + p[0] + ": devia " + (p[1] ? "aparecer" : "não aparecer"));
  }
  /* Sair apaga a marca. */
  await t.p.evaluate(function () { nexusLimparSessao(); });
  if (await t.p.evaluate(function (c) { return localStorage.getItem(c); }, k) !== null) e.push("sair não apagou a marca do aviso");
  await t.ctx.close();
  /* Abriu o Cantinho: nunca mais. */
  t = await abrir("moedas.html", {});
  await t.ir("hoje.html");
  var s2 = await ver(t);
  if (s2.aviso) e.push("depois de abrir o Cantinho o aviso voltou");
  await t.ctx.close();
  /* «Ver o Cantinho» leva e também para. */
  t = await abrir("hoje.html", { feito: true });
  await t.p.click("#aviso-cantinho-ver");
  await t.p.waitForURL(/moedas\.html/).catch(function () { e.push("«Ver o Cantinho» não abriu"); });
  await t.p.waitForTimeout(300);
  if (!/"abriu":true/.test(await t.p.evaluate(function (c) { return localStorage.getItem(c); }, k) || "")) e.push("abrir o Cantinho não ficou marcado");
  await t.ctx.close();
  /* Marca de outra conta não vale para esta. */
  t = await abrir("hoje.html", { feito: true, local: { nexus_v2_aviso_canto_999999: '{"abriu":true,"vezes":3}' } });
  if (!(await ver(t)).aviso) e.push("marca de outra conta calou o aviso");
  await t.ctx.close();
  return e;
};

CASOS.avisoNunca = async function () {
  var e = [];
  async function nunca(nome, o) {
    var t = await abrir("hoje.html", Object.assign({ feito: true }, o));
    var s = await ver(t);
    if (s.aviso) e.push("aviso não podia: " + nome);
    if (!o.semMarca && await t.p.evaluate(function () { return Object.keys(localStorage).some(function (k) { return k.indexOf("nexus_v2_aviso_canto_") === 0; }); })) e.push("contou uma vez sem mostrar: " + nome);
    await t.ctx.close();
  }
  await nunca("falta registrar uma", { feito: false, dia: function (j) { j.today_done = false; j.today_is_mission_day = true; } });
  await nunca("menos de 3 registros", { rotas: [[PROGRESSO, json(200, { checkins: [] })]] });
  await nunca("dia difícil", { dia: function (j) { j.difficult_days = [j.day]; } });
  await nunca("passei do limite", { dia: function (j) { j.relapse_days = [j.day]; } });
  await nunca("recuperação", { dia: function (j) { j.recovery_needed = true; } });
  await nunca("depois de falta", { dia: function (j) { j.missed_yesterday = true; } });
  await nunca("junto do aviso de registro", { sessao: { nexus_v2_moeda_ganha: "1" } });
  await nunca("sem saldo do servidor", { rotas: [[COINS, json(500, {})]] });
  await nunca("sem pegadas", { saldo: 0 });
  return e;
};

/* 320 px, letra a 200%, claro e escuro. */
CASOS.estreito = async function () {
  var e = [];
  for (var escuro of [false, true]) {
    for (var pg of PAGINAS) {
      for (var tam of [[320, ""], [320, "200%"], [390, "200%"]]) {
        var t = await abrir(pg, { largura: tam[0], altura: 700, fonte: tam[1], escuro: escuro, feito: true, saldo: 1234 });
        var s = await ver(t);
        var nome = pg + " " + tam + (escuro ? " escuro" : "");
        if (!s.ve || !s.largo || s.saldo.d > tam[0] + 1 || s.saldo.h < 44) e.push(nome + ": " + JSON.stringify([s.ve, s.largo, s.saldo]));
        var junto = await t.p.evaluate(function () {
          var l = document.getElementById("saldo-canto").getBoundingClientRect();
          var h = document.querySelector(".titulo-linha > .titulo");
          var r = document.createRange(); r.selectNodeContents(h);
          return Array.from(r.getClientRects()).some(function (c) { return c.right > l.left + 1 && c.left < l.right - 1 && c.bottom > l.top + 4 && c.top < l.bottom - 4; });
        });
        if (junto) e.push(nome + ": o título passa por baixo do saldo");
        await t.ctx.close();
      }
    }
  }
  return e;
};

var MUTANTES = [
  { nome: "cuidado não esconde", caso: "cuidado", arquivo: "saldo.js", de: " || modelos.some(pedeCuidado)) return null;", para: ") return null;" },
  { nome: "limite de fora", caso: "cuidado", arquivo: "saldo.js", de: "m.recuperacao === true || m.recaidaHoje === true ||", para: "m.recuperacao === true ||" },
  { nome: "sem rede mostra", caso: "semResposta", arquivo: "saldo.js", de: '(rede === "off" && NexusAbas.emDev())', para: "false" },
  { nome: "cai a internet e fica", caso: "semResposta", arquivo: "saldo.js", de: 'window.addEventListener("offline", esconder);', para: "" },
  { nome: "aceite pendente mostra", caso: "semResposta", arquivo: "saldo.js", de: "return r.ok && !(legal && legal.needs_acceptance);", para: "return true;" },
  { nome: "ajuda não esconde", caso: "crise", arquivo: "api.js", de: "if (window.NexusSaldo) window.NexusSaldo.ajuda();", para: "" },
  { nome: "ajuda de antes não vale", caso: "crise", arquivo: "saldo.js", de: "return nexusUrsoParadoHoje() || nexusAjudaNestaTela();", para: "return false;" },
  { nome: "urso sempre tocável", caso: "urso", arquivo: "hoje.css", de: ".tela-hoje.com-saldo .urso-hoje {", para: ".tela-hoje .urso-hoje {" },
  { nome: "lugar não guardado", caso: "semPulo", arquivo: "abas.css", de: "  visibility: hidden;\n}", para: "  display: none;\n}" },
  { nome: "toda semana vira todo dia", caso: "aviso", arquivo: "saldo.js", de: "agora - marcas.ultima < SEMANA", para: "agora - marcas.ultima < 1000" },
  { nome: "sem teto de 3", caso: "aviso", arquivo: "saldo.js", de: "marcas.vezes >= VEZES || ", para: "" },
  { nome: "abrir o Cantinho não para", caso: "aviso", arquivo: "moedas.js", de: "    marcas.abriu = true;\n", para: "" },
  { nome: "avisa depois de falta", caso: "avisoNunca", arquivo: "saldo.js", de: " || m.missedYesterday === true; });", para: "; });" },
  { nome: "avisa com pendente", caso: "avisoNunca", arquivo: "saldo.js", de: "      doDia.every(function (m) { return m.hojeFeito === true; }) &&\n", para: "" },
  { nome: "avisa junto de outro", caso: "avisoNunca", arquivo: "saldo.js", de: "!conta || haOutroAviso() ||", para: "!conta ||" },
  { nome: "avisa com 1 registro", caso: "avisoNunca", arquivo: "saldo.js", de: "registros >= 3 &&", para: "" }
];

/* As imagens para a Clara e o Isaac: contas de exemplo do mock. */
async function imagens() {
  var tamanhos = [["claro-390", {}], ["escuro-390", { escuro: true }], ["claro-320-200", { largura: 320, altura: 700, fonte: "200%" }], ["escuro-320-200", { largura: 320, altura: 700, fonte: "200%", escuro: true }]];
  var cenas = [
    ["1-hoje", "hoje.html", {}], ["2-missoes", "minhas-missoes.html", {}], ["3-comunidade", "comunidades.html", {}], ["4-ajustes", "ajustes.html", {}],
    ["5-aviso", "hoje.html", { feito: true }], ["6-cantinho", "moedas.html", {}],
    ["7-sem-saldo-dificil", "hoje.html", { dia: function (j) { j.difficult_days = [j.day]; } }],
    ["8-sem-saldo-recuperacao", "hoje.html", { dia: function (j) { j.recovery_needed = true; j.missed_yesterday = true; j.missed_days = 3; j.missed_days_before_today = 2; } }],
    ["9-sem-saldo-sem-internet", "hoje.html?rede=off", {}],
    ["10-sem-saldo-sem-resposta", "minhas-missoes.html", { rotas: [[COINS, cair]] }]
  ];
  for (var c of cenas) {
    for (var tam of tamanhos) {
      var o = Object.assign({}, tam[1], c[2]);
      if (c[1] === "moedas.html") o.rotas = [[COINS, json(200, moedas(12))]];
      var t = await abrir(c[1], o);
      await print(t, c[0] + "-" + tam[0]);
      if (c[0] === "5-aviso" && PASTA) {
        await t.p.locator("#aviso-cantinho").scrollIntoViewIfNeeded().catch(function () {});
        await t.p.screenshot({ path: path.join(PASTA, c[0] + "-rolado-" + tam[0] + ".png") });
      }
      await t.ctx.close();
    }
  }
}

(async function () {
  var filho = spawn(process.execPath, [path.join(__dirname, "mock-api.js")], { env: Object.assign({}, process.env, { NEXUS_MOCK_PORTA: String(PORTA) }), stdio: "ignore" });
  var site = await servirSite();
  try {
    await esperarMock(80);
    navegador = await chromium().launch();
    if (PASTA) {
      await imagens();
    } else {
      for (var lote of [["quatroAbas", "semPulo", "crise"], ["cuidado", "semSessao", "urso"], ["semResposta", "aviso", "avisoNunca"], ["estreito"]]) {
        await Promise.all(lote.map(async function (nome) {
          try { (await CASOS[nome]()).forEach(function (x) { falhas.push(x); }); }
          catch (erro) { falhas.push(nome + ": não rodou (" + erro.message.split("\n")[0] + ")"); }
        }));
      }
      if (!falhas.length) {
        var fila = MUTANTES.slice();
        await Promise.all([0, 1, 2, 3].map(async function () {
          while (fila.length) {
            var m = fila.shift();
            var r;
            try { r = await mutacao.run(m, CASOS[m.caso]); } catch (erro) { r = [erro.message]; }
            if (!m.usado) falhas.push("mutante «" + m.nome + "»: o trecho não existe mais no arquivo");
            else if (!r.length) falhas.push("mutante «" + m.nome + "» passou");
            else console.log("ok: mutante reprovado, " + m.nome);
          }
        }));
      }
    }
  } finally {
    if (navegador) await navegador.close();
    site.close();
    filho.kill();
  }
  if (falhas.length) {
    console.error("FALHOU:\n- " + falhas.join("\n- "));
    process.exit(1);
  }
  console.log("ok: saldo no canto e aviso do Cantinho");
})();
