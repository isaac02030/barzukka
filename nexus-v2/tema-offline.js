/* Tema antes da primeira pintura (recuperação e sem internet). Fica no <head>, sem defer nem async: a página
   espera por ele e nada pisca. */
(function () {
  var tema = "escuro";
  try {
    var pedido = new URLSearchParams(location.search).get("tema");
    if (pedido === "claro") tema = "claro";
    else if (pedido === "escuro") tema = "escuro";
    else tema = localStorage.getItem("nexus_v2_tema") || "escuro";
  } catch (erro) {
    tema = "escuro";
  }
  if (tema === "claro") document.documentElement.setAttribute("data-theme", "light");
  else document.documentElement.setAttribute("data-theme", "dark");
  var escuro = tema !== "claro";
  var meta = document.getElementById("cor-da-barra");
  if (meta) meta.setAttribute("content", escuro ? "#000000" : "#0B5F52");
})();
