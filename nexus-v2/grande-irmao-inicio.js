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

  /* Não abre sozinha. Só depois do check-in, do dia difícil, ou com um mock na URL. */
  var params;
  try {
    params = new URLSearchParams(location.search);
  } catch (erroBusca) {
    params = new URLSearchParams();
  }
  var host = location.hostname;
  var emDev = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  var cenario = params.get("cenario") || "";
  var mocks = {
    cumpriu: true,
    dificil: true,
    "dia-dificil": true,
    volta: true,
    offline: true
  };
  if (emDev) mocks["ia-exemplo"] = true;
  var passo = false;
  try {
    var bruto = sessionStorage.getItem("nexus_v2_passo_grande_irmao");
    if (bruto) {
      var dados = JSON.parse(bruto);
      passo = !!(dados && (dados.tipo === "checkin" || dados.tipo === "dificil"));
    }
  } catch (erroPasso) {
    passo = false;
  }
  if (!mocks[cenario] && params.get("rede") !== "off" && !passo) {
    var manter = new URLSearchParams();
    if (params.get("tema")) manter.set("tema", params.get("tema"));
    if (params.get("cenario")) manter.set("cenario", params.get("cenario"));
    if (params.get("rede")) manter.set("rede", params.get("rede"));
    var texto = manter.toString();
    location.replace("hoje.html" + (texto ? "?" + texto : ""));
  }
})();
