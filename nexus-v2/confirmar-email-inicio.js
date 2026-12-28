/* O token vem depois do # (não vai ao servidor do site nem aos registros).
   Sai da barra de endereço na hora e fica só nesta aba (sessionStorage),
   para atravessar o login. Nunca em localStorage, log ou erro. */
(function () {
  function ler() {
    var h = location.hash || "";
    if (!h) return false;
    var m = /^#t=([A-Za-z0-9._-]{16,2048})$/.exec(h);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (m) { try { sessionStorage.setItem("nexus_v2_confirmar_email", m[1]); sessionStorage.removeItem("nexus_v2_confirmar_voltou"); } catch (e) {} }
    return !!m;
  }
  ler();
  /* Link aberto na mesma aba, já nesta página (só muda o #): lê de novo. */
  window.addEventListener("hashchange", function () {
    if (ler()) window.dispatchEvent(new Event("nexus-link-novo"));
  });
})();
