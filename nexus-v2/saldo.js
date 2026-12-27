/* Saldo no canto das 4 abas e aviso do Cantinho (spec da Clara, 27/12, partes 2 e 3).
   Na dúvida, não aparece: sem internet, sem resposta do servidor, sem sessão, com
   aceite pendente, com a ajuda de crise, ou com alguma missão em recuperação, dia
   difícil ou «passei do limite». Escondido, o lugar continua guardado (nada pula). */
(function () {
  var SEMANA = 7 * 24 * 60 * 60 * 1000;
  var VEZES = 3;
  var ciclo = 0;
  /* A ajuda de crise apareceu nesta abertura: nada volta, nem ao trocar de missão. */
  var teveAjuda = false;

  function el(id) { return document.getElementById(id); }
  function principal() { return el("conteudo"); }

  function bloqueado() {
    var rede = "";
    try { rede = new URLSearchParams(location.search).get("rede") || ""; } catch (erro) {}
    if (navigator.onLine === false || (rede === "off" && NexusAbas.emDev())) return true;
    var conversa = el("assistente");
    if (teveAjuda || (conversa && conversa.classList.contains("crise"))) return true;
    return nexusUrsoParadoHoje() || nexusAjudaNestaTela();
  }

  function fecharAviso() {
    var aviso = el("aviso-cantinho");
    if (aviso) aviso.hidden = true;
  }

  /* Some o número, o toque no urso e o aviso. Uma resposta atrasada não traz de volta. */
  function esconder() {
    ciclo++;
    var link = el("saldo-canto");
    if (link) {
      link.classList.remove("saldo-visivel");
      link.replaceChildren();
      link.removeAttribute("aria-label");
    }
    if (principal()) principal().classList.remove("com-saldo");
    fecharAviso();
  }

  /* Dia difícil, «passei do limite» ou recuperação: a mesma regra do Hoje. */
  function pedeCuidado(m) {
    return m.recuperacao === true || m.recaidaHoje === true ||
      (Array.isArray(m.dificeis) && m.dificeis.map(Number).indexOf(Number(m.dia)) !== -1);
  }

  function diaDe(n) {
    return Number(n && typeof n === "object" ? n.day : n);
  }

  function modeloDoServidor(missao, progresso, sequencia) {
    var dia = 0;
    [missao, sequencia, progresso].forEach(function (f) {
      if (!dia && f && typeof f.day === "number" && f.day >= 1) dia = Math.floor(f.day);
    });
    /* Sem o dia dito pelo servidor não dá para saber se hoje pede cuidado. */
    if (!dia) return null;
    var dificeis = [].concat(sequencia.difficult_days || [], missao.difficult_days || []).map(diaDe);
    NexusAbas.meusRegistros(progresso).forEach(function (r) {
      if (r && (r.difficult === true || r.is_difficult === true)) dificeis.push(Number(r.day));
    });
    return {
      recuperacao: sequencia.recovery_needed === true,
      recaidaHoje: (sequencia.relapse_days || []).map(diaDe).indexOf(dia) !== -1,
      dificeis: dificeis,
      dia: dia
    };
  }

  /* Missões, Comunidade e Ajustes não sabem como está o dia: perguntam. null = não sei. */
  async function lerMissoes(lista) {
    if (!lista) {
      var resposta = await NexusApi.listarMissoes();
      if (!resposta.ok) return null;
      lista = resposta.dados;
    }
    if (!Array.isArray(lista)) return null;
    var minhas = NexusAbas.missoesMinhas(lista).filter(function (m) {
      return m && (m.status === "active" || m.status === "waiting") && m.id != null;
    });
    var modelos = await Promise.all(minhas.map(async function (m) {
      var r = await Promise.all([NexusApi.progressoDaMissao(m.id), NexusApi.sequenciaDaMissao(m.id)]);
      if (!r[0].ok || !r[1].ok || !r[1].dados) return null;
      return modeloDoServidor(m, r[0].dados, r[1].dados);
    }));
    return modelos.indexOf(null) === -1 ? modelos : null;
  }

  async function aceiteEmDia() {
    try {
      if (sessionStorage.getItem("nexus_v2_aceite_conferido") === "sim") return true;
    } catch (erro) {}
    var r = await NexusApi.eu();
    var legal = r.ok && r.dados && r.dados.user && r.dados.user.legal;
    return r.ok && !(legal && legal.needs_acceptance);
  }

  function temSessao() {
    try { return !!localStorage.getItem("nexus_v2_token"); } catch (erro) { return false; }
  }

  function pintar(saldo) {
    var M = window.NexusMoedas;
    var link = el("saldo-canto");
    var numero = document.createElement("span");
    numero.setAttribute("aria-hidden", "true");
    numero.textContent = String(saldo);
    link.replaceChildren(M.pata(), numero);
    link.href = "moedas.html" + NexusAbas.busca(["tema", "cenario", "rede"]);
    link.setAttribute("aria-label", M.plural(saldo, "cantoUma", "canto"));
    link.classList.add("saldo-visivel");
    principal().classList.add("com-saldo");
  }

  /* Devolve o saldo mostrado, ou null. */
  async function mostrar(lerModelos) {
    esconder();
    var meu = ciclo;
    if (!el("saldo-canto") || !window.NexusMoedas || !temSessao() || bloqueado()) return null;
    try {
      if (!(await aceiteEmDia()) || meu !== ciclo) return null;
      var r = await Promise.all([NexusApi.moedas(), lerModelos()]);
      if (meu !== ciclo || bloqueado()) return null;
      var saldo = r[0].ok && r[0].dados ? Number(r[0].dados.balance) : NaN;
      var modelos = r[1];
      if (!isFinite(saldo) || saldo < 0 || !modelos || modelos.some(pedeCuidado)) return null;
      pintar(Math.floor(saldo));
      return Math.floor(saldo);
    } catch (erro) {
      return null;
    }
  }

  /* ---------- Aviso do Cantinho (só no Hoje) ---------- */
  var OUTROS_AVISOS = ["cartao-ontem", "cartao-troca", "cartao-duo-troca", "aviso-parar", "aviso-dupla-fim", "recomeco", "aviso-volta", "linha-mensagem", "alerta-registro", "faixa-rede"];

  function haOutroAviso() {
    return OUTROS_AVISOS.some(function (id) { var a = el(id); return !!a && !a.hidden; });
  }

  /* Tudo de hoje registrado, 3 registros ou mais e nenhum motivo de cuidado. */
  function diaPermiteAviso(modelos) {
    var doDia = modelos.filter(function (m) { return m.diaLivre !== true || m.hojeFeito === true; });
    var registros = modelos.reduce(function (soma, m) { return soma + (Number(m.registros) || 0); }, 0);
    return doDia.length > 0 && registros >= 3 &&
      doDia.every(function (m) { return m.hojeFeito === true; }) &&
      !modelos.some(function (m) { return pedeCuidado(m) || m.missedYesterday === true; });
  }

  /* A vez só conta se ficou mesmo guardada: sem guardar, não aparece. */
  function avisar(saldo, modelos) {
    var M = window.NexusMoedas;
    var caixa = el("aviso-cantinho");
    var conta = NexusAbas.meuId();
    if (!caixa || saldo === null || saldo < 1 || !conta || haOutroAviso() || !diaPermiteAviso(modelos)) return;
    var marcas = M.marcas(conta);
    var agora = Date.now();
    if (!marcas || marcas.abriu || marcas.vezes >= VEZES || (marcas.ultima && agora - marcas.ultima < SEMANA)) return;
    if (!M.guardarMarcas(conta, { abriu: false, vezes: marcas.vezes + 1, ultima: agora })) return;
    el("aviso-cantinho-titulo").textContent = M.TEXTOS.avisoTitulo;
    el("aviso-cantinho-texto").textContent = M.plural(saldo, "avisoUma", "aviso");
    el("aviso-cantinho-ver").textContent = M.TEXTOS.avisoVer;
    el("aviso-cantinho-ver").href = el("saldo-canto").href;
    el("aviso-cantinho-nao").textContent = M.TEXTOS.avisoNao;
    caixa.hidden = false;
  }

  window.NexusSaldo = {
    esconder: esconder,
    ajuda: function () {
      teveAjuda = true;
      esconder();
    },
    /* Missões, Comunidade e Ajustes. A lista, quando a tela já a tem, não é pedida de novo. */
    aba: function (lista) {
      return mostrar(function () { return lerMissoes(lista); });
    },
    /* Hoje: os modelos que a tela já montou. «depois» são os avisos que chegam mais tarde. */
    hoje: async function (modelos, depois) {
      var saldo = await mostrar(function () { return modelos; });
      var meu = ciclo;
      try { await depois; } catch (erro) {}
      if (meu === ciclo && !bloqueado() && !el("vista-dia").hidden) avisar(saldo, modelos);
    },
    /* Chegou outro aviso (troca de missão, mensagem): o do Cantinho sai. */
    cederLugar: function () {
      if (haOutroAviso()) fecharAviso();
    }
  };

  /* No Hoje, número e urso levam ao mesmo lugar; sem o número, o urso não é tocável. */
  if (principal()) {
    principal().addEventListener("click", function (evento) {
      if (!principal().classList.contains("com-saldo")) return;
      if (evento.target.closest && evento.target.closest("#urso-hoje")) el("saldo-canto").click();
    });
  }
  var nao = el("aviso-cantinho-nao");
  if (nao) {
    nao.addEventListener("click", function () {
      fecharAviso();
      NexusAbas.focar(el("titulo-hoje"));
    });
  }
  window.addEventListener("offline", esconder);
  /* Página trazida de volta pelo «voltar»: o que valia antes pode não valer mais. */
  window.addEventListener("pageshow", function (evento) {
    if (!evento.persisted) return;
    fecharAviso();
    if (bloqueado() || !temSessao()) esconder();
  });
})();
