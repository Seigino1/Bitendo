// One slide per screenshot. The live game stays mounted while the player reads.
function mountWorkGallery(section) {
  const track = section.querySelector('.story-track');
  const total = track.children.length;
  section.hidden = !total;
  section.querySelector('.story-nav')?.remove();
  if (!total) return;
  track.scrollLeft = 0;
  track.tabIndex = total > 1 ? 0 : -1;
  track.onscroll = track.onkeydown = null;
  if (total === 1) return;

  const nav = document.createElement('div');
  nav.className = 'story-nav';
  const counter = document.createElement('span');
  counter.setAttribute('role','status');
  function arrow(name, icon, delta) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', name);
    button.textContent = icon;
    button.onclick = () => move(delta);
    return button;
  }
  const prev = arrow('上一张','‹',-1);
  const next = arrow('下一张','›',1);
  nav.append(prev,counter,next);
  section.querySelector('.story-head').append(nav);
  let current = 0;
  function update() {
    const width = track.getBoundingClientRect().width;
    current = width ? Math.max(0, Math.min(total-1, Math.round(track.scrollLeft / width))) : 0;
    prev.disabled = current === 0;
    next.disabled = current === total-1;
    const text = (current+1) + ' / ' + total;
    if (counter.textContent !== text) counter.textContent = text;
  }
  function move(delta) {
    track.scrollTo({left:(current+delta)*track.getBoundingClientRect().width,
      behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'});
  }
  track.onscroll = update;
  track.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  };
  update();
}
