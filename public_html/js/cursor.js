// Custom cursor
(function () {
  // Respect reduced motion preference and coarse pointers (touch)
  if (window.matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let dot;
  try {
    dot = document.getElementById('cursor-dot');
    if (!dot) {
      dot = document.createElement('div');
      dot.id = 'cursor-dot';
      dot.textContent = '↗';
      document.body.appendChild(dot);
    }
  } catch (e) {
    // Fallback: restore native cursor if custom cursor fails
    document.documentElement.style.cursor = '';
    document.body.style.cursor = '';
    return;
  }

  let mx = -100, my = -100, rotation = 0, rafPending = false;

  function updateDot() {
    dot.style.transform = `translate(${mx}px, ${my}px) translate(-100%, -50%) rotate(${rotation}deg) translateZ(0)`;
    rafPending = false;
  }

  function scheduleUpdate() {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(updateDot);
    }
  }

  window.addEventListener('mousemove', e => {
    if (e.clientX === 0 && e.clientY === 0) return;
    mx = e.clientX;
    my = e.clientY;
    scheduleUpdate();
  });

  const SELECTORS = 'a, button, [class*="cursor-pointer"]';
  const TILE_SELECTORS = '.cursor-pointer.tile:not(.tile-text), .cursor-pointer.tile-xl:not(.tile-text)';

  document.addEventListener('mouseover', e => {
    if (e.target.closest(SELECTORS)) {
      rotation = 45;
      const tile = e.target.closest(TILE_SELECTORS);
      if (tile?.closest('#brand-collection-grid')) {
        dot.style.color = 'var(--main-color)';
      } else if (tile) {
        dot.style.color = 'var(--whitest)';
      }
      scheduleUpdate();
    }
  });

  document.addEventListener('mouseout', e => {
    if (e.target.closest(SELECTORS) && !e.relatedTarget?.closest(SELECTORS)) {
      rotation = 0;
      dot.style.color = '';
      scheduleUpdate();
    }
  });
})();
