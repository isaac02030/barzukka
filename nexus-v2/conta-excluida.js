(function () {
  window.NexusDados.aplicar(document);
  var busca = "";
  try {
    var tema = new URLSearchParams(location.search).get("tema");
    if (tema === "claro" || tema === "escuro" || tema === "sistema") busca = "?tema=" + tema;
  } catch (erro) {}
  document.getElementById("link-politica").href = "privacidade.html" + busca;
  document.getElementById("link-inicio").href = "index.html" + busca;
  document.getElementById("titulo").focus();
})();
