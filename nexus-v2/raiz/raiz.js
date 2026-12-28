(function () {
  const telas = Array.from(document.querySelectorAll(`[data-tela]`));
  const pontos = document.getElementById(`pontos`);
  const proxima = document.getElementById(`proxima`);
  const urso = document.getElementById(`urso`);
  if (!telas.length || !pontos || !proxima || !urso) return;
  document.documentElement.classList.add(`js`);
  let atual = -1;
  const indice = (id) => telas.findIndex((t) => t.id === id);
  const bolinhas = telas.map((t, i) => {
    const b = document.createElement(`button`);
    b.type = `button`;
    b.className = `ponto`;
    b.setAttribute(`aria-label`, t.dataset.nome || t.id);
    b.appendChild(document.createElement(`span`));
    b.addEventListener(`click`, () => ir(i, true));
    pontos.appendChild(b);
    return b;
  });
  const celular = window.matchMedia(`(max-width: 760px)`);
  const abasFixas = document.querySelector(`.abas`);
  function caber() {
    document.querySelectorAll(`.prints .print`).forEach((p) => p.style.removeProperty(`width`));
    const tela = telas[atual];
    if (!tela || !celular.matches) return;
    const caixa = tela.querySelector(`.prints`);
    if (!caixa) return;
    const limite = Math.min(pontos.getBoundingClientRect().top, abasFixas ? abasFixas.getBoundingClientRect().top : innerHeight) - 12;
    const alto = limite - (caixa.getBoundingClientRect().top + window.scrollY);
    caixa.querySelectorAll(`.print`).forEach((p) => {
      const proporcao = Number(p.getAttribute(`width`)) / Number(p.getAttribute(`height`)) || 0.7;
      p.style.width = `${Math.max(140, Math.min(300, caixa.clientWidth, Math.floor(alto * proporcao)))}px`;
    });
  }
  window.addEventListener(`resize`, caber);
  window.addEventListener(`load`, caber);
  if (document.fonts) document.fonts.ready.then(caber);
  function ir(i, foco) {
    if (i < 0 || i >= telas.length || i === atual) return;
    atual = i;
    const tela = telas[i];
    telas.forEach((t, k) => t.classList.toggle(`ativa`, k === i));
    document.querySelectorAll(`.aba`).forEach((a) => {
      if (a.dataset.ir === tela.id) a.setAttribute(`aria-current`, `page`); else a.removeAttribute(`aria-current`);
    });
    bolinhas.forEach((b, k) => { if (k === i) b.setAttribute(`aria-current`, `step`); else b.removeAttribute(`aria-current`); });
    urso.src = `nexus-v2/icons/urso-${tela.dataset.urso || `firme`}.svg`;
    urso.hidden = tela.id === `comecar`;
    const seguinte = telas[i + 1];
    proxima.hidden = !seguinte;
    if (seguinte) proxima.textContent = `${seguinte.dataset.nome || seguinte.id}`;
    if (location.hash.slice(1) !== tela.id && (location.hash || i > 0)) history.replaceState(null, ``, `#${tela.id}`);
    window.scrollTo(0, 0);
    caber();
    if (foco) {
      const titulo = tela.querySelector(`h1, h2`);
      if (titulo) { titulo.setAttribute(`tabindex`, `-1`); titulo.focus({ preventScroll: true }); }
    }
  }
  document.addEventListener(`click`, (e) => {
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest(`[data-ir]`);
    if (!link) return;
    const i = indice(link.dataset.ir);
    if (i < 0) return;
    e.preventDefault();
    ir(i, true);
  });
  proxima.addEventListener(`click`, () => ir(atual + 1, true));
  document.addEventListener(`keydown`, (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target instanceof Element && e.target.closest(`[role=tablist], input, textarea, select`)) return;
    if (e.key === `ArrowRight`) { e.preventDefault(); ir(atual + 1, true); }
    else if (e.key === `ArrowLeft`) { e.preventDefault(); ir(atual - 1, true); }
  });
  let x0 = null;
  let y0 = 0;
  document.addEventListener(`touchstart`, (e) => {
    if (e.touches.length !== 1) { x0 = null; return; }
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener(`touchend`, (e) => {
    if (x0 === null || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(atual + (dx < 0 ? 1 : -1), false);
  }, { passive: true });
  window.addEventListener(`hashchange`, () => { const i = indice(location.hash.slice(1)); if (i >= 0) ir(i, false); });
  document.querySelectorAll(`[role=tablist]`).forEach((lista) => {
    const abas = Array.from(lista.querySelectorAll(`[role=tab]`));
    const secao = lista.closest(`[data-tela]`);
    const prints = secao ? Array.from(secao.querySelectorAll(`.prints .print`)) : [];
    function escolher(n, foco) {
      abas.forEach((aba, k) => {
        const ligada = k === n;
        aba.setAttribute(`aria-selected`, String(ligada));
        aba.tabIndex = ligada ? 0 : -1;
        const painel = document.getElementById(aba.getAttribute(`aria-controls`) || ``);
        if (painel) painel.classList.toggle(`ativo`, ligada);
      });
      if (prints.length > 1) prints.forEach((p, k) => p.classList.toggle(`ativo`, k === n));
      caber();
      if (foco) abas[n].focus();
    }
    abas.forEach((aba, k) => {
      aba.addEventListener(`click`, () => escolher(k, false));
      aba.addEventListener(`keydown`, (e) => {
        if (e.key !== `ArrowRight` && e.key !== `ArrowLeft`) return;
        e.preventDefault();
        const passo = e.key === `ArrowRight` ? 1 : abas.length - 1;
        escolher((k + passo) % abas.length, true);
      });
    });
    if (abas.length) escolher(0, false);
  });
  let h = ``;
  try { h = decodeURIComponent(location.hash.slice(1)); } catch (erro) { h = ``; }
  const inicial = indice(h);
  ir(inicial >= 0 ? inicial : 0, false);
})();
