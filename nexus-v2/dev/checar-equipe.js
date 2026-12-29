/* Área da equipe (equipe.js): fila de posts e comentários denunciados.
   Escondidos e ainda visíveis numa fila só, «perigoso» primeiro; Restaurar,
   Ignorar e Apagar em posts e comentários; texto sempre como texto; sem nome de
   ninguém; vazio, erro, sem internet, servidor antigo (404) e denúncia que chega
   depois de abrir a lista. Chat: Ignorar e Apagar pelo número da denúncia. Cada caso sobe o seu mock.
   Mutantes no arquivo servido têm de reprovar.
   Rode na raiz do repositório: node nexus-v2/dev/checar-equipe.js [--prints pasta [--so começo]] */

var fs = require("fs");
var http = require("http");
var path = require("path");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
var argPrints = process.argv.indexOf("--prints");
var PASTA = argPrints !== -1 ? process.argv[argPrints + 1] : "";
/* --so chat-: só os prints que começam assim. */
var argSo = process.argv.indexOf("--so");
var SO = argSo !== -1 ? process.argv[argSo + 1] : "";
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var SITE = "";
var navegador = null;

function ler(nome) { return fs.readFileSync(path.join(raiz, nome), "utf8").replace(/\r\n/g, "\n"); }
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

/* A pessoa (admin, se não disser outra) com a área da equipe aberta. */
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
  var r = await fetch(mock.url + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: o.email || "admin@exemplo.com", password: "123456" }) });
  var d = await r.json();
  var c = await navegador.newContext({ viewport: { width: o.largura || 390, height: o.altura || 844 }, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: "block", reducedMotion: "reduce" });
  c.setDefaultTimeout(8000);
  var t = { c: c, pedidos: [], rede: true, cenario: o.cenario || "", erros: [] };
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var u = new URL(q.url());
    if (/\/admin\/(posts|comments|reports)\//.test(u.pathname)) t.pedidos.push(q.method() + " " + u.pathname + " " + (q.postData() || ""));
    if (!t.rede) return rota.abort();
    /* O cenário pode mudar no meio do caso. */
    u.searchParams.delete("cenario");
    if (t.cenario) u.searchParams.set("cenario", t.cenario);
    try { await rota.fulfill({ response: await rota.fetch({ url: mock.url + u.pathname + u.search }) }); } catch (e) { await rota.abort().catch(function () {}); }
  });
  /* Comunidades, maratonas e pessoas denunciadas: checar-denunciar.js confere. */
  await c.route(/\/api\/content-reports\/admin/, function (rota) {
    return t.rede ? rota.fulfill({ json: { communities: [], community_missions: [], people: [] } }) : rota.abort();
  });
  if (mutante) await c.route("**/nexus-v2/" + mutante.arquivo, function (rota) {
    return rota.fulfill({ contentType: TIPOS[path.extname(mutante.arquivo)], body: ler(mutante.arquivo).split(mutante.de).join(mutante.para) });
  });
  await c.addInitScript(function (s) { Object.keys(s).forEach(function (k) { if (!localStorage.getItem(k)) localStorage.setItem(k, s[k]); }); },
    { nexus_v2_token: d.token, nexus_v2_user: JSON.stringify({ username: d.user.username, email: d.user.email }), nexus_v2_tema: o.tema || "claro" });
  t.p = await c.newPage();
  t.p.on("pageerror", function (e) { t.erros.push("erro na página: " + e.message); });
  if (o.link) await c.route("http://localhost:3000/api/communities/admin/comments*", async function (rota) {
    var r2 = await rota.fetch({ url: mock.url + "/api/communities/admin/comments" });
    var j = await r2.json();
    j.comments[1].content = "https://exemplo.test/" + "a".repeat(200);
    await rota.fulfill({ response: r2, json: j });
  });
  if (o.longas) await c.route(/\/api\/(communities\/admin\/(hidden-posts|comments)|messages\/admin\/reports)/, async function (rota) {
    var u = new URL(rota.request().url());
    var r3 = await rota.fetch({ url: mock.url + u.pathname });
    var k = await r3.json();
    (k.posts || k.comments || []).forEach(function (x) { x.content = LONGA; });
    (k.reports || []).forEach(function (x) { x.excerpt = LONGA; });
    await rota.fulfill({ response: r3, json: k });
  });
  if (o.letra) await t.p.addInitScript(function (l) { document.addEventListener("DOMContentLoaded", function () { document.documentElement.style.fontSize = l; }); }, o.letra);
  await t.p.goto(SITE + "equipe.html");
  await t.p.waitForSelector("#vista-carregando", { state: "hidden" });
  if (await t.p.isVisible("#vista-lista")) await t.p.waitForFunction(function () { return document.querySelector("#denuncias-chat li, #chat-vazio:not([hidden]), #alerta-chat:not([hidden])"); });
  t.fila = function () { return t.p.$$eval("#escondidos > li", function (l) { return l.map(function (i) { return i.dataset.item + ":" + i.querySelector(".escondido-tipo").textContent + ":" + Array.from(i.querySelectorAll(".escondido-acoes button")).map(function (b) { return b.textContent; }).join("+"); }); }); };
  t.chat = function () { return t.p.$$eval("#denuncias-chat > li", function (l) { return l.map(function (i) { return i.dataset.item + ":" + i.querySelector(".denuncia-motivo").textContent + ":" + Array.from(i.querySelectorAll(".escondido-acoes button")).map(function (b) { return b.textContent; }).join("+"); }); }); };
  t.avisoChat = async function () { await t.p.waitForSelector("#status-chat:not([hidden])"); return (await t.texto("#status-chat")) + " [" + (await t.p.evaluate(function () { return document.activeElement.id; })) + "]"; };
  t.texto = function (s) { return t.p.$eval(s, function (e) { return e.hidden ? "" : e.textContent.trim(); }); };
  /* Toca no botão do item e confirma; devolve o que a pergunta dizia. */
  t.agir = async function (chave, botao) {
    await t.p.click('[data-item="' + chave + '"] button:text-is("' + botao + '")');
    var dito = (await t.texto("#pergunta")) + " " + (await t.texto("#explica")) + " [" + (await t.p.evaluate(function () { return document.activeElement.id; })) + "]";
    await confirmar(t.p);
    return dito;
  };
  t.aviso = async function () { await t.p.waitForSelector("#status-acao:not([hidden])"); return t.texto("#status-acao"); };
  return t;
}

var TODOS = [
  "post-21:Post escondido:Restaurar+Apagar",
  "comentario-31:Comentário escondido:Restaurar+Apagar",
  "post-22:Post escondido:Restaurar+Apagar",
  "post-23:Post ainda visível:Ignorar+Apagar",
  "comentario-32:Comentário ainda visível:Ignorar+Apagar"
];
var CHAT = ["chat-2:Conselho perigoso para a saúde:Ignorar+Apagar", "chat-3:Ofensa ou desrespeito:Ignorar+Apagar", "chat-1:Spam:Ignorar+Apagar"];
var LONGA = "palavra ".repeat(34) + "acabou!!";
var SO_POSTS = [TODOS[0], TODOS[2], TODOS[3]];

function igual(e, nome, veio, quer) {
  if (JSON.stringify(veio) !== JSON.stringify(quer)) e.push(nome + ": veio " + JSON.stringify(veio) + ", esperado " + JSON.stringify(quer));
}

var CASOS = {
  fila: async function (abre, e) {
    var t = await abre({});
    igual(e, "ordem, tipo e botões", await t.fila(), TODOS);
    igual(e, "título", await t.texto("#titulo"), "Denúncias da comunidade");
    igual(e, "comentário inteiro, como texto", await t.texto('[data-item="comentario-32"] .escondido-trecho'), "<b>Promoção</b> no meu perfil, corre.");
    igual(e, "explicação como texto", await t.texto('[data-item="comentario-32"] .denuncia-comentario'), "<img src=x>");
    igual(e, "nada virou HTML", await t.p.$$eval("#escondidos b, #escondidos img", function (l) { return l.length; }), 0);
    igual(e, "motivos do comentário", await t.p.$$eval('[data-item="comentario-32"] .denuncia-motivo', function (l) { return l.map(function (m) { return m.textContent; }); }), ["Spam", "Spam"]);
    igual(e, "perigoso com rótulo", await t.p.$$eval(".rotulo-prioridade", function (l) { return l.map(function (m) { return m.closest("li").dataset.item; }).filter(Boolean); }), ["post-21", "comentario-31"]);
    igual(e, "alerta do visível", await t.texto('[data-item="post-23"] .alerta-repetido'), "Atenção: quem denunciou este post já fez várias denúncias hoje. Confira se é justa.");
    if (/conta_teste|user_id/.test(await t.p.textContent("body"))) e.push("apareceu o nome de alguém");
    if (/Só para ler/.test(await t.p.textContent("body"))) e.push("ainda diz que o chat é só para ler");
    igual(e, "alerta do escondido", await t.texto('[data-item="post-21"] .alerta-repetido'), "Atenção: quem denunciou este post já fez várias denúncias hoje. Confira se é justa.");
    igual(e, "sem aviso de comentários", await t.texto("#alerta-comentarios"), "");
    igual(e, "sem frase de vazio", await t.texto("#lista-vazia"), "");
    return t;
  },
  acoes: async function (abre, e) {
    var t = await abre({});
    igual(e, "ignorar post", await t.agir("post-23", "Ignorar"), "Ignorar estas denúncias? O post continua na comunidade. Se chegar uma denúncia nova, ele volta para esta lista. [btn-cancelar]");
    igual(e, "ignorado", await t.aviso(), "Denúncias ignoradas.");
    igual(e, "saiu só ele", await t.fila(), TODOS.filter(function (x) { return x.indexOf("post-23") !== 0; }));
    igual(e, "ignorar comentário", await t.agir("comentario-32", "Ignorar"), "Ignorar estas denúncias? O comentário continua na comunidade. Se chegar uma denúncia nova, ele volta para esta lista. [btn-cancelar]");
    await t.p.waitForSelector('[data-item="comentario-32"]', { state: "detached" });
    igual(e, "apagar comentário", await t.agir("comentario-31", "Apagar"), "Apagar este comentário para sempre? O comentário some para todos. Isso não dá para desfazer. [btn-cancelar]");
    await t.p.waitForSelector('[data-item="comentario-31"]', { state: "detached" });
    igual(e, "comentário apagado", await t.aviso(), "Comentário apagado.");
    igual(e, "restaurar post", await t.agir("post-22", "Restaurar"), "Restaurar este post? Ele volta para a comunidade. Só denúncias novas poderão escondê-lo de novo. [btn-cancelar]");
    await t.p.waitForSelector('[data-item="post-22"]', { state: "detached" });
    igual(e, "post restaurado", await t.aviso(), "Post restaurado.");
    igual(e, "apagar post", await t.agir("post-21", "Apagar"), "Apagar este post para sempre? O post e os comentários dele somem para todos. Isso não dá para desfazer. [btn-cancelar]");
    await t.p.waitForSelector('[data-item="post-21"]', { state: "detached" });
    igual(e, "vazio depois de tudo", await t.texto("#lista-vazia"), "Nenhuma denúncia da comunidade agora.");
    igual(e, "pedidos", t.pedidos, [
      'POST /api/communities/admin/posts/23/restore {"seen_reports":1}',
      'POST /api/communities/admin/comments/32/restore {"seen_reports":2}',
      'DELETE /api/communities/admin/comments/31 {"rule":2}',
      'POST /api/communities/admin/posts/22/restore {"seen_reports":3}',
      "DELETE /api/communities/admin/posts/21 {\"rule\":2}"
    ]);
    return t;
  },
  restaurarComentario: async function (abre, e) {
    var t = await abre({});
    igual(e, "pergunta", await t.agir("comentario-31", "Restaurar"), "Restaurar este comentário? Ele volta para a comunidade. Só denúncias novas poderão escondê-lo de novo. [btn-cancelar]");
    igual(e, "feito", await t.aviso(), "Comentário restaurado.");
    return t;
  },
  vazia: async function (abre, e) {
    var t = await abre({ cenario: "equipe-vazia" });
    igual(e, "fila", await t.fila(), []);
    igual(e, "frase", await t.texto("#lista-vazia"), "Nenhuma denúncia da comunidade agora.");
    return t;
  },
  antigo: async function (abre, e) {
    var t = await abre({ cenario: "equipe-antigo" });
    igual(e, "os posts aparecem", await t.fila(), SO_POSTS);
    igual(e, "aviso", await t.texto("#alerta-comentarios"), "Os comentários denunciados ainda não aparecem aqui. Tente mais tarde.");
    await t.agir("post-23", "Ignorar");
    igual(e, "ignorar no servidor antigo", await t.aviso(), "Ainda não dá para ignorar denúncias. Tente mais tarde.");
    igual(e, "nada saiu", await t.fila(), SO_POSTS);
    return t;
  },
  comentarios503: async function (abre, e) {
    var t = await abre({ cenario: "equipe-comentarios-503" });
    igual(e, "os posts aparecem", await t.fila(), SO_POSTS);
    igual(e, "aviso", await t.texto("#alerta-comentarios"), "Os comentários denunciados ainda não aparecem aqui. Tente mais tarde.");
    return t;
  },
  comentariosErro: async function (abre, e) {
    var t = await abre({ cenario: "equipe-comentarios-erro" });
    igual(e, "aviso", await t.texto("#alerta-comentarios"), "Não foi possível carregar os comentários denunciados. Abra esta tela de novo.");
    for (var k of ["post-21", "post-22", "post-23"]) {
      await t.agir(k, "Apagar");
      await t.p.waitForSelector('[data-item="' + k + '"]', { state: "detached" });
    }
    igual(e, "sem os comentários, não diz que está vazio", await t.texto("#lista-vazia"), "");
    return t;
  },
  chegouNova: async function (abre, e) {
    var t = await abre({});
    t.cenario = "equipe-nova";
    await t.agir("comentario-32", "Ignorar");
    igual(e, "aviso", await t.aviso(), "A lista mudou. Confira de novo antes de decidir.");
    igual(e, "a denúncia nova aparece", await t.p.$$eval('[data-item="comentario-32"] .denuncia-motivo', function (l) { return l.map(function (m) { return m.textContent; }); }), ["Spam", "Spam", "Ofensa ou desrespeito"]);
    return t;
  },
  jaApagado: async function (abre, e, mock) {
    var t = await abre({});
    var outra = await abre({});
    await outra.agir("comentario-32", "Apagar");
    await outra.aviso();
    await outra.c.close();
    await t.agir("comentario-32", "Apagar");
    igual(e, "aviso", await t.aviso(), "A lista mudou. Confira de novo antes de decidir.");
    igual(e, "saiu da fila", await t.fila(), TODOS.slice(0, 4));
    return t;
  },
  chatAcoes: async function (abre, e) {
    var t = await abre({ cenario: "equipe-chat-varias" });
    igual(e, "lista", await t.chat(), CHAT);
    igual(e, "mensagem como texto", await t.texto('[data-item="chat-2"] .escondido-trecho'), "<b>Você</b> não serve para nada, desiste logo.");
    igual(e, "nada virou HTML", await t.p.$$eval("#denuncias-chat b, #denuncias-chat img", function (l) { return l.length; }), 0);
    igual(e, "ignorar", await t.agir("chat-1", "Ignorar"), "Ignorar esta denúncia? A mensagem fica na conversa. Isso não dá para desfazer. [btn-cancelar]");
    igual(e, "ignorada", await t.avisoChat(), "Denúncia ignorada. [status-chat]");
    igual(e, "saiu só ela", await t.chat(), CHAT.slice(0, 2));
    igual(e, "apagar", await t.agir("chat-2", "Apagar"), "Apagar mensagem? Ela some para os dois. Isso não dá para desfazer. [btn-cancelar]");
    await t.p.waitForSelector('[data-item="chat-2"]', { state: "detached" });
    igual(e, "apagada", await t.avisoChat(), "Mensagem apagada. [status-chat]");
    igual(e, "saem as duas denúncias da mensagem", await t.chat(), []);
    igual(e, "vazio", await t.texto("#chat-vazio"), "Nenhuma mensagem do chat foi denunciada.");
    igual(e, "os posts não mudam", await t.fila(), TODOS);
    igual(e, "pedidos", t.pedidos, ["POST /api/messages/admin/reports/1/dismiss {}", "POST /api/messages/admin/reports/2/delete-message {\"rule\":2}"]);
    return t;
  },
  inteiras: async function (abre, e) {
    /* 280 letras, o máximo: post, comentário e mensagem aparecem até o fim. */
    var t = await abre({ longas: true });
    for (var chave of ["post-21", "comentario-31", "chat-1"]) igual(e, chave, await t.texto('[data-item="' + chave + '"] .escondido-trecho'), LONGA);
    return t;
  },
  perguntaDoComeco: async function (abre, e) {
    for (var botao of ["Ignorar", "Apagar"]) {
      var t = await abre({ largura: 320, altura: 440, letra: "200%" });
      await t.p.click('[data-item="chat-1"] button:text-is("' + botao + '")');
      igual(e, botao + ": abre do começo, com o foco em Cancelar", await t.p.evaluate(function () {
        var d = document.getElementById("confirmacao");
        return [d.scrollTop, document.getElementById("pergunta").getBoundingClientRect().top >= d.getBoundingClientRect().top, document.activeElement.id];
      }), [0, true, "btn-cancelar"]);
    }
    return t;
  },
  chatIgnorarUma: async function (abre, e) {
    var t = await abre({ cenario: "equipe-chat-varias" });
    await t.agir("chat-2", "Ignorar");
    await t.avisoChat();
    igual(e, "a outra denúncia da mensagem fica", await t.chat(), CHAT.slice(1));
    return t;
  },
  chatCancelar: async function (abre, e) {
    var t = await abre({});
    await t.p.click('[data-item="chat-1"] button:text-is("Apagar")');
    await t.p.click("#btn-cancelar");
    igual(e, "o foco volta ao botão", await t.p.evaluate(function () { return document.activeElement.textContent; }), "Apagar");
    igual(e, "nada pedido", t.pedidos, []);
    return t;
  },
  chatAntigo: async function (abre, e) {
    for (var botao of ["Ignorar", "Apagar"]) {
      var t = await abre({ cenario: "equipe-antigo" });
      await t.agir("chat-1", botao);
      igual(e, botao + " no servidor antigo", await t.avisoChat(), "Ainda não dá para agir nas mensagens do chat. Tente mais tarde. [status-chat]");
      igual(e, "nada saiu", await t.chat(), [CHAT[2]]);
    }
    return t;
  },
  chatJaSaiu: async function (abre, e) {
    var t = await abre({ cenario: "equipe-chat-varias" });
    var outra = await abre({ cenario: "equipe-chat-varias" });
    await outra.agir("chat-1", "Apagar");
    await outra.avisoChat();
    await outra.c.close();
    await t.agir("chat-1", "Ignorar");
    igual(e, "aviso", await t.avisoChat(), "A lista mudou. Confira de novo antes de decidir. [status-chat]");
    igual(e, "saiu da lista", await t.chat(), CHAT.slice(0, 2));
    return t;
  },
  chatFalhas: async function (abre, e) {
    var t = await abre({});
    t.rede = false;
    await t.agir("chat-1", "Apagar");
    await t.p.waitForSelector("#alerta-acao:not([hidden])");
    igual(e, "sem internet", await t.texto("#alerta-acao"), "Sem internet. Nada mudou. Tente de novo quando a conexão voltar.");
    t.rede = true;
    t.cenario = "equipe-erro-acao";
    await confirmar(t.p);
    await t.p.waitForFunction(function () { return /concluir/.test(document.getElementById("alerta-acao").textContent); });
    igual(e, "erro", await t.texto("#alerta-acao"), "Não foi possível concluir. Tente de novo.");
    igual(e, "nada saiu", await t.chat(), [CHAT[2]]);
    return t;
  },
  semInternet: async function (abre, e) {
    var t = await abre({});
    t.rede = false;
    await t.agir("comentario-31", "Apagar");
    await t.p.waitForSelector("#alerta-acao:not([hidden])");
    igual(e, "frase", await t.texto("#alerta-acao"), "Sem internet. Nada mudou. Tente de novo quando a conexão voltar.");
    igual(e, "nada saiu", (await t.fila()).length, 5);
    return t;
  },
  erroNaAcao: async function (abre, e) {
    var t = await abre({ cenario: "equipe-erro-acao" });
    await t.agir("comentario-32", "Ignorar");
    await t.p.waitForSelector("#alerta-acao:not([hidden])");
    igual(e, "frase", await t.texto("#alerta-acao"), "Não foi possível concluir. Tente de novo.");
    return t;
  },
  naoAdmin: async function (abre, e) {
    var t = await abre({ email: "leitora@exemplo.com" });
    igual(e, "negado", await t.p.isVisible("#vista-negado"), true);
    igual(e, "nada na fila", await t.fila(), []);
    return t;
  },
  estreito: async function (abre, e) {
    for (var o of [{ largura: 320, letra: "200%", link: true }, { largura: 160, link: true }]) {
      var t = await abre(o);
      var m = await t.p.evaluate(function () {
        var fora = Array.from(document.querySelectorAll("#conteudo *")).filter(function (x) { var r = x.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length;
        var baixos = Array.from(document.querySelectorAll("#escondidos button, #denuncias-chat button")).filter(function (b) { return b.getBoundingClientRect().height < 48; }).length;
        return [document.documentElement.scrollWidth <= innerWidth, fora, baixos];
      });
      if (!(await t.chat()).length) e.push("sem mensagem do chat para medir");
      igual(e, "cabe em " + o.largura + " px", m, [true, 0, 0]);
      /* A pergunta não deixa o «?» sozinho numa linha. */
      await t.p.click('[data-item="comentario-31"] button:text-is("Restaurar")');
      igual(e, "a pergunta em " + o.largura + " px", await t.p.evaluate(function () {
        var no = document.getElementById("pergunta").firstChild;
        var r = document.createRange();
        var topo = function (i) { r.setStart(no, i); r.setEnd(no, i + 1); return Math.round(r.getBoundingClientRect().top); };
        return topo(no.length - 1) === topo(no.length - 2);
      }), true);
    }
    return t;
  }
};

async function rodarCaso(nome, mutante) {
  var e = [];
  var mock = await subirMock();
  var abertas = [];
  try {
    await CASOS[nome](async function (o) { var t = await abrir(mock, o, mutante); abertas.push(t); return t; }, e, mock);
    abertas.forEach(function (t) { e.push.apply(e, t.erros); });
  } catch (erro) { e.push(String(erro.message).split("\n")[0]); }
  for (var t of abertas) await t.c.close().catch(function () {});
  mock.parar();
  return e;
}

var MUTANTES = [
  { nome: "visíveis fora da fila", caso: "fila", arquivo: "equipe.js", de: 'daLista(dados, "pending")', para: "[]" },
  { nome: "sem perigoso primeiro", caso: "fila", arquivo: "equipe.js", de: '(b.dado.priority === "alta" ? 1 : 0) - (a.dado.priority === "alta" ? 1 : 0)', para: "0" },
  { nome: "texto como HTML", caso: "fila", arquivo: "equipe.js", de: 'texto.textContent = linha;', para: 'texto.innerHTML = linha;' },
  { nome: "explicação como HTML", caso: "fila", arquivo: "equipe.js", de: "comentario.textContent = denuncia.details", para: "comentario.innerHTML = denuncia.details" },
  { nome: "nome do autor", caso: "fila", arquivo: "equipe.js", de: "tipo.textContent = rotuloDoTipo(alvo);", para: "tipo.textContent = rotuloDoTipo(alvo); texto_ = document.createElement('p'); texto_.textContent = post.username; item.appendChild(texto_);" },
  { nome: "comentário vai na rota do post", caso: "acoes", arquivo: "equipe.js", de: 'if (alvo.tipo === "comentario") return tipo', para: "if (false) return tipo" },
  { nome: "não manda quantas viu", caso: "chegouNova", arquivo: "api.js", de: "{ seen_reports: vistas }", para: "{}" },
  { nome: "apagar post com a frase do comentário", caso: "acoes", arquivo: "equipe.js", de: "T.apagarComentarioCorpo : T.apagarCorpo", para: "T.apagarComentarioCorpo : T.apagarComentarioCorpo" },
  { nome: "404 vira erro", caso: "antigo", arquivo: "equipe.js", de: "resultado.status === 404 || resultado.status === 403 ||", para: "" },
  { nome: "vazio com comentários faltando", caso: "comentariosErro", arquivo: "equipe.js", de: "lista.children.length > 0 || faltou", para: "lista.children.length > 0" },
  { nome: "lista reaberta sem aviso", caso: "jaApagado", arquivo: "equipe.js", de: 'avisarNaLista("info", T.listaMudou);', para: "" },
  { nome: "post cortado", caso: "inteiras", arquivo: "equipe.js", de: 'String(dado.content || "")', para: 'String(dado.content || "").slice(0, 279)' },
  { nome: "mensagem cortada", caso: "inteiras", arquivo: "equipe.js", de: 'String(denuncia.excerpt || "")', para: 'String(denuncia.excerpt || "").slice(0, 279)' },
  { nome: "pergunta escondida pela rolagem", caso: "perguntaDoComeco", arquivo: "equipe.js", de: "dialogo.scrollTop = 0;", para: "" },
  { nome: "chat: apagar chama ignorar", caso: "chatAcoes", arquivo: "equipe.js", de: "NexusApi.apagarMensagemDenunciada(id, regra)", para: "NexusApi.ignorarDenunciaDoChat(id)" },
  { nome: "chat: ignorar tira as outras", caso: "chatIgnorarUma", arquivo: "equipe.js", de: '(tipo === "apagar" && item.dataset.mensagem', para: '(item.dataset.mensagem' },
  { nome: "chat: apagar deixa a outra denúncia", caso: "chatAcoes", arquivo: "equipe.js", de: '(tipo === "apagar" && item.dataset.mensagem', para: '(false && item.dataset.mensagem' },
  { nome: "chat: servidor antigo sem frase própria", caso: "chatAntigo", arquivo: "equipe.js", de: "if (itemNaTela(alvo.chave))", para: "if (false)" },
  { nome: "chat: mensagem como HTML", caso: "chatAcoes", arquivo: "equipe.js", de: 'texto.textContent = String(denuncia.excerpt || "")', para: "texto.innerHTML = denuncia.excerpt" }
];

async function prints() {
  fs.mkdirSync(PASTA, { recursive: true });
  var lista = [["fila-claro-390", { tema: "claro" }], ["fila-escuro-390", { tema: "escuro" }], ["fila-claro-320-a-200", { largura: 320, letra: "200%" }], ["fila-escuro-320-a-200", { largura: 320, letra: "200%", tema: "escuro" }],
    ["fila-claro-160", { largura: 160 }], ["antigo-claro-390", { cenario: "equipe-antigo" }], ["erro-escuro-390", { cenario: "equipe-comentarios-erro", tema: "escuro" }], ["vazia-claro-390", { cenario: "equipe-vazia" }], ["vazia-escuro-390", { cenario: "equipe-vazia", tema: "escuro" }], ["vazia-claro-320-a-200", { cenario: "equipe-vazia", largura: 320, letra: "200%" }], ["vazia-escuro-320-a-200", { cenario: "equipe-vazia", largura: 320, letra: "200%", tema: "escuro" }],
    ["apagar-post-claro-390", { apagar: 1 }], ["apagar-post-escuro-390", { apagar: 1, tema: "escuro" }], ["apagar-post-claro-320-a-200", { apagar: 1, largura: 320, letra: "200%" }], ["apagar-post-escuro-320-a-200", { apagar: 1, largura: 320, letra: "200%", tema: "escuro" }],
    ["confirma-claro-390", { confirma: 1 }], ["confirma-escuro-390", { confirma: 1, tema: "escuro" }], ["confirma-claro-320-a-200", { confirma: 1, largura: 320, letra: "200%" }]];
  [["claro", {}], ["escuro", { tema: "escuro" }]].forEach(function (k) {
    [["390", {}], ["320-a-200", { largura: 320, letra: "200%", altura: 640 }]].forEach(function (l) {
      [["fila", {}], ["ignorar", { botao: "Ignorar" }], ["apagar", { botao: "Apagar" }], ["apagada", { botao: "Apagar", feito: 1 }], ["antigo", { botao: "Ignorar", feito: 1, antigo: 1 }]].forEach(function (a) {
        lista.push(["chat-" + a[0] + "-" + k[0] + "-" + l[0], Object.assign({ chat: 1, cenario: "equipe-chat-varias" + (a[1].antigo ? "-antigo" : "") }, k[1], l[1], a[1])]);
      });
    });
  });
  if (SO) lista = lista.filter(function (x) { return x[0].indexOf(SO) === 0; });
  for (var x of lista) {
    var mock = await subirMock();
    var t = await abrir(mock, x[1]);
    if (x[1].chat) {
      if (x[1].botao) await t.p.click('[data-item="chat-2"] button:text-is("' + x[1].botao + '")');
      if (x[1].feito) { await confirmar(t.p); await t.avisoChat(); }
      if (!x[1].botao || x[1].feito) {
        /* Só a parte do chat, com a janela da altura da página. */
        await t.p.setViewportSize({ width: x[1].largura || 390, height: await t.p.evaluate(function () { return document.documentElement.scrollHeight; }) });
        await t.p.locator("#secao-chat").screenshot({ path: path.join(PASTA, x[0] + ".png") });
        await t.c.close();
        mock.parar();
        continue;
      }
    }
    else if (x[1].confirma) await t.p.click('[data-item="comentario-32"] button:text-is("Ignorar")');
    else if (x[1].apagar) await t.p.click('[data-item="post-21"] button:text-is("Apagar")');
    else {
      /* Janela da altura da página, para a barra de baixo não cobrir o meio. */
      var alto = await t.p.evaluate(function () { return document.documentElement.scrollHeight; });
      await t.p.setViewportSize({ width: x[1].largura || 390, height: Math.max(844, alto) });
    }
    await t.p.screenshot({ path: path.join(PASTA, x[0] + ".png") });
    await t.c.close();
    mock.parar();
  }
}

(async function () {
  var falhas = [];
  var pw = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].some(function (n) { try { pw = require(n); return true; } catch (e) { return false; } });
  if (!pw) { console.error("FALHOU: Playwright não encontrado"); process.exit(1); }
  var s = site();
  SITE = "http://127.0.0.1:" + (await escutar(s)) + "/nexus-v2/";
  navegador = await pw.chromium.launch({ headless: true, args: ["--no-sandbox"], executablePath: process.env.NEXUS_CHROME || undefined });
  if (PASTA) await prints();
  else {
    for (var nome of Object.keys(CASOS)) (await rodarCaso(nome)).forEach(function (f) { falhas.push(nome + ": " + f); });
    for (var m of MUTANTES) {
      if (ler(m.arquivo).split(m.de).length < 2) falhas.push("mutante sem alvo: " + m.nome);
      else if (!(await rodarCaso(m.caso, m)).length) falhas.push("mutante passou: " + m.nome);
    }
  }
  await navegador.close();
  s.close();
  if (falhas.length) { console.error("FALHOU:\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log(PASTA ? "prints em " + PASTA : "ok: " + Object.keys(CASOS).length + " casos e " + MUTANTES.length + " mutantes");
})();
