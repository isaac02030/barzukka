/* Dias da missão trocados no meio (weekday_history do servidor).
   O Dia N usa a última troca com from_day <= N; antes dela, os dias originais.
   1. Sem histórico, as contas saem iguais às de antes, em todos os conjuntos de 3 a 7
      dias, nos 7 dias de início e nos 30 dias (a conta antiga está copiada aqui).
   2. Com histórico, o Hoje, a Missão, o Dia 30, o registro, o dia difícil e as cópias
      sem internet não repintam o passado.
   Mutantes no arquivo servido têm de reprovar. Site e mock saem em portas livres.
   Rode na raiz do repositório: node nexus-v2/dev/checar-dias-historico.js */

var fs = require("fs");
var http = require("http");
var path = require("path");
var vm = require("vm");
var spawn = require("child_process").spawn;
var raiz = path.join(__dirname, "..");
var TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var falhas = [];
var SITE = "";
var API = "";
var navegador = null;
var sessoes = {};

function ler(nome) { return fs.readFileSync(path.join(raiz, nome), "utf8").replace(/\r\n/g, "\n"); }
function json(v) { return JSON.stringify(v === undefined ? null : v); }
function carregarDias() {
  var janela = {};
  vm.runInNewContext(ler("dias-da-missao.js"), { window: janela, Intl: Intl, Date: Date });
  return janela.NexusDias;
}

/* ---------- 1. As contas, sem navegador ---------- */

/* A conta de antes desta mudança, sem nenhuma troca. */
function verificadorAntigo(dias, semanaDia1) {
  if (!Array.isArray(dias) || dias.length >= 7) return function () { return true; };
  return function (dia) { return dias.indexOf((semanaDia1 - 1 + dia - 1) % 7 + 1) !== -1; };
}
/* A regra do servidor, escrita de novo aqui: não usa o código do site. */
function esperado(originais, historico, semanaDia1, dia) {
  var valem = originais;
  (historico || []).forEach(function (t) { if (t.from_day <= dia) valem = t.days; });
  return verificadorAntigo(valem, semanaDia1)(dia);
}

function conferirContas() {
  var D = carregarDias();
  var conjuntos = [null];
  for (var m = 0; m < 128; m++) {
    var c = [1, 2, 3, 4, 5, 6, 7].filter(function (d) { return m & (1 << (d - 1)); });
    if (c.length >= 3) conjuntos.push(c);
  }
  var semTroca = [undefined, null, [], "x", {}, [null], [{ from_day: 1, days: [1, 2, 3] }], [{ from_day: 9.5, days: [1, 2, 3] }], [{ from_day: "9", days: [1, 2, 3] }],
    [{ from_day: 9, days: [1, 2] }], [{ from_day: 9, days: [1, 1, 2] }], [{ from_day: 9, days: [1, 2, 8] }], [{ from_day: 9 }]];
  var ruins = 0;
  conjuntos.forEach(function (dias) {
    for (var s = 1; s <= 7; s++) {
      var antigo = verificadorAntigo(dias, s);
      semTroca.forEach(function (h) {
        var novo = D.verificador(dias, s, h);
        for (var d = 1; d <= 30; d++) if (novo(d) !== antigo(d)) ruins++;
      });
      conjuntos.forEach(function (novos) {
        if (!novos || (dias && novos.length !== dias.length)) return;
        var h = [{ from_day: 9, days: novos }];
        var v = D.verificador(dias, s, h);
        for (var d = 1; d <= 30; d++) if (v(d) !== esperado(dias, h, s, d)) ruins++;
      });
    }
  });
  if (ruins) falhas.push("contas: " + ruins + " dias diferentes do esperado");
  if (D.trocas(null) !== null || D.trocas([]) !== null) falhas.push("sem troca, trocas() tem de devolver null");
  var fora = [{ from_day: 20, days: [5, 6, 7] }, { from_day: 9, days: [3, 2, 4] }];
  if (json(D.trocas(fora)) !== '[{"from_day":9,"days":[2,3,4]},{"from_day":20,"days":[5,6,7]}]') falhas.push("as trocas saem em ordem");
  if (json(D.diasNoDia([1, 2, 3], fora, 8)) !== "[1,2,3]" || json(D.diasNoDia([1, 2, 3], fora, 9)) !== "[2,3,4]" || json(D.diasNoDia([1, 2, 3], fora, 30)) !== "[5,6,7]") falhas.push("diasNoDia escolhe a troca errada");
}

/* ---------- 2. As telas ---------- */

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
async function entrar(conta) {
  if (!sessoes[conta]) {
    var r = await fetch(API + "/api/users/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: conta + "@exemplo.com", password: "senha123" }) });
    var d = await r.json();
    if (!d.token) throw new Error("login do mock: " + r.status);
    sessoes[conta] = { nexus_v2_token: d.token, nexus_v2_user: JSON.stringify({ username: d.user.username, email: d.user.email }) };
  }
  return sessoes[conta];
}
async function api(conta, rota) {
  return (await fetch(API + rota, { headers: { Authorization: "Bearer " + (await entrar(conta)).nexus_v2_token } })).json();
}

/* Abre a tela, com ou sem internet depois, e devolve o que a trilha pintou. */
async function ver(conta, tela, mutante, opcoes) {
  opcoes = opcoes || {};
  var c = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "Europe/Lisbon", serviceWorkers: "block" });
  c.setDefaultTimeout(15000);
  var semRede = false;
  try {
    await c.route("http://localhost:3000/**", async function (rota) {
      if (semRede) return rota.abort();
      try {
        var r = await rota.fetch({ url: rota.request().url().replace("http://localhost:3000", API) });
        if (!opcoes.semCampo) return await rota.fulfill({ response: r });
        await rota.fulfill({ response: r, body: (await r.text()).replace(/,?"weekday_history":(null|\[[^\]]*\][^\]]*\])/g, "") });
      } catch (e) { await rota.abort().catch(function () {}); }
    });
    if (mutante) await c.route("**/nexus-v2/" + mutante.arquivo, function (rota) {
      return rota.fulfill({ contentType: TIPOS[".js"], body: ler(mutante.arquivo).split(mutante.de).join(mutante.para) });
    });
    await c.addInitScript(function (d) {
      Object.keys(d).forEach(function (k) { localStorage.setItem(k, d[k]); });
      var t = null;
      window.__livres = null;
      Object.defineProperty(window, "NexusTrilha", { configurable: true, get: function () { return t; }, set: function (v) {
        t = Object.assign({}, v, { pintar: function (caixa, dados) {
          window.__livres = [];
          for (var n = 1; n <= dados.duracao; n++) if (dados.ehLivre(n)) window.__livres.push(n);
          return v.pintar.apply(this, arguments);
        } });
      } });
    }, await entrar(conta));
    var p = await c.newPage();
    async function abrir() {
      await p.goto(SITE + tela + ".html");
      await p.waitForSelector("#vista-carregando", { state: "hidden" });
      await p.waitForTimeout(200);
    }
    await abrir();
    if (opcoes.depoisSemRede) { semRede = true; await abrir(); }
    return await p.evaluate(function () {
      var copias = {};
      Object.keys(localStorage).forEach(function (k) { if (/hoje|missao|dia30|dia_30/.test(k)) copias[k] = localStorage.getItem(k); });
      return { livres: window.__livres, texto: document.getElementById("conteudo").innerText, copias: copias, url: location.pathname };
    });
  } finally { await c.close(); }
}

/* Dias livres que a trilha tem de mostrar, pela resposta do servidor. */
async function livresDe(conta) {
  var m = await api(conta, "/api/missions/7");
  var inicio = new Date(m.started_at).getDay() || 7;
  var certos = [];
  var repintados = [];
  for (var d = 1; d <= m.duration_days; d++) {
    if (!esperado(m.mission_weekdays, m.weekday_history, inicio, d)) certos.push(d);
    if (!esperado(m.mission_weekdays, null, inicio, d)) repintados.push(d);
  }
  return { certos: certos, repintados: repintados, missao: m, inicio: inicio };
}

function trilha(conta, tela, opcoes) {
  return async function (mutante, e) {
    var l = await livresDe(conta);
    if (json(l.certos) === json(l.repintados)) e.push("o exemplo não prova nada");
    var v = await ver(conta, tela, mutante, opcoes);
    if (json(v.livres) !== json(l.certos)) e.push(conta + " em " + tela + ": livres " + json(v.livres) + ", esperado " + json(l.certos));
  };
}
function proximoDia(tela) {
  return async function (mutante, e) {
    var l = await livresDe("dias-trocados-livre");
    var n = l.missao.day + 1;
    while (l.certos.indexOf(n) !== -1) n++;
    var nome = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"][(l.inicio - 1 + n - 1) % 7];
    var v = await ver("dias-trocados-livre", tela, mutante);
    if (v.texto.indexOf("O próximo dia da missão é " + nome + ".") === -1) e.push(tela + ": o próximo dia não é " + nome);
  };
}

var CASOS = {
  hoje: trilha("dias-trocados", "hoje"),
  hojeFuturo: trilha("dias-trocados-futuro", "hoje"),
  hojeSemRede: trilha("dias-trocados", "hoje", { depoisSemRede: true }),
  missao: trilha("dias-trocados", "missao"),
  missaoSemRede: trilha("dias-trocados", "missao", { depoisSemRede: true }),
  missaoDoPar: trilha("dias-trocados-par", "missao"),
  dia30: trilha("dias-trocados-fim", "dia-30"),
  dia30SemRede: trilha("dias-trocados-fim", "dia-30", { depoisSemRede: true }),
  proximoNoHoje: proximoDia("hoje"),
  proximoNoRegistro: proximoDia("checkin"),
  proximoNoDificil: proximoDia("dia-dificil"),
  linhaDosDias: async function (m, e) {
    var agora = await ver("dias-trocados", "missao", m);
    if (agora.texto.indexOf("Dias: qua, qui, sex, sáb e dom") === -1) e.push("a Missão não mostra os dias que valem hoje");
    var antes = await ver("dias-trocados-futuro", "missao", m);
    if (antes.texto.indexOf("Dias: seg, ter, qua, qui e sex") === -1) e.push("a Missão trocou os dias antes da hora");
  },
  /* Sem o campo (servidor antigo) e com null: a mesma tela e a mesma cópia. */
  semHistorico: async function (m, e) {
    for (var tela of ["hoje", "missao"]) {
      var comNulo = await ver("solo-com-dias", tela, m);
      var semCampo = await ver("solo-com-dias", tela, m, { semCampo: true });
      if (comNulo.texto !== semCampo.texto || json(comNulo.livres) !== "[]") e.push(tela + ": sem histórico a tela mudou");
      if (/trocasDias|weekday_history/.test(json(comNulo.copias) + json(semCampo.copias))) e.push(tela + ": sem histórico a cópia mudou");
    }
    var perdido = await ver("dias-trocados", "missao", m, { semCampo: true });
    if (json(perdido.livres) === json((await livresDe("dias-trocados")).certos)) e.push("o apoio não tirou o campo da resposta");
  }
};

var MUTANTES = [
  { nome: "trilha ignora as trocas", casos: ["hoje", "missao"], arquivo: "registro-dias.js", de: "modelo.semanaDia1, modelo.trocasDias)", para: "modelo.semanaDia1)" },
  { nome: "Hoje não lê as trocas", casos: ["hoje"], arquivo: "hoje.js", de: "    trocasDias: lerTrocasDosDias(missao, sequencia),\n", para: "" },
  { nome: "Hoje não guarda as trocas", casos: ["hojeSemRede"], arquivo: "hoje.js", de: "    trocasDias: modelo.trocasDias || undefined,\n", para: "" },
  { nome: "próximo dia do Hoje", casos: ["proximoNoHoje"], arquivo: "hoje.js", de: "modelo.duracao, modelo.trocasDias)", para: "modelo.duracao)" },
  { nome: "Missão não lê as trocas", casos: ["missao"], arquivo: "missao.js", de: "    trocasDias: NexusDias.trocas(missao && missao.weekday_history),\n", para: "" },
  { nome: "Missão não guarda as trocas", casos: ["missaoSemRede"], arquivo: "missao.js", de: "      trocasDias: modelo.trocasDias || undefined,\n", para: "" },
  { nome: "Missão mostra os dias originais", casos: ["linhaDosDias"], arquivo: "missao.js", de: "NexusDias.diasNoDia(modelo.diasSemana, modelo.trocasDias, ", para: "NexusDias.diasNoDia(modelo.diasSemana, null, " },
  { nome: "Dia 30 não lê as trocas", casos: ["dia30"], arquivo: "dia-30.js", de: "    trocasDias: NexusDias.trocas(missao.weekday_history),\n", para: "" },
  { nome: "Dia 30 não guarda as trocas", casos: ["dia30SemRede"], arquivo: "dia-30.js", de: "      trocasDias: modelo.trocasDias || undefined,\n", para: "" },
  { nome: "Dia 30 pinta com os originais", casos: ["dia30"], arquivo: "dia-30.js", de: "modelo.semanaDia1, modelo.trocasDias)", para: "modelo.semanaDia1)" },
  { nome: "registro e dia difícil com os originais", casos: ["proximoNoRegistro"], arquivo: "dias-da-missao.js", de: "var historico = trocas(missao.weekday_history);", para: "var historico = null;" },
  { nome: "a troca vale para o passado", casos: ["hoje"], arquivo: "dias-da-missao.js", de: "if (t.from_day <= dia) valem", para: "if (true) valem" }
];

async function rodar(nome, mutante) {
  var e = [];
  try { await CASOS[nome](mutante, e); } catch (erro) { e.push(nome + ": a tela não respondeu: " + String(erro.message || erro).split("\n")[0]); }
  return e;
}

/* Cópia sem a marca «proprios»: a conta de faltas também respeita as trocas. */
function conferirCopiaAntiga() {
  function conta(fonte) {
    var guardado = { nexus_v2_hoje: JSON.stringify({ versao: 1, id: 7, dia: 10, duracao: 30, semanaDia1: 1, diasSemana: [5, 6, 7], trocasDias: [{ from_day: 8, days: [1, 2, 3] }], missedBefore: 4, hojeFeito: false, feitos: [6], dificeis: null }) };
    var janela = { NexusDias: carregarDias(), NexusAbas: {} };
    vm.runInNewContext(fonte, { window: janela, NexusDias: janela.NexusDias, NexusAbas: {}, localStorage: { getItem: function (k) { return guardado[k] || null; }, setItem: function (k, v) { guardado[k] = v; } } });
    return JSON.parse(guardado.nexus_v2_hoje).feitos.length;
  }
  var fonte = ler("registro-dias.js");
  if (conta(fonte) !== 1) falhas.push("a cópia antiga perdeu o registro da própria pessoa");
  if (conta(fonte.replace("c.semanaDia1, c.trocasDias)", "c.semanaDia1)")) !== 0) falhas.push("mutante passou: cópia antiga ignora as trocas");
}

async function principal() {
  conferirContas();
  conferirCopiaAntiga();
  MUTANTES.forEach(function (m) { if (ler(m.arquivo).split(m.de).length !== 2) falhas.push("mutante sem alvo único: " + m.nome); });
  /* Quem fizer conta de dias numa tela nova tem de passar as trocas. */
  fs.readdirSync(raiz).filter(function (n) { return /\.js$/.test(n) && n !== "dias-da-missao.js"; }).forEach(function (n) {
    (ler(n).match(/NexusDias\.(verificador|proximoNome)\([^\n]*/g) || []).forEach(function (linha) { if (linha.indexOf("trocasDias") === -1) falhas.push(n + ": conta de dias sem as trocas: " + linha); });
  });
  var chromium = null;
  ["playwright", "/opt/node22/lib/node_modules/playwright"].forEach(function (t) { if (!chromium) try { chromium = require(t).chromium; } catch (e) {} });
  if (!chromium) throw new Error("sem Playwright, as telas não foram conferidas");
  var s = http.createServer();
  var porta = await escutar(s);
  await new Promise(function (r) { s.close(r); });
  API = "http://127.0.0.1:" + porta;
  process.env.TZ = "Europe/Lisbon";
  var mock = spawn(process.execPath, [path.join(__dirname, "mock-api.js")], { env: Object.assign({}, process.env, { NEXUS_MOCK_PORTA: String(porta), TZ: "Europe/Lisbon" }), stdio: "ignore" });
  var servidor = site();
  try {
    SITE = "http://127.0.0.1:" + (await escutar(servidor)) + "/nexus-v2/";
    for (var n = 0; n < 200; n++) {
      if (await fetch(API + "/api/notifications/vapid-key").then(function () { return true; }, function () { return false; })) break;
      await new Promise(function (r) { setTimeout(r, 100); });
    }
    navegador = await chromium.launch();
    for (var nome of Object.keys(CASOS)) falhas = falhas.concat(await rodar(nome, null));
    if (!falhas.length) {
      var fila = MUTANTES.slice();
      await Promise.all([1, 2, 3].map(async function () {
        while (fila.length) {
          var m = fila.shift();
          for (var c of m.casos) {
            var pego = await rodar(c, m);
            if (!pego.length) falhas.push("mutante passou: " + m.nome + " (" + c + ")");
            else if (/a tela não respondeu/.test(pego[0])) falhas.push("mutante reprovado só porque a tela não abriu: " + m.nome);
          }
        }
      }));
    }
  } finally {
    if (navegador) await navegador.close();
    servidor.close();
    mock.kill();
  }
  if (falhas.length) { console.error("FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("OK: dias trocados no meio da missão, " + Object.keys(CASOS).length + " casos e " + (MUTANTES.length + 1) + " mutantes.");
}

principal().catch(function (erro) { console.error("FALHOU: " + (erro.stack || erro)); process.exit(1); });
