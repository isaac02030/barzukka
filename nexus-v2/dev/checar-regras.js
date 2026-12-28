/* Regras do Nexus (regras.html; texto aprovado em 28/12).
   As 8 frases exatas numa lista numerada; abre sem login e, depois de aberta,
   sem internet; teclado; 320 px com letra a 200% sem cortar; links em Ajustes,
   na lista de comunidades e junto de publicar e comentar, sem travar o envio.
   Mutantes têm de reprovar.
   Rode na raiz: node nexus-v2/dev/checar-regras.js [--prints pasta] */

var fs = require("fs");
var http = require("http");
var path = require("path");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
var PASTA = process.argv.indexOf("--prints") === -1 ? "" : process.argv[process.argv.indexOf("--prints") + 1];
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var REGRAS = [
  "Trate as pessoas com respeito.",
  "É proibido ofender, ameaçar, perseguir, discriminar ou expor alguém.",
  "É proibido conteúdo sexual, violento ou ilegal, spam e golpe.",
  "É proibido incentivar alguém a se machucar, a ficar sem comer ou a correr outro risco à saúde.",
  "Viu algo assim? Toque em “Denunciar”. Você também pode bloquear a pessoa.",
  "A equipe pode esconder ou apagar o conteúdo e suspender a conta.",
  "Falar do seu próprio sofrimento não é punido. O app mostra onde buscar ajuda.",
  "Não concorda com uma decisão? Escreva para a gente."
];
var EMAIL = "nexusatendimento10@gmail.com";
var COM = "comunidade.html?c=ingles-diario";
var falhas = [];
var navegador = null;

function ler(nome) { return fs.readFileSync(path.join(raiz, nome), "utf8").replace(/\r\n/g, "\n"); }
function escutar(s, porta) { return new Promise(function (r) { s.listen(porta || 0, "127.0.0.1", function () { r(s.address().port); }); }); }

/* mutante: { arquivo, de, para } trocado no que o site entrega. */
async function site(mutante) {
  var s = http.createServer(function (req, res) {
    var caminho = decodeURIComponent((req.url || "/").split("?")[0]).replace(/\/$/, "/index.html");
    fs.readFile(path.join(raiz, "..", caminho), function (erro, dados) {
      if (erro || caminho.indexOf("/nexus-v2/") !== 0 || caminho.indexOf("..") !== -1) { res.writeHead(404); return res.end(); }
      if (mutante && caminho === "/nexus-v2/" + mutante.arquivo) dados = String(dados).split(mutante.de).join(mutante.para);
      res.writeHead(200, { "Content-Type": TIPOS[path.extname(caminho)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(dados);
    });
  });
  var porta = await escutar(s);
  return { url: "http://127.0.0.1:" + porta + "/nexus-v2/", parar: function () { s.closeAllConnections(); s.close(); } };
}
async function subirMock() {
  var s = http.createServer();
  var porta = await escutar(s);
  await new Promise(function (r) { s.close(r); });
  var processo = spawn(process.execPath, [path.join(__dirname, "mock-api.js")], { env: Object.assign({}, process.env, { NEXUS_MOCK_PORTA: String(porta), TZ: "Europe/Lisbon" }), stdio: "ignore" });
  var url = "http://127.0.0.1:" + porta;
  for (var n = 0; n < 200; n++) {
    if (await fetch(url + "/api/notifications/vapid-key").then(function () { return true; }, function () { return false; })) break;
    await new Promise(function (r) { setTimeout(r, 100); });
  }
  return { url: url, parar: function () { processo.kill(); } };
}

/* o: { conta (sem ela, ninguém entrou), largura, altura, letra, tema, sw, mock } */
async function abrir(base, pagina, o) {
  var c = await navegador.newContext({ viewport: { width: o.largura || 390, height: o.altura || 844 }, deviceScaleFactor: PASTA ? 2 : 1, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: o.sw ? "allow" : "block", reducedMotion: "reduce" });
  c.setDefaultTimeout(8000);
  var t = { c: c, pedidos: [], erros: [] };
  var guarda = { nexus_v2_tema: o.tema || "claro" };
  if (o.conta) {
    var d = await fetch(o.mock.url + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: o.conta + "@exemplo.com", password: "123456" }) }).then(function (r) { return r.json(); });
    guarda.nexus_v2_token = d.token;
    guarda.nexus_v2_user = JSON.stringify({ username: d.user.username, email: d.user.email });
  }
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var u = new URL(q.url());
    if (q.method() !== "GET") t.pedidos.push(q.method() + " " + u.pathname);
    if (!o.mock) return rota.abort();
    try { await rota.fulfill({ response: await rota.fetch({ url: o.mock.url + u.pathname + u.search }) }); } catch (e) { await rota.abort().catch(function () {}); }
  });
  await c.addInitScript(function (s) { Object.keys(s).forEach(function (k) { if (!localStorage.getItem(k)) localStorage.setItem(k, s[k]); }); }, guarda);
  if (o.letra) await c.addInitScript(function () { document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = "200%"; }); });
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push(e.message); });
  await t.p.goto(base + pagina);
  await t.p.waitForLoadState("networkidle").catch(function () {});
  return t;
}
async function foto(t, nome, inteira) {
  if (PASTA) await t.p.screenshot({ path: path.join(PASTA, nome + ".png"), fullPage: !!inteira });
}
/* Nada passa da largura nem fica cortado dentro da própria caixa. */
function cortes() {
  var fora = [];
  if (document.documentElement.scrollWidth > innerWidth) fora.push("rola para o lado");
  document.querySelectorAll("main h1, main p, main li, main a").forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth + 0.5 || (el.clientWidth && el.scrollWidth > el.clientWidth + 1)) fora.push(el.textContent.trim().slice(0, 30));
  });
  return fora;
}

var CASOS = {
  texto: async function (base, e) {
    var t = await abrir(base, "regras.html", {});
    if (new URL(t.p.url()).pathname !== "/nexus-v2/regras.html") e.push("sem login, saiu da tela: " + t.p.url());
    if ((await t.p.title()) !== "Regras do Nexus" || (await t.p.textContent("h1")) !== "Regras do Nexus") e.push("título errado");
    var lista = await t.p.$$eval("main ol > li", function (l) { return l.map(function (i) { return [i.querySelector("p").textContent, Array.prototype.map.call(i.querySelectorAll("a"), function (a) { return a.getAttribute("href"); }).join()]; }); });
    var links = { 6: "crise.html", 7: "mailto:" + EMAIL };
    var quer = REGRAS.map(function (r, i) { return [r, links[i] || ""]; });
    if (JSON.stringify(lista) !== JSON.stringify(quer)) e.push("as regras ou os links mudaram: " + JSON.stringify(lista));
    if (await t.p.$$eval("main ol", function (l) { return l.length !== 1 || getComputedStyle(l[0]).listStyleType !== "decimal"; })) e.push("não é uma lista numerada à vista");
    if ((await t.p.textContent("#link-regra-email")) !== EMAIL) e.push("o texto do e-mail mudou");
    if (await t.p.$$eval("main li > p:first-of-type", function (l) { return l.some(function (p) { return p.children.length; }); })) e.push("a regra tem de ser texto puro");
    var nota = await t.p.$eval("main li:nth-child(5) .regra-nota", function (p) {
      var lido = p.cloneNode(true);
      lido.querySelectorAll('[aria-hidden="true"]').forEach(function (x) { x.remove(); });
      return [p.textContent, lido.textContent, p.querySelectorAll("a").length, parseFloat(getComputedStyle(p).fontSize) < parseFloat(getComputedStyle(p.previousElementSibling).fontSize)];
    });
    if (JSON.stringify(nota) !== JSON.stringify(["Ele fica nos três pontinhos (⋯).", "Ele fica nos três pontinhos.", 0, true])) e.push("linha da regra 5: " + JSON.stringify(nota));
    if (!/@<wbr>gmail\.com<\/a>/.test(await t.p.innerHTML("#link-regra-email").then(function (h) { return h + "</a>"; }))) e.push("sem o <wbr> depois do @");
    if (t.pedidos.length) e.push("a tela mandou pedido: " + t.pedidos);
    var ordem = [];
    for (var i = 0; i < 5; i++) {
      await t.p.keyboard.press("Tab");
      ordem.push(await t.p.evaluate(function () { return document.activeElement.id || document.activeElement.className; }));
    }
    if (ordem.join() !== "saltar,voltar,link-ajuda,link-regra-ajuda,link-regra-email") e.push("teclado: " + ordem);
    var alvos = await t.p.$$eval("main a", function (l) { return l.map(function (a) { return a.getBoundingClientRect().height; }); });
    if (alvos.some(function (a) { return a < 44; })) e.push("alvo menor que 44 px: " + alvos);
    await t.p.focus("#link-regra-ajuda");
    await t.p.keyboard.press("Enter");
    await t.p.waitForURL(/crise\.html/).catch(function () { e.push("Enter não abriu a ajuda"); });
    e.push.apply(e, t.erros);
    await t.c.close();
  },
  tamanhos: async function (base, e) {
    var vistas = [["tela-390-claro", 390, 844, false, "claro"], ["tela-390-escuro", 390, 844, false, "escuro"], ["tela-320-letra-200-claro", 320, 568, true, "claro"], ["tela-320-letra-200-escuro", 320, 568, true, "escuro"]];
    for (var v of vistas) {
      var t = await abrir(base, "regras.html", { largura: v[1], altura: v[2], letra: v[3], tema: v[4] });
      var c = await t.p.evaluate(cortes);
      if (c.length) e.push(v[0] + ": cortado " + JSON.stringify(c));
      /* Na foto, a janela cresce até o fim da lista. */
      if (PASTA) await t.p.setViewportSize({ width: v[1], height: Math.max(v[2], await t.p.evaluate(function () { return document.documentElement.scrollHeight; })) });
      await foto(t, v[0]);
      await t.c.close();
    }
  },
  voltar: async function (base, e, mock) {
    var t = await abrir(base, "ajustes.html", { conta: "com-missao", mock: mock });
    await t.p.waitForSelector("#link-regras");
    var vizinho = await t.p.$eval("#link-regras", function (a) { return [a.previousElementSibling.id, a.textContent.trim(), a.getBoundingClientRect().height >= 44]; });
    if (JSON.stringify(vizinho) !== '["link-meus-dados","Regras do Nexus",true]') e.push("linha em Ajustes: " + JSON.stringify(vizinho));
    await t.p.$eval("#link-regras", function (a) { a.scrollIntoView({ block: "center" }); });
    await foto(t, "ajustes-com-o-link");
    await t.p.click("#link-regras");
    await t.p.waitForURL(/regras\.html/);
    await t.p.click("#voltar");
    await t.p.waitForURL(/ajustes\.html/).catch(function () { e.push("«Voltar» não voltou a Ajustes: " + t.p.url()); });
    await t.c.close();
  },
  lista: async function (base, e, mock) {
    var t = await abrir(base, "comunidades.html", { conta: "com-missao", mock: mock });
    await t.p.waitForSelector("#vista-lista:not([hidden])");
    if ((await t.p.textContent("#link-regras")).trim() !== "Regras do Nexus" || !(await t.p.isVisible("#link-regras"))) e.push("sem o link na lista de comunidades");
    await t.p.click("#link-regras");
    await t.p.waitForURL(/regras\.html/).catch(function () { e.push("o link da lista não abre"); });
    await t.c.close();
  },
  publicar: async function (base, e, mock) {
    var t = await abrir(base, COM, { conta: "com-missao", mock: mock });
    await t.p.waitForSelector("#form-post:not([hidden])");
    var linha = "#form-post a.link-regras";
    var d = await t.p.$eval(linha, function (a) { return [a.textContent, a.getAttribute("href"), a.getBoundingClientRect().height >= 44, !!a.closest("form").querySelector('input[type="checkbox"]')]; });
    if (JSON.stringify(d) !== '["Regras do Nexus","regras.html",true,false]') e.push("linha junto de publicar: " + JSON.stringify(d));
    await t.p.$eval("#btn-publicar", function (b) { b.scrollIntoView({ block: "center" }); });
    await foto(t, "comunidade-com-a-linha");
    /* Com algo escrito, o link abre à parte e o texto fica. */
    await t.p.fill("#texto-post", "Li uma página hoje.");
    var nova = t.c.waitForEvent("page", { timeout: 4000 }).then(function (p) { return p; }, function () { return null; });
    await t.p.click(linha);
    var aba = await nova;
    if (!aba) e.push("com texto escrito, o link saiu da tela");
    else {
      await aba.waitForURL(/regras\.html/);
      if ((await t.p.inputValue("#texto-post")) !== "Li uma página hoje.") e.push("o texto se perdeu");
      await aba.close();
      /* Publica sem marcar nada. */
      await t.p.click("#btn-publicar");
      await t.p.waitForSelector("#aviso-publicado:not([hidden])").catch(function () { e.push("não publicou"); });
      /* Campo vazio: o link abre aqui mesmo. */
      await t.p.click(linha);
      await t.p.waitForURL(/regras\.html/).catch(function () { e.push("com o campo vazio, não abriu na mesma aba"); });
    }
    e.push.apply(e, t.erros);
    await t.c.close();
  },
  comentar: async function (base, e, mock) {
    var t = await abrir(base, COM, { conta: "com-missao", mock: mock });
    await t.p.waitForSelector(".btn-comentarios");
    await t.p.click(".btn-comentarios >> nth=0");
    var form = t.p.locator(".formulario-comentario:visible").first();
    await form.waitFor();
    if ((await form.locator("a.link-regras").textContent().catch(function () { return ""; })) !== "Regras do Nexus") e.push("sem a linha junto do comentário");
    else {
      await form.evaluate(function (f) { f.scrollIntoView({ block: "center" }); });
      await foto(t, "comunidade-comentario-com-a-linha");
      await form.locator("textarea").fill("Boa!");
      await form.locator('button[type="submit"]').click();
      await t.p.waitForSelector(".formulario-comentario ~ .aviso-publicado:not([hidden])").catch(function () { e.push("não comentou"); });
    }
    await t.c.close();
  },
  /* Texto em QUALQUER campo abre à parte, nos dois sentidos; lá, «Voltar» traz
     para a comunidade, e nenhum endereço de fora é aceito. */
  campos: async function (base, e, mock) {
    var t = await abrir(base, COM, { conta: "com-missao", mock: mock });
    await t.p.waitForSelector("#form-post:not([hidden])");
    await t.p.click(".btn-comentarios >> nth=0");
    var form = t.p.locator(".formulario-comentario:visible").first();
    await form.waitFor();
    var comentario = form.locator("textarea");
    for (var v of [["comentário escrito, link de publicar", comentario, "#form-post a.link-regras"], ["post escrito, link do comentário", t.p.locator("#texto-post"), ".formulario-comentario:visible a.link-regras"]]) {
      await comentario.fill("");
      await t.p.fill("#texto-post", "");
      await v[1].fill("Rascunho meu.");
      var nova = t.c.waitForEvent("page", { timeout: 4000 }).then(function (p) { return p; }, function () { return null; });
      await t.p.locator(v[2]).first().click();
      var aba = await nova;
      if (!aba) { e.push(v[0] + ": saiu da tela e perdeu o texto"); break; }
      await aba.waitForURL(/regras\.html/);
      await aba.waitForLoadState("load");
      if ((await v[1].inputValue()) !== "Rascunho meu.") e.push(v[0] + ": o texto se perdeu");
      await aba.click("#voltar");
      await aba.waitForURL(/comunidade\.html\?c=ingles-diario$/).catch(function () { e.push(v[0] + ": «Voltar» na aba nova foi para " + aba.url()); });
      await aba.close();
    }
    await t.c.close();
    for (var ruim of ["https://exemplo.com", "//exemplo.com", "a/../../x", "javascript:alert(1)", "a&x=1#"]) {
      var r = await abrir(base, "regras.html?c=" + encodeURIComponent(ruim), {});
      if ((await r.p.getAttribute("#voltar", "href")) !== "index.html") e.push("endereço aceito em «c»: " + ruim);
      await r.c.close();
    }
  },
  /* O «⋯» do comentário, para os prints: folha fechada e aberta. */
  tresPontinhos: async function (base, e, mock) {
    var vistas = [["390-claro", 390, 844, false, "claro"], ["390-escuro", 390, 844, false, "escuro"], ["320-letra-200", 320, 568, true, "claro"]];
    for (var v of vistas) {
      var t = await abrir(base, COM, { conta: "com-missao", mock: mock, largura: v[1], altura: v[2], letra: v[3], tema: v[4] });
      await t.p.waitForSelector(".btn-comentarios");
      await t.p.click(".btn-comentarios >> nth=0");
      var mais = t.p.locator(".comentario .btn-mais").first();
      await mais.waitFor();
      await t.p.evaluate(function () { if (document.activeElement) document.activeElement.blur(); });
      await mais.evaluate(function (b) { b.closest(".comentario").scrollIntoView({ block: "center" }); });
      await foto(t, "comentarios-tres-pontinhos-" + v[0]);
      if (v[0] === "390-claro") {
        await mais.click();
        if (!(await t.p.isVisible("#btn-mais-denunciar"))) e.push("o «⋯» não abriu a folha");
        await foto(t, "comentarios-tres-pontinhos-aberta");
      }
      e.push.apply(e, t.erros);
      await t.c.close();
    }
  },
  semRede: async function (base, e, mock, s) {
    var t = await abrir(base, "regras.html", { sw: true });
    await t.p.evaluate(function () { return navigator.serviceWorker.ready.then(function () {}); });
    await t.p.reload();
    s.parar();
    var r = await t.p.goto(base + "regras.html?tema=escuro").catch(function () { return null; });
    if (!r || !r.fromServiceWorker() || (await t.p.textContent("h1")) !== "Regras do Nexus" || (await t.p.$$("main ol > li")).length !== 8) e.push("sem internet, não abriu");
    await t.c.close();
  }
};

var MUTANTES = [
  { nome: "uma palavra da regra muda", caso: "texto", arquivo: "regras.html", de: "Trate as pessoas", para: "Trate todos" },
  { nome: "link dentro da regra 5", caso: "texto", arquivo: "regras.html", de: "“Denunciar”", para: '“<a href="crise.html">Denunciar</a>”' },
  { nome: "tela pede login", caso: "texto", arquivo: "regras.js", de: "(function () {", para: '(function () {\n  location.replace("index.html");' },
  { nome: "e-mail não quebra a 200%", caso: "tamanhos", arquivo: "regras.css", de: "overflow-wrap: anywhere;", para: "white-space: nowrap;" },
  { nome: "sem a linha junto de publicar", caso: "publicar", arquivo: "comunidade.html", de: "link-inline link-regras", para: "link-inline" },
  { nome: "o texto se perde", caso: "publicar", arquivo: "comunidade.js", de: 'link.target = "_blank"', para: 'link.target = ""' },
  { nome: "só olha o próprio campo", caso: "campos", arquivo: "comunidade.js", de: 'document.querySelectorAll("#conteudo textarea")', para: '[link.closest("form").querySelector("textarea")]' },
  { nome: "«Voltar» da aba nova vai ao Hoje", caso: "campos", arquivo: "regras.js", de: 'setAttribute("href", "comunidade.html?c="', para: 'setAttribute("data-x", "comunidade.html?c="' },
  { nome: "«c» aceita qualquer coisa", caso: "campos", arquivo: "regras.js", de: "/^[a-z0-9-]{1,80}$/", para: "/./" },
  { nome: "leitor lê o símbolo", caso: "texto", arquivo: "regras.html", de: '<span aria-hidden="true"> (⋯)</span>', para: " (⋯)" },
  { nome: "sem a linha no comentário", caso: "comentar", arquivo: "comunidade.js", de: "form.appendChild(linhaDasRegras());", para: "" },
  { nome: "fora do cache", caso: "semRede", arquivo: "sw.js", de: "(termos|privacidade|regras)", para: "(termos|privacidade)" }
];

async function rodar(nome, mutante) {
  var e = [];
  var s = await site(mutante);
  var mock = await subirMock();
  try { await CASOS[nome](s.url, e, mock, s); }
  catch (erro) { e.push("PAROU " + erro.message.split("\n")[0]); }
  finally { s.parar(); mock.parar(); }
  return e;
}

(async function () {
  var pw = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].some(function (n) { try { pw = require(n); return true; } catch (e) { return false; } });
  if (!pw) { console.error("FALHOU: Playwright não encontrado"); process.exit(1); }
  if (PASTA) fs.mkdirSync(PASTA, { recursive: true });
  if (ler("sw.js").indexOf('CACHE = "nexus-v2-v138"') === -1) falhas.push("o cache não está em nexus-v2-v138");
  ['"./regras.html"', '"./regras.css"', '"./regras.js"'].forEach(function (a) { if (ler("sw.js").indexOf(a) === -1) falhas.push("fora da lista do sw.js: " + a); });
  if (!/<meta name="robots" content="noindex">/.test(ler("regras.html"))) falhas.push("sem noindex");
  if (/localStorage\.getItem\("nexus_v2_token"\)/.test(ler("regras.html") + ler("regras.js"))) falhas.push("a tela olha o login");
  navegador = await pw.chromium.launch({ headless: true, channel: "chromium", args: ["--no-sandbox"], executablePath: process.env.NEXUS_CHROME || undefined });
  for (var nome of Object.keys(CASOS)) (await rodar(nome)).forEach(function (f) { falhas.push(nome + ": " + f); });
  for (var m of PASTA ? [] : MUTANTES) {
    if (ler(m.arquivo).indexOf(m.de) === -1) { falhas.push("mutante sem alvo: " + m.nome); continue; }
    var veio = await rodar(m.caso, m);
    if (!veio.length) falhas.push("mutante passou: " + m.nome);
  }
  await navegador.close();
  if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("ok: " + Object.keys(CASOS).length + " casos e " + MUTANTES.length + " mutantes");
})();
