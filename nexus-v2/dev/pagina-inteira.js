/* Só para os checadores: devolve o HTML da página com o código dos arquivos que
   saíram dela (CSP) de volta no lugar, com o recuo antigo. Assim as checagens de
   texto continuam olhando o mesmo código, sem afrouxar. Não é usado no site. */
var fs = require("fs");
var path = require("path");
var SAIRAM = ["tema-inicio", "tema-offline", "sessao-e-tema", "index-inicio", "grande-irmao-inicio", "confirmar-email-inicio", "nova-senha-inicio", "recuperacao-inicio", "conta-excluida", "crise", "recuperacao", "carregar-ia-exemplo", "carregar-convite-exemplo"];

module.exports = function (nome) {
  var pasta = path.join(__dirname, "..");
  return fs.readFileSync(path.join(pasta, nome), "utf8").replace(/\r\n/g, "\n").replace(/<script src="([a-z-]+)\.js"><\/script>/g, function (tudo, arquivo) {
    if (SAIRAM.indexOf(arquivo) === -1) return tudo;
    var codigo = fs.readFileSync(path.join(pasta, arquivo + ".js"), "utf8").replace(/\r\n/g, "\n");
    return "<script>\n" + codigo.replace(/^(?=.)/gm, "    ") + "  </script>";
  });
};
