/* «Mudar dias livres», na tela da missão (decisão de 27/12).
   Quem pode: o dono, numa missão ativa, Solo ou Duo, com dia livre e ainda sem troca.
   Uma vez por missão, com a mesma quantidade de dias. Vale a partir da próxima
   segunda-feira; hoje e os dias que já passaram não mudam. Quem decide é o servidor
   (POST /api/missions/:id/weekdays); a data certa vem em starts_on.
   Não pergunta o motivo. Todos os textos ficam aqui e são PROPOSTAS. */

(function () {
  var TEXTOS = {
    abrir: "Mudar dias livres",
    apoio: "Marque {n} dias da missão por semana, como antes. Os outros ficam livres.",
    grupo: "Dias da missão",
    contador: "{n} de {total} dias marcados.",
    erroQuantidade: "Marque {total} dias por semana, como antes.",
    erroIguais: "Estes já são os dias da sua missão. Escolha outros ou cancele.",
    continuar: "Continuar",
    cancelar: "Cancelar",
    conferir: "Confira antes de salvar",
    ficaLivre: "Fica livre: {dias}.",
    ficamLivres: "Ficam livres: {dias}.",
    entraNaMissao: "Entra na missão: {dias}.",
    entramNaMissao: "Entram na missão: {dias}.",
    quando: "Vale a partir da próxima segunda-feira. Até lá nada muda, e os dias que já passaram ficam como estão.",
    duo: "Muda para vocês dois. {nome} vê os dias novos na tela da missão e recebe um aviso, se os avisos estiverem ligados.",
    outraPessoa: "A outra pessoa",
    umaVez: "Dá para mudar uma vez nesta missão.",
    salvar: "Salvar os dias novos",
    salvando: "Salvando…",
    voltar: "Voltar para os dias",
    feito: "Pronto. Os dias novos valem a partir de segunda-feira, {data}.",
    feitoDuo: "Pronto. Os dias novos valem para vocês dois a partir de segunda-feira, {data}.",
    feitoSemData: "Pronto. Os dias novos valem a partir da próxima segunda-feira.",
    jaMudou: "Os dias desta missão já foram trocados uma vez.",
    semRede: "Sem internet. Os dias não mudaram. Tente de novo quando a conexão voltar.",
    semCerteza: "A conexão caiu. Não deu para saber se os dias mudaram. Quando ela voltar, toque em salvar de novo: a troca não acontece duas vezes.",
    indisponivel: "Ainda não dá para mudar os dias livres. Sua missão continua igual. Tente de novo mais tarde.",
    falha: "Não deu para mudar os dias agora. Tente de novo daqui a pouco.",
    futuro: "A partir de {data}: {dias}.",
    desde: "Estes dias valem desde {data}. Antes eram {dias}.",
    caminho: "Quer só mudar os dias livres? Dá para mudar sem perder a missão."
  };

  var missao = null;
  var modelo = null;
  var atuais = [];
  var liberado = false;
  var salvando = false;
  var aoMudar = function () {};

  function el(id) { return document.getElementById(id); }
  function texto(chave, valores) { return NexusDias.preencher(TEXTOS[chave], valores || {}); }
  function focar(alvo) { try { alvo.focus(); } catch (erro) { /* segue */ } }

  function modoDe(m) { return String(m && m.mode || "solo").toLowerCase(); }
  function ehDuo(m) { return modoDe(m) === "parceiro" || modoDe(m) === "duo"; }

  /* A próxima segunda-feira ainda cai dentro da missão? */
  function sobraSegunda(d) {
    var semana = NexusDias.semanaDoDia(d.semanaDia1, d.dia);
    return !!semana && typeof d.duracao === "number" && d.dia + 8 - semana <= d.duracao;
  }

  function podeMudar(m, d) {
    return !!m && !!d && m.status === "active" && NexusAbas.souDono(m) &&
      (modoDe(m) === "solo" || ehDuo(m)) && String(m.match_preference || "").toLowerCase() !== "rival" &&
      !!NexusDias.daMissao(m.mission_weekdays) && m.weekday_history == null && sobraSegunda(d);
  }

  function diaEMes(data) { return data.getDate() + "/" + (data.getMonth() + 1); }

  /* AAAA-MM-DD do servidor, sem passar por fuso. */
  function dataDoServidor(valor) {
    var p = typeof valor === "string" ? valor.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    return p ? Number(p[3]) + "/" + Number(p[2]) : "";
  }

  /* A troca sempre começa numa segunda. Longe do fuso em que foi feita, a conta
     do aparelho pode cair um dia para o lado: volta para a segunda. */
  function dataDaTroca(d, troca) {
    if (d.trocaComecaEm) return dataDoServidor(d.trocaComecaEm);
    var data = NexusDias.dataDoDia(d.inicio, troca.from_day);
    if (!data) return "";
    var semana = NexusDias.diaDaSemana(data);
    if (semana === 7) data.setDate(data.getDate() + 1);
    else if (semana === 2) data.setDate(data.getDate() - 1);
    return diaEMes(data);
  }

  /* Para quem trocou e para o par do Duo. Sem troca: "". */
  function fraseDaTroca(d) {
    var trocas = NexusDias.trocas(d && d.trocasDias);
    if (!trocas || typeof d.dia !== "number") return "";
    var troca = trocas[trocas.length - 1];
    var data = dataDaTroca(d, troca);
    if (!data) return "";
    if (troca.from_day > d.dia) return texto("futuro", { data: data, dias: NexusDias.resumo(troca.days) });
    return texto("desde", { data: data, dias: NexusDias.resumo(NexusDias.diasNoDia(d.diasSemana, trocas, troca.from_day - 1) || NexusDias.TODOS) });
  }

  function marcados() {
    return NexusDias.limpar(Array.prototype.filter.call(el("dias-grade").querySelectorAll("input"), function (c) { return c.checked; }).map(function (c) { return Number(c.value); }));
  }

  function contar() {
    el("dias-contador").textContent = texto("contador", { n: marcados().length, total: atuais.length });
    el("dias-erro").hidden = true;
    el("grupo-dias").removeAttribute("aria-invalid");
  }

  function nomes(dias) {
    var lista = dias.map(function (d) { return NexusDias.LONGOS[d - 1]; });
    return lista.length > 1 ? lista.slice(0, -1).join(", ") + " e " + lista[lista.length - 1] : lista.join("");
  }

  function mostrarPasso(conferir) {
    el("dias-escolha").hidden = conferir;
    el("dias-conferir").hidden = !conferir;
    el("dias-alerta").hidden = true;
    focar(el(conferir ? "dias-conferir-titulo" : "dias-titulo"));
  }

  function abrir() {
    if (!liberado || salvando) return;
    el("dias-apoio").textContent = texto("apoio", { n: atuais.length });
    NexusDias.montarGrade(el("dias-grade"), atuais);
    contar();
    el("dias-ok").hidden = true;
    el("form-dias").hidden = false;
    el("btn-mudar-dias").hidden = true;
    el("btn-mudar-dias").setAttribute("aria-expanded", "true");
    mostrarPasso(false);
  }

  function fechar() {
    el("form-dias").hidden = true;
    el("btn-mudar-dias").hidden = false;
    el("btn-mudar-dias").setAttribute("aria-expanded", "false");
  }

  function continuar() {
    var novos = marcados();
    var erro = novos.length !== atuais.length ? texto("erroQuantidade", { total: atuais.length }) : novos.join() === atuais.join() ? TEXTOS.erroIguais : "";
    if (erro) {
      el("dias-erro").textContent = erro;
      el("dias-erro").hidden = false;
      el("grupo-dias").setAttribute("aria-invalid", "true");
      focar(el("dias-grade").querySelector("input"));
      return;
    }
    var livres = atuais.filter(function (d) { return novos.indexOf(d) === -1; });
    var entram = novos.filter(function (d) { return atuais.indexOf(d) === -1; });
    el("dias-livres-agora").textContent = texto(livres.length === 1 ? "ficaLivre" : "ficamLivres", { dias: nomes(livres) });
    el("dias-entram-agora").textContent = texto(entram.length === 1 ? "entraNaMissao" : "entramNaMissao", { dias: nomes(entram) });
    var comPar = ehDuo(missao) && modelo.temPar === true;
    el("dias-duo").textContent = comPar ? texto("duo", { nome: modelo.nomePar || TEXTOS.outraPessoa }) : "";
    el("dias-duo").hidden = !comPar;
    mostrarPasso(true);
  }

  function definirSalvando(ligado) {
    salvando = ligado;
    var botao = el("btn-dias-salvar");
    botao.disabled = ligado;
    botao.setAttribute("aria-busy", ligado ? "true" : "false");
    botao.textContent = TEXTOS[ligado ? "salvando" : "salvar"];
    el("btn-dias-voltar").disabled = ligado;
  }

  function concluir(historico, comecaEm, frase) {
    aoMudar(historico, comecaEm);
    pintar(missao, modelo);
    el("dias-ok").textContent = frase;
    el("dias-ok").hidden = false;
    focar(el("dias-ok"));
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando || !liberado || el("dias-conferir").hidden) return;
    var alerta = el("dias-alerta");
    alerta.hidden = true;
    if (semRedeAgora()) return mostrarAviso(alerta, "rede", TEXTOS.semRede);
    var alvo = missao;
    var novos = marcados();
    definirSalvando(true);
    var r = null;
    var conferida = null;
    try {
      r = await NexusApi.mudarDiasDaSemana(alvo.id, novos);
      /* Já trocada (outro aparelho, ou a resposta que se perdeu): mostra como ficou. */
      if (r && r.status === 409 && r.dados && r.dados.code === "already_changed") conferida = await NexusApi.obterMissao(alvo.id);
    } finally {
      definirSalvando(false);
    }
    if (alvo !== missao || (r && r.sessaoEncerrada)) return;
    var dados = r && r.dados || {};
    if (r && r.ok && dados.saved === true) {
      var veio = dados.mission && dados.mission.weekday_history;
      var data = dataDoServidor(dados.starts_on);
      var frase = !data ? TEXTOS.feitoSemData : texto(ehDuo(missao) && modelo.temPar === true ? "feitoDuo" : "feito", { data: data });
      concluir(NexusDias.trocas(veio) ? veio : [{ from_day: dados.from_day, days: novos }], data ? dados.starts_on : "", frase);
      return;
    }
    if (conferida && conferida.ok && conferida.dados && NexusDias.trocas(conferida.dados.weekday_history)) {
      concluir(conferida.dados.weekday_history, "", TEXTOS.jaMudou);
      return;
    }
    if (!r || r.semRede) return mostrarAviso(alerta, "rede", TEXTOS.semCerteza);
    if (dados.code === "weekdays_unavailable" || (r.status === 404 && !dados.code)) return mostrarAviso(alerta, "neutro", TEXTOS.indisponivel);
    /* 400, 404 e 409 com code: a frase calma do servidor. */
    var conhecido = [400, 404, 409].indexOf(r.status) !== -1 && dados.code && typeof r.erro === "string" && r.erro;
    mostrarAviso(alerta, "neutro", conhecido ? r.erro : TEXTOS.falha);
  }

  function pintar(m, d) {
    missao = m;
    modelo = d;
    liberado = podeMudar(m, d);
    atuais = liberado ? NexusDias.daMissao(m.mission_weekdays) : [];
    el("mudar-dias").hidden = !liberado;
    el("dias-ok").hidden = true;
    fechar();
  }

  function iniciar(mudou) {
    aoMudar = mudou;
    document.querySelectorAll("[data-texto-mudar]").forEach(function (item) { item.textContent = TEXTOS[item.getAttribute("data-texto-mudar")]; });
    el("btn-mudar-dias").addEventListener("click", abrir);
    el("dias-grade").addEventListener("change", contar);
    el("btn-dias-continuar").addEventListener("click", continuar);
    el("btn-dias-cancelar").addEventListener("click", function () { fechar(); focar(el("btn-mudar-dias")); });
    el("btn-dias-voltar").addEventListener("click", function () { mostrarPasso(false); });
    el("form-dias").addEventListener("submit", salvar);
  }

  window.NexusMudarDias = {
    TEXTOS: TEXTOS,
    iniciar: iniciar,
    pintar: pintar,
    abrir: abrir,
    pode: function () { return liberado; },
    fraseDaTroca: fraseDaTroca
  };
})();
