/* Denunciar e bloquear comunidade criada, maratona e pessoa (PRs 117 e 118 do
   servidor; plano de moderação, parte 5).
   Pessoa: o «⋯» só aparece com can_report (ou person_ref no ranking); manda o
   lugar onde viu, nunca o número de alguém; erro, sem internet, dois toques,
   crise, foco e 320 px a 200%. Escondida: aviso, e o registro do dia continua.
   Equipe: os três tipos na fila, «Perigoso» primeiro, com ignorar, esconder,
   restaurar e suspender. Mutantes têm de reprovar.
   Rode na raiz: node nexus-v2/dev/checar-denunciar.js [--prints pasta] [--caso nome] */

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
  var t = { c: c, pedidos: [], leituras: 0, rede: true, cenario: null, erros: [], email: email };
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var u = new URL(q.url());
    if (q.method() !== "GET") t.pedidos.push(q.method() + " " + u.pathname + " " + (q.postData() || ""));
    if (u.pathname === "/api/content-reports/admin") t.leituras += 1;
    if (!t.rede) return rota.abort();
    if (t.cenario !== null) { u.searchParams.delete("cenario"); if (t.cenario) u.searchParams.set("cenario", t.cenario); }
    if (t.espera && q.method() !== "GET") await new Promise(function (r) { setTimeout(r, t.espera); });
    try { await rota.fulfill({ response: await rota.fetch({ url: mock.url + u.pathname + u.search }) }); } catch (e) { await rota.abort().catch(function () {}); }
  });
  if (mutante) await c.route("**/nexus-v2/" + mutante.arquivo, function (rota) {
    return rota.fulfill({ contentType: TIPOS[path.extname(mutante.arquivo)], body: [[mutante.de, mutante.para]].concat(mutante.mais || []).reduce(function (s, m) { return s.split(m[0]).join(m[1]); }, ler(mutante.arquivo)) });
  });
  await c.addInitScript(function (s) { Object.keys(s).forEach(function (k) { if (!localStorage.getItem(k)) localStorage.setItem(k, s[k]); }); },
    { nexus_v2_token: d.token, nexus_v2_user: JSON.stringify({ username: d.user.username, email: d.user.email }), nexus_v2_tema: o.tema || "claro" });
  if (o.letra) await c.addInitScript(function (l) { document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = l; }); }, o.letra);
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push("erro na página: " + e.message); });
  t.texto = function (s) { return t.p.$eval(s, function (e) { return e.hidden ? "" : e.textContent.trim(); }); };
  t.foco = function () { return t.p.evaluate(function () { return document.activeElement.id || document.activeElement.textContent.trim(); }); };
  /* Só do mock: a maratona de exemplo nasce quando a lista é lida. */
  if (/^maratona/.test(o.pagina || "")) o.aquecer = "/api/community-missions/leitura";
  if (o.aquecer) await fetch(mock.url + o.aquecer, { headers: { Authorization: "Bearer " + d.token } });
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
  /* Na folha de denúncia: escolhe o motivo, escreve e envia. */
  t.enviar = async function (motivo, texto) {
    await t.p.click('#folha-alvo label:has(input[value="' + motivo + '"])');
    if (texto) await t.p.fill("#detalhes-alvo", texto);
    await t.p.click("#btn-enviar-alvo");
  };
  t.menu = function () { return t.p.$$eval("#menu-alvo button", function (l) { return l.map(function (b) { return b.textContent; }); }); };
  t.contas = function () { return t.p.$$eval("#suspensas > li", function (l) { return l.map(function (i) { return i.innerText.replace(/\s*\n+\s*/g, " | "); }); }); };
  return t;
}

var COM = "comunidade.html?c=ingles-diario";
var OK = "Recebemos sua denúncia. Obrigado por avisar.";
var BLOQUEOU = "Pronto. Vocês deixam de ver os posts e comentários um do outro. Para desfazer, vá em Ajustes, Pessoas bloqueadas.";
var PAUSADA = "Esta comunidade está em conferência pela equipe do Nexus. Por enquanto, não dá para publicar, comentar nem criar maratona. Você continua podendo ler, registrar o dia e sair.";
var CRIOU = "Vocês deixam de ver os posts e comentários um do outro. As comunidades e maratonas dessa pessoa saem das suas listas, mas ela ainda pode ver as que você criou. Nas que você já participa, só se entra pelo link. Dá para desfazer em Ajustes, Pessoas bloqueadas.";
var MAIS_COM = "#mais-comunidade button";
var MAIS_MAR = "#mais-maratona button";

/* Onde o «⋯» novo aparece: { página, botão, pedido de denúncia, pedido de quem criou }. */
var ALVOS = {
  comunidade: { pagina: COM, mais: MAIS_COM, menu: ["Denunciar esta comunidade", "Denunciar quem criou", "Bloquear quem criou", "Agora não"], corpo: { kind: "community", id: 1 }, quem: { from: "community", id: 1 } },
  maratonaNaComunidade: { pagina: "comunidade.html?c=leitura", mais: MAIS_MAR, menu: ["Denunciar esta maratona", "Denunciar quem criou", "Bloquear quem criou", "Agora não"], corpo: { kind: "community_mission", id: 1 }, quem: { from: "community_mission", id: 1 } },
  maratona: { pagina: "maratona.html?c=leitura&m=1", mais: MAIS_MAR, aquecer: "/api/community-missions/leitura", menu: ["Denunciar esta maratona", "Denunciar quem criou", "Bloquear quem criou", "Agora não"], corpo: { kind: "community_mission", id: 1 }, quem: { from: "community_mission", id: 1 } }
};

var CASOS = {
  ranking: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: "merito.html?c=leitura" });
    await t.p.waitForSelector("#lista-ranking .btn-mais");
    var nomes = await t.p.$$eval("#lista-ranking li", function (l) { return l.map(function (i) { return [i.querySelector(".ranking-nome").textContent, (i.querySelector(".btn-mais") || { getAttribute: function () { return ""; } }).getAttribute("aria-label")]; }); });
    igual(e, "cada pessoa com o seu «⋯»", nomes.every(function (n) { return n[1] === "Mais opções de " + n[0]; }), true);
    await t.p.click("#lista-ranking li:nth-child(2) .btn-mais");
    igual(e, "menu", await t.menu(), ["Denunciar esta pessoa", "Bloquear esta pessoa", "Agora não"]);
    await t.p.click('#menu-alvo button:text-is("Denunciar esta pessoa")');
    igual(e, "título", await t.texto("#titulo-alvo"), "Denunciar esta pessoa");
    igual(e, "sem motivo não envia", await t.p.isEnabled("#btn-enviar-alvo"), false);
    await t.enviar("ofensa", "  O nome ofende.  ");
    await t.p.waitForSelector(".alvo-feito");
    igual(e, "feito, com o foco", [await t.texto("#lista-ranking li:nth-child(2) .alvo-feito"), await t.foco()], [OK, OK]);
    await t.p.click("#lista-ranking li:nth-child(2) .btn-mais");
    await t.p.click('#menu-alvo button:text-is("Bloquear esta pessoa")');
    igual(e, "confirmação", [await t.texto("#titulo-bloquear-alvo"), /denuncie antes de bloquear\.$/.test(await t.texto("#texto-bloquear-alvo")), await t.foco()], ["Bloquear esta pessoa?", true, "btn-bloquear-alvo-cancelar"]);
    await t.p.click("#btn-bloquear-alvo");
    await t.p.waitForSelector("#aviso-bloqueio:not([hidden])");
    igual(e, "a lista voltou sem a pessoa", [await t.texto("#aviso-bloqueio"), await t.foco(), (await t.p.$$eval(".ranking-nome", function (l) { return l.map(function (x) { return x.textContent; }); })).indexOf(nomes[1][0])], [BLOQUEOU, "aviso-bloqueio", -1]);
    igual(e, "pedidos: o código do lugar, nunca um número de pessoa", t.pedidos, [
      'POST /api/content-reports {"kind":"person","from":"ranking","id":"abcdef0123456789abcdef01","community":"leitura","reason":"ofensa","details":"O nome ofende."}',
      'POST /api/content-reports/block {"from":"ranking","id":"abcdef0123456789abcdef01","community":"leitura"}'
    ]);
  },
  noPost: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura" });
    await t.p.waitForSelector('#posts .post:not([data-post="50"])');
    var post = await t.p.$eval('#posts .post:not([data-post="50"])', function (x) { return x.dataset.post; });
    await t.p.click('#posts [data-post="' + post + '"] .btn-mais');
    igual(e, "menu do post", await t.p.$$eval("#folha-mais button", function (l) { return l.filter(function (b) { return b.checkVisibility(); }).map(function (b) { return b.textContent; }); }), ["Compartilhar", "Denunciar", "Denunciar esta pessoa", "Bloquear esta pessoa", "Agora não"]);
    await t.p.click("#btn-mais-pessoa");
    await t.enviar("outro");
    await t.p.waitForSelector(".alvo-feito");
    await t.p.click('#posts [data-post="50"] .btn-mais');
    igual(e, "no próprio post, só compartilhar", await t.p.$$eval("#folha-mais button", function (l) { return l.filter(function (b) { return b.checkVisibility(); }).map(function (b) { return b.textContent; }); }), ["Compartilhar", "Agora não"]);
    await t.p.click("#btn-mais-fechar");
    await t.p.click("#posts .acoes-principais button >> nth=0");
    await t.p.waitForSelector("#posts .comentario:has(.btn-mais)");
    var c = t.p.locator("#posts .comentario:has(.btn-mais)").first();
    var id = await c.getAttribute("data-comment");
    await c.locator(".comentario-texto").click({ button: "right" });
    await t.p.click("#btn-mais-pessoa");
    await t.enviar("spam");
    await t.p.waitForSelector(".comentario .alvo-feito");
    igual(e, "pedidos", t.pedidos, ['POST /api/content-reports {"kind":"person","from":"post","id":' + post + ',"reason":"outro"}', 'POST /api/content-reports {"kind":"person","from":"comment","id":' + id + ',"reason":"spam"}']);
  },
  naoAparece: async function (abre, e) {
    /* Do Nexus: sem «⋯» na comunidade. */
    var t = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura" });
    await t.p.waitForSelector("#vista-feed:not([hidden])");
    igual(e, "comunidade da casa", await t.p.$$eval(MAIS_COM, function (l) { return l.length; }), 0);
    /* Servidor antigo: nada novo em lugar nenhum. */
    for (var pag of [COM + "&cenario=denuncia-antiga", "comunidade.html?c=leitura&cenario=denuncia-antiga", "maratona.html?c=leitura&m=1&cenario=denuncia-antiga", "merito.html?c=leitura&cenario=denuncia-antiga"]) {
      var v = await abre({ conta: "com-missao", pagina: pag });
      await v.p.waitForSelector("#vista-feed:not([hidden]), #vista-detalhe:not([hidden]), #lista-ranking li");
      igual(e, "antigo " + pag, await v.p.$$eval(".btn-mais-linha", function (l) { return l.length; }), 0);
      if (/^comunidade/.test(pag)) {
        await v.p.click('#posts .post:not([data-post="50"]) .btn-mais');
        igual(e, "antigo: menu do post sem pessoa", await v.p.isVisible("#btn-mais-pessoa"), false);
        igual(e, "antigo: denunciar o post continua", await v.p.isVisible("#btn-mais-denunciar"), true);
      }
    }
  },
  /* Só teclado: o «⋯» do comentário, a folha certa e o foco de volta. */
  teclado: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura" });
    await t.p.waitForSelector("#posts .btn-comentarios");
    await t.p.click("#posts .btn-comentarios >> nth=0");
    var c = t.p.locator("#posts .comentario:has(.btn-mais)").nth(1);
    await c.waitFor();
    var id = await c.getAttribute("data-comment");
    var nome = await c.locator(".comentario-autor").textContent();
    var mais = c.locator(".btn-mais");
    igual(e, "um «⋯», com o apelido e 44 px", [await c.locator(".btn-mais").count(), await mais.getAttribute("aria-label"), await mais.evaluate(function (b) { var r = b.getBoundingClientRect(); return [r.width >= 44, r.height >= 44]; })], [1, "Mais opções do comentário de " + nome, [true, true]]);
    igual(e, "rodapé só com «Apoiar»", await c.locator(".comentario-rodape button").evaluateAll(function (l) { return l.map(function (b) { return b.className.indexOf("btn-apoiar") !== -1; }); }), [true]);
    var noMais = function () { return t.p.evaluate(function (i) { var a = document.activeElement; return a.classList.contains("btn-mais") && a.closest(".comentario").dataset.comment === i; }, id); };
    var folha = function () { return t.p.$$eval("#folha-mais button", function (l) { return l.filter(function (b) { return b.checkVisibility(); }).map(function (b) { return b.textContent; }); }); };
    /* Tab a partir do «Apoiar» do comentário de cima chega ao «⋯» deste. */
    await t.p.locator("#posts .comentario:has(.btn-mais)").first().locator(".btn-apoiar-comentario").focus();
    await t.p.keyboard.press("Tab");
    igual(e, "Tab chega ao «⋯»", await noMais(), true);
    await t.p.keyboard.press("Enter");
    igual(e, "a folha do comentário", await folha(), ["Denunciar", "Denunciar esta pessoa", "Bloquear esta pessoa", "Agora não"]);
    await t.p.keyboard.press("Escape");
    await t.p.locator("#folha-mais").waitFor({ state: "hidden" });
    igual(e, "Esc volta ao «⋯»", await noMais(), true);
    await t.p.keyboard.press("Enter");
    await t.p.click("#btn-mais-fechar");
    igual(e, "«Agora não» volta ao «⋯»", await noMais(), true);
    await t.p.keyboard.press("Enter");
    await t.p.click("#btn-mais-denunciar");
    await t.p.click("#btn-cancelar-denuncia");
    igual(e, "cancelar a denúncia volta ao «⋯»", await noMais(), true);
    await t.p.keyboard.press("Enter");
    await t.p.click("#btn-mais-bloquear");
    await t.p.click("#btn-bloquear-cancelar");
    await t.p.waitForTimeout(100);
    igual(e, "cancelar o bloqueio volta ao «⋯»", await noMais(), true);
    await t.p.keyboard.press("Enter");
    await t.p.click("#btn-mais-denunciar");
    await t.p.locator('#folha-denuncia input[name="motivo"]').first().check();
    var motivo = await t.p.locator('#folha-denuncia input[name="motivo"]').first().getAttribute("value");
    await t.p.click("#btn-enviar-denuncia");
    await t.p.waitForSelector(".comentario .post-denunciado");
    var pedido = t.pedidos[t.pedidos.length - 1];
    igual(e, "a denúncia é deste comentário", [new RegExp("/comments/" + id + "/report ").test(pedido), pedido.indexOf('"' + motivo + '"') !== -1, await c.locator(".post-denunciado").count()], [true, true, 1]);
    await mais.click();
    await t.p.click("#btn-mais-pessoa");
    igual(e, "abre a folha da pessoa", await t.texto("#titulo-alvo"), "Denunciar esta pessoa");
    await t.p.keyboard.press("Escape");
    await t.p.waitForFunction(function () { return document.activeElement.classList.contains("btn-mais"); });
    igual(e, "Esc volta ao «⋯» (pessoa)", await noMais(), true);
    await mais.click();
    await t.p.click("#btn-mais-pessoa");
    await t.enviar("perigoso");
    await t.p.waitForSelector(".comentario .alvo-feito");
    igual(e, "pedido", t.pedidos[t.pedidos.length - 1], 'POST /api/content-reports {"kind":"person","from":"comment","id":' + id + ',"reason":"perigoso"}');
    /* O comentário da própria pessoa não tem «⋯». */
    var post = c.locator("xpath=ancestor::li[contains(@class,'post')][1]");
    await post.locator(".formulario-comentario textarea").fill("Boa ideia.");
    await post.locator('.formulario-comentario button[type="submit"]').click();
    var meu = post.locator('.comentario:has(.comentario-autor:text-is("Você"))').first();
    await meu.waitFor();
    igual(e, "comentário meu sem «⋯»", await meu.locator(".btn-mais").count(), 0);
    /* 390 px e 320 px com letra a 200%: o «⋯» não cobre o apelido nem o texto. */
    for (var v2 of [["claro"], ["escuro"], ["claro", 320, 568, "200%"], ["escuro", 320, 568, "200%"]]) {
      var p = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura", tema: v2[0], largura: v2[1], altura: v2[2], letra: v2[3] });
      await p.p.click("#posts .btn-comentarios >> nth=0");
      await p.p.waitForSelector("#posts .comentario .btn-mais");
      igual(e, "sem sobrepor (" + v2.join(" ") + ")", await p.p.$$eval("#posts .comentario:has(.btn-mais)", function (l) {
        return l.filter(function (c) {
          var b = c.querySelector(".btn-mais").getBoundingClientRect();
          var corpo = c.querySelector(".comentario-texto").getBoundingClientRect();
          return b.right > innerWidth + 0.5 || corpo.top < b.bottom - 0.5 || [".comentario-autor", ".post-data"].some(function (s) {
            var alvo = c.querySelector(s);
            if (!alvo) return false;
            var faixa = document.createRange();
            faixa.selectNodeContents(alvo);
            return Array.prototype.some.call(faixa.getClientRects(), function (r) { return r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5; });
          });
        }).length;
      }), 0);
    }
    var v = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura&cenario=denuncia-antiga" });
    await v.p.click("#posts .btn-comentarios >> nth=0");
    await v.p.click("#posts .comentario .btn-mais >> nth=0");
    igual(e, "servidor antigo: sem denunciar pessoa", await v.p.$$eval("#folha-mais button", function (l) { return l.filter(function (b) { return b.checkVisibility(); }).map(function (b) { return b.textContent; }); }), ["Denunciar", "Bloquear esta pessoa", "Agora não"]);
  },
  /* Bloqueou, mas a lista não veio: diz isso, e «Tentar de novo» abre a lista. */
  bloqueouSemLista: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: "maratona.html?c=leitura&m=1" });
    await t.p.route(/\/api\/community-missions\/leitura$/, function (rota) { return rota.fulfill({ status: 500, json: { error: "x" } }); });
    await t.p.click(MAIS_MAR);
    await t.p.click("#menu-alvo .btn-mais-bloquear");
    await t.p.click("#btn-bloquear-alvo");
    await t.p.waitForSelector("#vista-aviso:not([hidden])");
    await t.p.waitForFunction(function () { return /^Pessoa bloqueada, mas a lista não atualizou/.test(document.getElementById("alerta").textContent.trim()); });
    await t.p.unroute(/\/api\/community-missions\/leitura$/);
    await t.p.click("#btn-tentar");
    await t.p.waitForSelector("#vista-lista:not([hidden])");
    igual(e, "a lista, sem a maratona", await t.p.$$eval("#lista-maratonas a[href*='m=1']", function (l) { return l.length; }), 0);
  },
  /* Escondida para quem é de fora = 404: não encontrada, sem «Tentar de novo». */
  naoEncontrada: async function (abre, e) {
    var aviso = async function (t) {
      await t.p.waitForSelector("#vista-aviso:not([hidden])");
      return [await t.texto("#alerta"), await t.p.isVisible("#btn-tentar")];
    };
    var t = await abre({ conta: "com-missao", pagina: "comunidade.html?c=nao-existe-aqui" });
    igual(e, "404", await aviso(t), ["Não encontramos este conteúdo. Ele pode ter sido removido.", false]);
    igual(e, "«Voltar» continua", await t.p.isVisible("#link-voltar"), true);
    var r = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura" });
    await r.p.waitForSelector("#vista-feed:not([hidden])");
    r.rede = false;
    await r.p.evaluate(function () { carregar(); });
    igual(e, "erro de rede", await aviso(r), ["Sem internet. Tente de novo quando a conexão voltar.", true]);
    r.rede = true;
    await r.p.route(/\/api\/communities\/leitura(\?|$)/, function (rota) { return rota.fulfill({ status: 500, json: { error: "x" } }); });
    await r.p.click("#btn-tentar");
    await r.p.waitForFunction(function () { return /Não foi possível abrir a comunidade/.test(document.getElementById("alerta").textContent); });
    igual(e, "erro 500", await aviso(r), ["Não foi possível abrir a comunidade. Tente de novo.", true]);
    await r.p.unroute(/\/api\/communities\/leitura(\?|$)/);
    await r.p.click("#btn-tentar");
    await r.p.waitForSelector("#vista-feed:not([hidden])");
  },
  escondida: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: "comunidade.html?c=ingles-diario&cenario=escondida" });
    await t.p.waitForSelector("#vista-feed:not([hidden])");
    igual(e, "comunidade", await t.texto("#comunidade-escondida"), "");
    igual(e, "um aviso só, no lugar do campo", [await t.texto("#motivo-post"), await t.p.isVisible("#btn-publicar"), await t.p.isVisible("#posts")], [PAUSADA, false, true]);
    /* Escondida enquanto a pessoa escrevia: a frase, e o texto continua. */
    var w = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura" });
    await w.p.fill("#texto-post", "Uma dica minha.");
    w.cenario = "escondida";
    await w.p.click("#btn-publicar");
    await w.p.waitForSelector("#alerta-post:not([hidden])");
    igual(e, "post: nada se perde", [await w.texto("#alerta-post"), await w.p.inputValue("#texto-post")], [PAUSADA, "Uma dica minha."]);
    await w.p.click("#posts .btn-comentarios >> nth=0");
    var campo = w.p.locator("#posts .comentarios textarea").first();
    await campo.fill("Um comentário meu.");
    await w.p.locator("#posts .comentarios form button[type=submit]").first().click();
    await w.p.waitForSelector("#posts .comentarios form .alerta:not([hidden]), #posts .comentarios .alerta:not([hidden])");
    igual(e, "comentário: nada se perde", [await w.p.$eval("#posts .comentarios .alerta:not([hidden])", function (a) { return a.textContent.trim(); }), await campo.inputValue()], [PAUSADA, "Um comentário meu."]);
    var l = await abre({ conta: "com-missao", pagina: "comunidade.html?c=leitura&cenario=escondida" });
    await l.p.waitForSelector("#linha-maratona:not([hidden])");
    igual(e, "linha da maratona", [/^Esta maratona está escondida/.test(await l.texto("#maratona-escondida")), await l.p.isVisible("#btn-maratona-entrar")], [true, true]);
    igual(e, "sem criar maratona", await l.p.isVisible("#link-maratona-criar"), false);
    /* Escondida enquanto a pessoa preenchia a maratona. */
    var cr = await abre({ conta: "com-missao", pagina: "maratona.html?c=leitura&criar=1" });
    await cr.p.fill("#nome-maratona-campo", "Dez páginas");
    await cr.p.fill("#minimo-campo", "Ler dez páginas");
    cr.cenario = "escondida";
    await cr.p.click("#btn-criar");
    await cr.p.waitForFunction(function (f) { return Array.from(document.querySelectorAll("[role=alert]")).some(function (a) { return !a.hidden && a.textContent.indexOf(f) !== -1; }); }, PAUSADA);
    igual(e, "criar maratona: nada se perde", [await cr.p.inputValue("#nome-maratona-campo"), await cr.p.inputValue("#minimo-campo")], ["Dez páginas", "Ler dez páginas"]);
    var m = await abre({ conta: "com-missao", pagina: "maratona.html?c=leitura&m=1&cenario=escondida" });
    await m.p.waitForSelector("#btn-registrar:not([hidden])");
    igual(e, "maratona", /^Esta maratona está escondida/.test(await m.texto("#maratona-escondida")), true);
    await m.p.click("#btn-registrar");
    await m.p.waitForFunction(function () { return /registrad/i.test(document.getElementById("aviso-registro").textContent); });
    var n = await abre({ conta: "com-missao", pagina: "maratona.html?c=leitura&m=1" });
    await n.p.waitForSelector("#vista-detalhe:not([hidden])");
    igual(e, "sem estar escondida, sem aviso", await n.p.isVisible("#maratona-escondida"), false);
  },
  falhas: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: COM });
    await t.p.click(MAIS_COM);
    await t.p.click('#menu-alvo button:text-is("Denunciar esta comunidade")');
    var frase = async function (contem) {
      await t.p.waitForFunction(function (x) { var a = document.getElementById("alerta-alvo"); return !a.hidden && a.textContent.indexOf(x) !== -1; }, contem);
      igual(e, contem + ": a folha e o texto ficam", [await t.p.isVisible("#folha-alvo"), await t.p.inputValue("#detalhes-alvo"), await t.p.isEnabled("#btn-enviar-alvo")], [true, "Leia as regras.", true]);
    };
    t.rede = false;
    await t.enviar("improprio", "Leia as regras.");
    await frase("Sem internet. A denúncia não foi enviada.");
    t.rede = true;
    for (var x of [["alvo-erro", "Não foi possível enviar. Tente de novo."], ["alvo-503", "Não foi possível enviar agora. Tente mais tarde."], ["alvo-limite", "Você já enviou 10 denúncias"]]) {
      t.cenario = x[0];
      await t.p.click("#btn-enviar-alvo");
      await frase(x[1]);
    }
    t.cenario = "";
    await t.p.click("#btn-enviar-alvo");
    await t.p.waitForSelector(".alvo-feito");
    await t.p.click(MAIS_COM);
    await t.p.click('#menu-alvo button:text-is("Denunciar esta comunidade")');
    await t.enviar("improprio", "Leia as regras.");
    await frase("Você já denunciou isto.");
    await t.p.keyboard.press("Escape");
    await t.p.waitForFunction(function () { return document.activeElement.classList.contains("btn-mais"); });
    /* Bloqueio: par ativo não oferece tentar de novo; sem internet nada muda. */
    await t.p.click(MAIS_COM);
    await t.p.click('#menu-alvo button:text-is("Bloquear quem criou")');
    t.rede = false;
    await t.p.click("#btn-bloquear-alvo");
    await t.p.waitForFunction(function () { return /Sem internet/.test(document.getElementById("alerta-bloquear-alvo").textContent); });
    t.rede = true;
    t.cenario = "alvo-par";
    await t.p.click("#btn-bloquear-alvo");
    await t.p.waitForFunction(function () { return /numa missão juntos/.test(document.getElementById("alerta-bloquear-alvo").textContent); });
    igual(e, "par ativo", [await t.p.isVisible("#btn-bloquear-alvo"), await t.texto("#btn-bloquear-alvo-cancelar"), await t.foco()], [false, "Fechar", "btn-bloquear-alvo-cancelar"]);
  },
  doisToques: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: COM });
    await t.p.click(MAIS_COM);
    await t.p.click('#menu-alvo button:text-is("Denunciar esta comunidade")');
    t.espera = 500;
    await t.p.click('#folha-alvo label:has(input[value="spam"])');
    await t.p.dblclick("#btn-enviar-alvo");
    await t.p.keyboard.press("Escape");
    igual(e, "Esc não fecha no meio do envio", await t.p.isVisible("#folha-alvo"), true);
    await t.p.waitForSelector(".alvo-feito");
    igual(e, "um pedido", t.pedidos.length, 1);
  },
  crise: async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: COM });
    await t.p.click(MAIS_COM);
    await t.p.click('#menu-alvo button:text-is("Denunciar esta comunidade")');
    await t.enviar("outro", "não aguento mais viver");
    await t.p.waitForURL(/crise\.html\?.*de=denuncia/);
  },
  equipe: async function (abre, e) {
    var t = await abre({});
    igual(e, "um «perigoso» na frente dos comuns", await t.p.$$eval("#escondidos > li", function (l) { return l.map(function (i) { return i.dataset.item; }); }), ["post-21", "comentario-31", "maratona-9", "post-22", "post-23", "comentario-32", "comunidade-2", "pessoa-77"]);
    var item = function (chave) { return t.p.$eval('[data-item="' + chave + '"]', function (i) { return [i.querySelector(".escondido-tipo").textContent, Array.from(i.querySelectorAll(".escondido-trecho")).map(function (x) { return x.textContent; }).join(" / "), Array.from(i.querySelectorAll("button")).map(function (b) { return b.textContent; }).join("+")]; }); };
    igual(e, "comunidade", await item("comunidade-2"), ["Comunidade ainda visível", "🏋️ Academia <b>cedo</b> / Assunto: fitness / Aqui quem falta é fraco.", "Ignorar+Esconder+Suspender conta"]);
    igual(e, "maratona", await item("maratona-9"), ["Maratona escondida", "Três dias só de água / Mínimo de cada dia: Não comer nada", "Restaurar+Suspender conta"]);
    igual(e, "pessoa", await item("pessoa-77"), ["Pessoa denunciada", "perfil_de_exemplo", "Ignorar+Suspender conta"]);
    igual(e, "onde a pessoa foi vista", await t.p.$$eval('[data-item="pessoa-77"] .denuncia', function (l) { return l.map(function (d) { return Array.from(d.children).map(function (x) { return x.textContent; }).join(" / "); }); }), ["Ofensa ou desrespeito / Ofende todo mundo. / Vista em um post: / Quem falta é <b>fraco</b>.\nNem apareça.", "Outro motivo / Vista em um comentário. O texto foi apagado.", "Spam / Vista no ranking: Leitura <i>calma</i>", "Spam / Vista em uma comunidade que criou"]);
    igual(e, "nada virou HTML", await t.p.$$eval("#escondidos b, #escondidos i, #escondidos img", function (l) { return l.length; }), 0);
    igual(e, "suspender a pessoa", (await t.perguntar("pessoa-77", "Suspender conta")).slice(0, 34), "Suspender a conta desta pessoa? A ");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="pessoa-77"] .escondido-suspender .alerta');
    igual(e, "suspender quem criou", (await t.perguntar("comunidade-2", "Suspender conta")).slice(0, 35), "Suspender a conta de quem criou? A ");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="comunidade-2"] .escondido-suspender .alerta');
    igual(e, "esconder", await t.perguntar("comunidade-2", "Esconder"), "Esconder esta comunidade? Ela some das listas, não entra gente nova e ninguém publica, comenta nem cria maratona até você restaurar aqui. Quem já participa continua lendo e registrando o dia. [btn-cancelar]");
    await confirmar(t.p);
    await t.p.waitForSelector("#status-acao:not([hidden])");
    var depois = await item("comunidade-2");
    igual(e, "escondida continua na fila", [await t.texto("#status-acao"), depois[0], depois[2], /^Conta suspensa/.test(await t.texto('[data-item="comunidade-2"] .escondido-suspender'))], ["Escondida. Ela continua nesta lista, para você restaurar se quiser.", "Comunidade escondida", "Restaurar", true]);
    igual(e, "restaurar", await t.perguntar("comunidade-2", "Restaurar"), "Restaurar esta comunidade? Ela volta para as listas e aceita gente nova. Só denúncias novas poderão escondê-la de novo. [btn-cancelar]");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="comunidade-2"]', { state: "detached" });
    igual(e, "restaurada", await t.texto("#status-acao"), "Comunidade restaurada.");
    igual(e, "ignorar pessoa", await t.perguntar("pessoa-77", "Ignorar"), "Ignorar estas denúncias? Nada muda para a pessoa. Se chegar uma denúncia nova, ela volta para esta lista. [btn-cancelar]");
    await confirmar(t.p);
    await t.p.waitForSelector('[data-item="pessoa-77"]', { state: "detached" });
    igual(e, "a lista voltou do servidor nas duas decisões sobre a pessoa", t.leituras, 3);
    igual(e, "pedidos", t.pedidos, ['POST /api/users/admin/suspensions {"kind":"person","id":77,"rule":2,"seen_reports":4}', 'POST /api/users/admin/suspensions {"kind":"community","id":2,"rule":2}', 'POST /api/content-reports/admin/community/2/hide {"seen_reports":1,"rule":2}', 'POST /api/content-reports/admin/community/2/restore {"seen_reports":1}', 'POST /api/content-reports/admin/person/77/restore {"seen_reports":4}']);
  },
  equipeChegouNova: async function (abre, e) {
    var t = await abre({});
    t.cenario = "equipe-nova";
    await t.perguntar("pessoa-77", "Ignorar");
    await confirmar(t.p);
    await t.p.waitForSelector("#status-acao:not([hidden])");
    igual(e, "avisa e mostra a nova", [await t.texto("#status-acao"), await t.p.$$eval('[data-item="pessoa-77"] .denuncia', function (l) { return l.length; })], ["A lista mudou. Confira de novo antes de decidir.", 5]);
  },
  /* Sem assunto (vazio, só espaço ou null): a linha não aparece. */
  equipeSemAssunto: async function (abre, e) {
    var t = await abre({ pagina: "equipe.html?cenario=equipe-vazia" });
    await t.p.route(/\/api\/content-reports\/admin/, function (rota) {
      return rota.fulfill({ json: { communities: ["", "  ", null, "<i>corrida</i>"].map(function (a, i) { return { kind: "community", id: i + 1, name: "C" + i, category: a, description: "Regras", icon: null, hidden: false, priority: "normal", reports: [{ reason: "spam", details: null }] }; }), community_missions: [], people: [] } });
    });
    await t.p.reload();
    await t.p.waitForSelector('[data-item="comunidade-4"]');
    igual(e, "linhas", await t.p.$$eval("#escondidos > li", function (l) { return l.map(function (i) { return Array.from(i.querySelectorAll(".escondido-trecho")).map(function (x) { return x.textContent; }).join("/"); }); }), ["C0/Regras", "C1/Regras", "C2/Regras", "C3/Assunto: <i>corrida</i>/Regras"]);
  },
  equipeSemAFila: async function (abre, e) {
    var t = await abre({ pagina: "equipe.html?cenario=equipe-conteudos-503" });
    await t.p.waitForSelector("#escondidos li");
    igual(e, "o resto aparece", [await t.texto("#alerta-conteudos"), await t.p.$$eval("#escondidos > li", function (l) { return l.length; })], ["As comunidades, maratonas e pessoas denunciadas ainda não aparecem aqui. Tente mais tarde.", 5]);
    var v = await abre({ pagina: "equipe.html?cenario=equipe-vazia" });
    await v.p.waitForSelector("#lista-vazia:not([hidden])");
    igual(e, "vazia", await v.texto("#lista-vazia"), "Nenhuma denúncia da comunidade agora.");
  },
  estreito: async function (abre, e) {
    for (var tema of ["claro", "escuro"]) for (var pag of ["comunidade.html?c=leitura&cenario=escondida", COM, "maratona.html?c=leitura&m=1&cenario=escondida", "merito.html?c=leitura"]) {
      var t = await abre({ conta: "com-missao", pagina: pag, largura: 320, altura: 568, letra: "200%", tema: tema });
      await t.p.waitForSelector(".btn-mais-linha");
      igual(e, pag + " cabe", await t.p.evaluate(function () {
        return [document.documentElement.scrollWidth <= innerWidth, Array.from(document.querySelectorAll(".btn-mais-linha")).every(function (b) { var r = b.getBoundingClientRect(); return r.width >= 48 && r.height >= 48 && r.left >= 0 && r.right <= innerWidth; })];
      }), [true, true]);
      /* Nada por baixo do «⋯»: o toque no centro é dele. */
      igual(e, pag + " toque", await t.p.$$eval(".btn-mais-linha", function (l) { return l.every(function (b) { b.scrollIntoView({ block: "center" }); var r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }); }), true);
      await t.p.click(".btn-mais-linha >> nth=0");
      igual(e, "menu cabe", await t.p.$eval("#menu-alvo", function (m) { return m.scrollWidth <= m.clientWidth && Array.from(m.querySelectorAll("button")).every(function (b) { return b.scrollWidth <= b.clientWidth && b.getBoundingClientRect().height >= 44; }); }), true);
      await t.p.click("#menu-alvo button >> nth=0");
      igual(e, "folha abre do começo", await t.p.$eval("#folha-alvo", function (m) { return [m.scrollTop, m.scrollWidth <= m.clientWidth]; }), [0, true]);
    }
  }
};

Object.keys(ALVOS).forEach(function (nome) {
  var a = ALVOS[nome];
  CASOS[nome] = async function (abre, e) {
    var t = await abre({ conta: "com-missao", pagina: a.pagina, aquecer: a.aquecer });
    await t.p.click(a.mais);
    igual(e, "menu", await t.menu(), a.menu);
    await t.p.click('#menu-alvo button:text-is("Agora não")');
    igual(e, "fechar devolve o foco", await t.p.evaluate(function () { return document.activeElement.classList.contains("btn-mais"); }), true);
    await t.p.click(a.mais);
    await t.p.click('#menu-alvo button:text-is("' + a.menu[0] + '")');
    igual(e, "título", await t.texto("#titulo-alvo"), a.menu[0]);
    await t.enviar("perigoso");
    await t.p.waitForSelector(".alvo-feito");
    igual(e, "feito", await t.texto(".alvo-feito"), OK);
    await t.p.click(a.mais);
    await t.p.click('#menu-alvo button:text-is("Denunciar quem criou")');
    await t.enviar("ofensa");
    await t.p.waitForFunction(function () { return !document.getElementById("folha-alvo").open; });
    igual(e, "uma frase só", await t.p.$$eval(".alvo-feito", function (l) { return l.length; }), 1);
    await t.p.click(a.mais);
    await t.p.click('#menu-alvo button:text-is("Bloquear quem criou")');
    igual(e, "bloquear diz o que muda", [await t.texto("#titulo-bloquear-alvo"), await t.texto("#texto-bloquear-alvo"), await t.foco()], ["Bloquear quem criou?", CRIOU, "btn-bloquear-alvo-cancelar"]);
    await t.p.click("#btn-bloquear-alvo");
    await t.p.waitForFunction(function (f) { return Array.from(document.querySelectorAll("#aviso-bloqueio, .alvo-feito")).some(function (x) { return !x.hidden && x.textContent === f && x === document.activeElement; }); }, BLOQUEOU);
    if (nome === "maratona") igual(e, "volta à lista, sem a maratona nem o «⋯»", [await t.foco(), await t.p.isVisible("#vista-lista"), await t.p.isVisible(MAIS_MAR), await t.p.$$eval("#lista-maratonas a[href*='m=1']", function (l) { return l.length; }), /[?&]m=/.test(t.p.url())], ["aviso-bloqueio", true, false, 0, false]);
    igual(e, "pedidos", t.pedidos, ["POST /api/content-reports " + JSON.stringify(Object.assign({}, a.corpo, { reason: "perigoso" })), "POST /api/content-reports " + JSON.stringify(Object.assign({ kind: "person" }, a.quem, { reason: "ofensa" })), "POST /api/content-reports/block " + JSON.stringify(a.quem)]);
  };
});

/* --prints: as telas novas em 390 px, claro e escuro, e a 320 px com letra a 200%. */
async function prints() {
  var telas = [["comunidade", COM, MAIS_COM], ["maratona-escondida", "maratona.html?c=leitura&m=1&cenario=escondida", ""], ["maratona-linha", "comunidade.html?c=leitura", MAIS_MAR], ["ranking", "merito.html?c=leitura", "#lista-ranking li:nth-child(2) .btn-mais"], ["comunidade-escondida", COM + "&cenario=escondida", ""]];
  for (var o of [["claro-390", {}], ["escuro-390", { tema: "escuro" }], ["claro-320-a-200", { largura: 320, altura: 640, letra: "200%" }]]) {
    for (var x of telas) {
      var mock = await subirMock();
      var t = await abrir(mock, Object.assign({ conta: "com-missao", pagina: x[1], aquecer: "/api/community-missions/leitura" }, o[1]));
      var foto = function (nome) { return t.p.screenshot({ path: path.join(PASTA, x[0] + nome + "-" + o[0] + ".png") }); };
      await t.p.waitForSelector(x[2] || "#maratona-escondida:not([hidden]), #motivo-post:not(:empty)");
      if (x[0] === "ranking") await t.p.$eval("#titulo-ranking", function (h) { h.scrollIntoView(); });
      await foto("");
      if (x[2] && x[0] !== "maratona-linha") {
        await t.p.click(x[2]);
        await foto("-menu");
        await t.p.click("#menu-alvo button >> nth=0");
        await foto("-folha");
        await t.enviar("ofensa");
        await t.p.waitForSelector(".alvo-feito");
        await foto("-feito");
        await t.p.click(x[2]);
        await t.p.click("#menu-alvo .btn-mais-bloquear");
        await foto("-bloquear");
      }
      await t.c.close();
      mock.parar();
    }
    var m2 = await subirMock();
    var q = await abrir(m2, Object.assign({}, o[1]));
    await q.p.setViewportSize({ width: o[1].largura || 390, height: await q.p.evaluate(function () { return document.documentElement.scrollHeight; }) });
    for (var k of ["comunidade-2", "maratona-9", "pessoa-77"]) await q.p.locator('[data-item="' + k + '"]').screenshot({ path: path.join(PASTA, "equipe-" + k + "-" + o[0] + ".png") });
    await q.c.close();
    m2.parar();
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
  { nome: "comunidade: aparece sem can_report", caso: "naoAparece", arquivo: "comunidade.js", de: "if (comunidade.can_report === true)", para: "if (true)" },
  { nome: "maratona: aparece sem can_report", caso: "naoAparece", arquivo: "maratona.js", de: "if (maratona.can_report === true)", para: "if (true)" },
  { nome: "linha da maratona: aparece sem can_report", caso: "naoAparece", arquivo: "maratona-comunidade.js", de: "if (m.can_report === true)", para: "if (true)" },
  { nome: "ranking: aparece sem person_ref", caso: "naoAparece", arquivo: "merito.js", de: 'typeof linha.person_ref === "string" && linha.person_ref', para: "true" },
  { nome: "post: pessoa com servidor antigo", caso: "naoAparece", arquivo: "comunidade.js", de: "ehMeu(post) || !denunciaPessoa", para: "ehMeu(post)" },
  { nome: "post: pessoa no próprio post", caso: "noPost", arquivo: "comunidade.js", de: "ehMeu(post) || !denunciaPessoa", para: "!denunciaPessoa" },
  { nome: "ranking: sem a comunidade", caso: "ranking", arquivo: "merito.js", de: ', community: B.parametro("c") }', para: " }" },
  { nome: "quem criou vira a própria comunidade", caso: "comunidade", arquivo: "denunciar.js", de: 'Object.assign({ kind: "person" }, quem)', para: "{ kind: KIND[alvo.tipo], id: alvo.id }", parou: true },
  { nome: "comentário: sem «⋯»", caso: "teclado", arquivo: "comunidade.js", de: "cabeca.appendChild(mais);", para: "", parou: true },
  { nome: "comentário: pessoa com servidor antigo", caso: "teclado", arquivo: "comunidade.js", de: "ehMeu(post) || !denunciaPessoa", para: "ehMeu(post)" },
  { nome: "comentário: foco se perde", caso: "teclado", arquivo: "comunidade.js", de: "abrirFolha(estado.post, mais, comentario);", para: "abrirFolha(estado.post, item, comentario);", parou: true },
  { nome: "comentário: «⋯» no meu", caso: "teclado", arquivo: "comunidade.js", de: "  if (!meu) {\n    var mais", para: "  if (true) {\n    var mais" },
  { nome: "comentário: «⋯» sobre o texto", caso: "teclado", arquivo: "comunidade.css", de: "  padding-right: var(--target);\n}\n\n.comentario-autor", para: "  padding-right: 0;\n  min-height: 0;\n}\n\n.comentario-autor" },
  { nome: "maratona: fica na tela depois de bloquear", caso: "maratona", arquivo: "maratona.js", de: ", aoBloquear: aoBloquearCriador", para: "" },
  { nome: "404 com «Tente de novo»", caso: "naoEncontrada", arquivo: "comunidade.js", de: "resultado.status === 404) {\n    document", para: "false) {\n    document" },
  { nome: "erro de rede sem «Tentar de novo»", caso: "naoEncontrada", arquivo: "comunidade.js", de: 'return abrirAviso("rede", T.semRede);\n  if (sessao', para: 'return document.getElementById("btn-tentar").hidden = true, abrirAviso("rede", T.semRede);\n  if (sessao' },
  { nome: "envia duas vezes", caso: "doisToques", arquivo: "denunciar.js", de: "b.disabled = ligado || !escolhido();", para: "" , mais: [["if (!aberto || !motivo || ocupado(folha)) return;", "if (!aberto || !motivo) return;"]] },
  { nome: "Esc fecha no envio", caso: "doisToques", arquivo: "denunciar.js", de: "if (ocupado(d)) evento.preventDefault();", para: "", mais: [["d.open && ocupado(d)", "false"]] },
  { nome: "crise sem ajuda", caso: "crise", arquivo: "denunciar.js", de: "dados.crisis === true", para: "false", parou: true },
  { nome: "erro 500 cru do servidor", caso: "falhas", arquivo: "denunciar.js", de: "[400, 404, 409, 429].indexOf(r.status) !== -1 && r.erro", para: "r.erro", parou: true },
  { nome: "escondida sem aviso", caso: "escondida", arquivo: "denunciar.js", de: "el.hidden = !sim;", para: "el.hidden = true;" },
  { nome: "equipe: perigoso novo no fim", caso: "equipe", arquivo: "equipe.js", de: '(b.dado.priority === "alta" ? 1 : 0) - (a.dado.priority === "alta" ? 1 : 0)', para: "0" },
  { nome: "equipe: assunto vazio aparece", caso: "equipeSemAssunto", arquivo: "equipe.js", de: 'String(dado.category || "").trim() ?', para: "true ?" },
  { nome: "equipe: nome como HTML", caso: "equipe", arquivo: "equipe.js", de: "nome.textContent = escrito.nome;", para: "nome.innerHTML = escrito.nome;" },
  { nome: "equipe: não manda quantas viu", caso: "equipeChegouNova", arquivo: "api.js", de: "var corpo = { seen_reports: vistas };", para: "var corpo = {};" },
  { nome: "escondida: o texto do post some", caso: "escondida", arquivo: "comunidade.js", de: 'if (dados.code === "community_hidden")', para: "if (false)", parou: true },
  { nome: "escondida: erro genérico ao criar", caso: "escondida", arquivo: "maratona-textos.js", de: 'codigo === "community_hidden"', para: "false", parou: true },
  { nome: "equipe: texto visto como HTML", caso: "equipe", arquivo: "equipe.js", de: "texto.textContent = denuncia.source_text;", para: "texto.innerHTML = denuncia.source_text;" },
  { nome: "equipe: pessoa sem reler a lista", caso: "equipe", arquivo: "equipe.js", de: 'if (acao.alvo.tipo === "pessoa") return depoisDaPessoa(acao, resultado.dados);', para: "" },
  { nome: "equipe: esconder tira da fila", caso: "equipe", arquivo: "equipe.js", de: 'if (acao.tipo === "esconder") return marcarEscondida(acao.alvo);', para: "", parou: true },
  { nome: "equipe: apagar em comunidade", caso: "equipe", arquivo: "equipe.js", de: "if (!conteudo) acoes", para: "if (true) acoes" },
  { nome: "equipe: vazia com a fila faltando", caso: "equipeSemAFila", arquivo: "equipe.js", de: 'antigo ? fraseAntigo : fraseErro', para: '""' },
  { nome: "«⋯» pequeno", caso: "estreito", arquivo: "comunidade.css", de: "  min-width: 48px;\n  min-height: 48px;", para: "  min-width: 20px;\n  min-height: 20px;" }
];

(async function () {
  var falhas = [];
  var pw = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].some(function (n) { try { pw = require(n); return true; } catch (e) { return false; } });
  if (!pw) { console.error("FALHOU: Playwright não encontrado"); process.exit(1); }
  if (PASTA) fs.mkdirSync(PASTA, { recursive: true });
  if (ler("sw.js").indexOf('CACHE = "nexus-v2-v139"') === -1) falhas.push("o cache não está em nexus-v2-v139");
  ["denunciar.js", "equipe.js", "comunidade.html", "maratona.html", "merito.html"].forEach(function (a) { if (/innerHTML| style=/.test(ler(a))) falhas.push(a + ": nada de innerHTML nem estilo na página"); });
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
  if (PASTA && !SO) await prints();
  await navegador.close();
  s.close();
  if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("ok: " + Object.keys(CASOS).length + " casos e " + MUTANTES.length + " mutantes");
})();
