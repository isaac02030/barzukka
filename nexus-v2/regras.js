/* Regras do Nexus: guarda a tela para abrir sem internet, mesmo para quem
   chegou aqui sem entrar. O «Voltar» é o do topo.js. */
(function () {
  /* Veio de uma comunidade: sem tela atrás (aberta à parte), o «Voltar» vai
     para ela. Só o nome curto da comunidade, nunca um endereço. */
  var comunidade = new URLSearchParams(location.search).get("c") || "";
  if (/^[a-z0-9-]{1,80}$/.test(comunidade)) {
    document.getElementById("voltar").setAttribute("href", "comunidade.html?c=" + comunidade);
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
