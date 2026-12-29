/* Conversa aberta e mensagem apagada pela equipe (conversa.js, atualizarEmSilencio):
   ao voltar para a aba, a apagada sai da tela sem mexer na rolagem; ficam as mais
   antigas, a que está sendo enviada, a que falhou e a enviada durante o pedido.
   Dia sem mensagem perde a data; lista vazia abre a conversa de novo.
   Mutantes no arquivo servido têm de reprovar.
   Rode na raiz do repositório: node nexus-v2/dev/checar-mensagem-apagada.js */

var fs = require("fs");
var http = require("http");
var path = require("path");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var SITE = "";
var MOCK = "";
var navegador = null;
var sessao = null;

function ler(nome) { return fs.readFileSync(path.join(raiz, nome), "utf8").replace(/\r\n/g, "\n"); }
function escutar(s) { return new Promise(function (r) { s.listen(0, "127.0.0.1", function () { r(s.address().port); }); }); }
function igual(e, nome, veio, quer) {
  if (JSON.stringify(veio) !== JSON.stringify(quer)) e.push(nome + ": veio " + JSON.stringify(veio) + ", esperado " + JSON.stringify(quer));
}
function dias(atras, h) { var d = new Date(); d.setDate(d.getDate() - atras); d.setHours(h, 0, 0, 0); return d.toISOString(); }

/* 1 a 10 anteontem, 11 sozinha ontem, 12 a 24 hoje. As ímpares são da Ana. */
function conversa(eu) {
  var l = [];
  for (var i = 1; i <= 24; i++) l.push({ id: i, mission_id: 7, sender_name: i % 2 ? "Ana" : eu, content: "Mensagem " + i, created_at: i <= 10 ? dias(2, 9) : (i === 11 ? dias(1, 9) : dias(0, 0)) });
  return l;
}

async function abrir(mutante, soUma) {
  var c = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: "block", reducedMotion: "reduce" });
  c.setDefaultTimeout(8000);
  var t = { c: c, erros: [], lista: conversa(sessao.user.username), segurar: null, envio: null, semPar: false };
  if (soUma) t.lista = t.lista.slice(0, 1);
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var u = new URL(q.url());
    if (u.pathname === "/api/messages/7" && q.method() === "GET") {
      var corpo = JSON.stringify({ mission_id: 7, messages: t.lista });
      if (t.segurar) await t.segurar;
      return rota.fulfill({ contentType: "application/json", body: corpo }).catch(function () {});
    }
    if (u.pathname === "/api/messages" && q.method() === "POST") {
      if (t.envio) await t.envio;
      if (t.cair) return rota.abort();
      var m = { id: 90, mission_id: 7, sender_name: sessao.user.username, content: JSON.parse(q.postData()).content, created_at: new Date().toISOString() };
      t.lista = t.lista.concat(m);
      return rota.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ message: m }) }).catch(function () {});
    }
    u.searchParams.set("cenario", "chat");
    try {
      var r = await rota.fetch({ url: MOCK + u.pathname + u.search });
      if (t.semPar && /^\/api\/missions\/7$/.test(u.pathname)) {
        var j = await r.json();
        [j, j.mission || {}].forEach(function (x) { if (x.mode) { x.mode = "solo"; x.partner_name = null; } });
        return await rota.fulfill({ response: r, json: j });
      }
      await rota.fulfill({ response: r });
    } catch (e) { await rota.abort().catch(function () {}); }
  });
  if (mutante) await c.route("**/nexus-v2/conversa.js", function (rota) { return rota.fulfill({ contentType: TIPOS[".js"], body: ler("conversa.js").split(mutante.de).join(mutante.para) }); });
  await c.addInitScript(function (s) { Object.keys(s).forEach(function (k) { if (!localStorage.getItem(k)) localStorage.setItem(k, s[k]); }); },
    { nexus_v2_token: sessao.token, nexus_v2_user: JSON.stringify({ username: sessao.user.username, email: sessao.user.email }), nexus_v2_tema: "claro" });
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push("erro na página: " + e.message); });
  await t.p.goto(SITE + "conversa.html?missao=7");
  await t.p.waitForSelector("#vista-conversa:not([hidden])");
  t.ids = function () { return t.p.$$eval("#fio .mensagem", function (l) { return l.map(function (i) { return i.dataset.id || "?"; }); }); };
  t.sem = function (n) { t.lista = t.lista.filter(function (m) { return n.indexOf(m.id) === -1; }); };
  /* Voltar para a aba. Espera a resposta e a tela assentar. */
  t.voltar = async function () {
    var r = t.p.waitForResponse(function (x) { return /\/api\/messages\/7/.test(x.url()); });
    await t.p.evaluate(function () { document.dispatchEvent(new Event("visibilitychange")); });
    if (t.segurar) return r;
    await r;
    await t.p.waitForTimeout(150);
  };
  t.topo = function (id) { return t.p.$eval('[data-id="' + id + '"]', function (x) { return Math.round(x.getBoundingClientRect().top); }); };
  t.rolar = async function (id) {
    await t.p.$eval('[data-id="' + id + '"]', function (x) { window.scrollBy(0, x.getBoundingClientRect().top - 300); });
    await t.p.waitForTimeout(100);
  };
  t.enviar = async function (texto) { await t.p.fill("#campo-mensagem", texto); await t.p.click("#btn-enviar"); };
  return t;
}
function trinco() { var solta; var p = new Promise(function (r) { solta = r; }); p.solta = solta; return p; }
function ate(n, fora) { var l = []; for (var i = 1; i <= n; i++) if (fora.indexOf(i) === -1) l.push(String(i)); return l; }

var CASOS = {
  meio: async function (t, e) {
    await t.rolar(14);
    var antes = await t.topo(14);
    t.sem([3, 11, 16]);
    await t.voltar();
    igual(e, "saem só as apagadas", await t.ids(), ate(24, [3, 11, 16]));
    igual(e, "a tela não pula", Math.abs((await t.topo(14)) - antes) <= 1, true);
    igual(e, "o dia vazio perde a data", await t.p.$$eval(".separador-dia", function (l) { return l.length; }), 2);
    igual(e, "não avisa mensagem nova", await t.p.isVisible("#ir-novas"), false);
    /* De novo, sem mudança: nada mexe. */
    await t.voltar();
    igual(e, "de novo, igual", await t.ids(), ate(24, [3, 11, 16]));
  },
  semAncora: async function (t, e) {
    /* Navegador que não segura a rolagem sozinho (Safari antigo). */
    await t.p.evaluate(function () { document.documentElement.style.overflowAnchor = "none"; });
    await t.rolar(14);
    var antes = await t.topo(14);
    t.sem([3, 11]);
    await t.voltar();
    igual(e, "a tela não pula", Math.abs((await t.topo(14)) - antes) <= 1, true);
  },
  ultimoDia: async function (t, e) {
    t.sem([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
    await t.voltar();
    igual(e, "ficam as antigas", await t.ids(), ate(11, []));
    await t.enviar("Oi");
    await t.p.waitForSelector('[data-id="90"]');
    igual(e, "a data de hoje volta", await t.p.$eval('[data-id="90"]', function (x) { return x.previousElementSibling.textContent; }), "Hoje");
  },
  novaEApagada: async function (t, e) {
    t.sem([24]);
    t.lista = t.lista.concat({ id: 25, mission_id: 7, sender_name: "Ana", content: "Nova", created_at: new Date().toISOString() });
    await t.voltar();
    igual(e, "sai uma, entra outra", await t.ids(), ate(25, [24]));
    igual(e, "quem estava no fim continua no fim", await t.p.evaluate(function () { return document.documentElement.scrollHeight - scrollY - innerHeight < 3; }), true);
  },
  enviando: async function (t, e) {
    t.envio = trinco();
    await t.enviar("Ainda indo");
    t.sem([5]);
    await t.voltar();
    igual(e, "a que está indo fica", await t.ids(), ate(24, [5]).concat("?"));
    t.envio.solta();
    await t.p.waitForSelector('[data-id="90"]');
    igual(e, "e é enviada", await t.ids(), ate(24, [5]).concat("90"));
  },
  falhou: async function (t, e) {
    t.cair = true;
    await t.enviar("Não foi");
    await t.p.waitForSelector(".mensagem.falhou");
    t.sem([5]);
    await t.voltar();
    igual(e, "a que falhou fica", await t.ids(), ate(24, [5]).concat("?"));
    /* Lista vazia com uma por enviar: não apaga o que a pessoa escreveu. */
    t.lista = [];
    await t.voltar();
    igual(e, "lista vazia não perde a que falhou", (await t.ids()).slice(-1), ["?"]);
  },
  durante: async function (t, e) {
    /* A lista saiu do servidor antes da mensagem nova, e chega depois dela. */
    t.segurar = trinco();
    var resposta = await Promise.race([t.voltar().then(function (r) { return r; }), new Promise(function (r) { setTimeout(r, 200); })]);
    if (resposta) e.push("a lista não ficou presa");
    await t.enviar("Durante");
    await t.p.waitForSelector('[data-id="90"]');
    t.segurar.solta();
    await t.p.waitForTimeout(300);
    igual(e, "a enviada durante o pedido fica", await t.ids(), ate(24, []).concat("90"));
  },
  foco: async function (t, e) {
    await t.p.focus('[data-id="23"] .btn-opcoes');
    t.sem([23]);
    await t.voltar();
    igual(e, "o foco não se perde", await t.p.evaluate(function () { return document.activeElement.id; }), "titulo");
  },
  unica: async function (t, e) {
    t.lista = [];
    await t.voltar();
    await t.p.waitForSelector("#fio-vazio:not([hidden])");
    igual(e, "some a única", await t.ids(), []);
  },
  parEncerrado: async function (t, e) {
    t.semPar = true;
    t.lista = [];
    await t.voltar();
    await t.p.waitForSelector("#vista-sem-par:not([hidden])");
  }
};

var MUTANTES = [
  { nome: "não tira as apagadas", caso: "meio", de: "if (lista.dados.messages.length) tirarApagadas(antes, lista.dados.messages);", para: "if (lista.dados.messages.length) {}" },
  { nome: "a tela pula", caso: "semAncora", de: "if (ancora) window.scrollBy(0, ancora.getBoundingClientRect().top - topo);", para: "" },
  { nome: "tira até as sem número", caso: "enviando", de: '"#fio .mensagem[data-id]"', para: '"#fio .mensagem"' },
  { nome: "olha a tela depois do pedido", caso: "durante", de: "tirarApagadas(antes, ", para: 'tirarApagadas(Array.from(document.querySelectorAll("#fio .mensagem[data-id]")), ' },
  { nome: "data de dia vazio", caso: "meio", de: 'if (!proximo || proximo.classList.contains("separador-dia")) sep.remove();', para: "" },
  { nome: "o último dia não volta", caso: "ultimoDia", de: 'ultimoDia = datas.length ? datas[datas.length - 1].dataset.dia : "";', para: "" },
  { nome: "foco perdido", caso: "foco", de: "if (comFoco) focarTitulo();", para: "" },
  { nome: "vazia apaga a que falhou", caso: "falhou", de: 'if (!document.querySelector("#fio .mensagem:not([data-id])")) carregar();', para: "carregar();" },
  { nome: "vazia não confere a dupla", caso: "parEncerrado", de: 'if (!document.querySelector("#fio .mensagem:not([data-id])")) carregar();', para: "" }
];

async function rodar(nome, mutante) {
  var e = [];
  var t = null;
  try {
    t = await abrir(mutante, nome === "unica" || nome === "parEncerrado");
    await CASOS[nome](t, e);
    e.push.apply(e, t.erros);
  } catch (erro) { e.push(String(erro.message).split("\n")[0]); }
  if (t) await t.c.close().catch(function () {});
  return e;
}

(async function () {
  var falhas = [];
  var pw = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].some(function (n) { try { pw = require(n); return true; } catch (e) { return false; } });
  if (!pw) { console.error("FALHOU: Playwright não encontrado"); process.exit(1); }
  var s = http.createServer(function (req, res) {
    var caminho = decodeURIComponent((req.url || "/").split("?")[0]);
    fs.readFile(path.join(raiz, "..", caminho), function (erro, dados) {
      if (erro || caminho.indexOf("/nexus-v2/") !== 0 || caminho.indexOf("..") !== -1) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": TIPOS[path.extname(caminho)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(dados);
    });
  });
  SITE = "http://127.0.0.1:" + (await escutar(s)) + "/nexus-v2/";
  var livre = http.createServer();
  var porta = await escutar(livre);
  await new Promise(function (r) { livre.close(r); });
  var mock = spawn(process.execPath, [path.join(__dirname, "mock-api.js")], { env: Object.assign({}, process.env, { NEXUS_MOCK_PORTA: String(porta), TZ: "Europe/Lisbon" }), stdio: "ignore" });
  MOCK = "http://127.0.0.1:" + porta;
  for (var n = 0; n < 200 && !(await fetch(MOCK + "/api/notifications/vapid-key").then(function () { return true; }, function () { return false; })); n++) await new Promise(function (r) { setTimeout(r, 100); });
  sessao = await (await fetch(MOCK + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "com-missao@exemplo.com", password: "123456" }) })).json();
  navegador = await pw.chromium.launch({ headless: true, args: ["--no-sandbox"], executablePath: process.env.NEXUS_CHROME || undefined });
  for (var nome of Object.keys(CASOS)) (await rodar(nome)).forEach(function (f) { falhas.push(nome + ": " + f); });
  for (var m of MUTANTES) {
    if (ler("conversa.js").split(m.de).length < 2) falhas.push("mutante sem alvo: " + m.nome);
    else if (!(await rodar(m.caso, m)).length) falhas.push("mutante passou: " + m.nome);
  }
  await navegador.close();
  mock.kill();
  s.close();
  if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("ok: " + Object.keys(CASOS).length + " casos e " + MUTANTES.length + " mutantes");
})();
