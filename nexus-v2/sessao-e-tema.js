/* Páginas com login: sem sessão, vai à entrada antes da primeira pintura.
   Com sessão, aplica o tema (?tema=claro, ?tema=escuro ou ?tema=sistema).
   Fica no <head>, sem defer nem async. */
(function () {
  try {
    if (!localStorage.getItem("nexus_v2_token")) {
      location.replace("./" + location.search);
      return;
    }
  } catch (erro) {
    location.replace("./");
    return;
  }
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
