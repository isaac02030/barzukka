/* O Google pode mostrar a página inicial, a Privacidade e os Termos.
   As telas do app levam noindex. O robots.txt não bloqueia nada (página
   bloqueada não é lida, e o noindex não é visto).
   Rode na raiz do repositório: node nexus-v2/dev/checar-google.js */

var fs = require("fs");
var path = require("path");

var repo = path.join(__dirname, "..", "..");
var SITE = "https://nexusnew.lol/";
var PUBLICAS = ["privacidade.html", "termos.html"];

function ler(nome) {
  return fs.readFileSync(path.join(repo, nome), "utf8").replace(/\r\n/g, "\n");
}

/* noindex que vale: meta robots no <head>, fora de comentário e de script. */
function temNoindex(html) {
  var cabeca = (html.split(/<\/head>/i)[0] || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "");
  return /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(cabeca);
}

function conferir(arquivos) {
  var falhas = [];
  if (temNoindex(arquivos["index.html"])) falhas.push("a raiz tem noindex");
  Object.keys(arquivos).forEach(function (nome) {
    if (!/^nexus-v2\/[^/]+\.html$/.test(nome)) return;
    var publica = PUBLICAS.indexOf(nome.slice("nexus-v2/".length)) !== -1;
    if (publica && temNoindex(arquivos[nome])) falhas.push(nome + ": era para aparecer no Google");
    if (!publica && !temNoindex(arquivos[nome])) falhas.push(nome + ": tela do app sem noindex");
  });
  var robots = arquivos["robots.txt"] || "";
  if (/^\s*disallow\s*:\s*\S/im.test(robots)) falhas.push("o robots.txt bloqueia página");
  if (robots.indexOf("Sitemap: " + SITE + "sitemap.xml") === -1) falhas.push("o robots.txt não aponta o sitemap");
  var noMapa = ((arquivos["sitemap.xml"] || "").match(/<loc>[^<]*<\/loc>/g) || []).map(function (l) { return l.slice(5, -6); });
  var esperado = [SITE].concat(PUBLICAS.map(function (n) { return SITE + "nexus-v2/" + n; }));
  if (noMapa.slice().sort().join() !== esperado.slice().sort().join()) falhas.push("o sitemap não é a raiz, a Privacidade e os Termos");
  return falhas;
}

var arquivos = {};
["index.html", "robots.txt", "sitemap.xml"].concat(
  fs.readdirSync(path.join(repo, "nexus-v2"))
    .filter(function (n) { return /\.html$/.test(n); })
    .map(function (n) { return "nexus-v2/" + n; })
).forEach(function (nome) {
  if (fs.existsSync(path.join(repo, nome))) arquivos[nome] = ler(nome);
});

var falhas = conferir(arquivos);

/* Casos negados, em cópia na memória: a checagem tem de acusar. */
function negado(nome, mudar, esperado) {
  var copia = Object.assign({}, arquivos);
  copia[nome] = mudar(copia[nome]);
  if (copia[nome] === arquivos[nome] || conferir(copia).indexOf(esperado) === -1) {
    falhas.push("caso negado não acusou: " + esperado);
  }
}
var NOINDEX = '<meta name="robots" content="noindex">';
negado("nexus-v2/hoje.html", function (t) { return t.replace(NOINDEX, ""); }, "nexus-v2/hoje.html: tela do app sem noindex");
negado("nexus-v2/crise.html", function (t) { return t.replace(NOINDEX, "<!-- " + NOINDEX + " -->"); }, "nexus-v2/crise.html: tela do app sem noindex");
negado("index.html", function (t) { return t.replace("<head>", "<head>\n  " + NOINDEX); }, "a raiz tem noindex");

if (falhas.length) {
  console.log("FALHOU:\n- " + falhas.join("\n- "));
  process.exit(1);
}
console.log("ok: raiz, Privacidade e Termos no Google; telas do app com noindex; casos negados acusados");
