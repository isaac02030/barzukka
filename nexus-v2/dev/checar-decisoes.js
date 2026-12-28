/* Motivo das decisões (nexus-backend #123). Dados inventados, no mock.
   Equipe: suspender, esconder e apagar pedem a regra; sem ela nada é enviado.
   Pessoa: «Decisões sobre sua conta» e «Suas denúncias», com lista vazia,
   servidor antigo, 503, erro, sem internet, páginas, saída da conta e nada no
   cache. Mutantes têm de reprovar.
   Rode na raiz: node nexus-v2/dev/checar-decisoes.js [--prints pasta] */

var fs = require("fs");
var http = require("http");
var path = require("path");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
var PASTA = process.argv.indexOf("--prints") === -1 ? "" : process.argv[process.argv.indexOf("--prints") + 1];
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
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

/* o: { conta, largura, altura, letra, tema, sw } */
async function abrir(base, pagina, mock, o) {
  o = o || {};
  var c = await navegador.newContext({ viewport: { width: o.largura || 390, height: o.altura || 844 }, deviceScaleFactor: PASTA ? 2 : 1, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: o.sw ? "allow" : "block", reducedMotion: "reduce" });
  c.setDefaultTimeout(8000);
  var t = { c: c, pedidos: [], lidos: [], erros: [], rede: true };
  var guarda = { nexus_v2_tema: o.tema || "claro" };
  if (o.conta !== null) {
    var d = await fetch(mock.url + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: (o.conta || "com-missao") + "@exemplo.com", password: "123456" }) }).then(function (r) { return r.json(); });
    guarda.nexus_v2_token = d.token;
    guarda.nexus_v2_user = JSON.stringify({ username: d.user.username, email: d.user.email });
  }
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var u = new URL(q.url());
    if (q.method() !== "GET") t.pedidos.push(q.method() + " " + u.pathname + " " + (q.postData() || ""));
    else t.lidos.push(u.pathname);
    if (!t.rede) return rota.abort();
    try { await rota.fulfill({ response: await rota.fetch({ url: mock.url + u.pathname + u.search }) }); } catch (e) { await rota.abort().catch(function () {}); }
  });
  await c.addInitScript(function (s) { if (sessionStorage.getItem("posto")) return; sessionStorage.setItem("posto", "1"); Object.keys(s).forEach(function (k) { localStorage.setItem(k, s[k]); }); }, guarda);
  if (o.letra) await c.addInitScript(function () { document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = "200%"; }); });
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push(e.message); });
  await t.p.goto(base + pagina);
  await t.p.waitForLoadState("networkidle").catch(function () {});
  t.fim = async function (e) { e.push.apply(e, t.erros); await t.c.close(); };
  return t;
}
function igual(e, nome, veio, quer) {
  if (JSON.stringify(veio) !== JSON.stringify(quer)) e.push(nome + ": veio " + JSON.stringify(veio) + ", esperado " + JSON.stringify(quer));
}
function cortes() {
  var fora = [];
  if (document.documentElement.scrollWidth > innerWidth) fora.push("rola para o lado");
  document.querySelectorAll("main h1, main h2, main h3, main p, main li, main a, main button, dialog[open] *").forEach(function (el) {
    if (!el.checkVisibility() || el.matches("input, .so-leitor")) return;
    var r = el.getBoundingClientRect();
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || (el.clientWidth && el.scrollWidth > el.clientWidth + 1)) fora.push(el.tagName + " " + el.textContent.trim().slice(0, 30));
  });
  return fora;
}
function linhas(t, parte) {
  return t.p.$$eval(parte + " .parte-item", function (l) { return l.map(function (i) { return Array.prototype.map.call(i.children, function (x) { return x.textContent; }); }); });
}
var R = [null,
  "Trate as pessoas com respeito.",
  "É proibido ofender, ameaçar, perseguir, discriminar ou expor alguém.",
  "É proibido conteúdo sexual, violento ou ilegal, spam e golpe.",
  "É proibido incentivar alguém a se machucar, a ficar sem comer ou a correr outro risco à saúde."];
var DIA = "Decidido em 28/12/2026, às 09h00.";
var NAO = "Esta lista ainda não está disponível.";
var VISTAS = [["390-claro", 390, 844, false, "claro"], ["390-escuro", 390, 844, false, "escuro"], ["320-letra-200-claro", 320, 568, true, "claro"], ["320-letra-200-escuro", 320, 568, true, "escuro"]];

/* A foto da tela inteira: a janela cresce até o fim. */
async function fotoInteira(t, nome, largura, altura) {
  if (!PASTA) return;
  await t.p.setViewportSize({ width: largura, height: Math.max(altura, await t.p.evaluate(function () { return document.documentElement.scrollHeight; })) });
  await foto(t, nome);
}

async function equipe(base, mock, o) {
  var t = await abrir(base, "equipe.html", mock, Object.assign({ conta: "admin" }, o));
  await t.p.waitForSelector("#vista-lista:not([hidden]) #escondidos li");
  return t;
}
function botaoDaEquipe(t, nome) {
  return t.p.locator("main button:visible", { hasText: new RegExp("^" + nome + "$") }).first();
}
function folha(t) {
  return t.p.evaluate(function () {
    var c = document.getElementById("regras-escolha");
    return [c.hidden, document.getElementById("btn-confirmar").disabled, document.getElementById("falta-regra").hidden, document.querySelectorAll("#regras-escolha input:checked").length];
  });
}

var CASOS = {
  equipeRegra: async function (base, e, mock) {
    var t = await equipe(base, mock);
    var acoes = [["Apagar", /DELETE \/api\/communities\/admin\/(posts|comments)\/\d+ \{"rule":4\}$/], ["Suspender conta", /POST \/api\/users\/admin\/suspensions \{"kind":"[a-z_]+","id":\d+,"rule":4\}$/], ["Esconder", /POST \/api\/content-reports\/admin\/(community|community_mission)\/\d+\/hide \{"seen_reports":\d+,"rule":4\}$/]];
    for (var a of acoes) {
      t.pedidos.length = 0;
      await botaoDaEquipe(t, a[0]).click();
      igual(e, a[0] + ": sem escolha", await folha(t), [false, true, false, 0]);
      /* Nem o clique forçado nem o Enter enviam. */
      await t.p.click("#btn-confirmar", { force: true });
      await t.p.$eval("#btn-confirmar", function (b) { b.disabled = false; b.click(); b.disabled = true; });
      await t.p.waitForTimeout(150);
      igual(e, a[0] + ": nada enviado sem a regra", t.pedidos, []);
      var opcoes = await t.p.$$eval("#regras-escolha label", function (l) { return l.map(function (x) { return x.textContent; }); });
      igual(e, a[0] + ": as 4 regras", opcoes, [1, 2, 3, 4].map(function (n) { return n + ". " + R[n]; }));
      igual(e, a[0] + ": pergunta", await t.p.textContent("#regras-escolha legend"), "Qual regra foi quebrada?");
      await t.p.check('#regras-escolha input[value="4"]');
      igual(e, a[0] + ": com escolha", await folha(t), [false, false, true, 1]);
      if (a[0] === "Apagar") await foto(t, "equipe-regra-escolhida-390-claro");
      await t.p.click("#btn-confirmar");
      await t.p.waitForSelector("#confirmacao", { state: "hidden" });
      if (t.pedidos.length !== 1 || !a[1].test(t.pedidos[0])) e.push(a[0] + ": pedido " + JSON.stringify(t.pedidos));
    }
    await t.fim(e);
  },
  equipeApagado: async function (base, e, mock) {
    for (var tema of ["claro", "escuro"]) {
      var t = await equipe(base, mock, { tema: tema });
      for (var nome of ["Apagar", "Esconder", "Suspender conta"]) {
        await botaoDaEquipe(t, nome).click();
        var ler = function () {
          return t.p.evaluate(function () {
            var cor = function (v) { var x = document.createElement("span"); x.style.color = "var(" + v + ")"; document.body.appendChild(x); var c = getComputedStyle(x).color; x.remove(); return c; };
            var s = getComputedStyle(document.getElementById("btn-confirmar"));
            var rgb = function (c) { return c.match(/[\d.]+/g).slice(0, 3).map(Number); };
            var luz = function (c) { var p = rgb(c).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; };
            var a = luz(s.color), b = luz(s.backgroundColor);
            return { cinza: s.color === cor("--text-muted") && s.backgroundColor === cor("--surface-2") && s.borderTopColor === cor("--border"), contraste: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), cor: s.color };
          });
        };
        var antes = await ler();
        igual(e, tema + " " + nome + ": desligado em cinza e legível", [antes.cinza, antes.contraste >= 4.5], [true, true]);
        await t.p.check('#regras-escolha input[value="1"]');
        var depois = await ler();
        igual(e, tema + " " + nome + ": com a regra volta a cor", depois.cinza, false);
        await t.p.click("#btn-cancelar");
      }
      await t.fim(e);
    }
  },
  /* «Voltar» vindo dos avisos leva de volta à tela do aviso. */
  voltar: async function (base, e, mock) {
    var marcar = function (v) { return fetch(mock.url + "/api/dev/suspender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "com-missao@exemplo.com", suspensa: v }) }); };
    var volta = async function (t, seletor, nome) {
      var de = t.p.url();
      await t.p.click(seletor);
      await t.p.waitForURL(/decisoes\.html/);
      await t.p.waitForSelector("#parte-decisoes .parte-item");
      await t.p.click("#voltar");
      await t.p.waitForURL(de).catch(function () { e.push(nome + ": «Voltar» foi para " + t.p.url()); });
    };
    await marcar(true);
    var s = await abrir(base, "comunidade.html?c=ingles-diario", mock);
    await s.p.fill("#texto-post", "Li uma página.");
    await s.p.click("#btn-publicar");
    await s.p.waitForSelector("#aviso-suspensa[open]");
    await volta(s, "#aviso-suspensa .link-decisoes", "suspensão");
    await marcar(false);
    await s.fim(e);
    var a = await abrir(base, "comunidade.html?c=ingles-diario", mock, { conta: "autor" });
    await a.p.waitForSelector(".cartao-escondido");
    await volta(a, ".cartao-escondido a.link-decisoes", "post escondido");
    await a.p.waitForSelector(".cartao-escondido");
    await a.fim(e);
  },
  equipeOutras: async function (base, e, mock) {
    var t = await equipe(base, mock);
    await botaoDaEquipe(t, "Apagar").click();
    await t.p.check('#regras-escolha input[value="1"]');
    await t.p.click("#btn-cancelar");
    await botaoDaEquipe(t, "Apagar").click();
    igual(e, "reabrir começa sem escolha", await folha(t), [false, true, false, 0]);
    await t.p.click("#btn-cancelar");
    await botaoDaEquipe(t, "Restaurar").click();
    igual(e, "restaurar não pede regra", await folha(t), [true, false, true, 0]);
    t.pedidos.length = 0;
    await t.p.click("#btn-confirmar");
    await t.p.waitForSelector("#confirmacao", { state: "hidden" });
    if (t.pedidos.length !== 1 || /rule/.test(t.pedidos[0])) e.push("restaurar: " + JSON.stringify(t.pedidos));
    await t.fim(e);
  },
  equipeTeclado: async function (base, e, mock) {
    var t = await equipe(base, mock);
    await botaoDaEquipe(t, "Apagar").focus();
    await t.p.keyboard.press("Enter");
    var foco = function () { return t.p.evaluate(function () { return document.activeElement.id || document.activeElement.value; }); };
    igual(e, "foco em Cancelar", await foco(), "btn-cancelar");
    await t.p.keyboard.press("Shift+Tab");
    igual(e, "antes dele, as regras", await foco(), "1");
    await t.p.keyboard.press("Space");
    await t.p.keyboard.press("ArrowDown");
    igual(e, "a seta escolhe a seguinte", await t.p.$eval("#regras-escolha input:checked", function (i) { return i.value; }), "2");
    await t.p.keyboard.press("Tab");
    igual(e, "depois, o botão", await foco(), "btn-confirmar");
    var nomes = await t.p.locator("#confirmacao").ariaSnapshot();
    if (nomes.indexOf('group "Qual regra foi quebrada?"') === -1 || nomes.indexOf('radio "2. ' + R[2] + '" [checked]') === -1) e.push("leitor de tela: " + nomes);
    await t.p.keyboard.press("Escape");
    await t.p.waitForSelector("#confirmacao", { state: "hidden" });
    await t.fim(e);
  },
  equipeTamanhos: async function (base, e, mock) {
    for (var v of VISTAS) {
      var t = await equipe(base, mock, { largura: v[1], altura: v[2], letra: v[3], tema: v[4] });
      await botaoDaEquipe(t, "Apagar").click();
      igual(e, v[0] + ": cortes", await t.p.evaluate(function () { var d = document.getElementById("confirmacao"); return [d.scrollWidth <= d.clientWidth, d.scrollTop]; }), [true, 0]);
      await foto(t, "equipe-escolher-regra-" + v[0]);
      if (v[3]) {
        await t.p.$eval("#btn-confirmar", function (b) { b.scrollIntoView({ block: "end" }); });
        await foto(t, "equipe-escolher-regra-" + v[0] + "-fim");
      }
      await t.fim(e);
    }
  },
  equipePessoaNova: async function (base, e, mock) {
    var t = await equipe(base, mock);
    await t.p.route("**/api/users/admin/suspensions*", function (r) {
      if (r.request().method() !== "POST") return r.fallback();
      t.pedidos.push("POST " + r.request().postData());
      return r.fulfill({ status: 409, headers: { "Access-Control-Allow-Origin": "*" }, json: { error: "Chegou uma denúncia nova desta pessoa. Abra a lista de novo." } });
    });
    var item = t.p.locator('#escondidos li[data-item^="pessoa-"]').first();
    await item.locator("button", { hasText: /^Suspender conta$/ }).click();
    await t.p.check('#regras-escolha input[value="2"]');
    var antes = t.lidos.filter(function (u) { return u === "/api/content-reports/admin"; }).length;
    await t.p.click("#btn-confirmar");
    await t.p.waitForSelector("#status-acao:not([hidden])");
    igual(e, "409: avisa e fecha", [await t.p.textContent("#status-acao"), await t.p.isVisible("#confirmacao")], ["Chegou uma denúncia nova desta pessoa. A lista foi aberta de novo: leia e decida outra vez.", false]);
    igual(e, "409: releu a lista", t.lidos.filter(function (u) { return u === "/api/content-reports/admin"; }).length, antes + 1);
    if (!/"kind":"person","id":\d+,"rule":2,"seen_reports":[1-9]\d*\}/.test(t.pedidos[0])) e.push("pedido " + t.pedidos);
    await t.fim(e);
  },
  textos: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html", mock);
    await t.p.waitForSelector("#parte-denuncias .parte-item");
    igual(e, "título", [await t.p.title(), await t.p.textContent("h1")], ["Decisões sobre sua conta — Nexus", "Decisões sobre sua conta"]);
    igual(e, "decisões", await linhas(t, "#parte-decisoes"), [
      ["Conta suspensa", DIA, "Regra 1: " + R[1], "Código: A1B2-C3D4-E5F6", "A equipe desfez esta decisão em 29/12/2026."],
      ["Conta suspensa", "Por causa do seu post de 27/12/2026, às 14h10.", DIA, "Regra 2: " + R[2], "Veio de uma denúncia.", "Código: A1B2-C3D4-E5F6", "Seu registro do dia e a ajuda continuam."],
      ["Post escondido", "Seu post de 27/12/2026, às 14h10.", DIA, "Regra 4: " + R[4], "O app escondeu sozinho, depois de denúncias."],
      ["Comentário apagado", "Seu comentário de 24/12/2026, às 08h30.", DIA, "Foi apagado junto com o post."],
      ["Mensagem apagada", "Sua mensagem no chat de 20/12/2026, às 21h00.", DIA, "Regra 1: " + R[1]],
      ["Comunidade escondida", "Sua comunidade, criada em 10/12/2026, às 10h00.", DIA, "Regra 3: " + R[3], "Não veio de denúncia.", "A equipe desfez esta decisão em 14/12/2026."],
      ["Maratona escondida", "Sua maratona, criada em 05/12/2026, às 10h00.", DIA, "Regra 3: " + R[3], "Veio de uma denúncia."]
    ]);
    igual(e, "denúncias", await linhas(t, "#parte-denuncias"), [
      ["Sua denúncia de 27/12/2026 foi analisada pela equipe."],
      ["Post removido", "Você denunciou em 26/12/2026. Decidido em 27/12/2026."],
      ["Comentário mantido", "Você denunciou em 22/12/2026. Decidido em 23/12/2026."],
      ["Comunidade escondida", "Você denunciou em 20/12/2026. Decidido em 21/12/2026."],
      ["Maratona mantida", "Você denunciou em 18/12/2026. Decidido em 19/12/2026."],
      ["Mensagem removida", "Você denunciou em 15/12/2026. Decidido em 16/12/2026."]
    ]);
    igual(e, "frase de mudança", /Se a equipe mudar a decisão, ela desfaz a suspensão ou mostra de novo o que estava escondido\./.test(await t.p.textContent("#contestar")), true);
    /* Suspensão ativa: atalho logo sob o título, que leva o foco à seção. */
    igual(e, "atalho", await t.p.$eval("#atalho-contestar", function (p) { return [p.hidden, p.textContent.trim(), p.previousElementSibling.id, p.querySelector("a").getBoundingClientRect().height >= 44]; }), [false, "Não concorda? Veja como contestar.", "titulo", true]);
    await t.p.focus("#atalho-contestar a");
    await t.p.keyboard.press("Enter");
    igual(e, "foco na seção", await t.p.evaluate(function () { var h = document.activeElement; var r = h.getBoundingClientRect(); return [h.id, r.top >= -1 && r.bottom <= innerHeight, location.hash]; }), ["titulo-contestar", true, ""]);
    igual(e, "contestar", [await t.p.isVisible("#contestar"), await t.p.getAttribute("#link-contestar", "href"), /até 15 dias/.test(await t.p.textContent("#contestar"))], [true, "mailto:nexusatendimento10@gmail.com", true]);
    var arvore = await t.p.locator("main").ariaSnapshot();
    ['heading "Decisões sobre sua conta" [level=1]', 'heading "O que foi decidido" [level=2]', 'heading "Como contestar" [level=2]', 'heading "Suas denúncias" [level=2]', 'heading "Conta suspensa" [level=3]', "- list", "- listitem"].forEach(function (x) { if (arvore.indexOf(x) === -1) e.push("leitor de tela sem " + x); });
    /* Sóbria: nenhum vermelho. */
    igual(e, "sem vermelho", await t.p.evaluate(function () {
      var perigo = document.createElement("span");
      perigo.style.color = "var(--danger)";
      document.body.appendChild(perigo);
      var cor = getComputedStyle(perigo).color;
      return Array.prototype.filter.call(document.querySelectorAll("main *"), function (x) { return x !== perigo && (getComputedStyle(x).color === cor || getComputedStyle(x).backgroundColor === cor); }).length;
    }), 0);
    igual(e, "só leitura", t.pedidos, []);
    await t.fim(e);
  },
  tamanhos: async function (base, e, mock) {
    for (var v of VISTAS) {
      var t = await abrir(base, "decisoes.html", mock, { largura: v[1], altura: v[2], letra: v[3], tema: v[4] });
      await t.p.waitForSelector("#parte-denuncias .parte-item");
      igual(e, v[0] + ": cortes", await t.p.evaluate(cortes), []);
      await fotoInteira(t, "decisoes-" + v[0], v[1], v[2]);
      await t.fim(e);
    }
  },
  desfeita: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html?cenario=decisoes-vazia", mock);
    await t.p.route("**/me/decisions*", function (r) {
      return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { decisions: [{ id: 1, measure: "suspended", item: null, rule: 1, from_report: null, decided_at: "2026-12-28T09:00:00.000Z", reverted_at: "2026-12-29T09:00:00.000Z" }], next_before: null } });
    });
    await t.p.reload();
    await t.p.waitForSelector("#parte-decisoes .parte-item");
    igual(e, "suspensão desfeita", [await t.p.isVisible("#atalho-contestar"), /continuam/.test(await t.p.textContent("#parte-decisoes"))], [false, false]);
    await t.fim(e);
  },
  vazia: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html?cenario=decisoes-vazia", mock);
    await t.p.waitForSelector("#parte-denuncias .parte-vazio:not([hidden])");
    igual(e, "vazia", await t.p.$$eval("main p, main button", function (l) { return l.filter(function (x) { return x.checkVisibility(); }).map(function (x) { return x.textContent.trim(); }); }), ["Nenhuma decisão registrada sobre a sua conta.", "Escreva para a gente e conte o que aconteceu. Se a conta foi suspensa, mande o código.", "Uma pessoa da equipe lê e responde em até 15 dias. Se a equipe mudar a decisão, ela desfaz a suspensão ou mostra de novo o que estava escondido. O que foi apagado não volta.", "Nenhum resultado de denúncia até agora."]);
    igual(e, "vazia: sem atalho", await t.p.isVisible("#atalho-contestar"), false);
    await foto(t, "decisoes-vazia-390-claro");
    await t.fim(e);
  },
  indisponivel: async function (base, e, mock) {
    for (var cenario of ["decisoes-antiga", "decisoes-503"]) {
      var t = await abrir(base, "decisoes.html?cenario=" + cenario, mock);
      await t.p.waitForSelector("#parte-denuncias .parte-alerta:not([hidden])");
      igual(e, cenario, [await t.p.$$eval(".parte-alerta", function (l) { return l.map(function (x) { return x.textContent; }); }), await t.p.$$eval(".parte button", function (l) { return l.filter(function (x) { return x.checkVisibility(); }).length; }), await t.p.isVisible(".parte-vazio >> nth=0")], [[NAO, NAO], 0, false]);
      if (cenario === "decisoes-antiga") await foto(t, "decisoes-servidor-antigo-390-claro");
      await t.fim(e);
    }
    /* Ajustes continua inteiro e leva à tela. */
    var a = await abrir(base, "ajustes.html?cenario=decisoes-antiga", mock);
    await a.p.waitForSelector("#link-decisoes");
    igual(e, "linha em Ajustes", await a.p.$eval("#link-decisoes", function (l) { return [l.textContent.trim(), l.getAttribute("href").indexOf("decisoes.html"), l.getBoundingClientRect().height >= 44]; }), ["Decisões sobre sua conta", 0, true]);
    await a.p.$eval("#link-decisoes", function (l) { l.scrollIntoView({ block: "center" }); });
    await foto(a, "ajustes-com-o-link");
    await a.p.click("#link-decisoes");
    await a.p.waitForURL(/decisoes\.html/);
    await a.p.click("#voltar");
    await a.p.waitForURL(/ajustes\.html/).catch(function () { e.push("«Voltar» não voltou a Ajustes"); });
    await a.fim(e);
  },
  erroESemRede: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html?cenario=decisoes-erro", mock);
    await t.p.waitForSelector("#parte-denuncias .parte-tentar:not([hidden])");
    igual(e, "erro", await t.p.textContent("#parte-decisoes .parte-alerta"), "Não deu para abrir a lista agora. Tente de novo.");
    await foto(t, "decisoes-erro-390-claro");
    await t.p.click("#parte-decisoes .parte-tentar");
    await t.p.waitForSelector("#parte-decisoes .parte-tentar:not([hidden])");
    igual(e, "foco no botão", await t.p.evaluate(function () { return document.activeElement.textContent; }), "Tentar de novo");
    await t.fim(e);
    var s = await abrir(base, "decisoes.html?rede=off", mock);
    await s.p.waitForSelector("#parte-denuncias .parte-alerta:not([hidden])");
    igual(e, "sem internet", [await s.p.textContent("#parte-decisoes .parte-alerta"), s.lidos.filter(function (u) { return /\/me\/(decisions|report)/.test(u); }).length, await s.p.$$eval(".parte-item", function (l) { return l.length; })], ["Sem internet. Conecte e tente de novo.", 0, 0]);
    await foto(s, "decisoes-sem-internet-390-claro");
    await s.fim(e);
  },
  paginas: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html?cenario=decisoes-muitas", mock);
    await t.p.waitForSelector("#parte-denuncias .parte-item");
    for (var parte of ["#parte-decisoes", "#parte-denuncias"]) {
      igual(e, parte + " primeira", await t.p.$$eval(parte + " .parte-item", function (l) { return l.length; }), 20);
      await t.p.focus(parte + " .parte-mais");
      await t.p.keyboard.press("Enter");
      await t.p.waitForSelector(parte + " .parte-mais", { state: "hidden" });
      igual(e, parte + " todas e foco", await t.p.evaluate(function (p) { var l = document.querySelectorAll(p + " .parte-item"); return [l.length, document.activeElement === l[20].querySelector("h3")]; }, parte), [25, true]);
    }
    await t.fim(e);
  },
  desconhecido: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html?cenario=decisoes-novidade", mock);
    await t.p.waitForSelector("#parte-denuncias .parte-vazio:not([hidden]), #parte-denuncias .parte-alerta:not([hidden])");
    igual(e, "tipos novos", [await linhas(t, "#parte-denuncias"), await t.p.isVisible("#parte-denuncias .parte-alerta")], [[], false]);
    await t.p.route("**/report-results*", function (r) {
      return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { results: [null, { id: 3, kind: "x", outcome: "y" }, { id: 2, kind: "user", outcome: "reviewed", reported_at: "2026-12-27T13:10:00.000Z", username: "nome inventado", suspended: true }, { id: 1, kind: "__proto__", outcome: "kept" }], next_before: null } });
    });
    await t.p.reload();
    await t.p.waitForSelector("#parte-denuncias .parte-item");
    /* Nada além da frase, mesmo que o servidor mande mais. */
    igual(e, "mistura", await linhas(t, "#parte-denuncias"), [["Sua denúncia de 27/12/2026 foi analisada pela equipe."]]);
    await t.fim(e);
  },
  saida: async function (base, e, mock) {
    var t = await abrir(base, "decisoes.html", mock);
    await t.p.waitForSelector("#parte-denuncias .parte-item");
    var outra = await t.c.newPage();
    await outra.goto(base + "crise.html");
    await outra.evaluate(function () { localStorage.removeItem("nexus_v2_token"); });
    await t.p.waitForURL(function (u) { return !/decisoes/.test(u.pathname); }).catch(function () { e.push("saiu da conta em outra aba e a lista ficou"); });
    await t.p.goto(base + "decisoes.html");
    await t.p.waitForTimeout(200);
    if (/decisoes/.test(t.p.url())) e.push("sem login, a tela abriu");
    await t.fim(e);
    var s = await abrir(base, "decisoes.html", mock, { conta: null });
    await s.p.waitForTimeout(200);
    igual(e, "sem login não pede nada", [/decisoes/.test(s.p.url()), s.lidos.filter(function (u) { return /\/me\//.test(u); }).length], [false, 0]);
    await s.fim(e);
    var m = await abrir(base, "decisoes.html", mock);
    await m.p.waitForSelector("#parte-denuncias .parte-item");
    await m.p.evaluate(function () { window.dispatchEvent(new Event("pagehide")); });
    igual(e, "ao guardar a tela, sai vazia", await m.p.$$eval(".parte-item", function (l) { return l.length; }), 0);
    await m.fim(e);
  },
  cache: async function (base, e, mock, s) {
    var t = await abrir(base, "decisoes.html", mock, { sw: true });
    await t.p.evaluate(function () { return navigator.serviceWorker.ready.then(function () {}); });
    await t.p.reload();
    await t.p.waitForSelector("#parte-denuncias .parte-item");
    var guardado = await t.p.evaluate(async function () {
      var achou = [];
      for (var n of await caches.keys()) for (var q of await (await caches.open(n)).keys()) if (q.url.indexOf("/api/") !== -1) achou.push(q.url);
      return [achou, JSON.stringify(localStorage).indexOf("A1B2-C3D4") !== -1, JSON.stringify(sessionStorage).indexOf("A1B2-C3D4") !== -1];
    });
    igual(e, "nada guardado", guardado, [[], false, false]);
    s.parar();
    t.rede = false;
    await t.c.setOffline(true);
    var r = await t.p.goto(base + "decisoes.html").catch(function () { return null; });
    if (!r || !r.fromServiceWorker()) e.push("sem internet, a tela não abriu");
    else {
      await t.p.waitForSelector("#parte-denuncias .parte-alerta:not([hidden])");
      igual(e, "offline", [await t.p.textContent("#parte-decisoes .parte-alerta"), await t.p.$$eval(".parte-item", function (l) { return l.length; })], ["Sem internet. Conecte e tente de novo.", 0]);
    }
    await t.fim(e);
  },
  suspensa: async function (base, e, mock) {
    var marcar = function (v) { return fetch(mock.url + "/api/dev/suspender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "com-missao@exemplo.com", suspensa: v }) }); };
    await marcar(true);
    var t = await abrir(base, "comunidade.html?c=ingles-diario", mock);
    await t.p.fill("#texto-post", "Li uma página.");
    await t.p.click("#btn-publicar");
    await t.p.waitForSelector("#aviso-suspensa[open]");
    await foto(t, "aviso-de-suspensao-com-o-caminho-390-claro");
    await t.p.click("#aviso-suspensa .link-decisoes");
    await t.p.waitForSelector("#parte-decisoes .parte-item").catch(function () { e.push("suspensa: a lista não abriu"); });
    if (await t.p.$("#aviso-suspensa[open]")) e.push("suspensa: a janela tampa a lista");
    await marcar(false);
    await t.fim(e);
  },
  avisos: async function (base, e, mock) {
    var t = await abrir(base, "comunidade.html?c=ingles-diario", mock, { conta: "autor" });
    await t.p.waitForSelector(".cartao-escondido");
    igual(e, "post escondido", await t.p.$eval(".cartao-escondido a.link-decisoes", function (a) { return [a.textContent, a.getAttribute("href"), a.getBoundingClientRect().height >= 44]; }).catch(function () { return "sem link"; }), ["Ver decisões sobre sua conta", "decisoes.html", true]);
    await t.p.$eval(".cartao-escondido", function (c) { c.scrollIntoView({ block: "center" }); });
    await foto(t, "post-escondido-com-o-caminho-390-claro");
    var comunidade = await t.p.evaluate(function () {
      return [false, true, undefined].map(function (pode) {
        var p = document.createElement("p");
        NexusDenunciar.pintarEscondida(p, { hidden: true, can_report: pode }, "Escondida.");
        return p.querySelectorAll("a").length;
      });
    });
    igual(e, "comunidade e maratona: só quem criou", comunidade, [1, 0, 0]);
    /* Escondida e em pausa, como o servidor responde a quem está dentro. */
    for (var x of [[false, 1], [true, 0]]) {
      var pode = x[0];
      await t.c.unroute(/\/api\/communities\/ingles-diario(\?|$)/);
      await t.c.route(/\/api\/communities\/ingles-diario(\?|$)/, async function (rota) {
        var j = await (await rota.fetch({ url: mock.url + "/api/communities/ingles-diario" })).json();
        Object.assign(j.community, { hidden: true, can_report: pode });
        Object.assign(j.access, { can_post_forum: false, post_code: "community_hidden", post_requirement: "Em conferência." });
        await rota.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: j });
      });
      await t.p.reload();
      await t.p.waitForSelector("#vista-feed:not([hidden])");
      await t.p.waitForLoadState("networkidle").catch(function () {});
      igual(e, "em pausa, can_report " + pode, await t.p.$$eval("#comunidade-escondida a.link-decisoes", function (l) { return l.length; }), x[1]);
    }
    await t.fim(e);
  }
};

var MUTANTES = [
  { nome: "envia sem a regra", caso: "equipeRegra", arquivo: "equipe.js", de: "confirmar.disabled = ligado || falta;", para: "confirmar.disabled = ligado;" },
  { nome: "sem a trava no confirmar", caso: "equipeRegra", arquivo: "equipe.js", de: ' || faltaRegra()) return;', para: ") return;" },
  { nome: "regra como texto", caso: "equipeRegra", arquivo: "equipe.js", de: "return marcada ? Number(marcada.value) : 0;", para: "return marcada ? marcada.value : 0;" },
  { nome: "não manda quantas viu ao suspender", caso: "equipePessoaNova", arquivo: "api.js", de: 'corpo.seen_reports = vistas;', para: "" },
  { nome: "409 sem aviso próprio", caso: "equipePessoaNova", arquivo: "equipe.js", de: 'resultado.status === 409 && acao.tipo === "suspender" && acao.alvo.tipo === "pessoa"', para: "false" },
  { nome: "«Apagar» desligado continua vermelho", caso: "equipeApagado", arquivo: "comunidade.css", de: ',\n.btn-perigo:disabled:not([aria-busy="true"]) {', para: " {" },
  { nome: "atalho não leva o foco", caso: "textos", arquivo: "decisoes.js", de: "titulo.focus({ preventScroll: true });", para: "" },
  { nome: "atalho em suspensão desfeita", caso: "desfeita", arquivo: "decisoes.js", de: "if (suspensa && !d.reverted_at) {", para: "if (suspensa) {" },
  { nome: "«Voltar» vai sempre a Ajustes", caso: "voltar", arquivo: "topo.js", de: "if (n) history.go(-n);", para: "if (false) history.go(-n);" },
  { nome: "guarda a escolha anterior", caso: "equipeOutras", arquivo: "equipe.js", de: "r.checked = false;", para: "" },
  { nome: "outra regra escrita", caso: "textos", arquivo: "motivo-textos.js", de: "perseguir", para: "assediar" },
  { nome: "from_report null vira afirmação", caso: "textos", arquivo: "decisoes.js", de: "d.from_report === false", para: "!d.from_report" },
  { nome: "comunidade removida", caso: "textos", arquivo: "decisoes.js", de: '(coisa.criada ? "escondid" : "removid")', para: '"removid"' },
  { nome: "pessoa com o nome", caso: "desconhecido", arquivo: "decisoes.js", de: 'frase.classList.add("parte-frase");', para: 'paragrafo(frase, r.username);' },
  { nome: "tipo novo quebra a lista", caso: "desconhecido", arquivo: "decisoes.js", de: "itemDoResultado, function () {}, true);", para: "itemDoResultado, function () {}, false);" },
  { nome: "404 vira erro", caso: "indisponivel", arquivo: "decisoes.js", de: "r.status === 404 || ", para: "" },
  { nome: "sem «Ver mais»", caso: "paginas", arquivo: "decisoes.js", de: "mais.hidden = proximo === null;", para: "mais.hidden = true;" },
  { nome: "fica depois de sair", caso: "saida", arquivo: "decisoes.js", de: 'window.addEventListener("pagehide", limpar);', para: "" },
  { nome: "sem caminho na suspensão", caso: "suspensa", arquivo: "api.js", de: "janela.insertBefore(decisoes, ajuda);", para: "" },
  { nome: "sem caminho no post", caso: "avisos", arquivo: "comunidade.js", de: "textos.appendChild(linkDecisoes());", para: "" },
  { nome: "quem criou fica sem caminho na pausa", caso: "avisos", arquivo: "comunidade.js", de: "aviso.append(linkDecisoes());", para: "" },
  { nome: "caminho para quem não criou", caso: "avisos", arquivo: "denunciar.js", de: "sim && item.can_report === false", para: "sim" }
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
  if (ler("sw.js").indexOf('CACHE = "nexus-v2-v139"') === -1) falhas.push("o cache não está em nexus-v2-v139");
  ['"./decisoes.html"', '"./decisoes.css"', '"./decisoes.js"', '"./motivo-textos.js"'].forEach(function (a) { if (ler("sw.js").indexOf(a) === -1) falhas.push("fora da lista do sw.js: " + a); });
  if (!/<meta name="robots" content="noindex">/.test(ler("decisoes.html"))) falhas.push("sem noindex");
  if (/innerHTML|style=|localStorage\.setItem/.test(ler("decisoes.js") + ler("motivo-textos.js"))) falhas.push("a tela não usa innerHTML, style nem grava no aparelho");
  /* As 4 regras são, palavra por palavra, as da tela de regras. */
  var daTela = (ler("regras.html").match(/<li><p>[^<]+<\/p>/g) || []).slice(0, 4).map(function (x) { return x.replace(/<[^>]+>/g, ""); });
  var janela = {};
  new Function("window", ler("motivo-textos.js"))(janela);
  if (JSON.stringify(daTela) !== JSON.stringify([1, 2, 3, 4].map(function (n) { return janela.NexusMotivo.REGRAS[n]; }))) falhas.push("as 4 regras não são as da tela de regras: " + JSON.stringify(daTela));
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
