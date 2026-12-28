/* Tema antes da primeira pintura. Fica no <head>, sem defer nem async: a página
   espera por ele e nada pisca. Vale também na ajuda (crise.html), que abre com ou
   sem login: aqui nunca se confere a sessão. */
(function () {
  var tema = "";
  try {
    var pedido = new URLSearchParams(location.search).get("tema");
    if (pedido === "claro" || pedido === "escuro" || pedido === "sistema") tema = pedido;
    else tema = localStorage.getItem("nexus_v2_tema") || "escuro";
  } catch (erroTema) {
    tema = "";
  }
  if (tema === "claro") document.documentElement.setAttribute("data-theme", "light");
  else document.documentElement.setAttribute("data-theme", "dark");
  var escuro = tema !== "claro";
  var meta = document.getElementById("cor-da-barra");
  if (meta) meta.setAttribute("content", escuro ? "#000000" : "#0B5F52");
})();
