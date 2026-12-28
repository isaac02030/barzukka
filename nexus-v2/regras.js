/* Regras do Nexus: guarda a tela para abrir sem internet, mesmo para quem
   chegou aqui sem entrar. O «Voltar» é o do topo.js. */
(function () {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
