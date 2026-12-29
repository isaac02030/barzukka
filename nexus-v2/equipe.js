/* Área da equipe: posts, comentários, comunidades, maratonas e pessoas denunciados, escondidos ou ainda visíveis,
   numa fila só, com «perigoso» primeiro. Abaixo, as mensagens do chat denunciadas.
   Só admin: quem decide é o servidor (403 para os outros, com frase calma aqui).
   Nunca mostra quem denunciou, nem o nome ou o id do autor. Só o item «Pessoa
   denunciada» traz o nome público, porque é ele que se julga.
   Suspender (a conta de quem escreveu o item) vem antes de Apagar: o servidor
   só acha a conta enquanto o item está na fila. «Contas suspensas» fica no fim.
   Restaurar, Ignorar, Apagar, Suspender e Reverter pedem confirmação; o foco começa em «Cancelar».
   Textos: comunidade-textos.js e, no chat, chat-textos.js. */

var T = window.NexusComunidade.TEXTOS;
var C = window.NexusComunidade;
var ciclo = 0;
var acaoAberta = null;
/* Só com a lista de suspensas aberta: servidor antigo ou sem a migração não mostra o botão. */
var podeSuspender = false;

function hostDeDesenvolvimento() {
  var host = location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

function parametro(nome) {
  try {
    return new URLSearchParams(location.search).get(nome) || "";
  } catch (erro) {
    return "";
  }
}

/* ?rede=off é atalho de teste: só vale em localhost, 127.0.0.1 ou [::1]. */
function semRedeAgora() {
  var rede = hostDeDesenvolvimento() ? parametro("rede") : "";
  return rede === "off" || navigator.onLine === false;
}

function icone(caminho) {
  var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "icone");
  var traco = document.createElementNS("http://www.w3.org/2000/svg", "path");
  traco.setAttribute("fill", "none");
  traco.setAttribute("stroke", "currentColor");
  traco.setAttribute("stroke-width", "2");
  traco.setAttribute("stroke-linecap", "round");
  traco.setAttribute("stroke-linejoin", "round");
  traco.setAttribute("d", caminho);
  svg.appendChild(traco);
  return svg;
}

var DESENHOS = {
  falha: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16.5h.01",
  rede: "M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 4.2-2.2M19 12.6a10 10 0 0 0-2-.9M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11.2-3.7M3 3l18 18",
  ok: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.6 2.6L16.5 9",
  /* Bandeira: prioridade. Ícone + texto, nunca só a cor. */
  prioridade: "M5 21V4M5 4h11l-2 4 2 4H5",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01"
};

function mostrarAviso(el, tipo, texto) {
  var paragrafo = document.createElement("p");
  paragrafo.textContent = texto;
  el.className = "alerta alerta-" + tipo;
  el.replaceChildren(icone(DESENHOS[tipo] || DESENHOS.falha), paragrafo);
  el.hidden = false;
}

function esconderAviso(el) {
  el.hidden = true;
  el.replaceChildren();
}

function mostrarVista(qual) {
  ["carregando", "aviso", "negado", "lista"].forEach(function (nome) {
    document.getElementById("vista-" + nome).hidden = nome !== qual;
  });
}

function focarTitulo() {
  NexusAbas.focar(document.getElementById("titulo"));
}

function irParaEntrada() {
  try {
    localStorage.removeItem("nexus_v2_token");
  } catch (erro) {}
  location.replace("./" + NexusAbas.busca(["tema"]));
}

function sessaoVencida(resultado) {
  if (resultado.status === 401) return true;
  return resultado.status === 403 && resultado.erro === C.DO_SERVIDOR.tokenInvalido;
}

function abrirAviso(tipo, texto) {
  mostrarAviso(document.getElementById("alerta"), tipo, texto);
  mostrarVista("aviso");
  focarTitulo();
}

function abrirNegado() {
  fecharConfirmacao();
  mostrarVista("negado");
  focarTitulo();
}

function rotuloDoMotivo(codigo) {
  var achado = C.motivo(codigo);
  return achado ? achado.rotulo : "";
}

function linhaComIcone(classe, desenho, texto) {
  var linha = document.createElement("p");
  linha.className = classe;
  linha.appendChild(icone(desenho));
  var span = document.createElement("span");
  span.textContent = texto;
  linha.appendChild(span);
  return linha;
}

/* Post ou comentário, escondido ou ainda visível, no mesmo formato. */
function paraFila(tipo, dado, escondido) {
  var denuncias = Array.isArray(dado.reports) ? dado.reports.filter(Boolean) : [];
  return { tipo: tipo, dado: dado, escondido: escondido, denuncias: denuncias, chave: tipo + "-" + dado.id };
}

/* Comunidade, maratona e pessoa (PRs 117 e 118): kind na rota. */
var CONTEUDOS = { comunidade: "community", maratona: "community_mission", pessoa: "person" };

function rotuloDoTipo(alvo) {
  if (alvo.tipo === "comunidade") return alvo.escondido ? T.filaComunidadeEscondida : T.filaComunidadeVisivel;
  if (alvo.tipo === "maratona") return alvo.escondido ? T.filaMaratonaEscondida : T.filaMaratonaVisivel;
  if (alvo.tipo === "pessoa") return T.filaPessoa;
  if (alvo.tipo === "comentario") return alvo.escondido ? T.filaComentarioEscondido : T.filaComentarioVisivel;
  return alvo.escondido ? T.filaPostEscondido : T.filaPostVisivel;
}

function botaoDaAcao(tipo, alvo) {
  var botao = document.createElement("button");
  botao.type = "button";
  botao.className = "btn " + (tipo === "apagar" ? "btn-perigo" : "btn-secundario");
  botao.textContent = palavras(tipo, alvo).botao;
  botao.setAttribute("aria-haspopup", "dialog");
  botao.addEventListener("click", function () {
    abrirConfirmacao(tipo, alvo, botao);
  });
  return botao;
}

/* «Suspender conta», sozinho na linha de baixo: não disputa com as duas decisões. */
function linhaDeSuspender(alvo) {
  if (!podeSuspender) return null;
  var linha = document.createElement("div");
  linha.className = "escondido-suspender";
  var botao = botaoDaAcao("suspender", alvo);
  botao.className = "btn btn-texto";
  linha.appendChild(botao);
  return linha;
}

/* No lugar do botão, a resposta. O item continua na lista: falta decidir. */
function marcarSuspensa(alvo, frase, tipo) {
  var item = itemNaTela(alvo.chave);
  var linha = item && item.querySelector(".escondido-suspender");
  if (!linha) return;
  var aviso = document.createElement("div");
  mostrarAviso(aviso, tipo, frase);
  aviso.setAttribute("role", "status");
  aviso.tabIndex = -1;
  linha.replaceChildren(aviso);
  NexusAbas.focar(aviso);
}

/* O que se julga: o texto inteiro. Na comunidade e na maratona, tudo que quem
   criou escreveu, com o nome em destaque. */
function textoDoItem(alvo) {
  var dado = alvo.dado;
  if (alvo.tipo === "pessoa") return { nome: String(dado.username || ""), linhas: [] };
  if (alvo.tipo === "maratona") return { nome: String(dado.title || ""), linhas: dado.description ? [C.preencher(T.filaMinimo, { texto: dado.description })] : [] };
  if (alvo.tipo === "comunidade") return { nome: [dado.icon, dado.name].filter(Boolean).join(" "), linhas: [String(dado.category || "").trim() ? C.preencher(T.filaAssunto, { texto: dado.category }) : "", dado.description].filter(Boolean) };
  return { nome: "", linhas: [String(dado.content || "")] };
}

function acoesDoItem(alvo) {
  var acoes = document.createElement("div");
  acoes.className = "escondido-acoes";
  var conteudo = CONTEUDOS[alvo.tipo];
  acoes.appendChild(botaoDaAcao(alvo.escondido ? "restaurar" : "ignorar", alvo));
  if (!conteudo) acoes.appendChild(botaoDaAcao("apagar", alvo));
  else if (alvo.tipo !== "pessoa" && !alvo.escondido) acoes.appendChild(botaoDaAcao("esconder", alvo));
  return acoes;
}

/* Só na denúncia de pessoa: onde foi vista e o texto de lá, inteiro. */
function origemDaDenuncia(denuncia) {
  var origem = T.filaOrigem[denuncia.source];
  if (!origem) return [];
  var temTexto = typeof denuncia.source_text === "string" && !!denuncia.source_text.trim();
  /* Nome da comunidade ou da maratona, enquanto ela existe. */
  if (typeof denuncia.source_name === "string" && denuncia.source_name.trim()) origem = C.preencher(T.filaOrigemComNome, { origem: origem, nome: denuncia.source_name });
  var escrevia = denuncia.source === "post" || denuncia.source === "comment";
  var onde = document.createElement("span");
  onde.className = "denuncia-origem";
  onde.textContent = temTexto ? C.preencher(T.filaOrigemComTexto, { origem: origem }) : (escrevia ? C.preencher(T.filaOrigemSemTexto, { origem: origem }) : origem);
  if (!temTexto) return [onde];
  var texto = document.createElement("q");
  texto.className = "denuncia-comentario denuncia-texto-visto";
  texto.textContent = denuncia.source_text;
  return [onde, texto];
}

/* Cada item: o que é, o texto, motivos e comentários da denúncia. Sem nomes. */
function itemEscondido(alvo) {
  var post = alvo.dado;
  var item = document.createElement("li");
  item.className = "escondido";
  item.dataset.item = alvo.chave;
  item.dataset.denuncias = String(alvo.denuncias.length);
  if (post.priority === "alta") {
    item.classList.add("prioridade-alta");
    item.appendChild(linhaComIcone("rotulo-prioridade", DESENHOS.prioridade, T.prioridadeAlta));
  }

  var tipo = document.createElement("p");
  tipo.className = "escondido-tipo";
  tipo.textContent = rotuloDoTipo(alvo);
  item.appendChild(tipo);

  /* Sempre inteiro: não se apaga sem ler tudo. */
  var escrito = textoDoItem(alvo);
  if (escrito.nome) {
    var nome = document.createElement("p");
    nome.className = "escondido-trecho escondido-nome";
    nome.textContent = escrito.nome;
    item.appendChild(nome);
  }
  escrito.linhas.forEach(function (linha) {
    var texto = document.createElement("p");
    texto.className = "escondido-trecho";
    texto.textContent = linha;
    item.appendChild(texto);
  });

  if (post.repeat_reporter_alert === true) {
    item.appendChild(linhaComIcone("alerta-repetido", DESENHOS.info, alvo.escondido ? T.alertaRepetido : T.alertaRepetidoVisivel));
  }

  /* Uma linha por denúncia: o motivo em negrito e, logo abaixo, o comentário dela.
     Sem nomes e sem rótulo solto. */
  var denuncias = alvo.denuncias;
  /* Quem denunciou apagou a conta: sobra só o motivo que escondeu. */
  if (!denuncias.length && post.hidden_reason) denuncias = [{ reason: post.hidden_reason }];
  if (denuncias.length) {
    var lista = document.createElement("ul");
    lista.className = "denuncias";
    denuncias.forEach(function (denuncia) {
      var linha = document.createElement("li");
      linha.className = "denuncia";
      var motivo = document.createElement("span");
      motivo.className = "denuncia-motivo";
      motivo.textContent = rotuloDoMotivo(denuncia.reason) || rotuloDoMotivo("outro");
      linha.appendChild(motivo);
      if (typeof denuncia.details === "string" && denuncia.details.trim()) {
        var comentario = document.createElement("q");
        comentario.className = "denuncia-comentario";
        comentario.textContent = denuncia.details.trim();
        linha.appendChild(comentario);
      }
      origemDaDenuncia(denuncia).forEach(function (el) { linha.appendChild(el); });
      lista.appendChild(linha);
    });
    item.appendChild(lista);
  }

  item.appendChild(acoesDoItem(alvo));
  var suspender = linhaDeSuspender(alvo);
  if (suspender) item.appendChild(suspender);
  return item;
}

function conferirVazio() {
  var lista = document.getElementById("escondidos");
  /* Sem os comentários, a fila pode não estar vazia de verdade: fica só o aviso. */
  var faltou = !document.getElementById("alerta-comentarios").hidden || !document.getElementById("alerta-conteudos").hidden;
  document.getElementById("lista-vazia").hidden = lista.children.length > 0 || faltou;
}

function daLista(dados, campo) {
  return dados && Array.isArray(dados[campo]) ? dados[campo].filter(function (p) { return p && p.id != null; }) : [];
}

/* Cada lista vem de uma rota: se uma falhar, as outras aparecem do mesmo jeito. */
function avisarFalta(onde, resultado, fraseAntigo, fraseErro) {
  var alerta = document.getElementById(onde);
  esconderAviso(alerta);
  if (resultado.ok) return;
  if (resultado.semRede) return mostrarAviso(alerta, "rede", T.semRede);
  var antigo = resultado.status === 404 || resultado.status === 403 || resultado.status === 503;
  mostrarAviso(alerta, antigo ? "info" : "falha", antigo ? fraseAntigo : fraseErro);
}

function pintarLista(dados, comentarios, conteudos) {
  var outros = conteudos.ok ? conteudos.dados : null;
  function daRota(tipo, campo) {
    return daLista(outros, campo).map(function (c) { return paraFila(tipo, c, c.hidden === true); });
  }
  var ordem = daLista(dados, "posts").map(function (p) { return paraFila("post", p, true); })
    .concat(daLista(dados, "pending").map(function (p) { return paraFila("post", p, false); }))
    .concat(daLista(comentarios.ok ? comentarios.dados : null, "comments").map(function (c) { return paraFila("comentario", c, c.hidden === true); }))
    .concat(daRota("comunidade", "communities"), daRota("maratona", "community_missions"), daRota("pessoa", "people"));
  /* priority "alta" primeiro, venha de onde vier; no resto, a ordem do servidor. */
  ordem.sort(function (a, b) {
    return (b.dado.priority === "alta" ? 1 : 0) - (a.dado.priority === "alta" ? 1 : 0);
  });
  var lista = document.getElementById("escondidos");
  lista.replaceChildren();
  ordem.forEach(function (alvo) {
    lista.appendChild(itemEscondido(alvo));
  });
  avisarFalta("alerta-comentarios", comentarios, T.filaComentariosIndisponiveis, T.filaComentariosErro);
  avisarFalta("alerta-conteudos", conteudos, T.filaConteudosIndisponiveis, T.filaConteudosErro);
  esconderAviso(document.getElementById("status-acao"));
  conferirVazio();
  mostrarVista("lista");
  focarTitulo();
}

/* ---------- Denúncias do chat: uma por item, com Ignorar e Apagar ---------- */
var cicloChat = 0;

function itemDoChat(denuncia) {
  var alvo = { tipo: "chat", dado: denuncia, chave: "chat-" + denuncia.id };
  var item = document.createElement("li");
  item.className = "escondido";
  item.dataset.item = alvo.chave;
  item.dataset.mensagem = String(denuncia.message_id);
  if (denuncia.reason === "perigoso") {
    item.classList.add("prioridade-alta");
    item.appendChild(linhaComIcone("rotulo-prioridade", DESENHOS.prioridade, T.prioridadeAlta));
  }
  var texto = document.createElement("p");
  texto.className = "escondido-trecho";
  texto.textContent = String(denuncia.excerpt || "");
  item.appendChild(texto);
  var lista = document.createElement("ul");
  lista.className = "denuncias";
  var linha = document.createElement("li");
  linha.className = "denuncia";
  var motivo = document.createElement("span");
  motivo.className = "denuncia-motivo";
  motivo.textContent = rotuloDoMotivo(denuncia.reason) || rotuloDoMotivo("outro");
  linha.appendChild(motivo);
  if (typeof denuncia.details === "string" && denuncia.details.trim()) {
    var comentario = document.createElement("q");
    comentario.className = "denuncia-comentario";
    comentario.textContent = denuncia.details.trim();
    linha.appendChild(comentario);
  }
  lista.appendChild(linha);
  item.appendChild(lista);
  var acoes = document.createElement("div");
  acoes.className = "escondido-acoes";
  acoes.appendChild(botaoDaAcao("ignorar", alvo));
  acoes.appendChild(botaoDaAcao("apagar", alvo));
  item.appendChild(acoes);
  var suspender = linhaDeSuspender(alvo);
  if (suspender) item.appendChild(suspender);
  return item;
}

/* true quando a lista veio. */
async function carregarChat() {
  var meu = ++cicloChat;
  var X = window.NexusChat;
  var secao = document.getElementById("secao-chat");
  var lista = document.getElementById("denuncias-chat");
  var alerta = document.getElementById("alerta-chat");
  var vazio = document.getElementById("chat-vazio");
  if (!X) return;
  secao.hidden = false;
  lista.replaceChildren();
  vazio.hidden = true;
  esconderAviso(alerta);
  esconderAviso(document.getElementById("status-chat"));
  if (semRedeAgora()) return mostrarAviso(alerta, "rede", T.semRede);
  var resultado = await NexusApi.denunciasDoChat();
  if (meu !== cicloChat) return;
  if (!resultado.ok) {
    if (resultado.semRede) return mostrarAviso(alerta, "rede", T.semRede);
    if (resultado.status === 403) {
      secao.hidden = true;
      return;
    }
    return mostrarAviso(alerta, "falha", resultado.status === 503 ? X.TEXTOS.equipeIndisponivel : X.TEXTOS.equipeErro);
  }
  var denuncias = resultado.dados && Array.isArray(resultado.dados.reports) ? resultado.dados.reports : [];
  denuncias.filter(function (d) { return d && d.id != null; }).forEach(function (d) {
    lista.appendChild(itemDoChat(d));
  });
  vazio.hidden = lista.children.length > 0;
  return true;
}

/* ---------- Contas suspensas: código, data e Reverter ---------- */

function dataDaSuspensao(iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "Europe/Lisbon", day: "numeric", month: "long", year: "numeric" }).format(d);
}

function itemSuspensa(conta) {
  var alvo = { tipo: "suspensa", dado: conta, chave: "suspensa-" + conta.reference };
  var item = document.createElement("li");
  item.className = "escondido";
  item.dataset.item = alvo.chave;
  var codigo = document.createElement("p");
  codigo.className = "suspensa-codigo";
  codigo.textContent = conta.reference;
  item.appendChild(codigo);
  var data = dataDaSuspensao(conta.suspended_at);
  if (data) {
    var quando = document.createElement("p");
    quando.className = "escondido-tipo";
    quando.textContent = C.preencher(T.suspensaEm, { data: data });
    item.appendChild(quando);
  }
  var acoes = document.createElement("div");
  acoes.className = "escondido-acoes";
  acoes.appendChild(botaoDaAcao("reverter", alvo));
  item.appendChild(acoes);
  return item;
}

function conferirSuspensas() {
  var tem = document.getElementById("suspensas").children.length > 0;
  document.getElementById("suspensas-vazio").hidden = tem || !podeSuspender;
  document.getElementById("suspensas-explica").hidden = !tem;
}

/* 404: servidor antigo, a parte não aparece. 503: falta a migração. */
function pintarSuspensas(resultado) {
  var alerta = document.getElementById("alerta-suspensas");
  var lista = document.getElementById("suspensas");
  var contas = resultado.ok && resultado.dados && Array.isArray(resultado.dados.suspensions) ? resultado.dados.suspensions : null;
  podeSuspender = !!contas;
  lista.replaceChildren();
  esconderAviso(alerta);
  esconderAviso(document.getElementById("status-suspensas"));
  document.getElementById("secao-suspensas").hidden = resultado.status === 404;
  if (contas) contas.filter(function (c) { return c && c.reference; }).forEach(function (c) { lista.appendChild(itemSuspensa(c)); });
  else if (resultado.semRede) mostrarAviso(alerta, "rede", T.semRede);
  else mostrarAviso(alerta, resultado.status === 503 ? "info" : "falha", resultado.status === 503 ? T.suspensasIndisponivel : T.suspensasErro);
  conferirSuspensas();
}

function depoisDeSuspender(alvo, dados) {
  var codigo = String(dados.reference || "");
  if (codigo && !itemNaTela("suspensa-" + codigo)) document.getElementById("suspensas").prepend(itemSuspensa(dados));
  conferirSuspensas();
  marcarSuspensa(alvo, C.preencher(dados.already === true ? T.suspenderJa : T.suspenderFeita, { codigo: codigo }), "ok");
}

/* 404 ao reverter: já revertida em outra aba. */
async function reabrirSuspensas() {
  pintarSuspensas(await NexusApi.contasSuspensas());
  if (podeSuspender) avisarNaLista("info", T.listaMudou, "status-suspensas");
}

/* ---------- Confirmação ---------- */

/* Suspender, esconder e apagar pedem a regra quebrada (1 a 4). */
function pedeRegra(tipo) {
  return tipo === "suspender" || tipo === "esconder" || tipo === "apagar";
}

function regraEscolhida() {
  var marcada = document.querySelector("#regras-escolha input:checked");
  return marcada ? Number(marcada.value) : 0;
}

function faltaRegra() {
  return !!acaoAberta && pedeRegra(acaoAberta.tipo) && !regraEscolhida();
}

function montarRegras() {
  var M = window.NexusMotivo;
  var caixa = document.getElementById("regras-escolha");
  var pergunta = document.createElement("legend");
  pergunta.className = "regra-pergunta";
  pergunta.textContent = M.perguntaRegra;
  caixa.appendChild(pergunta);
  [1, 2, 3, 4].forEach(function (n) {
    var linha = document.createElement("label");
    linha.className = "motivo";
    var radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "regra";
    radio.value = String(n);
    var texto = document.createElement("span");
    texto.textContent = n + ". " + M.REGRAS[n];
    linha.append(radio, texto);
    caixa.appendChild(linha);
  });
  document.getElementById("falta-regra").textContent = M.escolhaRegra;
  caixa.addEventListener("change", function () { definirOcupado(false); });
}

function definirOcupado(ligado) {
  var confirmar = document.getElementById("btn-confirmar");
  var falta = faltaRegra();
  confirmar.disabled = ligado || falta;
  document.getElementById("falta-regra").hidden = !falta;
  document.getElementById("regras-escolha").disabled = ligado;
  confirmar.setAttribute("aria-busy", ligado ? "true" : "false");
  document.getElementById("btn-cancelar").disabled = ligado;
  document.getElementById("confirmacao").dataset.ocupado = ligado ? "sim" : "";
}

/* As palavras de cada ação, para post, comentário e mensagem do chat. */
function palavras(tipo, alvo) {
  if (tipo === "suspender") return { titulo: alvo.tipo === "pessoa" ? T.suspenderPessoaTitulo : (CONTEUDOS[alvo.tipo] ? T.suspenderCriadorTitulo : T.suspenderTitulo), corpo: T.suspenderCorpo, botao: T.suspender };
  if (tipo === "reverter") return { titulo: T.reverterTitulo, corpo: C.preencher(T.reverterCorpo, { codigo: alvo.dado.reference }), botao: T.reverter };
  if (alvo.tipo === "chat") {
    var X = window.NexusChat.TEXTOS;
    if (tipo === "apagar") return { titulo: X.equipeApagarTitulo, corpo: X.equipeApagarCorpo, botao: T.apagar, feito: X.equipeApagada };
    return { titulo: X.equipeIgnorarTitulo, corpo: X.equipeIgnorarCorpo, botao: T.ignorar, feito: X.equipeIgnorada };
  }
  if (CONTEUDOS[alvo.tipo]) {
    var maratona = alvo.tipo === "maratona";
    if (tipo === "esconder") return { titulo: maratona ? T.esconderMaratonaTitulo : T.esconderComunidadeTitulo, corpo: maratona ? T.esconderMaratonaCorpo : T.esconderComunidadeCorpo, botao: T.esconder, feito: T.escondidaFeito };
    if (tipo === "ignorar") return { titulo: T.ignorarTitulo, corpo: alvo.tipo === "pessoa" ? T.ignorarPessoaCorpo : T.ignorarConteudoCorpo, botao: T.ignorar, feito: T.ignorado };
    return { titulo: maratona ? T.restaurarMaratonaTitulo : T.restaurarComunidadeTitulo, corpo: T.restaurarConteudoCorpo, botao: T.restaurar, feito: maratona ? T.maratonaRestaurada : T.comunidadeRestaurada };
  }
  var comentario = alvo.tipo === "comentario";
  if (tipo === "apagar") {
    return { titulo: comentario ? T.apagarComentarioTitulo : T.apagarTitulo, corpo: comentario ? T.apagarComentarioCorpo : T.apagarCorpo, botao: T.apagar, feito: comentario ? T.comentarioApagado : T.apagado };
  }
  if (tipo === "ignorar") {
    return { titulo: T.ignorarTitulo, corpo: comentario ? T.ignorarComentarioCorpo : T.ignorarPostCorpo, botao: T.ignorar, feito: T.ignorado };
  }
  return { titulo: comentario ? T.restaurarComentarioTitulo : T.restaurarTitulo, corpo: T.restaurarCorpo, botao: T.restaurar, feito: comentario ? T.comentarioRestaurado : T.restaurado };
}

/* O nome de cada tipo na rota de suspender (kind). */
var TIPO_NO_SERVIDOR = { post: "post", comentario: "comment", chat: "message_report", comunidade: "community", maratona: "community_mission", pessoa: "person" };
/* O campo que confirma cada ação: um 200 sem ele não conta como feito. */
function campoDoFeito(tipo, alvo) {
  if (tipo === "apagar") return "deleted";
  if (tipo === "suspender") return "suspended";
  if (tipo === "esconder") return "hidden";
  if (tipo === "reverter") return "reverted";
  return alvo.tipo === "chat" ? "dismissed" : "restored";
}

function pedirAcao(tipo, alvo) {
  var id = alvo.dado.id;
  var regra = pedeRegra(tipo) ? regraEscolhida() : 0;
  if (tipo === "suspender") return NexusApi.suspenderConta(TIPO_NO_SERVIDOR[alvo.tipo], id, regra, (alvo.denuncias || []).length);
  if (tipo === "reverter") return NexusApi.reverterSuspensao(alvo.dado.reference);
  if (CONTEUDOS[alvo.tipo]) return NexusApi.decidirConteudo(CONTEUDOS[alvo.tipo], id, tipo === "esconder" ? "hide" : "restore", alvo.denuncias.length, regra);
  if (alvo.tipo === "chat") return tipo === "apagar" ? NexusApi.apagarMensagemDenunciada(id, regra) : NexusApi.ignorarDenunciaDoChat(id);
  if (alvo.tipo === "comentario") return tipo === "apagar" ? NexusApi.apagarComentario(id, regra) : NexusApi.restaurarComentario(id, alvo.denuncias.length);
  return tipo === "apagar" ? NexusApi.apagarPost(id, regra) : NexusApi.restaurarPost(id, alvo.denuncias.length);
}

function abrirConfirmacao(tipo, alvo, origem) {
  var dialogo = document.getElementById("confirmacao");
  var confirmar = document.getElementById("btn-confirmar");
  var frases = palavras(tipo, alvo);
  acaoAberta = { tipo: tipo, alvo: alvo, origem: origem };
  document.getElementById("pergunta").textContent = frases.titulo;
  document.getElementById("explica").textContent = frases.corpo;
  var item = itemNaTela(alvo.chave);
  document.getElementById("explica-antes").hidden = !(tipo === "apagar" && item && item.querySelector(".escondido-suspender button"));
  confirmar.querySelector(".btn-rotulo").textContent = frases.botao;
  confirmar.className = "btn " + (tipo === "apagar" ? "btn-perigo" : "btn-primario");
  esconderAviso(document.getElementById("alerta-acao"));
  document.getElementById("regras-escolha").hidden = !pedeRegra(tipo);
  /* Cada ação começa sem escolha. */
  document.querySelectorAll("#regras-escolha input").forEach(function (r) { r.checked = false; });
  definirOcupado(false);
  if (typeof dialogo.showModal === "function") dialogo.showModal();
  else dialogo.setAttribute("open", "");
  document.getElementById("btn-cancelar").focus();
  /* Letra grande: o foco rolaria a janela e esconderia o começo da pergunta. */
  dialogo.scrollTop = 0;
}

function fecharConfirmacao() {
  var dialogo = document.getElementById("confirmacao");
  if (!dialogo.open) return;
  if (typeof dialogo.close === "function") dialogo.close();
  else dialogo.removeAttribute("open");
}

function itemNaTela(chave) {
  return Array.from(document.querySelectorAll("#escondidos > li, #denuncias-chat > li, #suspensas > li")).filter(function (el) { return el.dataset.item === chave; })[0] || null;
}

function tirarDaLista(chave, frase) {
  var item = itemNaTela(chave);
  if (item) item.remove();
  conferirVazio();
  avisarNaLista("ok", frase);
}

/* Escondida continua na fila, agora com «Restaurar». */
function marcarEscondida(alvo) {
  var item = itemNaTela(alvo.chave);
  alvo.escondido = true;
  item.querySelector(".escondido-tipo").textContent = rotuloDoTipo(alvo);
  item.querySelector(".escondido-acoes").replaceWith(acoesDoItem(alvo));
  avisarNaLista("ok", T.escondidaFeito);
}

/* A mensagem apagada leva todas as denúncias dela; ignorar tira uma só. */
function tirarDoChat(tipo, alvo) {
  var lista = document.getElementById("denuncias-chat");
  Array.from(lista.children).forEach(function (item) {
    if (item.dataset.item === alvo.chave || (tipo === "apagar" && item.dataset.mensagem === String(alvo.dado.message_id))) item.remove();
  });
  document.getElementById("chat-vazio").hidden = lista.children.length > 0;
  avisarNaLista("ok", palavras(tipo, alvo).feito, "status-chat");
}

/* 404 no chat: a denúncia já saiu (outra aba, conta excluída). Se ela continua
   na lista, o servidor é antigo e ainda não tem estas ações. */
async function reabrirChat(alvo, tipo) {
  if (!(await carregarChat())) return;
  if (tipo === "suspender" && itemNaTela(alvo.chave)) return marcarSuspensa(alvo, T.suspenderSemConta, "info");
  if (itemNaTela(alvo.chave)) return avisarNaLista("info", window.NexusChat.TEXTOS.equipeAcaoIndisponivel, "status-chat");
  avisarNaLista("info", T.listaMudou, "status-chat");
}

function avisarNaLista(tipo, frase, onde) {
  var status = document.getElementById(onde || "status-acao");
  mostrarAviso(status, tipo, frase);
  status.tabIndex = -1;
  NexusAbas.focar(status);
}

/* O número da pessoa na fila só vale enquanto a denúncia está aberta: a lista
   volta do servidor depois de cada decisão. */
async function depoisDaPessoa(acao, dados) {
  await carregar();
  if (document.getElementById("vista-lista").hidden) return;
  if (acao.tipo !== "suspender") return avisarNaLista("ok", palavras(acao.tipo, acao.alvo).feito);
  if (itemNaTela(acao.alvo.chave)) return depoisDeSuspender(acao.alvo, dados);
  avisarNaLista("ok", C.preencher(dados.already === true ? T.suspenderJa : T.suspenderFeita, { codigo: String(dados.reference || "") }));
}

async function confirmar() {
  var dialogo = document.getElementById("confirmacao");
  if (!acaoAberta || dialogo.dataset.ocupado === "sim" || faltaRegra()) return;
  var alerta = document.getElementById("alerta-acao");
  esconderAviso(alerta);
  if (semRedeAgora()) {
    mostrarAviso(alerta, "rede", T.acaoSemRede);
    return;
  }
  var acao = acaoAberta;
  var doChat = acao.alvo.tipo === "chat";
  /* A regra é lida antes de travar a escolha. */
  var pedido = pedirAcao(acao.tipo, acao.alvo);
  definirOcupado(true);
  var resultado;
  try {
    resultado = await pedido;
  } finally {
    definirOcupado(false);
  }
  var feito = resultado.ok && resultado.dados && resultado.dados[campoDoFeito(acao.tipo, acao.alvo)] === true;
  if (feito) {
    acaoAberta = null;
    fecharConfirmacao();
    if (acao.alvo.tipo === "pessoa") return depoisDaPessoa(acao, resultado.dados);
    if (acao.tipo === "suspender") return depoisDeSuspender(acao.alvo, resultado.dados);
    if (acao.tipo === "reverter") {
      itemNaTela(acao.alvo.chave).remove();
      conferirSuspensas();
      return avisarNaLista("ok", T.reverterFeita, "status-suspensas");
    }
    if (acao.tipo === "esconder") return marcarEscondida(acao.alvo);
    if (doChat) return tirarDoChat(acao.tipo, acao.alvo);
    tirarDaLista(acao.alvo.chave, palavras(acao.tipo, acao.alvo).feito);
    return;
  }
  if (resultado.semRede) return mostrarAviso(alerta, "rede", T.acaoSemRede);
  if (sessaoVencida(resultado)) return irParaEntrada();
  if (resultado.status === 403 && resultado.dados && resultado.dados.code === "admin_account") return mostrarAviso(alerta, "info", T.suspenderEquipe);
  if (resultado.status === 403) return abrirNegado();
  if (acao.tipo === "reverter" && resultado.status === 404) {
    acaoAberta = null;
    fecharConfirmacao();
    return reabrirSuspensas();
  }
  if (resultado.status === 409 && acao.tipo === "suspender" && acao.alvo.tipo === "pessoa") {
    /* Chegou denúncia nova desta pessoa: a lista volta do servidor, para ler e decidir outra vez. */
    acaoAberta = null;
    fecharConfirmacao();
    await carregar();
    if (!document.getElementById("vista-lista").hidden) avisarNaLista("info", window.NexusMotivo.denunciaNova);
    return;
  }
  if (resultado.status === 404 || resultado.status === 409) {
    /* O item já saiu da lista (outra aba) ou chegou denúncia nova: abre a lista de novo e avisa.
       Se ele voltou igual, o servidor é antigo e ainda não aceita ignorar. */
    acaoAberta = null;
    fecharConfirmacao();
    if (doChat) return reabrirChat(acao.alvo, acao.tipo);
    await carregar();
    if (document.getElementById("vista-lista").hidden) return;
    var ainda = itemNaTela(acao.alvo.chave);
    if (acao.tipo === "suspender" && ainda) return marcarSuspensa(acao.alvo, T.suspenderSemConta, "info");
    var igual = !!ainda && ainda.dataset.denuncias === String(acao.alvo.denuncias.length);
    if (acao.tipo === "ignorar" && resultado.status === 409 && igual) return avisarNaLista("info", T.ignorarIndisponivel);
    avisarNaLista("info", T.listaMudou);
    return;
  }
  if (resultado.status === 503) return mostrarAviso(alerta, "falha", T.indisponivel);
  mostrarAviso(alerta, "falha", T.acaoErro);
}

function ligarConfirmacao() {
  var dialogo = document.getElementById("confirmacao");
  document.getElementById("btn-confirmar").addEventListener("click", confirmar);
  document.getElementById("btn-cancelar").addEventListener("click", fecharConfirmacao);
  dialogo.addEventListener("cancel", function (evento) {
    if (dialogo.dataset.ocupado === "sim") evento.preventDefault();
  });
  dialogo.addEventListener("close", function () {
    if (acaoAberta && acaoAberta.origem && acaoAberta.origem.isConnected) NexusAbas.focar(acaoAberta.origem);
    acaoAberta = null;
  });
}

/* ---------- Carga ---------- */

async function carregar() {
  var meu = ++ciclo;
  mostrarVista("carregando");
  if (semRedeAgora()) {
    abrirAviso("rede", T.semRede);
    return;
  }
  var respostas = await Promise.all([NexusApi.postsEscondidos(), NexusApi.comentariosDenunciados(), NexusApi.contasSuspensas(), NexusApi.conteudosDenunciados()]);
  if (meu !== ciclo) return;
  var resultado = respostas[0];
  if (resultado.ok) {
    if (sessaoVencida(respostas[1])) return irParaEntrada();
    pintarSuspensas(respostas[2]);
    pintarLista(resultado.dados, respostas[1], respostas[3]);
    carregarChat();
    return;
  }
  if (resultado.semRede) return abrirAviso("rede", T.semRede);
  if (sessaoVencida(resultado)) return irParaEntrada();
  if (resultado.status === 403) return abrirNegado();
  if (resultado.status === 503) return abrirAviso("falha", T.indisponivel);
  abrirAviso("falha", T.adminErro);
}

function iniciar() {
  /* ?cenario= só vale com o mock local (localhost, 127.0.0.1, [::1]). Fora disso não vai à API. */
  window.NEXUS_CENARIO = hostDeDesenvolvimento() ? parametro("cenario") : "";
  C.aplicar(document);
  montarRegras();
  if (window.NexusChat) window.NexusChat.aplicar(document);
  document.getElementById("btn-tentar").addEventListener("click", carregar);
  ligarConfirmacao();
  NexusAbas.iniciar(null);
  carregar();
}

iniciar();
