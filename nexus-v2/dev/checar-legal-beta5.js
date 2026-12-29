/* Textos legais beta-5 (30/12/2026; inclui o que veio da beta-4 (aprovados pelo Isaac em 11/12/2026, «Aprovo a beta 4»,
   memoria/decisoes/2026-12-11-beta-4-aprovada.md): o Grande Irmão da dupla
   no Duo, com novo aceite de todos. Continua valendo o que veio da beta-3
   (decisão de 01/12, «Sim nas três»): a Anthropic (Claude), processamento nos
   EUA, nome único «Grande Irmão», descrição da missão com prazo e como apagar.
   - termos.html e privacidade.html são gerados pelo gerador do conselho
     (nunca editados à mão) a partir de legal-textos.js (versão e data);
   - o site manda beta-5 no cadastro e na reaceitação;
   - a Política mostra a tela de aceite da dupla com as MESMAS frases
     da tela (grande-irmao-duo-textos.js), o nome do botão de parar, o que vai
     à Anthropic no Duo (só a pergunta e o contrato) e o que cada um vê quando
     só um aceitou; os Termos explicam o Grande Irmão da dupla;
   - a tela chama o assistente só de «Grande Irmão» e avisa no campo do
     contexto que ele vai à Anthropic.
   Casos negados: versão antiga, OpenAI de volta, «assistente Nexus», frase
   da tela diferente da Política, notas da dupla indo à Anthropic, marcador
   interno entre colchetes.
   Rode na raiz do repositório: node nexus-v2/dev/checar-legal-beta5.js */

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var raiz = path.join(__dirname, "..");
var falhas = [];
function ler(nome) {
  return fs.readFileSync(path.join(raiz, nome), "utf8");
}
function semMarcas(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
}

function conferirVersao(fonte) {
  var janela = {};
  vm.runInNewContext(fonte, { window: janela, document: { querySelectorAll: function () { return []; } } });
  var L = janela.NexusLegal || {};
  var erros = [];
  if (L.VERSAO_TERMOS !== "beta-5" || L.VERSAO_PRIVACIDADE !== "beta-5") erros.push("legal-textos.js: as versões são beta-5 (novo aceite)");
  if (L.DATA_VERSAO !== "30/12/2026" || L.DATA_PRIVACIDADE !== "30/12/2026") erros.push("legal-textos.js: o aceite e a Privacidade valem a partir de 30/12/2026");
  return erros;
}
var legal = ler("legal-textos.js");
falhas = falhas.concat(conferirVersao(legal));
if (!conferirVersao(legal.replace('var VERSAO_TERMOS = "beta-5";', 'var VERSAO_TERMOS = "beta-4";')).length) falhas.push("caso negado não reprovou: versão antiga");
if (!conferirVersao(legal.replace('var DATA_VERSAO = "30/12/2026";', 'var DATA_VERSAO = "11/12/2026";')).length) falhas.push("caso negado não reprovou: data antiga");

/* As frases da tela da dupla (fonte única: grande-irmao-duo-textos.js). */
var ctxGi = { window: {} };
vm.runInNewContext(ler("grande-irmao-duo-textos.js"), ctxGi);
var GT = ctxGi.window.NexusGiDuo.TEXTOS;

function conferirPaginas(termos, privacidade) {
  var erros = [];
  var t = semMarcas(termos);
  var p = semMarcas(privacidade);
  /* Beta-5: os dois textos valem desde 30/12/2026. */
  [["termos.html", t, "30/12/2026"], ["privacidade.html", p, "30/12/2026"]].forEach(function (par) {
    if (/OpenAI/i.test(par[1])) erros.push(par[0] + ": a OpenAI saiu");
    if (/assistente [“"]?Nexus/.test(par[1])) erros.push(par[0] + ": o assistente se chama só Grande Irmão");
    if (!/Anthropic/.test(par[1])) erros.push(par[0] + ": nomeia a Anthropic");
    if (!/Grande Irmão/.test(par[1])) erros.push(par[0] + ": nomeia o Grande Irmão");
    if (par[1].indexOf("Versão beta-5 \u00B7 em vigor desde " + par[2]) === -1) erros.push(par[0] + ": versão beta-5 e data " + par[2] + " na página");
    if (/\[(CONFERIR|DESCONHECIDO|DECIDIR|LACUNA)/i.test(par[1])) erros.push(par[0] + ": marcador interno no texto público");
    /* Nenhum colchete no texto público (beta-4: as fontes já vêm limpas). */
    if (/[\[\]]/.test(par[1])) erros.push(par[0] + ": sobrou colchete no texto público");
    if (/RASCUNHO|Aviso interno|a confirmar com a Clara|definir ao publicar/i.test(par[1])) erros.push(par[0] + ": sobrou nota interna");
    /* Revisão do Argos (PR 69): nenhuma versão antiga no texto público (o
       consentimento da nota, «nota-beta-2», é outro texto e fica de fora). */
    if (/(^|[^-\w])beta-[0-3]\b/.test(par[1].replace(/nota-beta-2/g, ""))) erros.push(par[0] + ": sobrou uma versão antiga («beta-3» ou antes) no texto público");
  });
  [
    "pedimos que o processamento fique nos EUA",
    "não usa o que enviamos para treinar modelos",
    "as perguntas que o assistente faz para pedir a descrição da sua missão não contam nesse limite",
    "as notas dos seus registros do dia nessa missão",
    "Na descrição da missão e nas perguntas ao Grande Irmão, não escreva diagnóstico, remédio ou doença",
    "Descrição da missão (até 280 caracteres)",
    "Apagado quando a missão termina ou em até 30 dias depois, ou antes, se você apagar o texto ou a conta",
    "para apagar a descrição da missão, abra a missão, esvazie o campo e guarde"
  ].forEach(function (trecho) {
    if (p.indexOf(trecho) === -1) erros.push("privacidade.html: falta «" + trecho + "»");
  });
  if (t.indexOf("o servidor envia à Anthropic (empresa dos EUA)") === -1) erros.push("termos.html: o envio à Anthropic");
  /* Beta-4: o Grande Irmão da dupla. A tela de aceite na Política é a da tela de verdade. */
  var noAceite = [GT.titulo, GT.aceiteTexto, "Caixa para marcar: \u201C" + GT.aceiteCaixa + "\u201D"];
  noAceite.forEach(function (frase) {
    if (p.indexOf(frase) === -1) erros.push("privacidade.html: a tela de aceite da dupla difere da tela («" + frase.slice(0, 50) + "…»)");
  });
  if (GT.aceiteTexto.indexOf("Se um de vocês sair do Duo, as notas da dupla são apagadas para os dois.") === -1) erros.push("grande-irmao-duo-textos.js: falta a frase nova do aceite");
  [
    "toque em \u201C" + GT.desistir + "\u201D",
    "A cada pergunta, sua ou do seu parceiro, o assistente recebe só essa pergunta, se hoje é dia livre e os campos do contrato da missão (os mesmos da lista acima, menos o quando e onde e a descrição da missão); as notas da dupla, as notas do check-in e o resumo das conversas da missão Solo não são enviados.",
    "Vai ao Grande Irmão só na missão Solo, em cada resposta; no Duo não vai, porque os dois leem a resposta",
    "O “quando e onde” e a descrição da missão não são enviados ao Grande Irmão da dupla, porque os dois leem a resposta.",
    ": as perguntas e, na missão Solo, a descrição vão para a Anthropic, a empresa da IA, e, no Duo, seu parceiro também lê as perguntas.",
    "ou apagar a conta. O dia registrado continua. No Duo, as notas do dono da missão também são apagadas quando ele sai",
    "Até 12 meses depois do fim da missão (regra acima), ou antes, se você apagar a conta.",
    "Se o par acaba antes (alguém sai, segue solo, bloqueia pelo chat ou apaga a conta), apagamos na hora: no Rival, os contatos dos dois; no Duo, o de quem deixa a missão, e no bloqueio sai o do parceiro.",
    "Se só um aceitou, o outro não é obrigado a nada: quem não aceitou não faz perguntas ao Grande Irmão da dupla, mas vê, nas notas da dupla, as perguntas e as respostas de quem aceitou.",
    "Retirar apaga as suas perguntas e as respostas a elas das notas da dupla",
    "Notas da dupla (perguntas ao Grande Irmão e respostas, no Duo)",
    "isso é apagado deste aparelho"
  ].forEach(function (trecho) {
    if (p.indexOf(trecho) === -1) erros.push("privacidade.html: falta «" + trecho.slice(0, 60) + "…»");
  });
  if (/vai ao assistente em cada resposta|menos o quando e onde\);/.test(p)) erros.push("privacidade.html: a descrição não vai à IA no Duo (PR 102 do servidor)");
  if (/pode ser enviado à Anthropic também quando seu parceiro/.test(p)) erros.push("privacidade.html: as notas da dupla não vão à Anthropic (routes/assistant-duo.js, PR 75)");
  ["Grande Irmão da dupla. Na missão Duo, o Grande Irmão funciona para a dupla.", "Você pode retirar o consentimento quando quiser, na tela do Duo", "O limite é de 4 perguntas por pessoa por dia, somando Solo e Duo."].forEach(function (trecho) {
    if (t.indexOf(trecho) === -1) erros.push("termos.html: falta «" + trecho + "»");
  });
  /* Beta-5: regras, suspensão, o aviso que liga sozinho e a prova do aceite. */
  ["6. Regras do Nexus e Comunidade", "Suspender a conta.", "até 15 dias", "A exceção é o aviso de mensagem nova do chat"].forEach(function (trecho) {
    if (t.indexOf(trecho) === -1) erros.push("termos.html: falta «" + trecho + "»");
  });
  if (p.indexOf("Por 5 anos guardamos um código feito a partir do seu e-mail") === -1) erros.push("privacidade.html: a prova do aceite (seção 9)");
  return erros;
}
var termos = ler("termos.html");
var privacidade = ler("privacidade.html");
falhas = falhas.concat(conferirPaginas(termos, privacidade));
if (!conferirPaginas(termos.replace("A exceção é o aviso de mensagem nova do chat", ""), privacidade).length) falhas.push("caso negado não reprovou: aviso que liga sozinho fora dos Termos");
if (!conferirPaginas(termos, privacidade.replace("Por 5 anos guardamos", "Guardamos")).length) falhas.push("caso negado não reprovou: prova sem prazo");
/* Excluir conta (página da loja): não promete menos nem mais que a seção 9. */
function conferirExcluir(h) {
  var x = semMarcas(h);
  return ["e as denúncias que você fez", "por 5 anos, um código no lugar do seu e-mail", "a duração, o tipo de prova e o mínimo copiados da sua", "existe uma cópia cifrada, feita em geral uma vez por dia", "somem do Resend até 30 dias depois do envio", "Detalhes na seção 9 da Política de Privacidade."]
    .filter(function (f) { return x.indexOf(f) === -1; });
}
/* Trechos dos Termos que não podem sumir numa geração: um caso negado cada. */
var TERMOS_PROTEGIDOS = ["Missão de parar.", "guardada por 5 anos", "O e-mail.", "No Rival,", "Limite de responsabilidade.", "Este limite não vale", "lei de Portugal", "só são guardados se você aceitar", "a duração, o tipo de prova"];
function conferirProtegidos(h) {
  var x = semMarcas(h);
  return TERMOS_PROTEGIDOS.filter(function (f) { return x.indexOf(f) === -1; });
}
conferirProtegidos(termos).forEach(function (f) { falhas.push("termos.html: falta «" + f + "»"); });
TERMOS_PROTEGIDOS.forEach(function (f) {
  if (conferirProtegidos(termos.split(f).join("")).indexOf(f) === -1) falhas.push("caso negado não reprovou: Termos sem «" + f + "»");
});
function conferirCopiaDoRival(h) {
  return semMarcas(h).indexOf("a duração, o tipo de prova") === -1 ? ["a duração, o tipo de prova"] : [];
}
conferirCopiaDoRival(privacidade).forEach(function (f) { falhas.push("privacidade.html: falta «" + f + "»"); });
if (!conferirCopiaDoRival(privacidade.split("a duração, o tipo de prova").join("")).length) falhas.push("caso negado não reprovou: Privacidade sem a duração e o tipo de prova");
var excluir = ler("excluir-conta.html");
conferirExcluir(excluir).forEach(function (f) { falhas.push("excluir-conta.html: falta «" + f + "»"); });
if (!conferirExcluir(excluir.replace("por 5 anos", "por um tempo")).length) falhas.push("caso negado não reprovou: excluir-conta sem os 5 anos");
if (/não prometemos prazo até existir uma rotina/.test(excluir)) falhas.push("excluir-conta.html: a frase velha do backup");
if (!conferirPaginas(termos, privacidade.replace("Anthropic (assistente", "OpenAI (assistente")).length) falhas.push("caso negado não reprovou: OpenAI de volta");
if (!conferirPaginas(termos.replace("Política de Privacidade (beta-5)", "Política de Privacidade (beta-3)"), privacidade).length) falhas.push("caso negado não reprovou: «beta-3» nos Termos");
if (!conferirPaginas(termos, privacidade.replace("No beta não enviamos", "No beta-2 não enviamos")).length) falhas.push("caso negado não reprovou: «No beta-2» na Privacidade");
if (!conferirPaginas(termos, privacidade.replace(" Se um de vocês sair do Duo, as notas da dupla são apagadas para os dois.</p>", "</p>")).length) falhas.push("caso negado não reprovou: aceite da Política sem a frase nova");
if (!conferirPaginas(termos, privacidade.replace("as notas da dupla, as notas do check-in e o resumo", "as notas do check-in e o resumo")).length) falhas.push("caso negado não reprovou: notas da dupla fora da frase da Anthropic");
if (!conferirPaginas(termos, privacidade.replace("menos o quando e onde e a descrição da missão)", "menos o quando e onde)")).length) falhas.push("caso negado não reprovou: a descrição indo à IA no Duo");
if (!conferirPaginas(termos, privacidade.replace("; no Duo não vai, porque os dois leem a resposta", "")).length) falhas.push("caso negado não reprovou: a linha da descrição sem o Duo");
if (!conferirPaginas(termos, privacidade.replace(", e no bloqueio sai o do parceiro", "")).length) falhas.push("caso negado não reprovou: contato da Porta Aberta sem o bloqueio");
if (!conferirPaginas(termos, privacidade.replace(" No Duo, as notas do dono da missão também são apagadas quando ele sai", "")).length) falhas.push("caso negado não reprovou: nota do dono sem a saída do Duo");
if (!conferirPaginas(termos, privacidade.replace("é apagado deste aparelho", "é apagado deste aparelho [conferir]")).length) falhas.push("caso negado não reprovou: colchete no texto público");
if (!conferirPaginas(termos, privacidade.replace("toque em \u201CParar de usar o Grande Irmão da dupla\u201D", "toque em \u201CParar de usar\u201D")).length) falhas.push("caso negado não reprovou: nome do botão diferente");
if (conferirPaginas(termos.replace("</main>", "<p>nota-beta-2</p></main>"), privacidade).length) falhas.push("o consentimento nota-beta-2 não pode reprovar");
if (!conferirPaginas(termos.replace("Grande Irmão", "Nexus"), privacidade.replace(/assistente “Grande Irmão”/g, "assistente “Nexus”")).length) falhas.push("caso negado não reprovou: assistente Nexus");

/* A tela: nome único e aviso no campo do contexto. */
var AVISO = "Não escreva diagnóstico, remédio ou doença aqui. Na missão Solo, o texto vai para a Anthropic, a empresa da IA, para o Grande Irmão responder.";
var ctx = {};
vm.runInNewContext(ler("contexto.js"), { window: ctx, navigator: {}, location: {}, URLSearchParams: URLSearchParams });
if (!ctx.NexusContexto || ctx.NexusContexto.TEXTOS.avisoSaude !== AVISO) falhas.push("contexto.js: o aviso de saúde aprovado");
if (/Nexus responde|assistente Nexus/.test(ler("contexto.js") + ler("dados-textos.js"))) falhas.push("os textos chamam o assistente de Grande Irmão");
if (ler("hoje.html").indexOf('id="assistente-titulo">Grande Irmão</h2>') === -1) falhas.push("Hoje: a conversa se chama Grande Irmão");
/* 24/12: a descrição saiu do começo; o campo e o aviso ficam no Hoje e na Missão. */
if (/name="context"|id="contexto"/.test(ler("onboarding.html"))) falhas.push("onboarding.html: campo da descrição sem o aviso");
[["hoje.html", "assistente-contexto-aviso-saude"], ["missao.html", "contexto-aviso-saude"]].forEach(function (par) {
  var h = ler(par[0]);
  if (h.indexOf('id="' + par[1] + '"') === -1 || !/data-texto-contexto="avisoSaude"/.test(h)) falhas.push(par[0] + ": o aviso de saúde no campo do contexto");
  if (!new RegExp('aria-describedby="[^"]*' + par[1]).test(h)) falhas.push(par[0] + ": o campo aponta o aviso (aria-describedby)");
  if (h.indexOf(AVISO) !== -1) falhas.push(par[0] + ": o aviso fica num lugar só (contexto.js)");
  /* Revisão da Clara: acima do campo, com a mesma classe nas 2 telas. */
  var iAviso = h.indexOf('id="' + par[1] + '"');
  var iCampo = h.indexOf("<textarea", h.lastIndexOf("<", iAviso));
  var tagAviso = h.slice(h.lastIndexOf("<", iAviso), h.indexOf(">", iAviso));
  if (iCampo === -1 || iCampo < iAviso) falhas.push(par[0] + ": o aviso de saúde vem acima do campo");
  if (!/class="aviso-saude"/.test(tagAviso)) falhas.push(par[0] + ": o aviso usa a classe comum .aviso-saude");
});
var blocoAviso = (ler("base.css").match(/\.aviso-saude \{[^}]*\}/) || [""])[0];
if (!/font: var\(--text-body\);/.test(blocoAviso) || !/color: var\(--text\);/.test(blocoAviso) || /muted|danger/.test(blocoAviso)) falhas.push("base.css: o aviso de saúde em cor de texto e tamanho do corpo");
if (/contexto da missão|o contexto da sua missão|check-ins como contexto/.test(semMarcas(ler("privacidade.html")) + semMarcas(ler("termos.html")))) falhas.push("textos legais: «descrição» no lugar de «contexto» (decisão de 01/12)");
/* Revisão da Clara (2.ª rodada): sem «contexto» nem «salve» no que a pessoa lê
   (legais e textos das notas), o e-mail do rodapé com o ponto colado, o
   ícone de «Enviando…» parado com movimento reduzido e o risco de até 2 anos. */
var publico = semMarcas(ler("privacidade.html")) + " " + semMarcas(ler("termos.html"));
if (/contexto/i.test(publico)) falhas.push("textos legais: sobrou «contexto»");
if (/esvazie o campo e salve/.test(publico) || publico.indexOf("esvazie o campo e guarde") === -1) falhas.push("textos legais: «guarde», como o botão");
if (publico.indexOf("Se a segurança da Anthropic marcar uma mensagem como risco, ela pode guardar essa mensagem por até 2 anos.") === -1) falhas.push("privacidade: a frase aprovada dos 2 anos");
var dadosTextos = ler("dados-textos.js");
if (/como contexto/.test(dadosTextos)) falhas.push("dados-textos.js: as notas sem «contexto»");
["termos.html", "privacidade.html"].forEach(function (n) {
  if (!/<span class="linha-email"><a href="mailto:[^"]+">[^<]+<\/a>\.<\/span>/.test(ler(n))) falhas.push(n + ": e-mail do rodapé e ponto na mesma linha própria");
});
if (!/\.rodape-legal \.linha-email a \{[^}]*display: inline;/.test(ler("legal.css"))) falhas.push("legal.css: o link do e-mail do rodapé é inline");
if (!/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.spinner \{\s*animation: none;/.test(ler("base.css"))) falhas.push("base.css: o ícone de «Enviando…» para com movimento reduzido");
if (ler("sw.js").indexOf('CACHE = "nexus-v2-v140"') === -1) falhas.push("o cache não está em nexus-v2-v140");

if (falhas.length) {
  console.error("FALHOU:\n- " + falhas.join("\n- "));
  process.exit(1);
}
console.log("ok: textos legais beta-5 (Grande Irmão da dupla, aceite igual à tela, botão de parar, Anthropic no Duo) e o que veio da beta-3, novo aceite e aviso no campo, com casos negados");
