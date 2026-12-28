/* Ajustes › Decisões sobre sua conta.
   GET /api/users/me/decisions e /api/users/me/report-results: só as próprias,
   20 por vez, abertas também para conta suspensa. Nada é guardado no aparelho
   (o service worker não guarda /api/), e a lista some ao sair da conta.
   404 (servidor antigo) ou 503 (falta a migração): «ainda não disponível». */
(function () {
  var M = window.NexusMotivo;
  /* Nome e gênero de cada coisa. */
  var COISAS = {
    post: { nome: "Post", f: false, seu: "post" },
    comment: { nome: "Comentário", f: false, seu: "comentário" },
    message: { nome: "Mensagem", f: true, seu: "mensagem no chat" },
    community: { nome: "Comunidade", f: true, seu: "comunidade", criada: true },
    community_mission: { nome: "Maratona", f: true, seu: "maratona", criada: true }
  };
  var TEXTOS = {
    semRede: "Sem internet. Conecte e tente de novo.",
    erro: "Não deu para abrir a lista agora. Tente de novo.",
    muitas: "Muitas tentativas. Espere um pouco e tente de novo.",
    indisponivel: "Esta lista ainda não está disponível."
  };

  function emDevSemRede() {
    try {
      return NexusAbas.emDev() && new URLSearchParams(location.search).get("rede") === "off";
    } catch (erro) {
      return false;
    }
  }

  /* Dia e hora no relógio do aparelho. Data ruim: vazio. */
  function quando(iso, comHora) {
    var data = new Date(iso);
    if (typeof iso !== "string" || isNaN(data.getTime())) return "";
    var dia = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    return comHora ? dia + ", às " + data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h") : dia;
  }

  function paragrafo(item, texto, classe) {
    if (!texto) return;
    var p = document.createElement("p");
    if (classe) p.className = classe;
    p.textContent = texto;
    item.appendChild(p);
  }

  function itemComTitulo(titulo) {
    var item = document.createElement("li");
    item.className = "parte-item";
    var h = document.createElement("h3");
    h.tabIndex = -1;
    h.textContent = titulo;
    item.appendChild(h);
    return item;
  }

  function coisaDe(kind) {
    return Object.prototype.hasOwnProperty.call(COISAS, kind) ? COISAS[kind] : null;
  }

  /* «Seu post de 27/12/2026, às 14h10.» «Sua comunidade, criada em …» */
  function oQueFoi(item, suspensa) {
    var coisa = item && coisaDe(item.kind);
    if (!coisa) return "";
    var data = quando(item.created_at, true);
    var seu = suspensa ? "Por causa d" + (coisa.f ? "a sua " : "o seu ") : (coisa.f ? "Sua " : "Seu ");
    if (!data) return seu + coisa.seu + ".";
    return seu + coisa.seu + (coisa.criada ? ", criada em " : " de ") + data + ".";
  }

  /* null: linha que a tela não sabe explicar. */
  function itemDaDecisao(d) {
    if (!d || ["suspended", "hidden", "deleted"].indexOf(d.measure) === -1) return null;
    var suspensa = d.measure === "suspended";
    var coisa = d.item && coisaDe(d.item.kind);
    var titulo = "Conta suspensa";
    if (!suspensa) {
      var nome = coisa || { nome: "Conteúdo", f: false };
      titulo = nome.nome + (d.measure === "hidden" ? " escondid" : " apagad") + (nome.f ? "a" : "o");
    }
    var li = itemComTitulo(titulo);
    paragrafo(li, oQueFoi(d.item, suspensa));
    var decidido = quando(d.decided_at, true);
    paragrafo(li, decidido && "Decidido em " + decidido + ".", "parte-quando");
    if (d.with_post === true) paragrafo(li, "Foi apagado junto com o post.");
    var regra = Object.prototype.hasOwnProperty.call(M.REGRAS, d.rule) ? M.REGRAS[d.rule]
      : (typeof d.rule_text === "string" ? d.rule_text : "");
    paragrafo(li, regra && "Regra " + d.rule + ": " + regra);
    /* from_report null não diz nada. No que saiu junto com o post, a denúncia
       (se houve) foi do post: a tela não afirma nem nega. */
    if (d.automatic === true) paragrafo(li, "O app escondeu sozinho, depois de denúncias.");
    else if (d.with_post !== true && d.from_report === true) paragrafo(li, "Veio de uma denúncia.");
    else if (d.with_post !== true && d.from_report === false) paragrafo(li, "Não veio de denúncia.");
    if (suspensa && typeof d.reference === "string" && d.reference) paragrafo(li, "Código: " + d.reference);
    var desfeito = quando(d.reverted_at);
    paragrafo(li, desfeito && "A equipe desfez esta decisão em " + desfeito + ".");
    /* Suspensão ativa: o que continua funcionando, e o atalho para contestar. */
    if (suspensa && !d.reverted_at) {
      li.dataset.suspensa = "ativa";
      paragrafo(li, "Seu registro do dia e a ajuda continuam.");
    }
    return li;
  }

  function itemDoResultado(r) {
    /* Denúncia de pessoa: uma frase só, igual com ou sem medida. Sem nome, sem
       data da decisão e sem nenhum outro campo, mesmo que o servidor mande. */
    if (r && r.kind === "user" && r.outcome === "reviewed") {
      var em = quando(r.reported_at);
      var frase = itemComTitulo(em ? "Sua denúncia de " + em + " foi analisada pela equipe." : "Sua denúncia foi analisada pela equipe.");
      frase.classList.add("parte-frase");
      return frase;
    }
    var coisa = r && coisaDe(r.kind);
    if (!coisa || (r.outcome !== "removed" && r.outcome !== "kept")) return null;
    /* Comunidade e maratona não são apagadas: ficam escondidas. */
    var feito = r.outcome === "kept" ? "mantid" : (coisa.criada ? "escondid" : "removid");
    var li = itemComTitulo(coisa.nome + " " + feito + (coisa.f ? "a" : "o"));
    var denunciado = quando(r.reported_at);
    var decidido = quando(r.decided_at);
    paragrafo(li, [denunciado && "Você denunciou em " + denunciado + ".", decidido && "Decidido em " + decidido + "."].filter(Boolean).join(" "), "parte-quando");
    return li;
  }

  /* Uma lista paginada com os próprios estados. */
  function parte(id, pedir, campo, montar, aoMudar, pulaDesconhecido) {
    var el = document.getElementById(id);
    var carregando = el.querySelector(".parte-carregando");
    var alerta = el.querySelector(".parte-alerta");
    var tentar = el.querySelector(".parte-tentar");
    var vazio = el.querySelector(".parte-vazio");
    var lista = el.querySelector(".parte-lista");
    var mais = el.querySelector(".parte-mais");
    var proximo = null;
    var pedindo = false;

    function avisar(texto, comBotao) {
      var p = document.createElement("p");
      p.textContent = texto;
      alerta.replaceChildren(p);
      alerta.hidden = false;
      tentar.hidden = !comBotao || !!lista.children.length;
      mais.hidden = !lista.children.length || !comBotao;
    }

    function falha(r) {
      if (r.semRede) return avisar(TEXTOS.semRede, true);
      if (r.status === 404 || (r.status === 503 && !r.sessaoIndisponivel)) return avisar(TEXTOS.indisponivel, false);
      if (r.status === 429) return avisar(TEXTOS.muitas, true);
      if (r.status === 400 && r.erro) {
        /* Cursor que o servidor não aceita: recomeça do início. */
        proximo = null;
        lista.replaceChildren();
        return avisar(r.erro, true);
      }
      avisar(TEXTOS.erro, true);
    }

    async function carregar(deBotao) {
      if (pedindo) return;
      pedindo = true;
      var antes = proximo;
      var primeira = antes === null;
      mais.setAttribute("aria-busy", "true");
      mais.setAttribute("aria-disabled", "true");
      tentar.hidden = true;
      alerta.hidden = true;
      alerta.replaceChildren();
      carregando.hidden = !primeira;
      var r;
      try {
        r = emDevSemRede() || navigator.onLine === false ? { ok: false, semRede: true } : await pedir(antes);
      } catch (erro) {
        r = { ok: false, status: 0 };
      }
      pedindo = false;
      mais.removeAttribute("aria-busy");
      mais.removeAttribute("aria-disabled");
      carregando.hidden = true;
      if (r.sessaoEncerrada) return;
      var linhas = r.ok && r.dados && Array.isArray(r.dados[campo]) ? r.dados[campo] : null;
      var itens = linhas ? linhas.map(montar).filter(Boolean) : null;
      if (!linhas || (!pulaDesconhecido && linhas.length && !itens.length)) {
        falha(linhas ? { status: 0 } : r);
        if (deBotao) NexusAbas.focar(!tentar.hidden ? tentar : (!mais.hidden ? mais : el.querySelector("h2")));
        aoMudar();
        return;
      }
      if (primeira) lista.replaceChildren();
      itens.forEach(function (li) { lista.appendChild(li); });
      proximo = r.dados.next_before == null ? null : r.dados.next_before;
      mais.hidden = proximo === null;
      vazio.hidden = !!lista.children.length || proximo !== null;
      /* Quem tocou no botão continua de onde estava: no primeiro item que chegou. */
      if (deBotao) NexusAbas.focar(itens.length ? itens[0].querySelector("h3") : (proximo !== null ? mais : vazio));
      aoMudar();
    }

    el.querySelector("h2").tabIndex = -1;
    tentar.addEventListener("click", function () { carregar(true); });
    mais.addEventListener("click", function () { carregar(true); });
    return {
      carregar: carregar,
      limpar: function () { lista.replaceChildren(); }
    };
  }

  var decisoes = parte("parte-decisoes", function (antes) { return NexusApi.minhasDecisoes(antes); }, "decisions", itemDaDecisao, function () {
    document.getElementById("atalho-contestar").hidden = !document.querySelector('#parte-decisoes [data-suspensa="ativa"]');
  });
  var denuncias = parte("parte-denuncias", function (antes) { return NexusApi.resultadosDasDenuncias(antes); }, "results", itemDoResultado, function () {}, true);

  function limpar() {
    decisoes.limpar();
    denuncias.limpar();
    document.getElementById("atalho-contestar").hidden = true;
  }

  try {
    window.NEXUS_CENARIO = new URLSearchParams(location.search).get("cenario") || "";
  } catch (erro) {
    window.NEXUS_CENARIO = "";
  }
  document.getElementById("voltar").href = "ajustes.html" + NexusAbas.busca(["tema", "cenario", "rede"]);
  document.getElementById("link-ajuda").href = "crise.html" + NexusAbas.busca(["tema", "cenario", "rede"]);
  /* Saiu da conta ou entrou outra em outra aba: nada de uma conta na tela da outra. */
  window.addEventListener("storage", function (evento) {
    if (evento.key !== null && evento.key !== "nexus_v2_token") return;
    limpar();
    location.reload();
  });
  /* Guardada na memória do navegador («voltar»): sai vazia e é relida. */
  window.addEventListener("pagehide", limpar);
  window.addEventListener("pageshow", function (evento) {
    if (evento.persisted) location.reload();
  });
  /* O atalho leva o foco, não só a rolagem. */
  document.querySelector("#atalho-contestar a").addEventListener("click", function (evento) {
    evento.preventDefault();
    var titulo = document.getElementById("titulo-contestar");
    titulo.scrollIntoView({ block: "start" });
    titulo.focus({ preventScroll: true });
  });
  NexusAbas.iniciar("ajustes");
  decisoes.carregar(false);
  denuncias.carregar(false);
})();
