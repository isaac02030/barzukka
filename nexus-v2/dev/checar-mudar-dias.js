/* «Mudar dias livres», na tela da missão (mudar-dias.js).
   Quem vê o botão e quem não vê; a escolha, a conferência e o que vai no pedido; o que
   a tela mostra depois, também para o par do Duo; o caminho na confirmação de abandonar;
   servidor antigo (404), sem a migração (503), sem internet e resposta perdida.
   Cada caso sobe o seu mock, porque a troca acontece uma vez por missão.
   Mutantes no arquivo servido têm de reprovar.
   Rode na raiz do repositório: node nexus-v2/dev/checar-mudar-dias.js [--prints pasta] */

var fs = require("fs");
var http = require("http");
var path = require("path");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
var argPrints = process.argv.indexOf("--prints");
var PASTA = argPrints !== -1 ? process.argv[argPrints + 1] : "";
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var SITE = "";
var navegador = null;

function ler(nome) { return fs.readFileSync(path.join(raiz, nome), "utf8").replace(/\r\n/g, "\n"); }
function json(v) { return JSON.stringify(v === undefined ? null : v); }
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

/* Uma pessoa com a tela da missão aberta. tela.pedidos: os POST de dias e de abandono. */
async function abrir(mock, conta, mutante, opcoes) {
  opcoes = opcoes || {};
  var r = await fetch(mock.url + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: conta + "@exemplo.com", password: "senha123" }) });
  var d = await r.json();
  var c = await navegador.newContext({ viewport: { width: opcoes.largura || 390, height: 844 }, deviceScaleFactor: opcoes.largura === 160 ? 2 : 1, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: "block", reducedMotion: "reduce" });
  c.setDefaultTimeout(8000);
  var tela = { c: c, pedidos: [], rede: "ok" };
  await c.route("http://localhost:3000/**", async function (rota) {
    var q = rota.request();
    var envio = q.method() === "POST" && /\/(weekdays|abandon)$/.test(q.url());
    if (envio) tela.pedidos.push({ url: q.url().replace("http://localhost:3000", ""), corpo: q.postDataJSON() });
    try {
      var resposta = await rota.fetch({ url: q.url().replace("http://localhost:3000", mock.url) });
      if (envio && tela.rede === "perde-a-resposta") { tela.rede = "ok"; return await rota.abort(); }
      if (envio && opcoes.outraData) return await rota.fulfill({ response: resposta, json: Object.assign(await resposta.json(), { starts_on: opcoes.outraData }) });
      await rota.fulfill({ response: resposta });
    } catch (e) { await rota.abort().catch(function () {}); }
  });
  if (mutante) await c.route("**/nexus-v2/" + mutante.arquivo, function (rota) {
    return rota.fulfill({ contentType: TIPOS[path.extname(mutante.arquivo)], body: ler(mutante.arquivo).split(mutante.de).join(mutante.para) });
  });
  await c.addInitScript(function (s) { Object.keys(s).forEach(function (k) { if (!localStorage.getItem(k)) localStorage.setItem(k, s[k]); }); },
    { nexus_v2_token: d.token, nexus_v2_user: JSON.stringify({ username: d.user.username, email: d.user.email }), nexus_v2_tema: opcoes.tema || "claro" });
  tela.p = await c.newPage();
  tela.recarregar = async function () {
    await tela.p.goto(SITE + "missao.html");
    await tela.p.waitForSelector("#vista-missao:not([hidden])");
    await tela.p.waitForTimeout(150);
  };
  tela.ve = function (id) { return tela.p.isVisible("#" + id); };
  tela.texto = async function (id) { return (await tela.p.textContent("#" + id)).trim(); };
  tela.foco = function () { return tela.p.evaluate(function () { return document.activeElement && (document.activeElement.id || document.activeElement.value); }); };
  tela.marcar = async function (dias) {
    for (var n = 1; n <= 7; n++) await tela.p.locator('#dias-grade input[value="' + n + '"]').setChecked(dias.indexOf(n) !== -1);
  };
  tela.livres = function () { return tela.p.evaluate(function () { return Array.prototype.map.call(document.querySelectorAll("#lista-dias li"), function (x) { return x.textContent; }).filter(function (t) { return /^Dia /.test(t); }); }); };
  /* A janela cresce até a altura da página: a barra de baixo não cobre o meio do print. */
  tela.foto = async function (nome) {
    if (!PASTA || mutante) return;
    var antes = tela.p.viewportSize();
    await tela.p.setViewportSize({ width: antes.width, height: await tela.p.evaluate(function () { return document.documentElement.scrollHeight; }) });
    await tela.p.screenshot({ path: path.join(PASTA, nome + ".png") });
    await tela.p.setViewportSize(antes);
  };
  await tela.recarregar();
  return tela;
}
async function ateConferir(t, dias) {
  await t.p.click("#btn-mudar-dias");
  await t.marcar(dias);
  await t.p.click("#btn-dias-continuar");
}
function certo(e, ok, frase) { if (!ok) e.push(frase); }
function noDia(iso) { return Number(iso.slice(8)) + "/" + Number(iso.slice(5, 7)); }
/* A próxima segunda em Lisboa, contada aqui sem o código do site. */
function proximaSegunda() {
  var d = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" }) + "T12:00:00Z");
  do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() !== 1);
  return d.toISOString().slice(0, 10);
}
var NOVOS = [3, 4, 5, 6, 7];

var CASOS = {
  quemVe: async function (mock, m, e) {
    var contas = { "mudar-dias": true, "mudar-dias-duo": true, "mudar-dias-convidado": false, "mudar-dias-rival": false, "mudar-dias-esperando-rival": false, "mudar-dias-todos": false, "mudar-dias-fim": false, "dias-trocados": false, "dias-trocados-futuro": false, "dias-trocados-par": false };
    for (var conta of Object.keys(contas)) {
      var t = await abrir(mock, conta, m);
      certo(e, await t.ve("btn-mudar-dias") === contas[conta], conta + ": o botão devia estar " + (contas[conta] ? "à vista" : "escondido"));
      await t.p.click("#btn-abandonar");
      certo(e, await t.ve("caminho-dias") === contas[conta], conta + ": o caminho ao abandonar devia estar " + (contas[conta] ? "à vista" : "escondido"));
      await t.c.close();
    }
  },
  fluxoSolo: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias", m, { tema: "claro" });
    var passado = await t.livres();
    certo(e, passado.some(function (x) { return /dia livre/.test(x); }), "o exemplo não tem dia livre no passado");
    await t.p.locator("#btn-mudar-dias").scrollIntoViewIfNeeded();
    await t.p.focus("#btn-mudar-dias");
    await t.p.keyboard.press("Enter");
    certo(e, await t.foco() === "dias-titulo", "ao abrir, o foco vai para o título");
    certo(e, json(await t.p.$$eval("#dias-grade input:checked", function (l) { return l.map(function (x) { return x.value; }); })) === '["1","2","3","4","5"]', "a escolha começa com os dias de agora");
    await t.foto("escolha-claro-390");
    certo(e, json(await t.p.$$eval("#vista-missao .btn-primario", function (l) { return l.filter(function (x) { return x.offsetParent; }).map(function (x) { return x.id; }); })) === '["btn-dias-continuar"]', "na escolha, o único botão principal é o «Continuar»");
    await t.p.click("#btn-dias-continuar");
    certo(e, /Estes já são os dias/.test(await t.texto("dias-erro")) && !(await t.ve("dias-conferir")), "os mesmos dias não seguem");
    await t.p.focus('#dias-grade input[value="1"]');
    await t.p.keyboard.press("Space");
    certo(e, await t.texto("dias-contador") === "4 de 5 dias marcados." && !(await t.ve("dias-erro")), "o contador acompanha o teclado");
    await t.p.click("#btn-dias-continuar");
    certo(e, await t.texto("dias-erro") === "Marque 5 dias por semana, como antes." && !(await t.ve("dias-conferir")) && await t.foco() === "1", "com quantidade diferente não segue");
    await t.marcar(NOVOS);
    await t.p.click("#btn-dias-continuar");
    var frase = await t.p.innerText("#dias-conferir");
    ["Ficam livres: segunda-feira e terça-feira.", "Entram na missão: sábado e domingo.", "a partir da próxima segunda-feira", "os dias que já passaram ficam como estão", "uma vez nesta missão"].forEach(function (x) { certo(e, frase.indexOf(x) !== -1, "a conferência não diz «" + x + "»"); });
    certo(e, !/vocês dois/.test(frase), "no Solo não fala da outra pessoa");
    certo(e, await t.foco() === "dias-conferir-titulo" && !(await t.ve("dias-escolha")), "a conferência troca de passo e recebe o foco");
    certo(e, t.pedidos.length === 0, "nada vai ao servidor antes de salvar");
    await t.foto("confirmacao-claro-390");
    certo(e, json(await t.p.$$eval("#vista-missao .btn-primario", function (l) { return l.filter(function (x) { return x.offsetParent; }).map(function (x) { return x.id; }); })) === '["btn-dias-salvar"]', "na conferência, o único botão principal é o de salvar");
    await t.p.click("#btn-dias-voltar");
    certo(e, await t.ve("dias-escolha") && await t.texto("dias-contador") === "5 de 5 dias marcados.", "voltar guarda a escolha");
    await t.p.click("#btn-dias-continuar");
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    var data = noDia(proximaSegunda());
    certo(e, json(t.pedidos) === json([{ url: "/api/missions/7/weekdays", corpo: { mission_weekdays: NOVOS } }]), "o pedido saiu diferente: " + json(t.pedidos));
    certo(e, await t.texto("dias-ok") === "Pronto. Os dias novos valem a partir de segunda-feira, " + data + "." && await t.foco() === "dias-ok", "a frase final: " + await t.texto("dias-ok"));
    certo(e, await t.texto("dias-novos") === "A partir de " + data + ": qua, qui, sex, sáb e dom." && await t.texto("dias-linha") === "Dias: seg, ter, qua, qui e sex", "a linha dos dias novos: " + await t.texto("dias-novos"));
    certo(e, !(await t.ve("mudar-dias")), "depois da troca o botão some");
    certo(e, json(await t.livres()) === json(passado), "a troca repintou o passado");
    await t.foto("depois-claro-390");
    await t.recarregar();
    certo(e, await t.texto("dias-novos") === "A partir de " + data + ": qua, qui, sex, sáb e dom." && !(await t.ve("mudar-dias")), "ao reabrir, a troca continua à vista");
    certo(e, json(await t.livres()) === json(passado), "ao reabrir, o passado mudou");
    await t.c.close();
  },
  dataDoServidor: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias", m, { outraData: "2027-03-01" });
    await ateConferir(t, NOVOS);
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    certo(e, /segunda-feira, 1\/3\./.test(await t.texto("dias-ok")) && /^A partir de 1\/3:/.test(await t.texto("dias-novos")), "a data não veio de starts_on");
    await t.c.close();
  },
  duo: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias-duo", m);
    await ateConferir(t, [1, 2, 3, 4, 6]);
    var frase = await t.p.innerText("#dias-conferir");
    ["Fica livre: sexta-feira.", "Entra na missão: sábado.", "Muda para vocês dois. Ana vê os dias novos na tela da missão e recebe um aviso, se os avisos estiverem ligados."].forEach(function (x) { certo(e, frase.indexOf(x) !== -1, "Duo: a conferência não diz «" + x + "»"); });
    await t.foto("confirmacao-duo-claro-390");
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    certo(e, /valem para vocês dois a partir/.test(await t.texto("dias-ok")), "Duo: a frase final fala dos dois");
    certo(e, /Duo com Ana/.test(await t.texto("modo")), "Duo: a troca não pode tirar o par da tela");
    await t.c.close();
  },
  par: async function (mock, m, e) {
    var t = await abrir(mock, "dias-trocados-par", m);
    var hoje = new Date(proximaSegunda() + "T12:00:00Z");
    hoje.setUTCDate(hoje.getUTCDate() - 7);
    certo(e, await t.texto("dias-novos") === "Estes dias valem desde " + noDia(hoje.toISOString().slice(0, 10)) + ". Antes eram seg, ter, qua, qui e sex.", "o par não vê desde quando: " + await t.texto("dias-novos"));
    certo(e, await t.texto("dias-linha") === "Dias: qua, qui, sex, sáb e dom", "o par não vê os dias novos");
    await t.foto("duo-do-par-claro-390");
    await t.c.close();
  },
  abandonar: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias", m);
    await t.p.click("#btn-abandonar");
    certo(e, /Dá para mudar sem perder a missão\./.test(await t.p.innerText("#confirma")), "abandonar: falta o outro caminho");
    await t.foto("abandonar-claro-390");
    certo(e, await t.texto("btn-continuar") === "Continuar para abandonar", "abandonar: o botão não diz para que continua");
    await t.p.click("#btn-caminho-dias");
    certo(e, await t.ve("dias-escolha") && !(await t.ve("confirma")) && await t.foco() === "dias-titulo", "o caminho não abre a escolha");
    await t.p.click("#btn-dias-cancelar");
    certo(e, await t.foco() === "btn-mudar-dias" && !(await t.ve("form-dias")), "cancelar devolve o foco ao botão");
    certo(e, t.pedidos.length === 0, "olhar o outro caminho não abandona nem troca");
    await t.p.click("#btn-abandonar");
    await t.p.click("#btn-continuar");
    await t.p.click("#btn-confirmar");
    await t.p.waitForSelector("#vista-encerrada:not([hidden])");
    certo(e, t.pedidos.length === 1 && /abandon$/.test(t.pedidos[0].url), "abandonar continua funcionando");
    await t.c.close();
  },
  erros: async function (mock, m, e) {
    var frases = { "mudar-dias-404": /^Ainda não dá para mudar os dias livres\. Sua missão continua igual\./, "mudar-dias-503": /^Ainda não dá para mudar os dias livres\. Sua missão continua igual\./, "mudar-dias-500": /^Não deu para mudar os dias agora\./, "mudar-dias-ultima": /^A missão acaba antes de os dias novos começarem\./ };
    for (var conta of Object.keys(frases)) {
      var t = await abrir(mock, conta, m);
      await ateConferir(t, NOVOS);
      await t.p.click("#btn-dias-salvar");
      await t.p.waitForSelector("#dias-alerta:not([hidden])");
      certo(e, frases[conta].test(await t.texto("dias-alerta")), conta + ": " + await t.texto("dias-alerta"));
      certo(e, await t.p.isEnabled("#btn-dias-salvar") && !(await t.ve("dias-novos")) && await t.ve("trilha-missao"), conta + ": a tela tem de continuar inteira");
      await t.c.close();
    }
  },
  semRede: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias", m);
    await ateConferir(t, NOVOS);
    await t.c.setOffline(true);
    await t.p.click("#btn-dias-salvar");
    certo(e, /^Sem internet\. Os dias não mudaram\./.test(await t.texto("dias-alerta")) && t.pedidos.length === 0, "sem internet: " + await t.texto("dias-alerta"));
    await t.c.setOffline(false);
    t.rede = "perde-a-resposta";
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForFunction(function () { return /não deu para saber/i.test(document.getElementById("dias-alerta").textContent); });
    certo(e, !(await t.ve("dias-ok")), "resposta perdida não é sucesso");
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    certo(e, /já foram trocados uma vez/.test(await t.texto("dias-ok")) && /^A partir de .*qua, qui, sex, sáb e dom\.$/.test(await t.texto("dias-novos")), "depois da resposta perdida, a tela mostra como ficou");
    await t.c.close();
  },
  outroAparelho: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias-outro-aparelho", m);
    await ateConferir(t, NOVOS);
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    certo(e, /: ter, qua, qui, sex e sáb\.$/.test(await t.texto("dias-novos")) && !(await t.ve("mudar-dias")), "trocada em outro aparelho: vale o que está no servidor");
    await t.c.close();
  },
  doisToques: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias-lento", m);
    await ateConferir(t, NOVOS);
    await t.p.evaluate(function () { var f = document.getElementById("form-dias"); f.requestSubmit(); f.requestSubmit(); });
    certo(e, !(await t.p.isEnabled("#btn-dias-salvar")) && await t.texto("btn-dias-salvar") === "Salvando…", "durante o envio o botão fica desligado");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    certo(e, t.pedidos.length === 1, "dois toques fizeram " + t.pedidos.length + " pedidos");
    await t.c.close();
  },
  /* O visto do dia marcado tem de aparecer (3:1 ou mais) nos dois temas, na Missão. */
  visto: async function (mock, m, e) {
    var cores = { claro: "rgb(255, 255, 255)", escuro: "rgb(45, 242, 208)" };
    for (var tema of Object.keys(cores)) {
      var t = await abrir(mock, "mudar-dias", m, { tema: tema });
      await t.p.click("#btn-mudar-dias");
      await t.p.waitForTimeout(150);
      var v = await t.p.evaluate(function () {
        var caixa = document.querySelector("#dias-grade input:checked + .dia-caixa");
        function luz(c) {
          var p = c.match(/[\d.]+/g).slice(0, 3).map(function (x) { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
          return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
        }
        var cor = getComputedStyle(caixa.querySelector(".dia-visto")).color;
        var a = luz(cor), b = luz(getComputedStyle(caixa).backgroundColor);
        return { cor: cor, razao: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
      certo(e, v.razao >= 3, tema + ": o visto não aparece no dia marcado, contraste " + v.razao.toFixed(2));
      certo(e, v.cor === cores[tema], tema + ": cor do visto " + v.cor);
      await t.c.close();
    }
  },
  estreito: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias-duo", m, { largura: 160, tema: "escuro" });
    async function medir(onde) {
      var v = await t.p.evaluate(function () {
        var baixos = Array.prototype.filter.call(document.querySelectorAll("#mudar-dias button, #dias-grade .dia, #caminho-dias button"), function (x) { var r = x.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < 44); }).map(function (x) { return x.id || x.textContent; });
        return { sobra: document.documentElement.scrollWidth - innerWidth, baixos: baixos };
      });
      certo(e, v.sobra <= 0, onde + ": rolagem de lado, " + v.sobra + " px");
      certo(e, !v.baixos.length, onde + ": toque menor que 44 px: " + v.baixos.join());
    }
    await medir("botão");
    await t.foto("botao-320-200");
    await t.p.click("#btn-mudar-dias");
    await medir("escolha");
    await t.foto("escolha-320-200");
    await t.marcar(NOVOS);
    await t.p.click("#btn-dias-continuar");
    await medir("conferência");
    await t.foto("confirmacao-320-200");
    await t.p.click("#btn-dias-salvar");
    await t.p.waitForSelector("#dias-ok:not([hidden])");
    await medir("depois");
    await t.foto("depois-320-200");
    await t.c.close();
    t = await abrir(mock, "mudar-dias", m, { largura: 160 });
    await t.p.click("#btn-abandonar");
    await medir("abandonar");
    await t.foto("abandonar-320-200");
    await t.c.close();
  },
  ajuda: async function (mock, m, e) {
    var t = await abrir(mock, "mudar-dias", m);
    await t.p.click("#btn-mudar-dias");
    certo(e, await t.ve("link-ajuda") && await t.texto("link-ajuda") === "Precisa de ajuda agora?" && /crise\.html/.test(await t.p.getAttribute("#link-ajuda", "href")), "a ajuda tem de continuar no topo");
    await t.c.close();
  }
};

var MUTANTES = [
  { nome: "o par vê o botão", casos: ["quemVe"], arquivo: "mudar-dias.js", de: "NexusAbas.souDono(m) &&", para: "true &&" },
  { nome: "Rival vê o botão", casos: ["quemVe"], arquivo: "mudar-dias.js", de: '(modoDe(m) === "solo" || ehDuo(m)) && String(m.match_preference || "").toLowerCase() !== "rival" &&', para: "true &&" },
  { nome: "quem já trocou vê o botão", casos: ["quemVe"], arquivo: "mudar-dias.js", de: "m.weekday_history == null &&", para: "true &&" },
  { nome: "todos os dias vê o botão", casos: ["quemVe"], arquivo: "mudar-dias.js", de: "!!NexusDias.daMissao(m.mission_weekdays) &&", para: "true &&" },
  { nome: "última semana vê o botão", casos: ["quemVe"], arquivo: "mudar-dias.js", de: "&& sobraSegunda(d);", para: ";" },
  { nome: "abandonar oferece sempre", casos: ["quemVe"], arquivo: "missao.js", de: '"caminho-dias").hidden = !NexusMudarDias.pode();', para: '"caminho-dias").hidden = false;' },
  { nome: "aceita outra quantidade", casos: ["fluxoSolo"], arquivo: "mudar-dias.js", de: "novos.length !== atuais.length ?", para: "false ?" },
  { nome: "aceita os mesmos dias", casos: ["fluxoSolo"], arquivo: "mudar-dias.js", de: "novos.join() === atuais.join() ?", para: "false ?" },
  { nome: "não mostra a troca depois", casos: ["fluxoSolo"], arquivo: "missao.js", de: "    modeloAtual.trocasDias = NexusDias.trocas(historico);\n", para: "" },
  { nome: "a troca repinta o passado", casos: ["fluxoSolo"], arquivo: "dias-da-missao.js", de: "if (t.from_day <= dia) valem", para: "if (true) valem" },
  { nome: "ignora starts_on", casos: ["dataDoServidor"], arquivo: "mudar-dias.js", de: 'data ? dados.starts_on : ""', para: '""' },
  { nome: "Duo sem dizer que muda para os dois", casos: ["duo"], arquivo: "mudar-dias.js", de: 'el("dias-duo").hidden = !comPar;', para: "" },
  { nome: "o par não vê a troca", casos: ["par"], arquivo: "missao.js", de: "novos.hidden = !novos.textContent;", para: "novos.hidden = true; novos.textContent = '';" },
  { nome: "o outro caminho não abre", casos: ["abandonar"], arquivo: "missao.js", de: "    NexusMudarDias.abrir();\n", para: "" },
  { nome: "404 sem frase própria", casos: ["erros"], arquivo: "mudar-dias.js", de: "(r.status === 404 && !dados.code)", para: "false" },
  { nome: "503 sem frase própria", casos: ["erros"], arquivo: "mudar-dias.js", de: 'dados.code === "weekdays_unavailable" ||', para: "" },
  { nome: "resposta perdida vira «não mudaram»", casos: ["semRede"], arquivo: "mudar-dias.js", de: 'mostrarAviso(alerta, "rede", TEXTOS.semCerteza)', para: 'mostrarAviso(alerta, "rede", TEXTOS.semRede)' },
  { nome: "não confere a já trocada", casos: ["outroAparelho"], arquivo: "mudar-dias.js", de: 'r.dados.code === "already_changed"', para: "false" },
  { nome: "dois toques, dois pedidos", casos: ["doisToques"], arquivo: "mudar-dias.js", de: "if (salvando || !liberado", para: "if (!liberado" },
  { nome: "visto da cor do fundo no claro", casos: ["visto"], arquivo: "dias-grade.css", de: "color: var(--sel-visto);", para: "color: var(--accent);" },
  { nome: "a 200% os dias saem da tela", casos: ["estreito"], arquivo: "dias-grade.css", de: "repeat(2, minmax(0, 1fr))", para: "repeat(7, 44px)" }
];

async function rodar(nome, mutante) {
  var e = [];
  var mock = await subirMock();
  try { await CASOS[nome](mock, mutante, e); } catch (erro) { e.push(nome + ": a tela não respondeu: " + String(erro.message || erro).split("\n")[0]); }
  mock.parar();
  return e;
}

/* Os prints que os casos não tiram: o botão, no claro e no escuro, e o resto no escuro. */
async function fotos() {
  var mock = await subirMock();
  var t = await abrir(mock, "mudar-dias", null, { tema: "claro" });
  await t.foto("botao-claro-390");
  await t.c.close();
  t = await abrir(mock, "mudar-dias-duo", null, { tema: "escuro" });
  await t.foto("botao-escuro-390");
  await t.p.click("#btn-mudar-dias");
  await t.marcar(NOVOS);
  await t.foto("escolha-escuro-390");
  await t.p.click("#btn-dias-continuar");
  await t.foto("confirmacao-duo-escuro-390");
  await t.p.click("#btn-dias-salvar");
  await t.p.waitForSelector("#dias-ok:not([hidden])");
  await t.foto("depois-escuro-390");
  await t.c.close();
  t = await abrir(mock, "dias-trocados-par", null, { tema: "escuro" });
  await t.foto("duo-do-par-escuro-390");
  await t.c.close();
  t = await abrir(mock, "dias-trocados-par", null, { tema: "claro", largura: 160 });
  await t.foto("duo-do-par-320-200");
  await t.c.close();
  t = await abrir(mock, "mudar-dias", null, { tema: "escuro" });
  await t.p.click("#btn-abandonar");
  await t.foto("abandonar-escuro-390");
  await t.c.close();
  t = await abrir(mock, "mudar-dias-503", null, { tema: "claro" });
  await ateConferir(t, NOVOS);
  await t.p.click("#btn-dias-salvar");
  await t.p.waitForSelector("#dias-alerta:not([hidden])");
  await t.foto("erro-503-claro-390");
  await t.c.close();
  mock.parar();
}

async function principal() {
  var falhas = [];
  var fonte = ler("mudar-dias.js");
  var textos = fonte.slice(fonte.indexOf("var TEXTOS = {"), fonte.indexOf("\n  };"));
  if (/desist|culpa|falhou|fracass|motivo|por qu|!"/i.test(textos)) falhas.push("os textos não cobram, não culpam e não pedem motivo");
  if (/innerHTML/.test(fonte)) falhas.push("mudar-dias.js não usa innerHTML");
  ["./mudar-dias.js", "./dias-grade.css"].forEach(function (n) { if (ler("sw.js").indexOf('"' + n + '"') === -1) falhas.push("o cache não guarda " + n); });
  if (ler("sw.js").indexOf('CACHE = "nexus-v2-v137"') === -1) falhas.push("o cache não está em nexus-v2-v137");
  MUTANTES.forEach(function (m) { if (ler(m.arquivo).split(m.de).length !== 2) falhas.push("mutante sem alvo único: " + m.nome); });
  var chromium = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].forEach(function (t) { if (!chromium) try { chromium = require(t).chromium; } catch (e) {} });
  if (!chromium) throw new Error("sem Playwright, as telas não foram conferidas");
  if (PASTA) fs.mkdirSync(PASTA, { recursive: true });
  var servidor = site();
  try {
    SITE = "http://127.0.0.1:" + (await escutar(servidor)) + "/nexus-v2/";
    navegador = await chromium.launch();
    for (var nome of Object.keys(CASOS)) falhas = falhas.concat(await rodar(nome, null));
    if (!falhas.length) {
      if (PASTA) await fotos();
      var fila = MUTANTES.slice();
      await Promise.all([1, 2, 3].map(async function () {
        while (fila.length) {
          var m = fila.shift();
          var pego = [];
          for (var c of m.casos) if (!pego.length) pego = await rodar(c, m);
          if (!pego.length) falhas.push("mutante passou: " + m.nome);
        }
      }));
    }
  } finally {
    if (navegador) await navegador.close();
    servidor.close();
  }
  if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("OK: mudar dias livres, " + Object.keys(CASOS).length + " casos e " + MUTANTES.length + " mutantes.");
}

principal().catch(function (erro) { console.error("FALHOU: " + (erro.stack || erro)); process.exit(1); });
