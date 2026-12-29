/* Suspender conta (PR 116 do servidor; plano de moderação, parte 4).
   Equipe: «Suspender conta» em cada item denunciado, com confirmação e antes de
   apagar; «Contas suspensas» só com código, data e «Reverter».
   Pessoa: em cada tela que publica, conversa ou participa, o 403
   account_suspended abre a frase do servidor (um lugar só, em api.js), o que ela
   escreveu fica no campo e nenhum «Tente de novo» sobra na tela. Crise vem antes.
   Hoje, registro do dia e excluir a conta seguem. Mutantes têm de reprovar.
   Rode na raiz: node nexus-v2/dev/checar-suspender.js [--prints pasta] [--caso nome] */

var fs = require("fs");
var http = require("http");
var path = require("path");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
function arg(nome) { var i = process.argv.indexOf(nome); return i === -1 ? "" : process.argv[i + 1]; }
var PASTA = arg("--prints");
var SO = arg("--caso");
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var SITE = "";
var navegador = null;
var CODIGO = "A1B2-C3D4-E5F6";
var FRASE = "Sua conta está suspensa. Por enquanto, você não pode publicar, conversar nem participar com outras pessoas. Seu registro do dia e os contatos de ajuda continuam aqui. Se acha que foi um engano, escreva para nexusatendimento10@gmail.com com o código " + CODIGO + ".";

function ler(nome) { return fs.readFileSync(path.join(raiz, nome), "utf8").replace(/\r\n/g, "\n"); }
function igual(e, nome, veio, quer) {
  if (JSON.stringify(veio) !== JSON.stringify(quer)) e.push(nome + ": veio " + JSON.stringify(veio) + ", esperado " + JSON.stringify(quer));
}
function escutar(servidor) {
  return new Promise(function (pronto) { servidor.listen(0, "127.0.0.1", function () { pronto(servidor.address().port); }); });
}
function site() {
  return http.createServer(function (req, res) {
    var caminho = decodeURIComponent((req.url || "/").split("?")[0]);
    fs.readFile(path.join(raiz, "..", caminho), function (erro, dados) {
      if (erro || caminho.indexOf("/nexus-v2/") !== 0 || caminho.indexOf("..") !== -1) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": TIPOS[path.extname(caminho)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(dados);
    });
  });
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
function postar(url, corpo) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).then(function (r) { return r.json(); });
}

/* A pessoa entrou e a tela está aberta. o.suspensa: a conta já está suspensa. */
/* Suspender, esconder e apagar pedem a regra antes (checar-decisoes.js confere isso). */
async function marcarRegra(p) {
  var regra = await p.$('#regras-escolha:not([hidden]) input[value="2"]');
  if (regra) await regra.check();
}

async function confirmar(p) {
  await marcarRegra(p);
  await p.click("#btn-confirmar");
}

async function abrir(mock, o, mutante) {
  var email = (o.conta || "admin") + "@exemplo.com";
  var d = await postar(mock.url + "/api/users/login", { email: email, password: "123456" });
  if (o.suspensa) await postar(mock.url + "/api/dev/suspender", { email: email, suspensa: true });
  var c = await navegador.newContext({ viewport: { width: o.largura || 390, height: o.altura || 844 }, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: "block", reducedMotion: "reduce" });
  c.setDefaultTimeout(8000);
  var t = { c: c, pedidos: [], rede: true, cenario: null, erros: [], email: email };
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var u = new URL(q.url());
    if (q.method() !== "GET") t.pedidos.push(q.method() + " " + u.pathname + " " + (q.postData() || ""));
    if (!t.rede) return rota.abort();
    if (t.cenario !== null) { u.searchParams.delete("cenario"); if (t.cenario) u.searchParams.set("cenario", t.cenario); }
    if (t.espera && q.method() !== "GET") await new Promise(function (r) { setTimeout(r, t.espera); });
    try { await rota.fulfill({ response: await rota.fetch({ url: mock.url + u.pathname + u.search }) }); } catch (e) { await rota.abort().catch(function () {}); }
  });
  if (mutante) await c.route("**/nexus-v2/" + mutante.arquivo, function (rota) {
    return rota.fulfill({ contentType: TIPOS[path.extname(mutante.arquivo)], body: ler(mutante.arquivo).split(mutante.de).join(mutante.para) });
  });
  await c.addInitScript(function (s) { Object.keys(s).forEach(function (k) { if (!localStorage.getItem(k)) localStorage.setItem(k, s[k]); }); },
    { nexus_v2_token: d.token, nexus_v2_user: JSON.stringify({ username: d.user.username, email: d.user.email }), nexus_v2_tema: o.tema || "claro" });
  if (o.letra) await c.addInitScript(function (l) { document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = l; }); }, o.letra);
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push("erro na página: " + e.message); });
  t.texto = function (s) { return t.p.$eval(s, function (e) { return e.hidden ? "" : e.textContent.trim(); }); };
  t.foco = function () { return t.p.evaluate(function () { return document.activeElement.id || document.activeElement.textContent.trim(); }); };
  if (/MISSAO/.test(o.pagina || "")) {
    var missoes = await fetch(mock.url + "/api/missions", { headers: { Authorization: "Bearer " + d.token } }).then(function (r) { return r.json(); });
    o.pagina = o.pagina.replace("MISSAO", missoes[0].id);
  }
  await t.p.goto(SITE + (o.pagina || "equipe.html"));
  if (!o.pagina) {
    await t.p.waitForSelector("#vista-carregando", { state: "hidden" });
    if (await t.p.isVisible("#vista-lista")) await t.p.waitForFunction(function () { return document.querySelector("#denuncias-chat li, #chat-vazio:not([hidden]), #alerta-chat:not([hidden])"); });
  }
  /* Na equipe: abre a pergunta de uma ação do item. */
  t.perguntar = async function (chave, botao) {
    await t.p.click('[data-item="' + chave + '"] button:text-is("' + botao + '")');
    return (await t.texto("#pergunta")) + " " + (await t.texto("#explica")) + " [" + (await t.foco()) + "]";
  };
  t.contas = function () { return t.p.$$eval("#suspensas > li", function (l) { return l.map(function (i) { return i.innerText.replace(/\s*\n+\s*/g, " | "); }); }); };
  return t;
}

var CORPO = "Suspender a conta de quem escreveu? A pessoa não vai poder publicar, conversar nem participar com outras pessoas. O registro do dia e a ajuda continuam. Dá para reverter em “Contas suspensas”. [btn-cancelar]";
var ANTES = "Quer suspender a conta também? Cancele e suspenda primeiro. Depois de apagar, não dá mais por aqui.";
var ESCRITO = "Hoje li duas páginas.";

/* Cada tela que publica, conversa ou participa. campo: o que não pode sumir. */
var TELAS = {
  publicar: { conta: "com-missao", pagina: "comunidade.html?c=leitura", campo: "#texto-post", agir: "#btn-publicar" },
  comentar: { conta: "com-missao", pagina: "comunidade.html?c=leitura", preparar: async function (p) { await p.click('#posts .btn-comentarios, #posts .acoes-principais button >> nth=0'); }, campo: "#posts .comentario-formulario textarea, #posts textarea", agir: "#posts form button[type=submit]" },
  apoiar: { conta: "com-missao", pagina: "comunidade.html?c=leitura", agir: "#posts .btn-apoiar >> nth=0" },
  entrarNaComunidade: { conta: "com-missao", pagina: "comunidades.html?area=mente", agir: ".btn-entrar >> nth=0" },
  criarComunidade: { conta: "merito-ok", pagina: "criar-comunidade.html?cenario=com-merito", preparar: async function (p) { await p.click("#opcoes-area label >> nth=0"); }, campo: "#campo-nome", agir: "#btn-criar" },
  criarMaratona: { conta: "com-missao", pagina: "maratona.html?c=leitura&criar=1", preparar: async function (p) { await p.fill("#minimo-campo", "Ler uma página"); }, campo: "#nome-maratona-campo", agir: "#btn-criar" },
  entrarNaMaratona: { conta: "com-missao", pagina: "comunidade.html?c=leitura&cenario=maratona-convite", preparar: async function (p) { await p.click("#btn-maratona-entrar"); }, agir: "#btn-entrar-maratona" },
  conversar: { conta: "com-missao", pagina: "conversa.html?cenario=chat&missao=7", campo: "#campo-mensagem", agir: "#btn-enviar" },
  grandeIrmaoDaDupla: { conta: "gi-duo", pagina: "grande-irmao-duo.html?missao=MISSAO", campo: "#campo-pergunta", agir: '#campo-pergunta >> xpath=ancestor::form >> button[type=submit]' },
  convidar: { conta: "solo", pagina: "missao.html", agir: "#btn-duo" },
  aceitarConvite: { conta: "solo", pagina: "aceitar-convite.html#t=" + "A".repeat(43), agir: "#btn-aceitar" },
  trocarDesenho: { conta: "solo", pagina: "perfil.html", preparar: async function (p) { await p.click("#opcoes label >> nth=1"); }, agir: "#btn-salvar" },
  mudarDias: { conta: "mudar-dias-duo", pagina: "missao.html", preparar: async function (p) { await p.click("#btn-mudar-dias"); for (var n = 1; n <= 7; n++) await p.locator('#dias-grade input[value="' + n + '"]').setChecked(n > 2); await p.click("#btn-dias-continuar"); }, agir: "#btn-dias-salvar" }
};

var CASOS = {
  equipeSuspende: async function (abre, e) {
    var t = await abre({});
    igual(e, "vazio", await t.texto("#suspensas-vazio"), "Nenhuma conta suspensa.");
    igual(e, "todo item tem o botão", await t.p.$$eval("#escondidos > li, #denuncias-chat > li", function (l) { return l.every(function (i) { var b = i.querySelector(".escondido-suspender button"); return b && b.textContent === "Suspender conta" && b.getBoundingClientRect().height >= 48; }); }), true);
    igual(e, "pergunta", await t.perguntar("post-21", "Suspender conta"), CORPO);
    igual(e, "sem o lembrete de apagar", await t.texto("#explica-antes"), "");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="post-21"] .escondido-suspender .alerta');
    var frase = "Conta suspensa. Código 9F3A-61C0-7B2E. Falta decidir este item.";
    igual(e, "resposta no item", await t.texto('[data-item="post-21"] .escondido-suspender'), frase);
    igual(e, "foco na resposta", await t.foco(), frase);
    igual(e, "o item continua na lista", await t.p.isVisible('[data-item="post-21"]'), true);
    igual(e, "a mesma pessoa em outro item", [await t.perguntar("comentario-31", "Suspender conta"), await confirmar(t.p), await t.p.waitForSelector('[data-item="comentario-31"] .escondido-suspender .alerta') && await t.texto('[data-item="comentario-31"] .escondido-suspender')], [CORPO, null, "Esta conta já estava suspensa. Código 9F3A-61C0-7B2E. Falta decidir este item."]);
    await t.perguntar("chat-1", "Suspender conta");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="chat-1"] .escondido-suspender .alerta');
    var lista = await t.contas();
    igual(e, "duas contas, sem repetir", lista.length, 2);
    if (!/^C0DE-0000-0001 \| Suspensa em \d+ de \S+ de \d{4} \| Reverter$/.test(lista[0])) e.push("linha da conta: " + lista[0]);
    await t.perguntar("post-21", "Apagar");
    igual(e, "já suspensa: apagar sem o lembrete", await t.texto("#explica-antes"), "");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="post-21"]', { state: "detached" });
    await t.perguntar("post-22", "Apagar");
    igual(e, "não suspensa: apagar lembra", await t.texto("#explica-antes"), ANTES);
    await t.p.click("#btn-cancelar");
    igual(e, "pedidos", t.pedidos, ['POST /api/users/admin/suspensions {"kind":"post","id":21,"rule":2}', 'POST /api/users/admin/suspensions {"kind":"comment","id":31,"rule":2}', 'POST /api/users/admin/suspensions {"kind":"message_report","id":1,"rule":2}', 'DELETE /api/communities/admin/posts/21 {"rule":2}']);
    if (/conta_teste|user_id/.test(await t.p.textContent("body"))) e.push("apareceu o nome de alguém");
  },
  equipeReverte: async function (abre, e) {
    var t = await abre({ pagina: "equipe.html?cenario=equipe-suspensas" });
    await t.p.waitForSelector("#suspensas li");
    /* 23h30 em UTC, 20/12: em Lisboa (inverno) é o mesmo dia. */
    igual(e, "lista", await t.contas(), ["4D21-8E07-AA95 | Suspensa em 20 de dezembro de 2026 | Reverter"]);
    igual(e, "pergunta", await t.perguntar("suspensa-4D21-8E07-AA95", "Reverter"), "Reverter a suspensão? A conta 4D21-8E07-AA95 volta a publicar, conversar e participar. O que foi apagado não volta. [btn-cancelar]");
    t.espera = 300;
    await marcarRegra(t.p); await t.p.dblclick("#btn-confirmar");
    await t.p.waitForSelector("#status-suspensas:not([hidden])");
    igual(e, "feito", [await t.texto("#status-suspensas"), await t.foco(), await t.contas(), await t.texto("#suspensas-vazio")], ["Suspensão revertida.", "status-suspensas", [], "Nenhuma conta suspensa."]);
    igual(e, "um pedido só", t.pedidos, ["DELETE /api/users/admin/suspensions/4D21-8E07-AA95 "]);
  },
  equipeJaRevertida: async function (abre, e) {
    var t = await abre({ pagina: "equipe.html?cenario=equipe-suspensas" });
    await t.p.waitForSelector("#suspensas li");
    var outra = await abre({ pagina: "equipe.html?cenario=equipe-suspensas" });
    await outra.p.waitForSelector("#suspensas li");
    await outra.perguntar("suspensa-4D21-8E07-AA95", "Reverter");
    await confirmar(outra.p);
    await outra.p.waitForSelector("#suspensas li", { state: "detached" });
    await t.perguntar("suspensa-4D21-8E07-AA95", "Reverter");
    await confirmar(t.p);
    await t.p.waitForSelector("#status-suspensas:not([hidden])");
    igual(e, "a lista mudou", [await t.texto("#status-suspensas"), await t.contas()], ["A lista mudou. Confira de novo antes de decidir.", []]);
  },
  equipeFalhas: async function (abre, e) {
    var t = await abre({});
    await t.perguntar("post-21", "Suspender conta");
    t.rede = false;
    await confirmar(t.p);
    await t.p.waitForSelector("#alerta-acao:not([hidden])");
    igual(e, "sem internet", await t.texto("#alerta-acao"), "Sem internet. Nada mudou. Tente de novo quando a conexão voltar.");
    t.rede = true;
    t.cenario = "equipe-erro-acao";
    await confirmar(t.p);
    await t.p.waitForFunction(function () { return /concluir/.test(document.getElementById("alerta-acao").textContent); });
    t.cenario = "equipe-suspender-admin";
    await confirmar(t.p);
    await t.p.waitForFunction(function () { return /equipe/.test(document.getElementById("alerta-acao").textContent); });
    igual(e, "conta da equipe", [await t.texto("#alerta-acao"), await t.p.isVisible("#vista-lista")], ["A conta da equipe não pode ser suspensa.", true]);
    t.cenario = "equipe-suspender-sem-conta";
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="post-21"] .escondido-suspender .alerta');
    igual(e, "quem escreveu saiu", await t.texto('[data-item="post-21"] .escondido-suspender'), "Não há mais conta para suspender. Falta decidir este item.");
    igual(e, "nada foi suspenso", await t.contas(), []);
  },
  equipeSemSuspender: async function (abre, e) {
    for (var x of [["equipe-antigo", false, ""], ["equipe-suspender-503", true, "Suspender ainda não está disponível. Tente mais tarde."], ["equipe-suspender-erro", true, "Não foi possível carregar as contas suspensas. Abra esta tela de novo."]]) {
      var t = await abre({ pagina: "equipe.html?cenario=" + x[0] });
      await t.p.waitForSelector("#escondidos li");
      igual(e, x[0], [await t.p.isVisible("#secao-suspensas"), x[1] ? await t.texto("#alerta-suspensas") : "", await t.texto("#suspensas-vazio"), await t.p.$$eval(".escondido-suspender", function (l) { return l.length; })], [x[1], x[2], "", 0]);
      await t.perguntar("post-21", "Apagar");
      igual(e, x[0] + ": apagar não fala de suspender", await t.texto("#explica-antes"), "");
    }
  },
  equipeEstreita: async function (abre, e) {
    var t = await abre({ pagina: "equipe.html?cenario=equipe-suspensas", largura: 320, altura: 568, letra: "200%" });
    await t.p.waitForSelector("#suspensas li");
    await t.perguntar("post-21", "Suspender conta");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="post-21"] .escondido-suspender .alerta');
    igual(e, "cabe a 200%", await t.p.evaluate(function () {
      return [document.documentElement.scrollWidth <= innerWidth, Array.from(document.querySelectorAll("#conteudo *")).filter(function (x) { var r = x.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length];
    }), [true, 0]);
  },
  criseAntes: async function (abre, e) {
    var t = await abre({ conta: "com-missao", suspensa: true, pagina: "comunidade.html?c=leitura" });
    await t.p.fill("#texto-post", "não aguento mais viver");
    await t.p.click("#btn-publicar");
    await t.p.waitForURL(/crise\.html/);
    igual(e, "a janela da suspensão não aparece", await t.p.$("#aviso-suspensa"), null);
  },
  oAppContinua: async function (abre, e) {
    var t = await abre({ conta: "nao-registrado", suspensa: true, pagina: "hoje.html" });
    await t.p.waitForSelector('a[href*="checkin.html"]:visible');
    igual(e, "Hoje sem janela", await t.p.$("#aviso-suspensa"), null);
    igual(e, "ajuda à vista", await t.p.isVisible("#link-ajuda"), true);
    await t.p.goto(SITE + "checkin.html");
    await t.p.waitForSelector("#btn-registrar", { state: "visible" });
    await t.p.click('button:text-is("Consegui começar")');
    await t.p.click("#btn-registrar");
    await t.p.waitForURL(/hoje\.html/);
    igual(e, "registro foi", t.pedidos.some(function (x) { return x.indexOf("POST /api/checkins ") === 0; }), true);
    igual(e, "registro sem janela", await t.p.$("#aviso-suspensa"), null);
    await t.p.goto(SITE + "meus-dados.html");
    await t.p.click("#btn-excluir");
    await t.p.fill("#senha-excluir", "123456");
    await t.p.click("#form-excluir button[type=submit]");
    await t.p.waitForURL(/conta-excluida/);
  },
  janela: async function (abre, e) {
    for (var o of [{ largura: 320, altura: 568, letra: "200%" }, { largura: 320, altura: 568, letra: "200%", tema: "escuro" }]) {
      var t = await abre(Object.assign({ conta: "com-missao", suspensa: true, pagina: "comunidade.html?c=leitura" }, o));
      await t.p.fill("#texto-post", ESCRITO);
      await t.p.press("#btn-publicar", "Enter");
      await t.p.waitForSelector("#aviso-suspensa[open]");
      igual(e, "medidas", await t.p.evaluate(function () {
        var j = document.getElementById("aviso-suspensa");
        var r = j.getBoundingClientRect();
        return [j.scrollTop, j.scrollWidth <= j.clientWidth, r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, Array.from(j.querySelectorAll(".btn")).every(function (b) { return b.getBoundingClientRect().height >= 48; }), j.querySelector("a[href^='crise.html']") !== null && j.querySelector("a.link-decisoes").getAttribute("href").indexOf("decisoes.html") === 0, document.activeElement.id];
      }), [0, true, true, true, true, "btn-suspensa-entendi"]);
      await t.p.keyboard.press("Escape");
      await t.p.waitForFunction(function () { return document.activeElement !== document.body; });
      igual(e, "Esc fecha e o foco volta", [await t.p.isVisible("#aviso-suspensa"), await t.foco()], [false, "btn-publicar"]);
      /* De novo: uma janela só, a mesma. */
      await t.p.press("#btn-publicar", "Enter");
      await t.p.waitForSelector("#aviso-suspensa[open]");
      igual(e, "uma janela", await t.p.$$eval("#aviso-suspensa", function (l) { return l.length; }), 1);
    }
  },
  fraseComoTexto: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura" });
    await t.c.route(/\/posts(\?|$)/, function (rota) {
      if (rota.request().method() !== "POST") return rota.fallback();
      return rota.fulfill({ status: 403, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: JSON.stringify({ code: "account_suspended", error: "<b>x</b>" }) });
    });
    await t.p.fill("#texto-post", ESCRITO);
    await t.p.click("#btn-publicar");
    await t.p.waitForSelector("#aviso-suspensa[open]");
    igual(e, "como texto", await t.texto("#aviso-suspensa-texto"), "<b>x</b>");
  }
};

Object.keys(TELAS).forEach(function (nome) {
  var tela = TELAS[nome];
  CASOS[nome] = async function (abre, e) {
    var t = await abre({ conta: tela.conta, suspensa: true, pagina: tela.pagina });
    if (tela.preparar) await tela.preparar(t.p);
    if (tela.campo) await t.p.fill(tela.campo, ESCRITO);
    var alertas = function () {
      return t.p.$$eval('.alerta, [role="alert"], #aviso-convite', function (l) { return l.filter(function (x) { return x.checkVisibility() && x.textContent.trim(); }).map(function (x) { return x.textContent.trim(); }); });
    };
    var antes = await alertas();
    await t.p.click(tela.agir);
    await t.p.waitForSelector("#aviso-suspensa[open]");
    igual(e, "a frase do servidor", await t.texto("#aviso-suspensa-texto"), FRASE);
    if (PASTA) await t.p.screenshot({ path: path.join(PASTA, "suspensa-" + nome + ".png") });
    await t.p.click("#btn-suspensa-entendi");
    igual(e, "nenhum «Tente de novo» sobra", await alertas(), antes);
    igual(e, "o botão continua lá", await t.p.isVisible(tela.agir) && await t.p.isEnabled(tela.agir), true);
    if (tela.campo) igual(e, "o que escreveu fica", await t.p.inputValue(tela.campo), ESCRITO);
    /* Suspensão revertida: a mesma tela volta a funcionar, sem recarregar. */
    await postar(t.mock + "/api/dev/suspender", { email: t.email, suspensa: false });
    await t.p.click(tela.agir);
    await t.p.waitForTimeout(400);
    igual(e, "revertida: sem janela", await t.p.isVisible("#aviso-suspensa"), false);
  };
});

/* --prints: a equipe em vários momentos, com a janela da altura da página. */
async function printsDaEquipe() {
  for (var x of [["claro-390", {}], ["escuro-390", { tema: "escuro" }], ["claro-320-a-200", { largura: 320, letra: "200%" }]]) {
    var mock = await subirMock();
    var t = await abrir(mock, Object.assign({ pagina: "equipe.html?cenario=equipe-suspensas", altura: 640 }, x[1]));
    await t.p.waitForSelector("#suspensas li");
    await t.perguntar("post-21", "Suspender conta");
    await t.p.screenshot({ path: path.join(PASTA, "equipe-suspender-pergunta-" + x[0] + ".png") });
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="post-21"] .escondido-suspender .alerta');
    await t.p.setViewportSize({ width: x[1].largura || 390, height: await t.p.evaluate(function () { return document.documentElement.scrollHeight; }) });
    await t.p.screenshot({ path: path.join(PASTA, "equipe-suspensa-" + x[0] + ".png") });
    await t.c.close();
    mock.parar();
  }
}

async function rodarCaso(nome, mutante) {
  var e = [];
  var mock = await subirMock();
  var abertas = [];
  try {
    await CASOS[nome](async function (o) { var t = await abrir(mock, o, mutante); t.mock = mock.url; abertas.push(t); return t; }, e);
    abertas.forEach(function (t) { e.push.apply(e, t.erros); });
  } catch (erro) { e.push("PAROU: " + String(erro.message).split("\n").slice(0, 3).join(" ")); }
  for (var t of abertas) await t.c.close().catch(function () {});
  mock.parar();
  return e;
}

var MUTANTES = [
  { nome: "suspensa: sem a janela", caso: "publicar", arquivo: "api.js", de: "    nexusAvisarSuspensa(erro);\n", para: "", parou: true },
  { nome: "suspensa: fica o «Tente de novo»", caso: "criarComunidade", arquivo: "api.js", de: "if (!ja) el.hidden = true;", para: "" },
  { nome: "suspensa: some o formulário de publicar", caso: "publicar", arquivo: "comunidade.js", de: "  if (resultado.contaSuspensa) return;\n", para: "" },
  { nome: "suspensa: o convite se perde", caso: "aceitarConvite", arquivo: "aceitar-convite.js", de: "  if (res.contaSuspensa) return;\n", para: "" },
  { nome: "suspensa: convidar diz para tentar", caso: "convidar", arquivo: "missao.js", de: " || resultado.contaSuspensa", para: "" },
  { nome: "suspensa: frase como HTML", caso: "fraseComoTexto", arquivo: "api.js", de: 'document.getElementById("aviso-suspensa-texto").textContent', para: 'document.getElementById("aviso-suspensa-texto").innerHTML' },
  { nome: "suspensa: foco não volta", caso: "janela", arquivo: "api.js", de: "volta.focus({ preventScroll: true });", para: "", parou: true },
  { nome: "suspensa: abre rolada", caso: "janela", arquivo: "api.js", de: "  janela.scrollTop = 0;", para: "" },
  { nome: "equipe: item sai ao suspender", caso: "equipeSuspende", arquivo: "equipe.js", de: "linha.replaceChildren(aviso);", para: "item.remove();", parou: true },
  { nome: "equipe: tipo errado na rota", caso: "equipeSuspende", arquivo: "equipe.js", de: 'comentario: "comment"', para: 'comentario: "post"' },
  { nome: "equipe: não lembra antes de apagar", caso: "equipeSuspende", arquivo: "equipe.js", de: 'hidden = !(tipo === "apagar" &&', para: "hidden = !(false &&" },
  { nome: "equipe: lembra mesmo já suspensa", caso: "equipeSuspende", arquivo: "equipe.js", de: ' && item.querySelector(".escondido-suspender button")', para: "" },
  { nome: "equipe: repete a conta na lista", caso: "equipeSuspende", arquivo: "equipe.js", de: 'codigo && !itemNaTela("suspensa-" + codigo)', para: "codigo" },
  { nome: "equipe: botão sem a rota", caso: "equipeSemSuspender", arquivo: "equipe.js", de: "podeSuspender = !!contas;", para: "podeSuspender = true;" },
  { nome: "equipe: conta da equipe fecha a tela", caso: "equipeFalhas", arquivo: "equipe.js", de: 'resultado.dados.code === "admin_account"', para: "false", parou: true },
  { nome: "equipe: 200 sem confirmar", caso: "equipeReverte", arquivo: "equipe.js", de: 'if (tipo === "reverter") return "reverted";', para: "", parou: true }
];

(async function () {
  var falhas = [];
  var pw = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].some(function (n) { try { pw = require(n); return true; } catch (e) { return false; } });
  if (!pw) { console.error("FALHOU: Playwright não encontrado"); process.exit(1); }
  if (PASTA) fs.mkdirSync(PASTA, { recursive: true });
  if (ler("sw.js").indexOf('CACHE = "nexus-v2-v139"') === -1) falhas.push("o cache não está em nexus-v2-v139");
  ["api.js", "equipe.js", "equipe.html"].forEach(function (a) { if (/innerHTML|style=/.test(ler(a))) falhas.push(a + ": nada de innerHTML nem estilo na página"); });
  var s = site();
  SITE = "http://127.0.0.1:" + (await escutar(s)) + "/nexus-v2/";
  navegador = await pw.chromium.launch({ headless: true, args: ["--no-sandbox"], executablePath: process.env.NEXUS_CHROME || undefined });
  var tarefas = Object.keys(CASOS).filter(function (n) { return !SO || n === SO; }).map(function (nome) {
    return async function () { var veio = await rodarCaso(nome); veio.forEach(function (f) { falhas.push(nome + ": " + f); }); };
  }).concat(MUTANTES.filter(function (m) { return !PASTA && (!SO || m.caso === SO); }).map(function (m) {
    return async function () {
      if (ler(m.arquivo).split(m.de).length < 2) return falhas.push("mutante sem alvo: " + m.nome);
      var veio = await rodarCaso(m.caso, m);
      if (!veio.length) falhas.push("mutante passou: " + m.nome);
      /* Só conta quem reprovou pela conferência, ou quem se espera que pare. */
      else if (!m.parou && veio.every(function (f) { return f.indexOf("PAROU") === 0; })) falhas.push("mutante só parou o teste: " + m.nome + " (" + veio[0] + ")");
    };
  }));
  /* Três por vez, cada um com o seu mock. */
  await Promise.all([0, 1, 2].map(async function () { while (tarefas.length) await tarefas.shift()(); }));
  if (PASTA) await printsDaEquipe();
  await navegador.close();
  s.close();
  if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("ok: " + Object.keys(CASOS).length + " casos e " + MUTANTES.length + " mutantes");
})();
