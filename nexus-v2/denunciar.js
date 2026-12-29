/* Denunciar e bloquear a partir de uma comunidade criada, de uma maratona ou de
   uma pessoa (PRs 117 e 118 do servidor). Serve comunidade.html, maratona.html e
   merito.html (ranking). Mesmo desenho do «⋯» e da folha de denúncia dos posts.
   - Só aparece quando o servidor diz can_report (ou manda person_ref no ranking).
   - A pessoa é achada pelo lugar onde apareceu: o site nunca tem nem manda o
     número de ninguém.
   - Só depois da resposta do servidor a tela diz que foi feito.
   - Crise na explicação: a ajuda abre na hora.
   Textos: comunidade-textos.js; as palavras de bloquear vêm de chat-textos.js. */
(function () {
  var C = window.NexusComunidade;
  var T = C.TEXTOS;
  var TX = window.NexusChat.TEXTOS;
  var B = window.NexusComBase;
  var MAIS = "M5 12h.01M12 12h.01M19 12h.01";
  var menu = null;
  var folha = null;
  var confirma = null;
  var contar = function () {};
  var aberto = null;

  function novo(tag, classe, texto) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto) el.textContent = texto;
    return el;
  }

  function botaoCheio(classe, id) {
    var b = novo("button", "btn " + classe);
    b.type = "button";
    b.id = id;
    b.setAttribute("aria-busy", "false");
    b.appendChild(novo("span", "btn-rotulo"));
    return b;
  }

  function ocupado(janela) {
    return janela.dataset.ocupado === "sim";
  }

  /* Uma janela por tipo, criada na primeira vez. Esc não fecha no meio do envio. */
  function janela(id, classe, tituloId) {
    var d = novo("dialog", classe);
    d.id = id;
    if (tituloId) d.setAttribute("aria-labelledby", tituloId);
    d.addEventListener("cancel", function (evento) { if (ocupado(d)) evento.preventDefault(); });
    document.addEventListener("keydown", function (evento) {
      if (evento.key === "Escape" && d.open && ocupado(d)) evento.preventDefault();
    }, true);
    document.body.appendChild(d);
    return d;
  }

  function devolverFoco(alvo) {
    if (alvo && alvo.botao && alvo.botao.isConnected) NexusAbas.focar(alvo.botao);
  }

  /* ---------- «⋯» ---------- */

  function botaoDeMais(rotulo, aoTocar) {
    var b = novo("button", "btn btn-mais btn-mais-linha");
    b.type = "button";
    b.appendChild(B.icone(MAIS));
    b.setAttribute("aria-label", rotulo);
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("click", function () { aoTocar(b); });
    return b;
  }

  function abrirMenu(alvo, itens) {
    if (!menu) menu = janela("menu-alvo", "folha folha-mais");
    menu.setAttribute("aria-label", T.maisOpcoes);
    var acoes = novo("div", "folha-mais-acoes");
    itens.forEach(function (item) {
      var b = novo("button", "btn " + (item.bloquear ? "btn-mais-bloquear" : "btn-mais-denunciar"), item.rotulo);
      b.type = "button";
      b.setAttribute("aria-haspopup", "dialog");
      b.addEventListener("click", function () {
        menu.close();
        item.fazer();
      });
      acoes.appendChild(b);
    });
    var fechar = novo("button", "btn btn-mais-fechar", T.agoraNao);
    fechar.type = "button";
    fechar.addEventListener("click", function () { menu.close(); devolverFoco(alvo); });
    menu.replaceChildren(acoes, fechar);
    menu.showModal();
    acoes.querySelector("button").focus();
  }

  /* alvo: { tipo: "comunidade" | "maratona", id, lugar, aoBloquear }.
     lugar: o elemento depois do qual entra «Recebemos sua denúncia». */
  var KIND = { comunidade: "community", maratona: "community_mission" };
  function doConteudo(alvo) {
    var quem = { from: KIND[alvo.tipo], id: alvo.id };
    return botaoDeMais(alvo.tipo === "maratona" ? T.maisDaMaratona : T.maisDaComunidade, function (b) {
      alvo.botao = b;
      abrirMenu(alvo, [
        { rotulo: alvo.tipo === "maratona" ? T.denunciarMaratona : T.denunciarComunidade, fazer: function () { denunciar(alvo, { kind: KIND[alvo.tipo], id: alvo.id }, alvo.tipo === "maratona" ? T.denunciarMaratona : T.denunciarComunidade); } },
        { rotulo: T.denunciarCriador, fazer: function () { denunciar(alvo, Object.assign({ kind: "person" }, quem), T.denunciarCriador); } },
        { rotulo: T.bloquearCriador, bloquear: true, fazer: function () { bloquear(alvo, quem, true); } }
      ]);
    });
  }

  /* alvo: { nome, quem: { from, id, community }, lugar, aoBloquear }. */
  function daPessoa(alvo) {
    return botaoDeMais(C.preencher(T.maisDaPessoa, { nome: alvo.nome }), function (b) {
      alvo.botao = b;
      abrirMenu(alvo, [
        { rotulo: T.denunciarPessoa, fazer: function () { denunciarPessoa(alvo); } },
        { rotulo: TX.bloquear, bloquear: true, fazer: function () { bloquear(alvo, alvo.quem, false); } }
      ]);
    });
  }

  function denunciarPessoa(alvo) {
    denunciar(alvo, Object.assign({ kind: "person" }, alvo.quem), T.denunciarPessoa);
  }

  /* ---------- Folha de denúncia ---------- */

  function escolhido() {
    var r = folha.querySelector('input[name="motivo-alvo"]:checked');
    return r ? r.value : "";
  }

  function definirEnviando(ligado) {
    var b = document.getElementById("btn-enviar-alvo");
    folha.dataset.ocupado = ligado ? "sim" : "";
    b.disabled = ligado || !escolhido();
    b.setAttribute("aria-busy", ligado ? "true" : "false");
    b.querySelector(".btn-rotulo").textContent = ligado ? T.enviandoDenuncia : T.enviarDenuncia;
    document.getElementById("btn-cancelar-alvo").disabled = ligado;
  }

  function montarFolha() {
    folha = janela("folha-alvo", "folha", "titulo-alvo");
    var form = novo("form", "formulario");
    form.noValidate = true;
    var motivos = novo("fieldset", "motivos");
    var titulo = novo("legend", "folha-titulo");
    titulo.id = "titulo-alvo";
    motivos.appendChild(titulo);
    C.MOTIVOS.forEach(function (motivo) {
      var rotulo = novo("label", "motivo");
      var radio = novo("input");
      radio.type = "radio";
      radio.name = "motivo-alvo";
      radio.value = motivo.codigo;
      radio.addEventListener("change", function () { if (!ocupado(folha)) definirEnviando(false); });
      rotulo.append(radio, novo("span", "", motivo.rotulo));
      motivos.appendChild(rotulo);
    });
    var campo = novo("div", "campo");
    var rotuloDetalhes = novo("label");
    rotuloDetalhes.htmlFor = "detalhes-alvo";
    rotuloDetalhes.append(novo("span", "", T.explicarRotulo), " ", novo("span", "opcional", T.explicarOpcional));
    var texto = novo("textarea");
    texto.id = "detalhes-alvo";
    texto.rows = 3;
    texto.maxLength = 280;
    texto.setAttribute("aria-describedby", "detalhes-alvo-contador detalhes-alvo-aviso");
    var contador = novo("p", "contador");
    contador.id = "detalhes-alvo-contador";
    var limite = novo("p", "so-leitor");
    limite.id = "detalhes-alvo-aviso";
    limite.setAttribute("aria-live", "polite");
    campo.append(rotuloDetalhes, texto, contador, limite);
    var alerta = novo("div", "alerta");
    alerta.id = "alerta-alvo";
    alerta.setAttribute("role", "alert");
    alerta.hidden = true;
    var botoes = novo("div", "folha-botoes");
    var enviar = botaoCheio("btn-primario", "btn-enviar-alvo");
    enviar.type = "submit";
    var cancelar = novo("button", "btn btn-secundario", T.cancelar);
    cancelar.type = "button";
    cancelar.id = "btn-cancelar-alvo";
    cancelar.addEventListener("click", function () { folha.close(); });
    botoes.append(enviar, cancelar);
    form.append(motivos, campo, alerta, botoes);
    form.addEventListener("submit", function (evento) {
      evento.preventDefault();
      enviarDenuncia();
    });
    folha.appendChild(form);
    folha.addEventListener("close", function () { devolverFoco(aberto && aberto.alvo); });
    contar = window.NexusNota.ligar("detalhes-alvo", "detalhes-alvo-contador", "detalhes-alvo-aviso");
  }

  function denunciar(alvo, corpo, titulo) {
    if (!folha) montarFolha();
    aberto = { alvo: alvo, corpo: corpo };
    folha.querySelector("form").reset();
    contar();
    definirEnviando(false);
    B.esconderAviso(document.getElementById("alerta-alvo"));
    document.getElementById("titulo-alvo").textContent = titulo;
    folha.showModal();
    folha.querySelector("input").focus();
    folha.scrollTop = 0;
  }

  /* A frase fica logo depois do lugar. Não diz se algo saiu do ar. */
  function dizer(alvo, texto) {
    var antigo = alvo.lugar.nextElementSibling;
    if (antigo && antigo.classList.contains("alvo-feito")) antigo.remove();
    var p = novo("p", "post-denunciado alvo-feito");
    p.setAttribute("role", "status");
    p.tabIndex = -1;
    p.append(B.icone(B.DESENHOS.ok), novo("span", "", texto));
    alvo.lugar.after(p);
    NexusAbas.focar(p);
  }

  function abrirAjuda(recebida) {
    var params = new URLSearchParams(B.busca().slice(1));
    if (recebida) params.set("de", "denuncia");
    var texto = params.toString();
    location.assign("crise.html" + (texto ? "?" + texto : ""));
  }

  async function enviarDenuncia() {
    var motivo = escolhido();
    if (!aberto || !motivo || ocupado(folha)) return;
    var atual = aberto;
    var alerta = document.getElementById("alerta-alvo");
    B.esconderAviso(alerta);
    if (B.semRedeAgora()) return B.mostrarAviso(alerta, "rede", T.denunciaSemRede);
    definirEnviando(true);
    var r;
    try {
      r = await NexusApi.denunciarConteudo(atual.corpo, motivo, document.getElementById("detalhes-alvo").value);
    } finally {
      definirEnviando(false);
    }
    var dados = r.dados || {};
    if (r.ok && dados.crisis === true) {
      aberto = null;
      folha.close();
      return abrirAjuda(dados.reported === true);
    }
    if (r.ok && dados.reported === true) {
      aberto = null;
      folha.close();
      return dizer(atual.alvo, T.denunciaOk);
    }
    if (r.semRede) return B.mostrarAviso(alerta, "rede", T.denunciaSemRede);
    if (B.sessaoVencida(r)) return B.irParaEntrada();
    if (B.semIdade(r)) return B.mostrarAviso(alerta, "falha", T.idadeAviso);
    /* 400, 404, 409 e 429 dizem o que houve; 404 sem frase: a rota não está no ar. */
    if ([400, 404, 409, 429].indexOf(r.status) !== -1 && r.erro) return B.mostrarAviso(alerta, "falha", r.erro);
    B.mostrarAviso(alerta, "falha", r.status === 503 || r.status === 404 ? T.denunciaIndisponivel : T.denunciaErro);
  }

  /* ---------- Bloquear ---------- */

  function definirBloqueando(ligado) {
    var b = document.getElementById("btn-bloquear-alvo");
    confirma.dataset.ocupado = ligado ? "sim" : "";
    b.disabled = ligado;
    b.setAttribute("aria-busy", ligado ? "true" : "false");
    b.querySelector(".btn-rotulo").textContent = ligado ? TX.bloqueando : TX.bloquearConfirmar;
    document.getElementById("btn-bloquear-alvo-cancelar").disabled = ligado;
  }

  function montarConfirmacao() {
    confirma = janela("bloquear-alvo", "folha dialogo-sair dialogo-bloquear", "titulo-bloquear-alvo");
    confirma.setAttribute("aria-describedby", "texto-bloquear-alvo");
    var titulo = novo("h2", "folha-titulo");
    titulo.id = "titulo-bloquear-alvo";
    var texto = novo("p", "aviso-texto");
    texto.id = "texto-bloquear-alvo";
    var alerta = novo("div", "alerta");
    alerta.id = "alerta-bloquear-alvo";
    alerta.setAttribute("role", "alert");
    alerta.hidden = true;
    var botoes = novo("div", "botoes");
    var sim = botaoCheio("btn-secundario", "btn-bloquear-alvo");
    sim.addEventListener("click", confirmarBloqueio);
    var nao = novo("button", "btn btn-secundario", T.cancelar);
    nao.type = "button";
    nao.id = "btn-bloquear-alvo-cancelar";
    nao.addEventListener("click", function () { confirma.close(); });
    botoes.append(sim, nao);
    confirma.append(titulo, texto, alerta, botoes);
    confirma.addEventListener("close", function () { devolverFoco(aberto && aberto.alvo); });
  }

  function bloquear(alvo, quem, criou) {
    if (!confirma) montarConfirmacao();
    aberto = { alvo: alvo, quem: quem };
    definirBloqueando(false);
    B.esconderAviso(document.getElementById("alerta-bloquear-alvo"));
    document.getElementById("titulo-bloquear-alvo").textContent = criou ? T.bloquearCriadorTitulo : TX.bloquearTitulo;
    document.getElementById("texto-bloquear-alvo").textContent = criou ? T.bloquearCriadorTexto : T.bloquearTextoComunidade + " " + T.denunciarAntes;
    document.getElementById("btn-bloquear-alvo").hidden = false;
    document.getElementById("btn-bloquear-alvo-cancelar").textContent = T.cancelar;
    confirma.showModal();
    document.getElementById("btn-bloquear-alvo-cancelar").focus();
    confirma.scrollTop = 0;
  }

  async function confirmarBloqueio() {
    if (!aberto || ocupado(confirma)) return;
    var atual = aberto;
    var alerta = document.getElementById("alerta-bloquear-alvo");
    B.esconderAviso(alerta);
    if (B.semRedeAgora()) return B.mostrarAviso(alerta, "rede", TX.bloquearSemRede);
    definirBloqueando(true);
    var r;
    try {
      r = await NexusApi.bloquearPessoa(atual.quem);
    } finally {
      definirBloqueando(false);
    }
    var dados = r.dados || {};
    if (r.ok && dados.blocked === true) {
      aberto = null;
      confirma.close();
      var frase = typeof dados.message === "string" && dados.message ? dados.message : T.bloquearOk;
      return atual.alvo.aoBloquear ? atual.alvo.aoBloquear(frase) : dizer(atual.alvo, frase);
    }
    if (r.semRede) return B.mostrarAviso(alerta, "rede", TX.bloquearSemRede);
    if (B.sessaoVencida(r)) return B.irParaEntrada();
    if (B.semIdade(r)) return B.mostrarAviso(alerta, "falha", T.idadeAviso);
    if (r.status === 409) {
      /* Par ativo: «Bloquear» sempre falharia aqui. Fica só «Fechar». */
      document.getElementById("btn-bloquear-alvo").hidden = true;
      document.getElementById("btn-bloquear-alvo-cancelar").textContent = T.fechar;
      B.mostrarAviso(alerta, "falha", r.erro || T.bloquearPar);
      document.getElementById("btn-bloquear-alvo-cancelar").focus();
      return;
    }
    if ([400, 404, 503].indexOf(r.status) !== -1) return B.mostrarAviso(alerta, "falha", r.erro || TX.bloquearIndisponivel);
    B.mostrarAviso(alerta, "falha", TX.bloquearErro);
  }

  /* Escondida: a frase do servidor para quem já participa. */
  function pintarEscondida(el, item, reserva) {
    var sim = !!item && item.hidden === true;
    el.textContent = sim ? (typeof item.hidden_message === "string" && item.hidden_message ? item.hidden_message : reserva) : "";
    el.hidden = !sim;
    /* can_report false numa escondida: é de quem está vendo. Só essa pessoa
       tem uma decisão para ler. */
    if (sim && item.can_report === false) el.append(" ", linkDecisoes());
  }

  function linkDecisoes() {
    var link = document.createElement("a");
    link.className = "link-decisoes";
    var tema = "";
    try {
      tema = new URLSearchParams(location.search).get("tema") || "";
    } catch (erro) {}
    link.href = "decisoes.html" + (/^(claro|escuro|sistema)$/.test(tema) ? "?tema=" + tema : "");
    link.textContent = "Ver decisões sobre sua conta";
    return link;
  }

  window.NexusDenunciar = {
    doConteudo: doConteudo,
    daPessoa: daPessoa,
    denunciarPessoa: denunciarPessoa,
    pintarEscondida: pintarEscondida,
    linkDecisoes: linkDecisoes
  };
})();
