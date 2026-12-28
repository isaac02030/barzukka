/* Com cartão válido, esconde a entrada antes da primeira pintura enquanto
   login.js confere a sessão. Se algo falhar, o tempo limite mostra a tela. */
(function () {
  var hash = location.hash || "";
  var podeRetomar = hash === "" || hash === "#entrar";
  var temCartao = false;
  try {
    temCartao = !!localStorage.getItem("nexus_v2_token");
  } catch (erro) {
    temCartao = false;
  }
  if (!podeRetomar || !temCartao || navigator.onLine === false) return;
  document.documentElement.classList.add("retomando-sessao");
  setTimeout(function () {
    document.documentElement.classList.remove("retomando-sessao");
  }, 5000);
})();
/* Boas-vindas: só para quem nunca entrou neste aparelho e abriu o endereço
   limpo. Sessão, marca «já entrou», #, convite, link de confirmar, aviso de
   sessão ou ajuda aberta nesta aba: abre em Entrar, como sempre. Sem poder
   ler o aparelho, também. Decidido antes da primeira pintura, para nada
   piscar; login.js usa a mesma função e tira a classe. */
window.nexusCabeBoasVindas = function () {
  if (location.hash) return false;
  try {
    if (localStorage.getItem("nexus_v2_token") || localStorage.getItem("nexus_v2_ja_entrou")) return false;
    return !["nexus_v2_convite_pendente", "nexus_v2_confirmar_email", "nexus_v2_aviso_login", "nexus_v2_urso_parado"].some(function (chave) {
      return !!sessionStorage.getItem(chave);
    });
  } catch (erro) {
    return false;
  }
};
if (window.nexusCabeBoasVindas()) document.documentElement.classList.add("boas-vindas");
