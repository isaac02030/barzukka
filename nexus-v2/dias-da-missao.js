/* Dias da missão: os dias fixos da semana em que a missão acontece.
   De 3 a 7 por semana (1 = segunda ... 7 = domingo, como no servidor).
   Os outros são dias livres: sem check-in, sem lembrete, não contam como dia sem registro.
   A missão continua com 30 dias corridos.

   Todos os textos desta escolha ficam aqui, num lugar só, para trocar fácil.
   O começo (onboarding), o Hoje, a Missão, o check-in e o dia difícil leem daqui. */

(function () {
  var TEXTOS = {
    titulo: "Em quais dias da semana?",
    apoio: "Escolha de 3 a 7 dias. Nos outros dias você não faz registro e não recebe lembrete. Esses dias não contam como dia sem registro.",
    contadorUm: "1 dia por semana.",
    contadorVarios: "{n} dias por semana.",
    erroMinimo: "Escolha pelo menos 3 dias por semana.",
    atalhoTodos: "Todos os dias",
    atalhoUteis: "Segunda a sexta",
    hojeLivre: "Hoje é dia livre. Não precisa de check-in.",
    proximoDia: "O próximo dia da missão é {dia}.",
    linhaDoDiaLivre: "Dia {dia} de {total}, dia livre",
    legendaLivre: "Dia livre",
    /* Textos novos pedidos pela Clara na revisão do PR 21 (aguardam aprovação do dono do projeto). */
    legendaMissao: "Dia da missão",
    tituloPlano: "Plano dos 30 dias",
    rotuloPrevia: "Dias",
    previaTodos: "todos os dias",
    indisponivel: "A escolha dos dias ainda não está disponível. Você pode começar a missão com todos os dias ou tentar mais tarde.",
    comecarComTodos: "Começar com todos os dias",
    tentarDeNovo: "Tentar de novo",
    semRedeMissao: "Sem internet. A missão não foi criada. Tente de novo quando a conexão voltar.",
    /* A resposta se perdeu no caminho (24/12): a tela só diz o que sabe. */
    semCerteza: "Não deu para saber se a missão foi criada. O que você escreveu continua aqui. Tente de novo quando a conexão voltar: antes de criar, o Nexus confere.",
    jaCriada: "A missão já tinha sido criada, com o texto de antes. Se você começar de novo, será outra missão.",
    verMissao: "Ver a missão criada",
    avisoLembrete: "O aviso só toca nos dias da missão."
  };

  /* Mensagens 400 do servidor (PR 16 do servidor) para dias inválidos. */
  var ERROS_DO_SERVIDOR = [
    "Escolha os dias da missão de segunda (1) a domingo (7), sem repetir.",
    "Escolha pelo menos 3 dias da missão por semana."
  ];

  var CURTOS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
  var LONGOS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"];
  var MINIMO = 3;
  var TODOS = [1, 2, 3, 4, 5, 6, 7];
  var UTEIS = [1, 2, 3, 4, 5];

  function preencher(modelo, valores) {
    return modelo.replace(/\{(\w+)\}/g, function (_, chave) {
      return Object.prototype.hasOwnProperty.call(valores, chave) ? String(valores[chave]) : "";
    });
  }

  function ehDia(valor) {
    return typeof valor === "number" && Math.floor(valor) === valor && valor >= 1 && valor <= 7;
  }

  /* Lista limpa, em ordem, sem repetir. Qualquer coisa fora de 1 a 7 sai. */
  function limpar(lista) {
    if (!Array.isArray(lista)) return [];
    var visto = {};
    var saida = [];
    lista.forEach(function (item) {
      var n = Number(item);
      if (ehDia(n) && !visto[n]) {
        visto[n] = true;
        saida.push(n);
      }
    });
    return saida.sort(function (a, b) { return a - b; });
  }

  /* Dias guardados pelo servidor. null, inválido ou os 7: todos os dias (null). */
  function daMissao(valor) {
    if (!Array.isArray(valor)) return null;
    var dias = limpar(valor);
    if (dias.length !== valor.length || dias.length < MINIMO || dias.length >= 7) return null;
    return dias;
  }

  /* O que o pedido de criar a missão leva.
     Menos de 3 dias: não envia nada (ok false).
     Os 7 dias: ok true sem o campo, para a missão não depender da migração.
     De 3 a 6: o campo com a lista em ordem. */
  function pedido(lista) {
    var dias = limpar(lista);
    if (dias.length < MINIMO) return { ok: false, erro: TEXTOS.erroMinimo };
    if (dias.length === 7) return { ok: true, campo: null };
    return { ok: true, campo: dias };
  }

  function contador(n) {
    if (n === 1) return TEXTOS.contadorUm;
    return preencher(TEXTOS.contadorVarios, { n: n });
  }

  /* «seg, qua e sex». Os 7: «todos os dias». */
  function resumo(lista) {
    var dias = limpar(lista);
    if (!dias.length) return "";
    if (dias.length === 7) return TEXTOS.previaTodos;
    var nomes = dias.map(function (d) { return CURTOS[d - 1]; });
    if (nomes.length === 1) return nomes[0];
    return nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1];
  }

  /* Dia da semana (1 a 7) de uma data, no relógio deste aparelho. */
  function diaDaSemana(data) {
    var d = data instanceof Date ? data : new Date(data);
    if (isNaN(d.getTime())) return null;
    var domingo0 = d.getDay();
    return domingo0 === 0 ? 7 : domingo0;
  }

  /* Dia da semana do Dia N, sabendo o do Dia 1 (o Dia N cai N - 1 dias depois). */
  function semanaDoDia(semanaDia1, dia) {
    if (!ehDia(semanaDia1) || typeof dia !== "number" || !isFinite(dia)) return null;
    return (((semanaDia1 - 1 + dia - 1) % 7) + 7) % 7 + 1;
  }

  /* As trocas dos dias no meio da missão (weekday_history do servidor), em ordem:
     [{ from_day, days }]. mission_weekdays continua com os dias ORIGINAIS.
     Item fora da regra é ignorado, como no servidor. Sem troca, sem o campo ou
     com o servidor antigo: null, e tudo segue como antes. */
  function trocas(valor) {
    if (!Array.isArray(valor)) return null;
    var lista = valor.filter(function (t) {
      return !!t && typeof t.from_day === "number" && Math.floor(t.from_day) === t.from_day && t.from_day > 1 &&
        Array.isArray(t.days) && t.days.every(ehDia) && t.days.length >= MINIMO && limpar(t.days).length === t.days.length;
    }).map(function (t) {
      return { from_day: t.from_day, days: limpar(t.days) };
    }).sort(function (a, b) { return a.from_day - b.from_day; });
    return lista.length ? lista : null;
  }

  /* Os dias da semana que valem no Dia N: a última troca com from_day <= N;
     antes dela, os originais. null: todos os dias. */
  function diasNoDia(dias, historico, dia) {
    var valem = daMissao(dias);
    (trocas(historico) || []).forEach(function (t) {
      if (t.from_day <= dia) valem = daMissao(t.days);
    });
    return valem;
  }

  /* Devolve (dia) => true quando o Dia N é dia da missão.
     Sem dias escolhidos ou sem o dia da semana do Dia 1, todo dia é da missão.
     historico: as trocas. Toda conta de dias passa por aqui com ele; sem ele, a
     tela repintaria os dias que já passaram. */
  function verificador(dias, semanaDia1, historico) {
    var mudancas = trocas(historico);
    if ((!daMissao(dias) && !mudancas) || !ehDia(semanaDia1)) return function () { return true; };
    return function (dia) {
      var valem = diasNoDia(dias, mudancas, dia);
      return !valem || valem.indexOf(semanaDoDia(semanaDia1, dia)) !== -1;
    };
  }

  /* Nome do próximo dia da missão depois de hoje, até o fim. Sem próximo: "". */
  function proximoNome(dias, semanaDia1, hoje, duracao, historico) {
    var ehDaMissao = verificador(dias, semanaDia1, historico);
    for (var dia = hoje + 1; dia <= duracao; dia++) {
      if (ehDaMissao(dia)) {
        var semana = semanaDoDia(semanaDia1, dia);
        return semana ? LONGOS[semana - 1] : "";
      }
    }
    return "";
  }

  /* Fallback do servidor velho, que não manda day. Blocos de 24 h.
     agora (opcional, em ms) só serve para a checagem automática. */
  function diaPorBloco(startedAt, agora) {
    var inicio = new Date(startedAt);
    if (!startedAt || isNaN(inicio.getTime())) return null;
    var ms = (typeof agora === "number" ? agora : Date.now()) - inicio.getTime();
    var dia = Math.floor(ms / (24 * 60 * 60 * 1000)) + 1;
    if (dia < 1) return null;
    return dia;
  }

  /* Check-in ou dia difícil num dia livre: as frases já aprovadas do Hoje,
     com o próximo dia calculado aqui (o servidor só diz «no dia da missão»).
     O número de hoje é missao.day. Sem o campo, vale o bloco de 24 h.
     day null: o mesmo que missão sem started_at (só a primeira frase).
     diasDaSequencia: mission_weekdays da sequência, quando houver.
     As trocas vêm da própria missão (weekday_history).
     agora (opcional, em ms) só serve para a checagem automática. */
  function fraseDiaLivre(missao, diasDaSequencia, agora) {
    var frase = TEXTOS.hojeLivre;
    var hoje = null;
    if (missao && typeof missao === "object" && Object.prototype.hasOwnProperty.call(missao, "day")) {
      if (!(typeof missao.day === "number" && isFinite(missao.day) && missao.day >= 1)) return frase;
      hoje = Math.floor(missao.day);
    }
    if (!missao || !missao.started_at) return frase;
    var inicio = new Date(missao.started_at);
    if (isNaN(inicio.getTime())) return frase;
    var dias = daMissao(diasDaSequencia) || daMissao(missao.mission_weekdays);
    var duracao = Number(missao.duration_days);
    if (!isFinite(duracao) || duracao < 1) duracao = 30;
    if (hoje == null) hoje = diaPorBloco(missao.started_at, agora);
    if (hoje == null) return frase;
    var historico = trocas(missao.weekday_history);
    var nome = dias || historico ? proximoNome(dias, diaDaSemana(inicio), hoje, Math.floor(duracao), historico) : "";
    if (!nome) return frase;
    return frase + " " + preencher(TEXTOS.proximoDia, { dia: nome });
  }

  function erroDoServidor(texto) {
    return ERROS_DO_SERVIDOR.indexOf(texto) !== -1;
  }

  /* «Começou em 1 de dez.» no fuso do aparelho.
     Sem data, data vazia ou inválida: texto vazio, e a linha some.
     O segundo argumento só existe para a checagem com fuso fixo. */
  function textoComecouEm(startedAt, fuso) {
    if (typeof startedAt === "string") startedAt = startedAt.trim();
    if (startedAt == null || startedAt === "") return "";
    if (typeof startedAt !== "string" && typeof startedAt !== "number" && !(startedAt instanceof Date)) return "";
    var data = startedAt instanceof Date ? new Date(startedAt.getTime()) : new Date(startedAt);
    if (isNaN(data.getTime())) return "";
    var opcoes = { day: "numeric", month: "short" };
    if (typeof fuso === "string" && fuso) opcoes.timeZone = fuso;
    var texto;
    try {
      texto = new Intl.DateTimeFormat("pt-BR", opcoes).format(data);
    } catch (erro) {
      return "";
    }
    if (!texto || texto === "Invalid Date") return "";
    return "Começou em " + texto;
  }

  function pintarComecouEm(elemento, startedAt) {
    if (!elemento) return;
    var texto = textoComecouEm(startedAt);
    elemento.textContent = texto;
    elemento.hidden = !texto;
  }

  var DESENHO_VISTO = "M5 12.5l4.5 4.5L19 7.5";

  /* As 7 caixas da semana (dias-grade.css): o começo e «Mudar dias livres» usam a mesma. */
  function montarGrade(grade, marcados) {
    var pecas = CURTOS.map(function (curto, i) {
      var rotulo = document.createElement("label");
      rotulo.className = "dia";
      var caixa = document.createElement("input");
      caixa.type = "checkbox";
      caixa.name = "mission_weekdays";
      caixa.value = String(i + 1);
      caixa.checked = marcados.indexOf(i + 1) !== -1;
      caixa.setAttribute("aria-label", LONGOS[i]);
      var visual = document.createElement("span");
      visual.className = "dia-caixa";
      visual.setAttribute("aria-hidden", "true");
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("class", "dia-visto");
      var traco = document.createElementNS("http://www.w3.org/2000/svg", "path");
      traco.setAttribute("fill", "none");
      traco.setAttribute("stroke", "currentColor");
      traco.setAttribute("stroke-width", "2.5");
      traco.setAttribute("stroke-linecap", "round");
      traco.setAttribute("stroke-linejoin", "round");
      traco.setAttribute("d", DESENHO_VISTO);
      svg.appendChild(traco);
      var nome = document.createElement("span");
      nome.textContent = curto;
      visual.appendChild(svg);
      visual.appendChild(nome);
      rotulo.appendChild(caixa);
      rotulo.appendChild(visual);
      return rotulo;
    });
    grade.replaceChildren.apply(grade, pecas);
  }

  /* Data do Dia N no relógio deste aparelho, pelo started_at da missão. */
  function dataDoDia(startedAt, dia) {
    var inicio = new Date(startedAt);
    if (!startedAt || isNaN(inicio.getTime())) return null;
    return new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + dia - 1);
  }

  window.NexusDias = {
    TEXTOS: TEXTOS,
    CURTOS: CURTOS,
    LONGOS: LONGOS,
    TODOS: TODOS,
    UTEIS: UTEIS,
    MINIMO: MINIMO,
    preencher: preencher,
    limpar: limpar,
    daMissao: daMissao,
    pedido: pedido,
    contador: contador,
    resumo: resumo,
    diaDaSemana: diaDaSemana,
    semanaDoDia: semanaDoDia,
    trocas: trocas,
    diasNoDia: diasNoDia,
    verificador: verificador,
    proximoNome: proximoNome,
    fraseDiaLivre: fraseDiaLivre,
    erroDoServidor: erroDoServidor,
    textoComecouEm: textoComecouEm,
    pintarComecouEm: pintarComecouEm,
    montarGrade: montarGrade,
    dataDoDia: dataDoDia
  };
})();
