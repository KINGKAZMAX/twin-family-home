(() => {
  const floorLinks = [...document.querySelectorAll('[data-plan]')];
  const swatches = [...document.querySelectorAll('[data-finish]')];
  const readingLinks = [...document.querySelectorAll('.reading-nav a')];

  function showFloor(key) {
    floorLinks.forEach(link => {
      const active = link.dataset.plan === key;
      link.setAttribute('aria-current', String(active));
      document.getElementById('plan-' + link.dataset.plan).hidden = !active;
    });
  }
  for (const link of floorLinks) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showFloor(link.dataset.plan);
    });
  }
  function showFinish(key) {
    for (const choice of swatches) {
      const choiceKey = choice.dataset.finish;
      const active = choiceKey === key;
      choice.setAttribute('aria-pressed', String(active));
      document.getElementById('finish-panel-' + choiceKey).hidden = !active;
      document.getElementById('finish-note-' + choiceKey).hidden = !active;
    }
  }
  for (const button of swatches) {
    button.addEventListener('click', () => showFinish(button.dataset.finish));
  }

  function revealTarget(hash) {
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    const floor = target.closest('.floor-panel');
    const finish = target.closest('[id^="finish-panel-"],[id^="finish-note-"]');
    if (floor && floor.hidden) {
      showFloor(floor.id.slice('plan-'.length));
      target.scrollIntoView();
    }
    if (finish && finish.hidden) {
      showFinish(finish.id.split('-').pop());
      target.scrollIntoView();
    }
  }
  revealTarget(location.hash);
  window.addEventListener('hashchange', () => revealTarget(location.hash));
  document.getElementById('find-results')?.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link?.hash) revealTarget(link.hash);
  });

  const sectionLink = {'floor-guide':0,arrival:0,ground:0,private:0,roof:0,finishes:1,gallery:2,precedents:2,'all-details':3,drawings:3,cost:4,family:5,construction:5};
  const observed = Array.from(document.querySelectorAll('main > section')).filter(node => node.id in sectionLink);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(() => {
      const current = observed.filter(section => section.getBoundingClientRect().top < window.innerHeight * .45).pop();
      readingLinks.forEach((link, i) => {
        if (current && sectionLink[current.id] === i) link.setAttribute('aria-current','true');
        else link.removeAttribute('aria-current');
      });
    }, { rootMargin:'-10% 0px -55% 0px' });
    observed.forEach(section => observer.observe(section));
  }
})();
