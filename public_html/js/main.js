const _ALLOWED_TAGS = new Set(['a','br','img','span','strong','em']);
const _ALLOWED_ATTRS = { a: ['href','target','rel','class'], img: ['src','alt','class','style'], span: ['class','style'], strong: [], em: [], br: [] };

function sanitizeHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  function clean(node) {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) return;
      if (child.nodeType !== Node.ELEMENT_NODE) { child.remove(); return; }
      const tag = child.tagName.toLowerCase();
      if (!_ALLOWED_TAGS.has(tag)) { child.replaceWith(...child.childNodes); return; }
      const allowed = _ALLOWED_ATTRS[tag] || [];
      [...child.attributes].forEach(attr => { if (!allowed.includes(attr.name)) child.removeAttribute(attr.name); });
      clean(child);
    });
  }
  clean(doc.body);
  return doc.body.innerHTML;
}

function initImgFade(img) {
  if (!img || img.src.endsWith('.svg') || img.dataset.fadeInit) return;
  img.dataset.fadeInit = '1';
  img.style.opacity = '0';
  img.style.transition = 'opacity 0.4s ease-in-out';
  if (img.complete && img.naturalWidth > 0) {
    img.style.opacity = '1';
  } else {
    img.addEventListener('load', () => { img.style.opacity = '1'; }, { once: true });
    img.addEventListener('error', () => { img.style.opacity = '1'; }, { once: true });
  }
}

window.initImgFade = initImgFade;

let _resolveData;
const dataReadyPromise = new Promise(r => { _resolveData = r; });
window.signalDataReady = () => { _resolveData(); };

const currentTheme = localStorage.getItem('theme') || 'light';
document.documentElement.setAttribute('data-theme', currentTheme);

const _videoObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    const video = entry.target;
    if (entry.isIntersecting) {
      if (video.preload === 'none') video.preload = 'metadata';
      video.play().catch(() => {});
      video.addEventListener('playing', () => video.classList.add('video-loaded'), { once: true });
      _videoObserver.unobserve(video);
    }
  });
}, { rootMargin: "600px" });

const _bgObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add("tile-bg-loaded");
      _bgObserver.unobserve(entry.target);
    }
  });
}, { rootMargin: "600px" });

document.addEventListener("DOMContentLoaded", async function () {
  const overlay = document.getElementById("menu-overlay");
  if (overlay) overlay.addEventListener("click", () => toggleSidebar());
  initSwipeClose();
  initScrollToggle();

  window.addEventListener("pageshow", function (e) {
    if (e.persisted) {
      const contentArea = document.querySelector(".content-area");
      if (contentArea) contentArea.classList.remove("fading");
      const grid = document.getElementById("brand-collection-grid");
      if (!grid || !grid.hasChildNodes()) window.location.reload();
      if (window.matchMedia('(pointer: fine)').matches) {
        document.documentElement.style.cursor = 'none';
        document.body.style.cursor = 'none';
      }
    }
  });
  document.addEventListener("touchstart", function resumeVideos() {
    document.querySelectorAll(".tile-bg-video").forEach(v => {
      if (v.src && v.paused) v.play().catch(() => {});
    });
    document.removeEventListener("touchstart", resumeVideos);
  }, { once: true, passive: true });

  await window.generalTextsPromise;

  window.switchLanguage(currentLang);
  window.switchTheme(currentTheme);

  // Skip link i18n
  const skipLink = document.querySelector('.skip-link');
  if (skipLink) skipLink.textContent = currentLang === 'es' ? 'Saltar al contenido' : 'Skip to content';

  // Aplicar recursos de general.json (favicon, color primario)
  const res = window.__generalResources;
  if (res) {
    if (res.favicon) {
      const link = document.querySelector('link[rel="icon"]');
      if (link) link.href = res.favicon;
    }
    if (res.primaryColor) {
      document.documentElement.style.setProperty('--main-color', res.primaryColor);
      document.querySelector('meta[name="theme-color"]').content = res.primaryColor;
    }
  }

  const hasGridTabs = document.getElementById("brand-collection");
  if (hasGridTabs) {
    const urlTab = new URLSearchParams(window.location.search).get("tab");
    // Limpia el parámetro ?tab= de la URL al entrar, para que la entrada sea siempre limpia
    if (urlTab) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("tab");
      history.replaceState(null, document.title, cleanUrl.toString());
    }
    // skipUrlUpdate=true: no agrega ?tab= a la URL en la carga inicial
    showContent(urlTab || "brand-collection", true, true);
  }
});

window.switchTheme = function (theme) {
  const html = document.documentElement;
  const isDark = theme === 'dark';
  html.classList.add('theme-transitioning');
  html.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  document.querySelector('meta[name="theme-color"]').content = isDark ? '#171f25' : '#FF7518';

  document.querySelectorAll('#theme-light, #theme-dark').forEach(btn => btn.classList.remove('active'));
  document.getElementById('theme-' + theme)?.classList.add('active');

  applyDarkSrcSwap();

  // Aplicar filtro al logo del cliente si existe (página de proyecto)
  const clientLogo = document.getElementById("project-client-logo");
  if (clientLogo && clientLogo.src) {
    clientLogo.style.filter = isDark
      ? 'brightness(0) invert(1)'
      : (clientLogo.dataset.invertLogo === '1' ? 'brightness(0)' : '');
  }

  document.querySelectorAll('#logo-sidebar, #logo-mobile').forEach(img => {
    if (!img) return;
    const res = window.__generalResources;
    if (res?.logo) {
      img.src = isDark && res.logoDark ? res.logoDark : res.logo;
    } else {
      img.src = isDark ? '/img/logo-estudio-d-dark-alt.svg' : '/img/logo-estudio-d-alt.svg';
    }
  });

  const lightImg = document.querySelector('#theme-light img');
  const darkImg = document.querySelector('#theme-dark img');
  if (lightImg && darkImg) {
    lightImg.src = isDark ? '/img/circle-solid-full.svg' : '/img/circle-regular-full.svg';
    darkImg.src = isDark ? '/img/circle-regular-full.svg' : '/img/circle-solid-full.svg';
  }

  setTimeout(() => html.classList.remove('theme-transitioning'), 300);
};

window.switchLanguage = function (lang) {
  currentLang = lang;
  localStorage.setItem("language", lang);

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const text = t(key);
    if (text && text !== key) el.innerHTML = sanitizeHTML(text);
  });

  const cvLink = document.getElementById("cv-link");
  if (cvLink) cvLink.href = translations[currentLang]?.cv || (currentLang === "en" ? "cv/cv_diego_fabbri_arpon_en_2026.pdf" : "cv/cv_diego_fabbri_arpon_es_2026.pdf");

  if (typeof window._onSwitchLanguage === "function") {
    window._onSwitchLanguage(lang);
  } else {
    const activeTab = localStorage.getItem('activeTab') || 'brand-collection';
    updateFooter(activeTab, true);
    if (activeTab === 'brand-collection' && typeof brandCollectionItems !== "undefined" && brandCollectionItems.length) {
      renderBrandCollectionGrid(brandCollectionItems);
      requestAnimationFrame(() => addCol4Panels());
    } else if (activeTab === 'featured-projects' && typeof featuredProjectsItems !== "undefined" && featuredProjectsItems.length) {
      renderBrandCollectionGrid(featuredProjectsItems, "featured-projects-grid");
      if (typeof window.initGsapHovers === "function") window.initGsapHovers();
    } else if (activeTab === 'product-design' && typeof brandPdItems !== "undefined" && brandPdItems.length) {
      renderProductDesignGrid(brandPdItems);
    } else {
      addCol4Panels();
    }
  }

  document.querySelectorAll("#lang-en, #lang-es").forEach((btn) => btn.classList.remove("active"));
  const btn = document.getElementById("lang-" + lang);
  if (btn) btn.classList.add("active");

  document.documentElement.lang = lang;

  // Traducir aria-label de elementos sin data-i18n
  const tablist = document.querySelector('[role="tablist"]');
  if (tablist) tablist.setAttribute('aria-label', t('sections'));

  updateVersionLabel();
};

function _makeSpan(className, text) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

function addCol4Panels() {
  document
    .querySelectorAll("#brand-collection .tile:not(.tile-text), #brand-collection .tile-xl:not(.tile-text)")
    .forEach((tile) => {
      const wasActive = tile.classList.contains("pixel-active");
      tile.querySelectorAll(".brand-hover-text, .pixel-grid").forEach((el) => el.remove());
      if (wasActive) tile.classList.remove("pixel-active");

      let labelData = null;
      if (tile.dataset.label) {
        try {
          labelData = JSON.parse(tile.dataset.label);
        } catch (e) {
          console.warn('data-label inválido en el tile:', tile.dataset.label);
          labelData = null;
        }
      }
      const content = (labelData && (labelData[currentLang] || labelData.es)) || {};
      const displayName = labelData?.name || content.name || tile.dataset.name || '';
      const workType = content.workType || tile.dataset.workType || '';
      const labelSrc = labelData?.src || '';
      const labelInvert = labelData?.invertLogo || false;
      const labelLogoSize = labelData?.logoSize || null;

      const text = document.createElement("div");
      text.className = "brand-hover-text";
      if (tile.dataset.labelSize) text.style.fontSize = tile.dataset.labelSize;
      if (tile.classList.contains("pixel-active")) text.style.opacity = "1";

      const meta = document.createElement('div');
      meta.className = 'brand-hover-meta';
      meta.appendChild(_makeSpan('brand-hover-worktype', displayName));
      meta.appendChild(_makeSpan('brand-hover-year', tile.dataset.year || ''));
      text.appendChild(meta);

      if (displayName || content.industry || content.concept) {
        const group = document.createElement('div');
        group.className = 'brand-hover-label-group';
        if (labelSrc) {
          const logo = document.createElement('img');
          logo.src = _safeSrc(labelSrc);
          logo.className = 'brand-hover-logo';
          logo.alt = '';
          logo.loading = 'eager';
          logo.dataset.invertLogo = labelInvert ? '1' : '0';
          const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
          logo.style.filter = isDark ? 'brightness(0) invert(1)' : (labelInvert ? 'brightness(0)' : '');
          if (labelLogoSize) logo.style.maxHeight = `${labelLogoSize}px`;
          group.appendChild(logo);
        }
        if (content.industry) group.appendChild(_makeSpan('brand-hover-worktype', content.industry));
        if (workType) group.appendChild(_makeSpan('brand-hover-worktype', workType));
        if (content.concept) {
          const con = _makeSpan('brand-hover-worktype', '');
          const sepIdx = content.concept.indexOf('/ ');
          if (sepIdx !== -1) {
            const prefix = document.createElement('span');
            prefix.style.opacity = '0.5';
            prefix.textContent = content.concept.slice(0, sepIdx + 2);
            con.appendChild(prefix);
            con.appendChild(document.createTextNode(content.concept.slice(sepIdx + 2)));
          } else {
            con.textContent = content.concept;
          }
          group.appendChild(con);
        }
        text.appendChild(group);
      }
      if (tile.dataset.panelImage) {
        const img = document.createElement('img');
        img.src = _safeSrc(tile.dataset.panelImage);
        img.className = 'brand-hover-image';
        img.alt = '';
        img.loading = 'lazy';
        if (tile.dataset.panelImageSize) { const s = _safeSize(tile.dataset.panelImageSize); if (s) img.style.maxHeight = `${s}px`; }
        text.appendChild(img);
      }
      if (tile.dataset.projectLink) {
        const more = document.createElement('a');
        more.className = 'brand-hover-project-arrow';
        more.href = tile.dataset.projectLink;
        const _panelName = tile.dataset.name || displayName || '';
        const _visibleText = currentLang === 'es' ? 'más' : 'more';
        if (_panelName) {
          more.innerHTML = `<span aria-hidden="true">${_visibleText}</span><span class="visually-hidden">${currentLang === 'es' ? `Ver más sobre ${_panelName}` : `More about ${_panelName}`}</span>`;
        } else {
          more.textContent = _visibleText;
        }
        more.style.cssText = 'font-size: var(--fs-meta-label); text-transform: uppercase; color: var(--main-color); font-weight: 500;';
        more.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          const ca = document.querySelector('.content-area');
          if (ca) ca.classList.add('fading');
          setTimeout(() => { window.location.href = more.href; }, 500);
        });
        text.appendChild(more);
      }
      tile.appendChild(text);
    });

  if (typeof window.initGsapHovers === "function") window.initGsapHovers();
}
function goHome() {
  const url = new URL(window.location.href);
  url.searchParams.delete("tab");
  history.replaceState(null, document.title, url.toString());
  showContent("brand-collection", false, true);
}

function showContent(category, isInitial, skipUrlUpdate) {
  const validTabs = ["brand-collection", "featured-projects", "product-design"];
  if (!validTabs.includes(category)) category = "brand-collection";

  const currentTab = localStorage.getItem("activeTab");
  localStorage.setItem("activeTab", category);

  const url = new URL(window.location.href);
  if (!skipUrlUpdate) {
    url.searchParams.set("tab", category);
    history.replaceState(null, document.title, url.toString());
  }

  const sidebar = document.getElementById("sidebar");
  if (sidebar?.classList.contains("open")) toggleSidebar();

  document.querySelectorAll(".sidebar-nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === category);
    btn.setAttribute("aria-selected", btn.dataset.tab === category ? "true" : "false");
  });

  const contentArea = document.querySelector(".content-area");
  const needsFade = currentTab && currentTab !== category;

  function applyTab() {
    document.querySelectorAll(".tab-content").forEach((tab) => {
      tab.classList.toggle("d-block", tab.id === category);
      tab.classList.toggle("d-none", tab.id !== category);
    });
    if (category === "brand-collection" && typeof brandCollectionItems !== "undefined" && brandCollectionItems.length) {
      const grid = document.getElementById("brand-collection-grid");
      if (grid && !grid.hasChildNodes()) {
        renderBrandCollectionGrid(brandCollectionItems);
        requestAnimationFrame(() => addCol4Panels());
      }
    }
    contentArea.scrollTop = 0;
    document.body.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    updateFooter(category);
  }

  function reveal() {
    applyTab();
    contentArea.classList.remove("fading");
  }

  if (isInitial) {
    dataReadyPromise.then(() => {
      applyTab();
      setTimeout(() => contentArea.classList.remove("fading"), 500);
    });
  } else if (needsFade && contentArea) {
    contentArea.classList.add("fading");
    setTimeout(reveal, 500);
  } else {
    applyTab();
  }
}

// Mobile sidebar toggle
function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.querySelector(".mobile-menu-toggle");
  const overlay = document.getElementById("menu-overlay");

  sidebar.classList.toggle("open");
  const isOpen = sidebar.classList.contains("open");
  toggle.classList.toggle("open", isOpen);
  toggle.classList.remove("scrolled");
  toggle.setAttribute("aria-expanded", isOpen);
  toggle.setAttribute("aria-label", isOpen ? (currentLang === 'es' ? 'Cerrar menú' : 'Close menu') : (currentLang === 'es' ? 'Abrir menú' : 'Open menu'));
  overlay.classList.toggle("active", isOpen);
  document.body.style.overflow = isOpen ? "hidden" : "";

  if (isOpen) {
    const items = sidebar.querySelectorAll(".sidebar-nav-btn, .contact-link, .lang-selector");
    items.forEach((el, i) => {
      el.style.opacity = "0";
      el.style.transition = "none";
      setTimeout(() => {
        el.style.transition = `opacity 0.3s ease ${i * 0.07}s`;
        el.style.opacity = "1";
      }, 20);
    });
  } else {
    const items = sidebar.querySelectorAll(".sidebar-nav-btn, .contact-link, .lang-selector");
    items.forEach(el => {
      el.style.opacity = "";
      el.style.transition = "";
    });
  }

  const isTablet = window.innerWidth >= 768 && window.innerWidth <= 1024;
  const toggleContainer = document.querySelector(".mobile-menu-toggle-container");
  if (isTablet && toggleContainer) {
    toggleContainer.style.transition = "";
    toggleContainer.style.right = "";
  }
}

function initScrollToggle() {
  const el = document.querySelector(".mobile-menu-toggle");
  if (!el) return;
  const onScroll = () => el.classList.toggle("scrolled", document.body.scrollTop > 200);
  document.body.addEventListener("scroll", onScroll, { passive: true });
}

function initSwipeClose() {
  const sidebar = document.getElementById("sidebar");
  let startX = 0;
  sidebar.addEventListener("touchstart", e => { startX = e.touches[0].clientX; }, { passive: true });
  sidebar.addEventListener("touchend", e => {
    if (startX - e.changedTouches[0].clientX > 60) toggleSidebar();
  }, { passive: true });
}

function createDevInner(logos, title, metaText, arrowText, bottomLogos, showTool) {
  const inner = document.createElement("div");
  inner.className = "d-flex flex-column justify-content-between h-100 w-100 p-2rem";
  const logoWrap = document.createElement("div");
  logoWrap.className = "d-flex justify-content-start align-items-start flex-grow-1";
  logos.forEach(logo => logoWrap.appendChild(createBrandLogo(logo)));
  inner.appendChild(logoWrap);
  const arrow = document.createElement("div");
  arrow.className = "brand-dev-arrow d-flex align-items-center gap-2";
  if (showTool) {
    arrow.textContent = arrowText;
    const toolImg = document.createElement('img');
    toolImg.src = 'img/product/logos/figma-logo.svg';
    toolImg.className = 'brand-dev-tool-icon';
    toolImg.alt = 'Figma';
    toolImg.loading = 'lazy';
    arrow.appendChild(toolImg);
  } else {
    arrow.textContent = arrowText;
  }
  inner.appendChild(arrow);
  const bottom = document.createElement("div");
  if (bottomLogos) bottomLogos.forEach(logo => bottom.appendChild(createBrandLogo(logo)));
  const h2 = document.createElement("h2");
  h2.className = "fw-bold mb-2 display-5";
  h2.textContent = title;
  const meta = document.createElement("div");
  meta.className = "d-flex gap-2";
  meta.textContent = metaText;
  bottom.appendChild(h2);
  bottom.appendChild(meta);
  inner.appendChild(bottom);
  return inner;
}

function createBrandGuide(className) {
  const guide = document.createElement("div");
  guide.className = className;
  guide.setAttribute("aria-hidden", "true");
  return guide;
}

function _safeSrc(src) {
  if (typeof src !== 'string') return '';
  const s = src.trim();
  return (/^[a-zA-Z0-9_\-.\/]+$|^https?:\/\//.test(s)) ? s : '';
}

function _safeSize(val) {
  const n = parseInt(val, 10);
  return n > 0 ? n : null;
}

function _safeCSSValue(val, allowedPattern) {
  if (typeof val !== 'string') return '';
  return allowedPattern.test(val.trim()) ? val.trim() : '';
}

function createBrandLogo(logo) {
    const img = document.createElement("img");
    img.src = _safeSrc(logo.src);
    img.alt = logo.alt || "";
    img.loading = logo.loading || "lazy";
    img.decoding = "async";
    if (logo.className) img.className = logo.className;
    const logoSize = parseInt(logo.logoSize, 10);
    if (logoSize > 0) {
      img.width = logoSize;
      img.height = logoSize;
      img.style.setProperty("--logo-size", `min(${logoSize}px, 100%)`);
      img.classList.add("logo-sized");
    }
    if (logo.darkSrc) {
      img.dataset.lightSrc = _safeSrc(logo.src);
      img.dataset.darkSrc = _safeSrc(logo.darkSrc);
    }
    if (logo.invertLogo) img.style.filter = "brightness(0) invert(1)";
    if (logo.noFilterDark) img.classList.add("logo-no-filter-dark");
    initImgFade(img);
    return img;
}

function createBrandTile(tileConfig) {
  const isClickable = !!tileConfig.project && !!tileConfig.showLabel;
  const tile = document.createElement(isClickable ? "button" : "div");
  tile.className = tileConfig.tileClass || tileConfig.size || "tile";
  if (tileConfig.bgColor) {
    if (tileConfig.bgColor.startsWith('#') || tileConfig.bgColor.startsWith('rgb') || tileConfig.bgColor.startsWith('var(')) {
      tile.style.backgroundColor = _safeCSSValue(tileConfig.bgColor, /^(#[0-9a-fA-F]{3,8}|rgb\([\d,\s.%]+\)|rgba\([\d,\s.%]+\)|var\(--[\w-]+\))$/);
      tile.style.borderRadius = '1.25rem';
      tile.style.border = 'none';
    } else {
      tile.classList.add(tileConfig.bgColor);
    }
  }
  if (tileConfig.bgImage) {
    const uid = `tbg-${Math.random().toString(36).slice(2, 7)}`;
    tile.classList.add("tile-bg-image", uid);
    tile.dataset.bgImage = tileConfig.bgImage;
    let sheet = document.getElementById("tile-bg-styles");
    if (!sheet) {
      sheet = document.createElement("style");
      sheet.id = "tile-bg-styles";
      document.head.appendChild(sheet);
    }
    const safeBgImage = _safeSrc(tileConfig.bgImage);
    const bgPos = _safeCSSValue(tileConfig.bgPosition || '', /^(top|bottom|left|right|center)(\s+(top|bottom|left|right|center))?$/) || 'center';
    if (safeBgImage) sheet.sheet.insertRule(`.${uid}::before { background-image: url(${safeBgImage}); background-position: ${bgPos}; }`, sheet.sheet.cssRules.length);
    _bgObserver.observe(tile);
  }
  if (tileConfig.bgVideo) {
    tile.classList.add("tile-has-video");
    const src = _safeSrc(tileConfig.bgVideo);
    const isGif = src.toLowerCase().endsWith(".gif");

    if (isGif) {
      const img = document.createElement("img");
      img.src = src;
      img.className = "tile-bg-video";
      img.style.position = "absolute";
      img.style.inset = "0";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      img.style.borderRadius = ".75rem";
      img.style.zIndex = "0";
      img.style.pointerEvents = "none";
      img.style.opacity = "0";
      tile.appendChild(img);
      img.addEventListener("load", () => img.classList.add("video-loaded"), { once: true });
      img.addEventListener("error", () => img.classList.add("video-loaded"), { once: true });
    } else {
      const video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute("webkit-playsinline", "");
      video.src = src;
      // metadata en vez de none: el navegador descarga el encabezado (pocos KB) de
      // inmediato y el video se puede mostrar sin esperar a descargar todo el archivo.
      video.preload = "metadata";
      video.className = "tile-bg-video";
      tile.appendChild(video);
      _videoObserver.observe(video);

      const tryPlay = () => video.play().catch(() => {});
      video.addEventListener("canplay", tryPlay, { once: true });
      // Reintento tras 1 s por si el primer play() falló (iOS sin gesto previo).
      setTimeout(tryPlay, 1000);
      // Muestra el video tan pronto como tiene los metadatos, no solo cuando
      // empieza a reproducirse. Así no queda un tile en blanco para siempre.
      video.addEventListener(
        "loadedmetadata",
        () => {
          video.style.opacity = "1";
        },
        { once: true }
      );
    }
  }
  if (tileConfig.overlay) {
    tile.classList.add('tile-overlay');
    const op = parseFloat(tileConfig.overlayOpacity);
    if (!isNaN(op)) tile.style.setProperty('--tile-overlay-opacity', op / 100);
  }
  if (tileConfig.label) tile.dataset.label = JSON.stringify(tileConfig.label);
  if (tileConfig.name) tile.dataset.name = tileConfig.name;
  if (tileConfig.labelSize) tile.dataset.labelSize = tileConfig.labelSize;
  if (tileConfig.panelImage) tile.dataset.panelImage = tileConfig.panelImage;
  if (tileConfig.panelImageSize) tile.dataset.panelImageSize = tileConfig.panelImageSize;
  if (tileConfig.workType) tile.dataset.workType = tileConfig.workType;
  if (tileConfig.year) tile.dataset.year = tileConfig.year;
  if (tileConfig.src) tile.dataset.logoSrc = tileConfig.src;
  if (tileConfig.logoSize) tile.dataset.logoSize = tileConfig.logoSize;
  if (tileConfig.projectLink) tile.dataset.projectLink = tileConfig.projectLink;
  if (tileConfig.project) {
    tile.dataset.project = tileConfig.project;
    if (isClickable) {
      tile.type = "button";
      tile.classList.add("cursor-pointer");
      tile.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        const ca = document.querySelector('.content-area');
        if (ca) ca.classList.add('fading');
        setTimeout(() => { window.location.href = `project.html?p=${encodeURIComponent(tileConfig.project)}`; }, 500);
      });
      tile.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tile.click(); }
      });
    }
  }

  if (tileConfig.pixelColor) tile.dataset.pixelColor = tileConfig.pixelColor;
  if (tileConfig.hoverColor) tile.dataset.hoverColor = tileConfig.hoverColor;

  if (tileConfig.type === "text") {
    tile.classList.add("tile-text");
    const p = document.createElement("p");
    p.className = "tile-text-content";
    if (tileConfig.textSize) p.style.fontSize = _safeCSSValue(tileConfig.textSize, /^[\d.]+(px|rem|em|vw|%)$/);
    const _parsed = new DOMParser().parseFromString(sanitizeHTML(tileConfig.text?.[currentLang] || tileConfig.text?.es || ""), 'text/html');
    [..._parsed.body.childNodes].forEach(n => p.appendChild(document.importNode(n, true)));
    tile.appendChild(p);
    if (tileConfig.panelImage) {
      const img = document.createElement("img");
      img.src = _safeSrc(tileConfig.panelImage);
      img.className = "tile-text-image";
      img.alt = "";
      img.loading = "lazy";
      tile.appendChild(img);
    }
    return tile;
  }

  const inner = document.createElement("div");
  inner.className = tileConfig.innerClass || "brand-grid-logo-wrap";

  if (!tileConfig.placeholder) {
    (tileConfig.logos || []).forEach((logo) => {
      inner.appendChild(createBrandLogo(logo));
    });
  }

  if (tileConfig.showLabel && tileConfig.label) {
    const content = tileConfig.label[currentLang] || tileConfig.label.es;
    const title = tileConfig.title?.[currentLang] || tileConfig.title?.es || "";
    tile.appendChild(createDevInner(tileConfig.logos || [], title, content.industry, "→", null, false));
  } else {
    tile.appendChild(inner);
  }

  return tile;
}

function createBrandWrapper(item) {
  const wrapper = document.createElement("article");
  wrapper.className = `brand-grid-item span-${item.span}`;
  wrapper.appendChild(createBrandGuide("guide-h-double-100"));
  if (item.guides && item.guides.includes("left")) wrapper.appendChild(createBrandGuide("guide-v-double-100"));
  const shell = document.createElement("div");
  shell.className = "brand-grid-shell position-relative";
  wrapper.appendChild(shell);
  return { wrapper, shell };
}

function createBrandSingleItem(item) {
  const { wrapper, shell } = createBrandWrapper(item);
  shell.appendChild(createBrandTile(item));
  return wrapper;
}

function createBrandStackedItem(item) {
  const { wrapper, shell } = createBrandWrapper(item);
  const stack = document.createElement("div");
  stack.className = "brand-grid-stack";
  (item.tiles || []).forEach((tileConfig) => {
    const slot = document.createElement("div");
    slot.className = "brand-grid-slot position-relative";
    slot.appendChild(createBrandTile(tileConfig));
    stack.appendChild(slot);
  });
  shell.appendChild(stack);
  return wrapper;
}

function renderProductDesignGrid(items) {
    const container = document.getElementById("product-design-grid");
    if (!container) return;
    container.innerHTML = "";
    items.forEach((item) => {
        if (item.enabled === false) return;
        const wrapper = document.createElement("article");
        wrapper.className = `brand-grid-item span-${item.span}`;
        wrapper.appendChild(createBrandGuide("guide-h-double-100"));
        wrapper.appendChild(createBrandGuide("guide-v-double-100"));

        const isClickable = !!item.project;
        const tile = document.createElement(isClickable ? "button" : "div");
        tile.className = "tile tile-xl";
        if (isClickable) tile.type = "button";
        if (item.hoverColor) {
          tile.dataset.hoverColor = item.hoverColor;
          tile.style.setProperty("--tile-hover-color", item.hoverColor);
        }

        // Add click handler for project navigation (like featured-projects)
        if (item.project) {
          tile.dataset.project = item.project;
          tile.classList.add("cursor-pointer");
          const labelData = item.label;
          const name = labelData?.name || item.projectName || item.title?.[currentLang] || item.title?.es || '';
          tile.addEventListener('click', (e) => {
            // Don't navigate if clicking on a link inside
            if (e.target.closest('a')) return;
            const ca = document.querySelector('.content-area');
            if (ca) ca.classList.add('fading');
            setTimeout(() => { window.location.href = `project.html?p=${encodeURIComponent(item.project)}`; }, 500);
          });
          tile.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              tile.click();
            }
          });
        }

        const titleRaw = item.projectName || item.title;
        const title = item.secondaryLogo ? "" : (typeof titleRaw === "string" ? titleRaw : (titleRaw?.[currentLang] || titleRaw?.es || ""));
        const subtitleRaw = item.subtitle;
        const subtitle = typeof subtitleRaw === "string" ? subtitleRaw : (subtitleRaw?.[currentLang] || subtitleRaw?.es || "");
        const metaText = [subtitle, item.tool].filter(Boolean).join(" / ");
        const logos = item.src ? [{ src: item.src, loading: "lazy", alt: item.src, logoSize: item.logoSize }] : [];
        const bottomLogos = item.secondaryLogo ? [{ src: item.secondaryLogo, className: "mb-3", loading: "lazy", alt: "", logoSize: item.secondaryLogoSize }] : null;
        const showFigmaIcon = item.project !== 'portfolio-editor';
        tile.appendChild(createDevInner(logos, title, metaText, "→", bottomLogos, showFigmaIcon));
        if (item.year) {
          const yearEl = document.createElement("span");
          yearEl.className = "pd-tile-year";
          yearEl.textContent = item.year;
          tile.appendChild(yearEl);
        }
        wrapper.appendChild(tile);
        container.appendChild(wrapper);
        wrapper.querySelectorAll('img').forEach(initImgFade);
    });
}

function applyDarkSrcSwap() {
  const theme = document.documentElement.getAttribute('data-theme') || 'light';
  const isDark = theme === 'dark';
  document.querySelectorAll('img[data-light-src]').forEach(img => {
    img.src = isDark ? img.dataset.darkSrc : img.dataset.lightSrc;
  });
  document.querySelectorAll('[data-dark-bg]').forEach(el => {
    el.style.backgroundColor = isDark ? 'var(--manteca)' : '';
  });
}

function renderBrandCollectionGrid(items, containerId = "brand-collection-grid") {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = "";
    items.forEach((item, index) => {
        const aboveTheFold = index < 4;
        const itemWithPriority = aboveTheFold ? { ...item, aboveTheFold: true } : item;
        const element = itemWithPriority.layout === "stacked"
            ? createBrandStackedItem(itemWithPriority)
            : createBrandSingleItem(itemWithPriority);
        if (aboveTheFold) {
            element.querySelectorAll('.tile-bg-image').forEach(tile => {
                tile.classList.add('tile-bg-loaded');
                _bgObserver.unobserve(tile);
            });
            element.querySelectorAll('img').forEach(img => {
                img.loading = 'eager';
                img.fetchPriority = 'high';
            });
        }
        container.appendChild(element);
        element.querySelectorAll('img').forEach(initImgFade);
    });
    requestAnimationFrame(() => applyDarkSrcSwap());
}


window.addCol4Panels = addCol4Panels;

// ── Fade in para todas las imágenes no-SVG ────────────────────────────────────
new MutationObserver(mutations => {
  for (const m of mutations) {
    for (const node of m.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.tagName === 'IMG') initImgFade(node);
      else node.querySelectorAll('img').forEach(initImgFade);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });

// imágenes ya presentes al cargar
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('img').forEach(initImgFade);
});
