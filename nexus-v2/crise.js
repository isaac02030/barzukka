(function () {
  var linha = document.getElementById("linha-denuncia");
  var de = "";
  try {
    de = new URLSearchParams(location.search).get("de") || "";
  } catch (erro) {
    de = "";
  }
  /* Transtorno alimentar (?tipo=, crisis_kind do servidor): a frase aprovada
     acima dos mesmos números. Só os três tipos; o resto não muda nada. */
  var tipo = "";
  try {
    tipo = new URLSearchParams(location.search).get("tipo") || "";
  } catch (erroTipo) {
    tipo = "";
  }
  var FRASES_ALIMENTAR = { alimentar: "criseAlimentar", alimentar_suave: "criseAlimentarSuave", alimentar_outra: "criseAlimentarOutra" };
  if (linha && window.NexusComunidade && Object.prototype.hasOwnProperty.call(FRASES_ALIMENTAR, tipo)) {
    linha.textContent = window.NexusComunidade.TEXTOS[FRASES_ALIMENTAR[tipo]];
    linha.hidden = false;
    return;
  }
  if (linha && de === "denuncia" && window.NexusComunidade) {
    linha.textContent = window.NexusComunidade.TEXTOS.denunciaCrise;
    linha.hidden = false;
  }
  /* Chat (spec do chat, seção 2): a mensagem não foi enviada. Só esta
     linha acima dos números; os números e o resto da tela não mudam. */
  if (linha && de === "chat" && window.NexusChat) {
    linha.textContent = window.NexusChat.TEXTOS.criseLinha;
    linha.hidden = false;
  }
})();
(function () {
  var idioma = "";
  try {
    idioma = String(navigator.language || "").toLowerCase();
  } catch (erro) {
    idioma = "";
  }
  if (idioma.indexOf("pt-br") === 0) {
    var paises = document.getElementById("paises");
    var brasil = document.getElementById("bloco-brasil");
    if (paises && brasil) paises.insertBefore(brasil, paises.firstChild);
  }
})();
var voltar = document.getElementById("voltar-missao");
var logado = false;
try {
  logado = !!localStorage.getItem("nexus_v2_token");
} catch (erroLogin) {
  logado = false;
}
/* A missão pede login: quem não está logado volta para a entrada. */
if (voltar) voltar.href = (logado ? "missao.html" : "./") + NexusAbas.busca(["tema", "cenario", "rede"]);
/* Vindo do chat: «Voltar à conversa» (o campo de lá volta vazio). */
(function () {
  var params;
  try {
    params = new URLSearchParams(location.search);
  } catch (erro) {
    return;
  }
  var doChat = params.get("de") === "chat" || params.get("volta") === "conversa";
  var missao = params.get("missao") || "";
  if (!voltar || !logado || !doChat || !/^[1-9]\d{0,9}$/.test(missao) || !window.NexusChat) return;
  var extra = NexusAbas.busca(["tema", "cenario", "rede"]);
  voltar.href = "conversa.html" + (extra ? extra + "&" : "?") + "missao=" + missao;
  voltar.textContent = window.NexusChat.TEXTOS.voltarConversa;
})();
NexusAbas.focar(document.getElementById("titulo"));
NexusAbas.concluirRolagem();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(function () {});
}
/* Enfeites: nenhum gesto alegre hoje neste aparelho (abas.js). Por último. */
try { NexusAbas.semGestoHoje(); } catch (erroGesto) {}
