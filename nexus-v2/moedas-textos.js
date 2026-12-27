/* Cantinho do urso (spec da Clara, 23/12; antes «Moedas»). Textos fixos, sem IA.
   Preços vêm do servidor. */
window.NexusMoedas = {
  TEXTOS: {
    voltar: "Voltar",
    titulo: "Cantinho do urso",
    linhaUma: "Cantinho do urso · 1 pegada",
    linha: "Cantinho do urso · {n} pegadas",
    saldoUma: "Você tem 1 pegada.",
    saldo: "Você tem {n} pegadas.",
    vazio: "Você ainda não tem pegadas. A primeira vem no próximo registro.",
    regra: "Cada dia registrado vale 1 pegada, mesmo quando não saiu como o combinado.",
    gratisMudar: "Colocar e tirar é grátis.",
    noUrso: "No urso",
    noChao: "No chão",
    formaDosDias: "Forma dos dias",
    forma: "A forma muda os quadradinhos dos dias que você cumpriu.",
    preco: "{n} pegadas",
    precoUma: "1 pegada",
    gratis: "Grátis",
    experimentar: "Experimentar",
    colocar: "Colocar",
    tirar: "Tirar",
    usar: "Usar",
    emUso: "Em uso",
    provando: "Só uma prova: {item}. Nada foi trocado.",
    trocarPor: "Trocar por {n} pegadas",
    trocarPorUma: "Trocar por 1 pegada",
    parar: "Parar",
    falta: "Falta 1 pegada.",
    faltam: "Faltam {n} pegadas.",
    confirmar: "Trocar {n} pegadas {por}?",
    confirmarUma: "Trocar 1 pegada {por}?",
    trocar: "Trocar",
    cancelar: "Cancelar",
    trocando: "Trocando…",
    usando: "Mudando…",
    trocadoSemColocar: "Trocado. Não deu para colocar agora.",
    chaoCheio: "Os dois lugares do chão estão ocupados. Tire um para colocar este.",
    lugarCheio: "Tire o que está aí para colocar este.",
    abrindo: "Abrindo o cantinho…",
    erroAbrir: "Não deu para abrir agora.",
    tentar: "Tentar de novo",
    erroTrocar: "Não deu para trocar agora. Confira seu saldo e tente de novo.",
    semRede: "Sem internet. Para mudar o cantinho, conecte e tente de novo.",
    indisponivel: "Isso ainda não está disponível. Suas pegadas estão guardadas.",
    /* Saldo no canto e aviso (spec da Clara, 27/12). «avisoUma» é PROPOSTA. */
    cantoUma: "Cantinho do urso, 1 pegada",
    canto: "Cantinho do urso, {n} pegadas",
    avisoTitulo: "O urso tem um cantinho",
    aviso: "Você já tem {n} pegadas. Dá para experimentar as peças sem gastar.",
    avisoUma: "Você já tem 1 pegada. Dá para experimentar as peças sem gastar.",
    avisoVer: "Ver o Cantinho",
    avisoNao: "Agora não",
    /* Ajustes › Meus dados (frases novas, para a Clara). */
    dadosTitulo: "Pegadas e Cantinho",
    dadosSaldo: "Saldo: {n}",
    dadosForma: "Forma da trilha: {forma}",
    dadosItens: "Itens guardados: {itens}",
    dadosSemItens: "Itens guardados: nenhum",
    dadosEmUso: "Em uso no Cantinho: {itens}",
    dadosTrocas: "Suas trocas",
    dadosTroca: "{item}, {preco}, em {data}",
    /* Um dia por linha: «22/12/2026, 1 pegada, guardado em 22/12/2026, 21:04». */
    dadosDias: "Registros que valeram pegada ({n})",
    dadosDia: "{dia}, {preco}, guardado em {data}",
    dadosHora: "Horas de Lisboa.",
    dadosAbrir: "Abrir o Cantinho"
  },
  /* O que o site sabe desenhar. O preço, a ordem e o que é da pessoa vêm do
     servidor; o que não está aqui não aparece. */
  FORMAS: [
    { key: "padrao", nome: "Padrão" },
    { key: "bolinha", nome: "Bolinha" },
    { key: "folha", nome: "Folha" },
    { key: "arco", nome: "Arco" },
    { key: "costura", nome: "Costura" }
  ],
  ITENS: [
    { key: "gorro", nome: "Gorro", por: "pelo gorro", lugar: "cabeca" },
    { key: "cachecol", nome: "Cachecol", por: "pelo cachecol", lugar: "pescoco" },
    { key: "caneca", nome: "Caneca", por: "pela caneca", lugar: "chao" },
    { key: "vaso", nome: "Planta", por: "pela planta", lugar: "chao" }
  ],
  /* A pata de «pegada» (spec da Clara, 27/12). Só desenho: o número e a frase falam. */
  PATA: ["M12 11.2c3.9 0 7 2.9 7 6.2 0 2.5-1.9 3.9-4 3.9-1.2 0-1.9-.5-3-.5s-1.8.5-3 .5c-2.1 0-4-1.4-4-3.9 0-3.3 3.1-6.2 7-6.2z"],
  DEDOS: [[4, 10.4, 2.3, 2.7, -24], [8.8, 5.6, 2.4, 3, -8], [15.2, 5.6, 2.4, 3, 8], [20, 10.4, 2.3, 2.7, 24]],
  pata: function () {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "pata");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var palma = document.createElementNS(NS, "path");
    palma.setAttribute("d", window.NexusMoedas.PATA[0]);
    svg.appendChild(palma);
    window.NexusMoedas.DEDOS.forEach(function (d) {
      var dedo = document.createElementNS(NS, "ellipse");
      dedo.setAttribute("cx", d[0]);
      dedo.setAttribute("cy", d[1]);
      dedo.setAttribute("rx", d[2]);
      dedo.setAttribute("ry", d[3]);
      dedo.setAttribute("transform", "rotate(" + d[4] + " " + d[0] + " " + d[1] + ")");
      svg.appendChild(dedo);
    });
    return svg;
  },
  /* Marcas do aviso: só neste aparelho, uma por conta. Saem junto com a sessão
     (nexusLimparSessao apaga as chaves nexus_v2_). null = não dá para ler. */
  marcas: function (conta) {
    try {
      var m = JSON.parse(localStorage.getItem("nexus_v2_aviso_canto_" + conta) || "{}") || {};
      return { abriu: m.abriu === true, vezes: Number(m.vezes) || 0, ultima: Number(m.ultima) || 0 };
    } catch (erro) {
      return null;
    }
  },
  guardarMarcas: function (conta, marcas) {
    try {
      localStorage.setItem("nexus_v2_aviso_canto_" + conta, JSON.stringify(marcas));
      return true;
    } catch (erro) {
      return false;
    }
  },
  preencher: function (texto, valores) {
    return String(texto).replace(/\{(\w+)\}/g, function (_, k) {
      return valores && valores[k] != null ? String(valores[k]) : "";
    });
  },
  achar: function (lista, key) {
    return lista.filter(function (x) { return x.key === key; })[0] || null;
  },
  nomeDaForma: function (key) {
    var achada = window.NexusMoedas.achar(window.NexusMoedas.FORMAS, key);
    return achada ? achada.nome : "";
  },
  /* «um», «um e dois», «um, dois e três». */
  juntar: function (nomes) {
    return nomes.length < 2 ? nomes.join("") : nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1];
  },
  /* Os itens da lista, na ordem do corpo para o chão, em minúsculas. */
  nomesDosItens: function (keys) {
    return window.NexusMoedas.ITENS.filter(function (i) { return keys.indexOf(i.key) !== -1; }).map(function (i) { return i.nome.toLowerCase(); });
  },
  plural: function (n, uma, varias) {
    var M = window.NexusMoedas;
    return n === 1 ? M.TEXTOS[uma] : M.preencher(M.TEXTOS[varias], { n: n });
  },
  textoLinha: function (n) { return window.NexusMoedas.plural(n, "linhaUma", "linha"); },
  textoSaldo: function (n) { return window.NexusMoedas.plural(n, "saldoUma", "saldo"); },
  textoPreco: function (n) { return window.NexusMoedas.plural(n, "precoUma", "preco"); },
  textoFalta: function (n) { return window.NexusMoedas.plural(n, "falta", "faltam"); }
};
