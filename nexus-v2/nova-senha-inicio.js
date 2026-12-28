/* O token vem depois do # e sai da barra de endereço na hora. Fica só na
   memória desta página: nova-senha.js lê uma vez e a função some. Nunca em
   sessionStorage, localStorage, log ou erro. */
/* Esta página não usa nem confere a sessão: api.js não procura o aceite nem
   os avisos aqui (um 401 levaria à entrada e o link se perderia). */
window.NEXUS_PAGINA_SEM_SESSAO = true;
(function () {
  var token = "";
  function entregar() {
    window.nexusLerTokenNovaSenha = function () {
      var t = token;
      token = "";
      try { delete window.nexusLerTokenNovaSenha; } catch (e) { window.nexusLerTokenNovaSenha = undefined; }
      return t;
    };
  }
  function ler() {
    var h = location.hash || "";
    if (!h) return false;
    var m = /^#t=([A-Za-z0-9._-]{16,2048})$/.exec(h);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (m) token = m[1];
    return !!m;
  }
  ler();
  entregar();
  /* Link aberto na mesma aba, já nesta página (só muda o #): lê de novo. */
  window.addEventListener("hashchange", function () {
    if (!ler()) return;
    entregar();
    window.dispatchEvent(new Event("nexus-link-novo"));
  });
})();
