(() => {
  'use strict';
  const element = id => document.getElementById(id);
  const menu = element('page');
  const image = element('sheet');
  const viewer = element('viewer');
  const total = menu.options.length;
  const wide = document.body.dataset.wide === '1';
  let page = 1;
  let scale = 1;
  let fittedWidth = 0;

  function pageFromHash() {
    const requested = Number(new URLSearchParams(location.hash.slice(1)).get('p'));
    return Number.isInteger(requested) && requested >= 1 && requested <= total ? requested : 1;
  }

  function setWidth() {
    const style = getComputedStyle(viewer);
    const room = viewer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    fittedWidth = Math.max(1, Math.min(room, wide ? 1320 : 960));
    const nativeWidth = image.naturalWidth || Number(image.getAttribute('width'));
    const limit = Math.max(1, nativeWidth / fittedWidth);
    scale = Math.max(1, Math.min(scale, limit));
    image.style.width = Math.round(fittedWidth * scale) + 'px';
    element('minus').disabled = scale <= 1.005;
    element('plus').disabled = scale >= limit - 0.005;
    element('fit').textContent = scale <= 1.005 ? '适宽' : Math.round(scale * 100) + '%';
    element('fit').setAttribute('aria-label', '恢复适宽，当前比例' + Math.round(scale * 100) + '%');
  }

  function zoom(multiplier) {
    const previousScale = scale;
    const focusX = viewer.scrollLeft + viewer.clientWidth / 2;
    const focusY = viewer.scrollTop + viewer.clientHeight / 2;
    scale = multiplier === 0 ? 1 : scale * multiplier;
    setWidth();
    const ratio = scale / previousScale;
    viewer.scrollLeft = multiplier === 0 ? 0 : focusX * ratio - viewer.clientWidth / 2;
    viewer.scrollTop = multiplier === 0 ? 0 : focusY * ratio - viewer.clientHeight / 2;
  }

  function show(nextPage, remember = true) {
    page = Math.min(total, Math.max(1, nextPage));
    const src = 'p' + String(page).padStart(Number(document.body.dataset.digits) || 2, '0') + '.webp';
    menu.value = String(page);
    image.alt = menu.options[page - 1].textContent;
    image.src = src;
    element('original').href = src;
    element('current').textContent = page + ' / ' + total;
    element('previous').disabled = page === 1;
    element('next').disabled = page === total;
    scale = 1;
    setWidth();
    viewer.scrollTop = 0;
    viewer.scrollLeft = 0;
    if (remember && location.hash !== '#p=' + page) {
      try { history.replaceState(null, '', '#p=' + page); } catch { /* Local file viewers may restrict history updates. */ }
    }
  }

  element('previous').addEventListener('click', () => show(page - 1));
  element('next').addEventListener('click', () => show(page + 1));
  element('minus').addEventListener('click', () => zoom(1 / 1.5));
  element('plus').addEventListener('click', () => zoom(1.5));
  element('fit').addEventListener('click', () => zoom(0));
  menu.addEventListener('change', () => show(Number(menu.value)));
  image.addEventListener('load', setWidth);
  window.addEventListener('hashchange', () => show(pageFromHash(), false));
  window.addEventListener('resize', setWidth);
  viewer.addEventListener('keydown', event => {
    if (scale > 1.005) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      show(page + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  show(pageFromHash(), false);
})();
