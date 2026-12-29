/* Pedido do Isaac (28/11): no rodapé do comentário aparece só «Apoiar».
   Denunciar e bloquear ficam no «⋯» do canto (28/12), o mesmo do post; pressão
   longa e menu de contexto abrem a mesma folha. Sem rota nova. */
var fs = require("fs");
var path = require("path");
var falhas = [];

function ler(nome) {
  return fs.readFileSync(path.join(__dirname, "..", nome), "utf8").replace(/\r\n/g, "\n");
}

var js = ler("comunidade.js");
var css = ler("comunidade.css");
var sw = ler("sw.js");

var item = (js.match(/function itemDoComentario\([\s\S]*?\n\}/) || [""])[0];
var mais = (js.match(/function botaoDeMaisDoComentario\([\s\S]*?\n\}/) || [""])[0];
var noRodape = (item.match(/rodape\.appendChild\([^)]*\)/g) || []).join();
if (noRodape !== "rodape.appendChild(apoio)") falhas.push("o rodapé do comentário tem mais que «Apoiar»: " + noRodape);
if (/btn-denunciar-comentario|btn-bloquear-comentario|btn-denunciar-pessoa/.test(js + css)) falhas.push("sobrou o botão escondido: seriam dois iguais para teclado e leitor de tela");
if (!/if \(!meu\) \{\s*var mais = botaoDeMaisDoComentario\(/.test(item) || !/cabeca\.appendChild\(mais\)/.test(item)) falhas.push("o «⋯» é só no comentário de outra pessoa, no canto");
if (!/mais\.className = "btn btn-mais"/.test(mais) || !/setAttribute\("aria-label", rotulo\)/.test(mais)) falhas.push("o «⋯» não é o mesmo do post, com nome");
if (!/abrirFolha\(estado\.post, mais, comentario\)/.test(mais) || !/abrirBloqueio\(estado\.post, comentario, mais\)/.test(mais)) falhas.push("a folha não recebe o comentário certo");
if (!/ligarDenunciaPorToque\(item, mais\)/.test(item)) falhas.push("a pressão longa não está ligada ao item");
var gesto = (js.match(/function ligarDenunciaPorToque\([\s\S]*?\n\}/) || [""])[0];
if (!/"touchstart"/.test(gesto) || !/"touchmove"/.test(gesto)) falhas.push("falta pressão longa com cancelamento por movimento");
if (!/"contextmenu"/.test(gesto)) falhas.push("falta o menu de contexto");
if (!/event\.preventDefault\(\)/.test(gesto)) falhas.push("o menu de contexto do sistema não foi segurado");
if (!/folha && folha\.open/.test(gesto) || !/mais && mais\.open/.test(gesto)) falhas.push("a folha pode abrir duas vezes");
if (!/botao\.click\(\)/.test(gesto)) falhas.push("o gesto não abre a folha do «⋯»");
if (!/apoioDoComentario\(estado, comentario\)/.test(js)) falhas.push("«Apoiar» saiu do comentário");

if (sw.indexOf('CACHE = "nexus-v2-v140"') === -1) falhas.push("o cache não está em nexus-v2-v140");

if (falhas.length) {
  console.error("FALHOU (" + falhas.length + "):\n- " + falhas.join("\n- "));
  process.exit(1);
}
console.log("ok: rodapé só com «Apoiar», «⋯» no comentário de outra pessoa, pressão longa/contexto e cache v138");
