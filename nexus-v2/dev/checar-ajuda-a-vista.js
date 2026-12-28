/* Ajuda de crise na conversa do Hoje: posição e permanência. Nenhum texto muda.
   1. Aberta a ajuda, nada fixo tapa a frase nem «Ver ajuda», em nenhum tamanho.
   2. A frase começa inteira na tela e o foco está em «Ver ajuda».
   3. Ir à ajuda e voltar: a frase volta uma vez, sem nada do que foi escrito, sem
      localStorage, e não volta depois de dispensada, de sair, noutra conta ou depois de 30 minutos.
   4. Com a ajuda aberta, «Registrar o dia» é secundário; volta ao normal quando ela fecha.
   5. A política de privacidade diz que a aba lembra da ajuda até voltar, sair ou fechar a aba.
   Com --prints <pasta>, guarda as imagens. Rode na raiz: node nexus-v2/dev/checar-ajuda-a-vista.js */
var fs = require("fs");
var path = require("path");
var http = require("http");
var spawn = require("child_process").spawn;
var AsyncLocalStorage = require("async_hooks").AsyncLocalStorage;

var raiz = path.join(__dirname, "..");
var PORTA = 3751;
var PORTA_SITE = 3752;
var iPrints = process.argv.indexOf("--prints");
var PASTA = iPrints !== -1 ? process.argv[iPrints + 1] : "";
var falhas = [];
var mutacao = new AsyncLocalStorage();
var ESCRITO = "frase de exemplo do teste";
var FRASE = "Sua pergunta não foi enviada ao assistente. Se você está passando por um momento difícil, veja os contatos de ajuda abaixo.";
var FRASE_RESPOSTA = "Não vou mostrar a resposta agora. Se você está passando por um momento difícil, veja os contatos de ajuda abaixo.";
var MARCA = "nexus_v2_volta_hoje";

function ler(n) { return fs.readFileSync(path.join(raiz, n), "utf8").replace(/\r\n/g, "\n"); }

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

var UMA = "nao-registrado@exemplo.com";
var TRES = "tres@exemplo.com";
/* 3 dias sem registro: recuperação a qualquer hora (com 1 dia, antes das 12h é o Hoje normal). */
var RECUPERA = "falta-3@exemplo.com";
var FRASE_POLITICA = "Se você abrir a ajuda pela conversa, só esta aba lembra disso, sem o que você escreveu, até você voltar ao Hoje, sair da conta nela ou fechar a aba.";
var navegador = null;

/* o: email, largura, altura, fonte, escuro, frase */
async function abrir(o) {
  o = o || {};
  var m = mutacao.getStore();
  var s = await pedir("POST", "/api/users/login", { email: o.email || UMA, password: "senha123" });
  if (!s.token) throw new Error("login sem token");
  var ctx = await navegador.newContext({ viewport: { width: o.largura || 390, height: o.altura || 844 }, locale: "pt-BR", serviceWorkers: "block", colorScheme: o.escuro ? "dark" : "light" });
  ctx.setDefaultTimeout(6000);
  await ctx.addInitScript(function (d) {
    if (d.fonte) document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = d.fonte; });
    if (localStorage.getItem("__ini")) return;
    localStorage.setItem("__ini", "1");
    localStorage.setItem("nexus_v2_token", d.token);
    localStorage.setItem("nexus_v2_user", JSON.stringify({ username: d.user.username, email: d.user.email }));
  }, { token: s.token, user: s.user, fonte: o.fonte });
  if (m) {
    await ctx.route("**/nexus-v2/" + m.arquivo, async function (route) {
      var texto = ler(m.arquivo);
      if (texto.indexOf(m.de) !== -1) m.usado = true;
      await route.fulfill({ status: 200, contentType: TIPOS[path.extname(m.arquivo)], body: texto.replace(m.de, m.para) });
    });
  }
  await ctx.route("http://localhost:3000/**", async function (route) {
    var url = route.request().url().replace("http://localhost:3000", "http://127.0.0.1:" + PORTA);
    var corpo = null;
    if (/\/api\/assistant/.test(url) && route.request().method() === "POST") corpo = { crisis: true, answer: "", message: o.frase || FRASE, source: "crisis" };
    if (/\/api\/coins(\?|$)/.test(url)) corpo = { balance: 12, in_use: "padrao", shapes: [{ key: "padrao", price: 0, owned: true, in_use: true, missing: 0 }], items: [] };
    try {
      if (corpo) return await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(corpo) });
      await route.fulfill({ response: await route.fetch({ url: url }) });
    } catch (e) { await route.abort().catch(function () {}); }
  });
  var p = await ctx.newPage();
  var t = { p: p, ctx: ctx, erros: [] };
  p.on("pageerror", function (e) { t.erros.push(e.message); });
  t.assentar = async function () {
    await p.waitForLoadState("networkidle", { timeout: 4000 }).catch(function () {});
    await p.waitForTimeout(300);
  };
  t.ir = async function (pg) {
    await p.goto("http://127.0.0.1:" + PORTA_SITE + "/nexus-v2/" + pg + "?tema=" + (o.escuro ? "escuro" : "claro"), { waitUntil: "load" });
    await t.assentar();
  };
  t.escrever = async function () {
    await p.fill("#assistente-pergunta", ESCRITO);
    await p.click("#assistente-enviar");
    await p.waitForSelector(".assistente.crise");
    await p.waitForTimeout(200);
  };
  t.irEVoltar = async function () {
    await p.click("#assistente-ajuda");
    await p.waitForURL(/crise\.html/);
    await t.assentar();
    t.marca = await p.evaluate(function () { return JSON.stringify([Object.assign({}, sessionStorage), Object.assign({}, localStorage)]); });
    await p.goBack();
    await t.assentar();
  };
  await t.ir("hoje.html");
  return t;
}

function estado(marca) {
  var f = document.getElementById("assistente-resposta");
  var a = document.getElementById("assistente-ajuda");
  var caixa = function (e) { var r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), l: r.left, w: r.width }; };
  var A = caixa(a), F = caixa(f);
  /* O que está por cima de um ponto do botão ou da frase. */
  var livre = function (el, r) {
    return [0.1, 0.5, 0.9].every(function (k) {
      var y = r.t + r.h * k;
      if (y < 0 || y >= innerHeight) return false;
      var por = document.elementFromPoint(r.l + r.w / 2, y);
      return !!por && (por === el || el.contains(por));
    });
  };
  var ve = function (id) { var e = document.getElementById(id); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; };
  var acoes = document.getElementById("acoes");
  return {
    crise: document.getElementById("assistente").classList.contains("crise"),
    frase: f.textContent, F: F, A: A, foco: document.activeElement && document.activeElement.id,
    ajudaLivre: livre(a, A), fraseLivre: livre(f, F),
    fixo: !!acoes.childNodes.length && getComputedStyle(acoes).position === "fixed",
    abas: caixa(document.getElementById("abas")).t, tela: innerHeight,
    saldo: !!document.querySelector(".saldo-visivel"), aviso: ve("aviso-cantinho"),
    urso: [].some.call(document.querySelectorAll(".urso, #urso-hoje, #urso-livre"), function (u) { return u.getClientRects().length > 0; }),
    marca: sessionStorage.getItem(marca), campo: document.getElementById("assistente-pergunta").value
  };
}
function ver(t) { return t.p.evaluate(estado, MARCA); }

var TAMANHOS = [
  ["320 a 200%", { largura: 320, altura: 700, fonte: "200%" }], ["320x640 a 200%", { largura: 320, altura: 640, fonte: "200%" }],
  ["320x568 a 200%", { largura: 320, altura: 568, fonte: "200%" }], ["390", {}], ["390 a 200%", { fonte: "200%" }],
  ["360x640", { largura: 360, altura: 640 }], ["deitado", { largura: 844, altura: 390 }], ["195", { largura: 195, altura: 422 }]
];

var CASOS = {
  /* 1. Rolando até onde for, o botão de registrar nunca passa por cima da ajuda. */
  descoberta: async function () {
    var e = [];
    for (var tam of TAMANHOS) for (var email of [UMA, TRES]) {
      var nome = tam[0] + (email === TRES ? ", 3 missões" : "");
      var t = await abrir(Object.assign({ email: email }, tam[1]));
      await t.escrever();
      if ((await ver(t)).fixo) e.push(nome + ": o botão de registrar continua preso com a ajuda aberta");
      /* «Ver ajuda» encostada nas abas: o pior lugar, onde o botão preso ficava. */
      await t.p.evaluate(function () {
        var a = document.getElementById("assistente-ajuda").getBoundingClientRect();
        window.scrollBy(0, a.bottom - document.getElementById("abas").getBoundingClientRect().top + 2);
      });
      var s = await ver(t);
      if (!s.ajudaLivre) e.push(nome + ": «Ver ajuda» coberta " + JSON.stringify(s.A));
      await t.ctx.close();
    }
    return e;
  },
  /* 2. Logo que a ajuda abre: a frase começa na tela, o foco está em «Ver ajuda». */
  frase: async function () {
    var e = [];
    for (var tam of TAMANHOS) {
      var t = await abrir(tam[1]);
      await t.escrever();
      var s = await ver(t);
      if (s.F.t < 0) e.push(tam[0] + ": a frase começa " + -s.F.t + " px acima da tela");
      if (s.foco !== "assistente-ajuda") e.push(tam[0] + ": o foco foi para " + s.foco);
      if (s.F.h + s.A.h < s.abas - 40 && !s.ajudaLivre) e.push(tam[0] + ": cabia, mas «Ver ajuda» não está à vista " + JSON.stringify([s.F, s.A, s.abas]));
      if (s.frase !== FRASE) e.push("a frase mudou: " + s.frase);
      await t.ctx.close();
    }
    return e;
  },
  /* 3. Ir e voltar, com as duas frases, 1 e 3 missões. */
  volta: async function () {
    var e = [];
    for (var o of [{}, { frase: FRASE_RESPOSTA }, { email: TRES }, { largura: 320, altura: 700, fonte: "200%" }, { email: TRES, largura: 320, altura: 700, fonte: "200%" }]) {
      var nome = JSON.stringify(o).slice(0, 60);
      var t = await abrir(o);
      await t.escrever();
      await t.irEVoltar();
      var s = await ver(t);
      if (!s.crise || s.frase !== (o.frase || FRASE)) e.push(nome + ": a ajuda não voltou igual: " + s.frase);
      else {
        if (!s.fraseLivre || s.F.t < 0) e.push(nome + ": na volta, a frase não está à vista " + JSON.stringify(s.F));
        if (s.foco !== "assistente-ajuda") e.push(nome + ": na volta, o foco está em " + s.foco);
        if (s.fixo) e.push(nome + ": na volta, o botão ficou preso");
        if (s.saldo || s.aviso || s.urso) e.push(nome + ": na volta apareceu saldo, aviso ou urso " + [s.saldo, s.aviso, s.urso]);
      }
      if (s.campo) e.push("o campo voltou com texto");
      if (s.marca !== null) e.push(nome + ": a marca não saiu depois de usada");
      if (t.marca.indexOf(ESCRITO) !== -1 || t.marca.indexOf("momento difícil") !== -1) e.push("ficou texto guardado");
      var guardado = JSON.parse(t.marca);
      if (guardado[1][MARCA] !== undefined) e.push("a marca foi para o localStorage");
      if (!/^\d{13}\.[12]\.\d+$/.test(guardado[0][MARCA] || "")) e.push("marca fora do formato: " + guardado[0][MARCA]);
      if (t.erros.length) e.push(nome + ": " + t.erros[0]);
      /* Dispensada: abrir o Hoje outra vez não traz a ajuda. */
      await t.ir("hoje.html");
      if ((await ver(t)).crise) e.push(nome + ": a ajuda voltou depois de dispensada");
      await t.ctx.close();
    }
    return e;
  },
  /* 3, casos negados: sem abrir a ajuda, saiu, outra conta, marca vencida ou estragada. */
  naoVolta: async function () {
    var e = [];
    var t = await abrir();
    await t.p.click("#link-ajuda");
    await t.p.waitForURL(/crise\.html/);
    if (await t.p.evaluate(function (m) { return sessionStorage.getItem(m); }, MARCA)) e.push("a marca apareceu sem a ajuda na conversa");
    await t.ctx.close();
    var troca = {
      "outra conta": function () {
        var p = localStorage.getItem("nexus_v2_token").split(".");
        p[1] = btoa(JSON.stringify({ userId: 987654 })).replace(/=/g, "");
        localStorage.setItem("nexus_v2_token", p.join("."));
      },
      "31 minutos": function () { var m = "nexus_v2_volta_hoje"; sessionStorage.setItem(m, sessionStorage.getItem(m).replace(/^[\d-]+/, Date.now() - 31 * 60000)); },
      "relógio para trás": function () { var m = "nexus_v2_volta_hoje"; sessionStorage.setItem(m, sessionStorage.getItem(m).replace(/^[\d-]+/, Date.now() + 5 * 60000)); },
      "hora inválida": function () { var m = "nexus_v2_volta_hoje"; sessionStorage.setItem(m, sessionStorage.getItem(m).replace(/^[\d-]+/, "abc")); },
      "aba nova": function () { sessionStorage.clear(); }
    };
    for (var nome of Object.keys(troca)) {
      t = await abrir();
      await t.escrever();
      await t.p.click("#assistente-ajuda");
      await t.p.waitForURL(/crise\.html/);
      await t.assentar();
      await t.p.evaluate(troca[nome]);
      await t.ir("hoje.html");
      var s = await ver(t);
      if (s.crise || s.marca !== null) e.push(nome + ": a ajuda voltou ou a marca ficou " + [s.crise, s.marca]);
      await t.ctx.close();
    }
    /* Contraprova: aos 29 minutos ainda volta. */
    t = await abrir();
    await t.escrever();
    await t.p.click("#assistente-ajuda");
    await t.p.waitForURL(/crise\.html/);
    await t.assentar();
    await t.p.evaluate(function (m) { sessionStorage.setItem(m, sessionStorage.getItem(m).replace(/^[\d-]+/, Date.now() - 29 * 60000)); }, MARCA);
    await t.ir("hoje.html");
    if (!(await ver(t)).crise) e.push("aos 29 minutos a ajuda não voltou");
    await t.ctx.close();
    t = await abrir();
    await t.escrever();
    await t.p.click("#assistente-ajuda");
    await t.p.waitForURL(/crise\.html/);
    await t.ir("ajustes.html");
    if (!(await t.p.evaluate(function (m) { var antes = sessionStorage.getItem(m); nexusLimparSessao(); return !!antes && sessionStorage.getItem(m) === null; }, MARCA))) e.push("sair da conta não apaga a marca");
    await t.ctx.close();
    return e;
  },
  /* 4. O tom do botão: normal, 3 missões, recuperação, sem internet, na volta e ao fechar. */
  tom: async function () {
    var e = [];
    var conferir = function (nome, b, crise, sozinho) {
      if (!b) return e.push(nome + ": sem o botão de registrar");
      if (crise && (b.primario || b.luz || !b.secundario)) e.push(nome + ": o botão continua principal com a ajuda aberta (" + b.classe + ")");
      if (!crise && (!b.primario || b.secundario)) e.push(nome + ": o botão não está principal (" + b.classe + ")");
      if (Math.abs(b.w - b.pai) > 1 && (crise || sozinho)) e.push(nome + ": o botão tem " + b.w + " px, e o lugar dele " + b.pai);
      if (b.h < 48) e.push(nome + ": o botão tem só " + b.h + " px de altura");
    };
    for (var o of [{}, { email: TRES }, { email: RECUPERA }, { email: RECUPERA, largura: 320, altura: 640, fonte: "200%" }]) {
      var nome = JSON.stringify(o);
      var t = await abrir(o);
      var antes = await t.p.evaluate(botaoRegistrar);
      conferir(nome + " antes", antes, false);
      if (o.email === RECUPERA) {
        if (await t.p.evaluate(function () { return document.getElementById("vista-recuperacao").hidden; })) e.push(nome + ": não abriu na recuperação");
        /* Uma missão em recuperação não abre a conversa: a ajuda chega por outra (recarga). */
        await t.p.evaluate(function () { NexusAssistente.voltarDaAjuda("1"); window.nexusConversaMudou(); });
      } else await t.escrever();
      conferir(nome, await t.p.evaluate(botaoRegistrar), true);
      await t.ctx.setOffline(true);
      await t.p.evaluate(function () { return carregar(); });
      await t.p.waitForFunction(function () { var b = document.getElementById("btn-registrar"); return b && b.tagName === "BUTTON"; });
      conferir(nome + " sem internet", await t.p.evaluate(botaoRegistrar), true);
      await t.ctx.setOffline(false);
      await t.p.evaluate(function () { return carregar(); });
      await t.p.waitForFunction(function () { var b = document.getElementById("btn-registrar"); return b && b.tagName === "A"; });
      conferir(nome + " internet de volta", await t.p.evaluate(botaoRegistrar), true);
      await t.p.evaluate(function () { document.getElementById("assistente").classList.remove("crise"); window.nexusConversaMudou(); });
      var fim = await t.p.evaluate(botaoRegistrar);
      conferir(nome + " fechada", fim, false);
      if (fim && antes && fim.classe !== antes.classe) e.push(nome + ": fechada, ficou «" + fim.classe + "» no lugar de «" + antes.classe + "»");
      if (t.erros.length) e.push(nome + ": " + t.erros[0]);
      await t.ctx.close();
    }
    t = await abrir();
    await t.escrever();
    await t.irEVoltar();
    conferir("na volta", await t.p.evaluate(botaoRegistrar), true);
    await t.ctx.close();
    return e;
  },
  /* 5. A frase da política; e a marca segue valendo só 30 minutos. */
  politica: async function () {
    var secao = (ler("privacidade.html").split("12. Guardado no seu aparelho</h2>")[1] || "").split("<h2")[0];
    var e = secao.indexOf(FRASE_POLITICA) === -1 ? ["a seção 12 não diz que a aba lembra da ajuda"] : [];
    if (ler("hoje.js").indexOf("var VOLTA_VALE_MS = 30 * 60 * 1000;") === -1) e.push("a marca não vale 30 minutos");
    return e;
  }
};

function botaoRegistrar() {
  var b = document.getElementById("btn-registrar");
  if (!b) return null;
  var r = b.getBoundingClientRect(), c = getComputedStyle(b.parentNode);
  return {
    classe: b.className, primario: b.classList.contains("btn-primario"), luz: b.classList.contains("btn-luz"), secundario: b.classList.contains("btn-secundario"),
    w: Math.round(r.width), h: Math.round(r.height), pai: Math.round(b.parentNode.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight))
  };
}

var MUTANTES = [
  { nome: "botão preso com a ajuda aberta", caso: "descoberta", arquivo: "hoje.css", de: ".tela-hoje:has(.assistente.crise) .acao-fixa {\n  position: static;", para: ".tela-hoje:has(.assistente.crise) .acao-fixa {" },
  { nome: "o foco rola e corta a frase", caso: "frase", arquivo: "assistente.js", de: "ajuda.focus({ preventScroll: true });\n    if (typeof window.nexusMostrarAjuda === \"function\") window.nexusMostrarAjuda();", para: "ajuda.style.scrollMarginBottom = \"calc(var(--altura-abas) + 7rem)\"; ajuda.focus();" },
  { nome: "a volta não guarda a marca", caso: "volta", arquivo: "hoje.js", de: "guardarVolta();\n  });", para: "return;\n  });" },
  { nome: "a marca não sai ao ser lida", caso: "volta", arquivo: "hoje.js", de: "sessionStorage.removeItem(CHAVE_VOLTA);", para: "" },
  { nome: "vale para outra conta", caso: "naoVolta", arquivo: "hoje.js", de: "partes[2] !== String(NexusAbas.meuId())", para: "false" },
  { nome: "vale para sempre", caso: "naoVolta", arquivo: "hoje.js", de: "passou > VOLTA_VALE_MS", para: "false" },
  { nome: "aceita hora no futuro", caso: "naoVolta", arquivo: "hoje.js", de: "passou < 0 || ", para: "" },
  { nome: "aceita hora inválida", caso: "naoVolta", arquivo: "hoje.js", de: "!/^\\d+$/.test(partes[0])", para: "false" },
  { nome: "o tom não muda com a conversa", caso: "tom", arquivo: "hoje.js", de: "window.nexusConversaMudou = function () {\n  tomDoRegistrar();", para: "window.nexusConversaMudou = function () {" },
  { nome: "sem internet, botão principal", caso: "tom", arquivo: "hoje.js", de: "modelo));\n    tomDoRegistrar();", para: "modelo));" },
  { nome: "na volta, botão principal", caso: "tom", arquivo: "hoje.js", de: "acoes.appendChild(link);\n  tomDoRegistrar();", para: "acoes.appendChild(link);" },
  { nome: "na recuperação, botão principal", caso: "tom", arquivo: "hoje.js", de: "    }\n    tomDoRegistrar();", para: "    }" },
  { nome: "na recuperação, botão mais baixo", caso: "tom", arquivo: "hoje.css", de: ".recuperacao-acoes .btn-primario,\n.recuperacao-acoes .btn-secundario {", para: ".recuperacao-acoes .btn-primario {" },
  { nome: "marca sem a ajuda aberta", caso: "naoVolta", arquivo: "hoje.js", de: "!conta || !document.getElementById(\"assistente\").classList.contains(\"crise\")", para: "!conta" }
];

/* 1 ao abrir a ajuda; 2 na volta da tela de ajuda; 3 e 4 sem internet; 5 e 6 o botão, no Hoje e na recuperação. */
async function imagens() {
  var tams = [["claro-390", {}], ["escuro-390", { escuro: true }], ["claro-320-200", { largura: 320, altura: 640, fonte: "200%" }], ["escuro-320-200", { largura: 320, altura: 640, fonte: "200%", escuro: true }]];
  for (var tam of tams) {
    var t = await abrir(tam[1]);
    await t.escrever();
    await t.p.screenshot({ path: path.join(PASTA, "1-ao-abrir-" + tam[0] + ".png") });
    console.log(tam[0], JSON.stringify(await ver(t)));
    await t.ctx.setOffline(true);
    await t.p.evaluate(function () { return carregar(); });
    await t.p.waitForFunction(function () { var b = document.getElementById("btn-registrar"); return b && b.tagName === "BUTTON"; });
    await t.p.waitForTimeout(400);
    await t.p.screenshot({ path: path.join(PASTA, "3-sem-internet-" + tam[0] + ".png") });
    await t.p.evaluate(function () { document.getElementById("btn-registrar").scrollIntoView({ block: "center" }); });
    await t.p.screenshot({ path: path.join(PASTA, "4-sem-internet-botao-" + tam[0] + ".png") });
    await t.ctx.setOffline(false);
    await t.p.evaluate(function () { return carregar(); });
    await t.p.waitForFunction(function () { var b = document.getElementById("btn-registrar"); return b && b.tagName === "A"; });
    await t.p.evaluate(function () { document.getElementById("btn-registrar").scrollIntoView({ block: "center" }); });
    await t.p.waitForTimeout(300);
    await t.p.screenshot({ path: path.join(PASTA, "5-botao-" + tam[0] + ".png") });
    await t.irEVoltar();
    await t.p.screenshot({ path: path.join(PASTA, "2-na-volta-" + tam[0] + ".png") });
    await t.ctx.close();
    t = await abrir(Object.assign({ email: RECUPERA }, tam[1]));
    await t.p.evaluate(function () { NexusAssistente.voltarDaAjuda("1"); return carregar(); });
    await t.p.evaluate(function () { document.getElementById("btn-registrar").scrollIntoView({ block: "center" }); });
    await t.p.waitForTimeout(300);
    await t.p.screenshot({ path: path.join(PASTA, "6-recuperacao-botao-" + tam[0] + ".png") });
    await t.ctx.close();
  }
}

(async function () {
  var filho = spawn(process.execPath, [path.join(__dirname, "mock-api.js")], { env: Object.assign({}, process.env, { NEXUS_MOCK_PORTA: String(PORTA) }), stdio: "ignore" });
  var site = await servirSite();
  try {
    await esperarMock(80);
    navegador = await require("playwright").chromium.launch();
    if (PASTA) {
      fs.mkdirSync(PASTA, { recursive: true });
      await imagens();
    } else {
      await Promise.all(Object.keys(CASOS).map(async function (nome) {
        try { (await CASOS[nome]()).forEach(function (x) { falhas.push(nome + ": " + x); }); }
        catch (erro) { falhas.push(nome + ": não rodou (" + erro.message.split("\n")[0] + ")"); }
      }));
      if (!falhas.length) {
        var fila = MUTANTES.slice();
        await Promise.all([0, 1, 2].map(async function () {
          while (fila.length) {
            var m = fila.shift();
            var r;
            try { r = await mutacao.run(m, CASOS[m.caso]); } catch (erro) { r = [erro.message]; }
            if (!m.usado) falhas.push("mutante «" + m.nome + "»: o trecho não existe mais no arquivo");
            else if (!r.length) falhas.push("mutante «" + m.nome + "» passou");
            else console.log("ok: mutante reprovado, " + m.nome + " (" + r[0].slice(0, 90) + ")");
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
  console.log("ok: ajuda de crise à vista e na volta");
})();
