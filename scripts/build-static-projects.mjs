/**
 * build-static-projects.mjs
 * Genera páginas estáticas por proyecto en public_html/project/[id]/index.html
 * El HTML contiene el contenido real para crawlers; el JS existente toma el control después.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', 'public_html');

const fp = JSON.parse(readFileSync(join(ROOT, 'data/featured-projects.json'), 'utf8'));
const pd = JSON.parse(readFileSync(join(ROOT, 'data/product-design.json'), 'utf8'));
const bc = JSON.parse(readFileSync(join(ROOT, 'data/brand-collection.json'), 'utf8'));

const allProjects = [
  ...fp.featuredProjects.map(p => ({ ...p, _section: 'featuredProjects' })),
  ...pd.productDesign.map(p => ({ ...p, _section: 'productDesign' })),
];

function stripHtml(str) {
  return (str || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function get(obj, key, lang = 'en') {
  const v = obj?.[key];
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && !Array.isArray(v)) return v[lang] || v.es || '';
  return '';
}

function buildMetaDescription(project, lang) {
  const desc = stripHtml(get(project, 'description', lang));
  if (desc) return desc.slice(0, 155);
  const intro = stripHtml(get(project, 'introduction', lang));
  if (intro) return intro.slice(0, 155);
  const subtitle = stripHtml(get(project, 'subtitle', lang));
  const name = project.projectName || '';
  return `${name}${subtitle ? ' — ' + subtitle : ''} · estudio.d`.slice(0, 155);
}

const colSpanMap = { 1: 3, 2: 6, 3: 4, 4: 12 };

function buildGalleryHtml(project, lang) {
  if (!project.gallery || !project.gallery.length) return '';
  const guides = '<div class="guide-h-double-100" aria-hidden="true"></div><div class="guide-v-double-100" aria-hidden="true"></div>';
  let col3Count = 0;
  const parts = [];

  project.gallery.forEach((item, idx, arr) => {
    const span = colSpanMap[item.cols] || 3;
    const figClass = `project-gallery-item gallery-span-${span}`;

    if (item.type === 'text') {
      const text = get(item, 'text', lang);
      const bgStyle = item.bg ? ` style="background:${item.bg};z-index:11"` : ' style="z-index:11"';
      const logoHtml = item.logo
        ? `<img src="/${item.logo}" class="project-masonry-text-logo" alt="" loading="lazy"${item.logoSize ? ` style="max-height:${item.logoSize}px"` : ''} />`
        : '';
      const textHtml = text
        ? `<div class="project-masonry-color-text"${item.textSize ? ` style="font-size:${item.textSize}"` : ''}>${text}</div>`
        : '';
      parts.push(`<figure class="${figClass} gallery-item-text"${bgStyle}>${guides}${logoHtml}${textHtml}</figure>`);
    } else if (item.src && !/\.(mp4|webm|ogg|mov)$/i.test(item.src)) {
      const caption = get(item, 'caption', lang);
      const autoAlt = item.src.split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ');
      const alt = item.alt || caption || autoAlt;
      const loading = idx < 2 ? 'eager' : 'lazy';
      const captionHtml = caption ? `<figcaption>${caption}</figcaption>` : '';
      parts.push(`<figure class="${figClass}">${guides}<img src="/${item.src}" alt="${alt}" loading="${loading}" decoding="async" />${captionHtml}</figure>`);
    } else if (item.src && /\.(mp4|webm|ogg|mov)$/i.test(item.src)) {
      const loop = item.loop !== false;
      parts.push(`<figure class="${figClass}">${guides}<video src="/${item.src}" autoplay muted playsinline webkit-playsinline ${loop ? 'loop ' : ''}preload="metadata" class="gallery-video"></video></figure>`);
    } else {
      return;
    }

    if (span === 4) {
      col3Count++;
    } else {
      col3Count = 0;
    }
    const nextItem = arr[idx + 1];
    const nextSpan = nextItem ? (colSpanMap[nextItem.cols] || 3) : null;
    if (col3Count % 2 !== 0 && nextSpan !== 4) {
      parts.push('<div class="gallery-tablet-spacer"></div>');
      col3Count = 0;
    }
  });

  return parts.join('\n');
}

function buildDecisionsHtml(project, lang) {
  if (!project.decisions || !project.decisions.length) return '';
  return project.decisions.map(d => {
    const title = stripHtml(get(d, 'title', lang));
    const desc = stripHtml(get(d, 'description', lang));
    return `<div class="cs-decision"><h3>${title}</h3><p>${desc}</p></div>`;
  }).join('\n');
}

function buildSnapshotHtml(project, lang) {
  const parts = [];
  const role = project.team || '';
  const timeline = stripHtml(get(project, 'timeline', lang));
  const scope = stripHtml(get(project, 'scope', lang));
  const teamMembers = project.teamMembers || '';
  if (role) parts.push(`<dt>${lang === 'es' ? 'Rol' : 'Role'}</dt><dd>${role}</dd>`);
  if (scope) parts.push(`<dt>${lang === 'es' ? 'Alcance' : 'Scope'}</dt><dd>${scope}</dd>`);
  if (timeline) parts.push(`<dt>${lang === 'es' ? 'Cronograma' : 'Timeline'}</dt><dd>${timeline}</dd>`);
  if (teamMembers) parts.push(`<dt>${lang === 'es' ? 'Equipo' : 'Team'}</dt><dd>${teamMembers}</dd>`);
  return parts.length ? `<dl>${parts.join('')}</dl>` : '';
}

function buildStaticPage(project, lang) {
  const id = project.project;
  const section = project._section;
  const backTab = section === 'productDesign' ? 'product-design' : 'featured-projects';

  const projectName = project.projectName || '';
  const title = get(project, 'title', lang);
  const labelData = project.label?.[lang] || project.label?.es || {};
  const industry = labelData.industry || get(project, 'subtitle', lang) || '';
  const description = stripHtml(get(project, 'description', lang)) || stripHtml(get(project, 'introduction', lang));
  const metaDesc = buildMetaDescription(project, lang);
  const challenge = stripHtml(get(project, 'challenge', lang));
  const outcome = stripHtml(get(project, 'outcome', lang));
  const productDirection = stripHtml(get(project, 'productDirection', lang));
  const designQuestion = stripHtml(get(project, 'designQuestion', lang));
  const ogImage = `https://www.estudiod.site/img/og/${id}.jpg`;

  const enUrl = `https://www.estudiod.site/project/${id}/`;
  const esUrl = `https://www.estudiod.site/es/project/${id}/`;
  const pageUrl = lang === 'es' ? esUrl : enUrl;
  const htmlLang = lang === 'es' ? 'es' : 'en';
  const altHref = lang === 'es' ? enUrl : esUrl;

  const galleryHtml = buildGalleryHtml(project, lang);
  const decisionsHtml = buildDecisionsHtml(project, lang);
  const snapshotHtml = buildSnapshotHtml(project, lang);

  const pageTitle = (title && title.toLowerCase() !== projectName.toLowerCase())
    ? `${projectName} — ${title} · estudio.d`
    : `${projectName} · estudio.d`;

  // Schema.org CreativeWork
  const schema = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "name": projectName,
    "description": metaDesc,
    "url": pageUrl,
    "creator": {
      "@type": "Person",
      "name": "Diego Fabbri Arpon",
      "url": "https://www.estudiod.site"
    },
    ...(project.bgImage || project.heroImage ? { "image": ogImage } : {}),
    ...(industry ? { "about": industry } : {}),
  };

  return `<!doctype html>
<html lang="${htmlLang}" id="html-root">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
  <title>${pageTitle}</title>
  <meta name="description" content="${metaDesc}" />
  <meta name="author" content="Diego Fabbri Arpon" />

  <meta property="og:type" content="article" />
  <meta property="og:url" content="${pageUrl}" />
  <meta property="og:site_name" content="estudio.d" />
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${metaDesc}" />
  <meta property="og:image" content="${ogImage}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />

  <meta property="twitter:card" content="summary_large_image" />
  <meta property="twitter:url" content="${pageUrl}" />
  <meta property="twitter:title" content="${pageTitle}" />
  <meta property="twitter:description" content="${metaDesc}" />
  <meta property="twitter:image" content="${ogImage}" />

  <link rel="canonical" href="${pageUrl}" />
  <link rel="alternate" hreflang="en" href="${enUrl}" />
  <link rel="alternate" hreflang="es" href="${esUrl}" />
  <link rel="alternate" hreflang="x-default" href="${enUrl}" />
  <link rel="icon" type="image/svg+xml" href="/img/square.svg" />
  <meta name="theme-color" content="#FF7518" id="theme-color" />

  <script>(function(){var t=localStorage.getItem('theme');if(t){document.documentElement.setAttribute('data-theme',t);}var l=localStorage.getItem('language');if(l)document.documentElement.lang=l;})();</script>

  <style>
    @font-face{font-family:"FG Futurist";src:url("/fonts/WOFF2/FG_FuturistTRIAL-Light.woff2") format("woff2");font-weight:300;font-style:normal;font-display:swap}
    @font-face{font-family:"FG Futurist";src:url("/fonts/WOFF2/FG_FuturistTRIAL-Regular.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}
    @font-face{font-family:"FG Futurist";src:url("/fonts/WOFF2/FG_FuturistTRIAL-Medium.woff2") format("woff2");font-weight:500;font-style:normal;font-display:swap}
  </style>
  <style>@media (hover:hover) and (pointer:fine){*,*::before,*::after{cursor:none!important}}</style>

  <link href="/css/styles.css" rel="stylesheet" />
  <script src="/js/translations.js" defer></script>

  <script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body>
  <a href="#main-content" class="skip-link">${lang === 'es' ? 'Saltar al contenido' : 'Skip to content'}</a>
  <div class="overlay" id="menu-overlay"></div>

  <div class="d-block mobile-menu-toggle-container">
    <button class="mobile-menu-toggle" onclick="toggleSidebar()" aria-label="${lang === 'es' ? 'Abrir menú' : 'Open menu'}" aria-expanded="false" aria-controls="sidebar">
      <span></span><span class="dot-hide"></span><span></span><span class="dot-hide"></span><span></span><span class="dot-hide"></span><span></span><span class="dot-hide"></span><span></span>
    </button>
  </div>

  <div class="container-fluid">
    <div class="row">
      <div class="col-auto sidebar-container" id="sidebar">
        <div class="d-flex flex-column h-100 pt-5 pb-5">
          <button class="position-relative logo cursor-pointer" onclick="fadeNavigate('/index.html')" tabindex="0" aria-label="${lang === 'es' ? 'Volver al inicio' : 'Back to home'}">
            <div class="guide-h-short"></div>
            <div class="row">
              <div class="col-auto position-relative">
                <img src="/img/logo-estudio-d-alt.svg" alt="estudio d." fetchpriority="high" loading="eager" id="logo-sidebar" />
                <div class="guide-v-short"></div>
              </div>
            </div>
          </button>
          <div class="mt-4 mb-2">
            <div class="d-flex flex-column gap-2">
              <button class="btn btn-link text-start p-0 fw-normal sidebar-nav-btn nav-button" onclick="fadeNavigate('/index.html?tab=brand-collection')" data-i18n="brandCollection" data-tab="brand-collection">brand collection</button>
              <button class="btn btn-link text-start p-0 fw-normal sidebar-nav-btn nav-button${backTab === 'featured-projects' ? ' active' : ''}" onclick="fadeNavigate('/index.html?tab=featured-projects')" data-i18n="featuredProjects" data-tab="featured-projects">featured projects</button>
              <button class="btn btn-link text-start p-0 fw-normal sidebar-nav-btn nav-button${backTab === 'product-design' ? ' active' : ''}" onclick="fadeNavigate('/index.html?tab=product-design')" data-i18n="productDesign" data-tab="product-design">product design</button>
            </div>
          </div>
          <div class="mt-auto">
            <div class="mb-3">
              <div class="d-flex flex-column gap-2">
                <a href="/cv/cv_diego_fabbri_arpon_en_2026.pdf" target="_blank" rel="noopener noreferrer" class="contact-link fw-normal" id="cv-link">cv</a>
                <a href="https://wa.me/+5491134604766" target="_blank" rel="noopener noreferrer" class="contact-link fw-normal">whatsapp</a>
                <a href="https://www.linkedin.com/in/diegofabbriarpon/" target="_blank" rel="noopener noreferrer" class="contact-link fw-normal">linkedin</a>
              </div>
            </div>
            <div>
              <div class="d-flex gap-3">
                <button class="lang-selector fw-normal" onclick="switchLanguage('en')" id="lang-en">en</button>
                <button class="lang-selector fw-normal" onclick="switchLanguage('es')" id="lang-es">es</button>
                <span class="lang-theme-divider"></span>
                <button class="theme-selector fw-normal" onclick="switchTheme('light')" id="theme-light"><img src="/img/circle-regular-full.svg" alt="light" class="theme-icon"></button>
                <button class="theme-selector fw-normal" onclick="switchTheme('dark')" id="theme-dark"><img src="/img/circle-solid-full.svg" alt="dark" class="theme-icon"></button>
              </div>
              <div class="mt-4 version-label" id="version-label"></div>
            </div>
          </div>
        </div>
      </div>

      <main id="main-content" class="col content-area fading">
        <div class="project-loader dismiss" id="project-loader">
          <div class="project-loader-spinner">
            <div class="project-loader-dot"></div><div class="project-loader-dot"></div><div class="project-loader-dot"></div><div class="project-loader-dot"></div><div class="project-loader-dot"></div>
          </div>
        </div>

        <div class="d-block mobile-logo pt-5 px-0">
          <button class="position-relative logo cursor-pointer" onclick="fadeNavigate('/index.html')" tabindex="0" aria-label="${lang === 'es' ? 'Volver al inicio' : 'Back to home'}">
            <div class="guide-h-double-100"></div>
            <div class="row">
              <div class="col-auto position-relative">
                <img src="/img/logo-estudio-d-alt.svg" alt="estudio d." fetchpriority="high" loading="eager" id="logo-mobile" />
                <div class="guide-v-short"></div>
              </div>
            </div>
          </button>
        </div>

        <!-- Static content for crawlers — JS overwrites this on load -->
        <article id="project-static-content">
          <div class="project-header">
            <div class="d-flex align-items-baseline justify-content-between">
              <div class="project-title-group mb-3">
                <h1 class="tab-heading project-title" id="project-name">${projectName}</h1>
              </div>
              <a class="project-back" href="/index.html?tab=${backTab}" id="project-back-link">
                <div class="project-back-inner">
                  <div class="project-back-arrow-large">←</div>
                  <span class="project-back-label">${lang === 'es' ? 'volver' : 'back'}</span>
                </div>
              </a>
            </div>
            ${industry ? `<div id="project-meta" class="project-meta mb-3">${title ? title.charAt(0).toUpperCase() + title.slice(1) + ' ' : ''}${industry.charAt(0).toLowerCase() + industry.slice(1)}</div>` : ''}
            ${description ? `<p id="project-description" class="fw-light project-description">${description}</p>` : ''}
          </div>

          ${challenge || designQuestion || productDirection ? `
          <section class="cs-case-study" aria-label="${lang === 'es' ? 'Detalles del proyecto' : 'Project details'}">
            <div class="cs-rail-area">
              ${challenge ? `<div class="cs-section ps-2"><h2 class="cs-heading--section">${lang === 'es' ? 'Desafío' : 'Challenge'}</h2><p class="cs-body--lead">${challenge}</p></div>` : ''}
              ${designQuestion ? `<div class="cs-section ps-2"><p class="cs-dq-text">${designQuestion}</p></div>` : ''}
              ${productDirection ? `<div class="cs-section ps-2"><h2 class="cs-heading--section">${lang === 'es' ? 'Dirección del producto' : 'Product Direction'}</h2><p class="cs-body--lead">${productDirection}</p></div>` : ''}
              ${decisionsHtml ? `<div class="cs-section cs-decision-section ps-3"><h2 class="cs-heading--section">${lang === 'es' ? 'Decisiones de diseño' : 'Design Decisions'}</h2>${decisionsHtml}</div>` : ''}
              ${outcome ? `<div class="cs-section ps-2"><h2 class="cs-heading--section">${lang === 'es' ? 'Resultado' : 'Outcome'}</h2><p class="cs-body--lead">${outcome}</p></div>` : ''}
            </div>
            ${snapshotHtml ? `<div class="cs-section ps-0"><h2 class="cs-heading--section">${lang === 'es' ? 'Resumen del proyecto' : 'Project Snapshot'}</h2>${snapshotHtml}</div>` : ''}
          </section>` : ''}

          ${galleryHtml ? `<div id="project-gallery" class="project-gallery" aria-label="${lang === 'es' ? 'Galería del proyecto' : 'Project gallery'}">${galleryHtml}</div>` : '<div id="project-gallery" class="project-gallery"></div>'}
        </article>

        <footer class="container text-center my-5">
          <div class="py-5">
            <blockquote class="fw-bold" id="footer-quote"></blockquote>
            <div id="footer-author"></div>
          </div>
        </footer>
      </main>
    </div>
  </div>

  <script src="/js/main.js" defer></script>
  <script src="/js/cursor.js" defer></script>
  <script>
    window.__staticProjectId = '${id}';

    function _safeSrc(src) {
      if (typeof src !== 'string') return '';
      const s = src.trim();
      return (/^[a-zA-Z0-9_\\-.\\/]+$|^https?:\\/\\//.test(s)) ? s : '';
    }

    // Redirect project.html?p=ID to this static page if accessed via old URL
    const _params = new URLSearchParams(window.location.search);
    const _pid = _params.get('p');
    if (_pid && _pid !== '${id}') {
      window.location.replace('/project.html?p=' + encodeURIComponent(_pid));
    }

    function fadeNavigate(url) {
      document.querySelector('.content-area').classList.add('fading');
      setTimeout(() => { window.location.href = url; }, 500);
    }

    const _footerCategories = ['brand-collection', 'featured-projects', 'product-design'];
    const _footerCategory = _footerCategories[Math.floor(Math.random() * _footerCategories.length)];

    window._onSwitchLanguage = function(lang) {
      updateFooter(_footerCategory, true);
    };

    document.addEventListener('DOMContentLoaded', () => {
      if (typeof switchTheme === 'function') switchTheme(localStorage.getItem('theme') || 'light');
      if (typeof switchLanguage === 'function') switchLanguage(localStorage.getItem('language') || '${lang}');
      if (typeof updateFooter === 'function') updateFooter(_footerCategory);
      // Remove fading after fonts/images settle
      setTimeout(() => {
        document.querySelector('.content-area')?.classList.remove('fading');
      }, 500);
    });
  </script>
</body>
</html>`;
}

// Generate pages
let count = 0;
for (const project of allProjects) {
  if (!project.project) continue;
  const id = project.project;

  // English (default)
  const dir = join(ROOT, 'project', id);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), buildStaticPage(project, 'en'), 'utf8');

  // Spanish
  const dirEs = join(ROOT, 'es', 'project', id);
  if (!existsSync(dirEs)) mkdirSync(dirEs, { recursive: true });
  writeFileSync(join(dirEs, 'index.html'), buildStaticPage(project, 'es'), 'utf8');

  count++;
  console.log(`\u2713 ${id}`);
}

console.log(`\nGeneradas ${count * 2} p\u00e1ginas (${count} proyectos \u00d7 2 idiomas)`);

// ── Inject crawlable project links into index.html ────────────────────────
// Reads the three JSON sources, extracts tiles with a `project` field,
// and writes a <noscript> block inside each tab's grid container.
// Uses specific markers so only generated content is replaced on rebuild,
// leaving any other <noscript> blocks untouched.

const NOSCRIPT_START = '<!-- @generated:project-links:start -->';
const NOSCRIPT_END   = '<!-- @generated:project-links:end -->';

function buildNoscriptLinks(tiles, pathPrefix) {
  const links = tiles
    .filter(t => t.project && t.enabled !== false)
    .map(t => {
      const name = t.projectName || t.label?.name || t.alt || t.project;
      const rawTitle = (typeof t.title === 'object' ? (t.title.en || t.title.es) : t.title) || '';
      const title = rawTitle && rawTitle.toLowerCase() !== name.toLowerCase() ? rawTitle : '';
      const label = title ? `${name} \u2014 ${title}` : name;
      return `        <li><a href="${pathPrefix}${t.project}/">${label}</a></li>`;
    });
  if (!links.length) return '';
  return `    ${NOSCRIPT_START}\n    <noscript>\n      <ul>\n${links.join('\n')}\n      </ul>\n    </noscript>\n    ${NOSCRIPT_END}`;
}

// Returns the href value of a <link rel="canonical"> regardless of attribute order.
// Handles: spaces around =, single or double quotes, any attribute order.
function extractCanonical(html) {
  const linkRe = /<link\b([^>]*)>/gi;
  let m;
  while ((m = linkRe.exec(html)) !== null) {
    const attrs = m[1];
    if (!/\brel\s*=\s*(["'])canonical\1/i.test(attrs)) continue;
    // Capture href with the same quote type that opened it
    const hrefM = attrs.match(/\bhref\s*=\s*(["'])([^"']+)\1/i);
    if (hrefM) return hrefM[2];
  }
  return null;
}

// Validate: every project ID has a static page with the correct canonical URL and lang
function validateStaticPages(tiles, label) {
  let ok = true;
  for (const t of tiles.filter(t => t.project && t.enabled !== false)) {
    const id = t.project;

    // EN page
    const enPath = join(ROOT, 'project', id, 'index.html');
    if (!existsSync(enPath)) {
      console.error(`\u2717 [${label}] Missing EN page: project/${id}/index.html`);
      ok = false;
    } else {
      const html = readFileSync(enPath, 'utf8');
      const expectedCanonical = `https://www.estudiod.site/project/${id}/`;
      const foundCanonical = extractCanonical(html);
      if (foundCanonical !== expectedCanonical) {
        console.error(`\u2717 [${label}] EN canonical mismatch for ${id}: got "${foundCanonical}" expected "${expectedCanonical}"`);
        ok = false;
      }
      if (!/<html\b[^>]*\blang\s*=\s*["']en["']/i.test(html)) {
        console.error(`\u2717 [${label}] EN page for ${id} missing lang="en" on <html>`);
        ok = false;
      }
    }

    // ES page
    const esPath = join(ROOT, 'es', 'project', id, 'index.html');
    if (!existsSync(esPath)) {
      console.error(`\u2717 [${label}] Missing ES page: es/project/${id}/index.html`);
      ok = false;
    } else {
      const html = readFileSync(esPath, 'utf8');
      const expectedCanonical = `https://www.estudiod.site/es/project/${id}/`;
      const foundCanonical = extractCanonical(html);
      if (foundCanonical !== expectedCanonical) {
        console.error(`\u2717 [${label}] ES canonical mismatch for ${id}: got "${foundCanonical}" expected "${expectedCanonical}"`);
        ok = false;
      }
      if (!/<html\b[^>]*\blang\s*=\s*["']es["']/i.test(html)) {
        console.error(`\u2717 [${label}] ES page for ${id} missing lang="es" on <html>`);
        ok = false;
      }
    }
  }
  if (ok) console.log(`\u2713 [${label}] All static pages verified (canonical + lang)`);
  return ok;
}

// Check for duplicate project IDs within the same category (accidental)
// Cross-category duplicates (e.g. BC and FP sharing an ID) are intentional by design
function validateNoDuplicatesWithin(tiles, label) {
  const seen = new Set();
  const dupes = [];
  for (const t of tiles.filter(t => t.project && t.enabled !== false)) {
    if (seen.has(t.project)) dupes.push(t.project);
    else seen.add(t.project);
  }
  if (dupes.length) {
    console.error(`\u2717 [${label}] Accidental duplicate IDs within same category: ${dupes.join(', ')}`);
    return false;
  }
  console.log(`\u2713 [${label}] No duplicate IDs within category`);
  return true;
}

// Collect tiles with project from each section
const bcTiles = (bc.tiles || []).filter(t => t.project && t.enabled !== false);
const fpTiles = (fp.featuredProjects || []).filter(t => t.project && t.enabled !== false);
const pdTiles = (pd.productDesign || []).filter(t => t.project && t.enabled !== false);

// Report intentional cross-category overlaps (informational, not an error)
const bcIds = new Set(bcTiles.map(t => t.project));
const fpIds = new Set(fpTiles.map(t => t.project));
const crossOverlap = [...bcIds].filter(id => fpIds.has(id));
if (crossOverlap.length) {
  console.log(`\u2139 Cross-category overlap BC\u2229FP (intentional): ${crossOverlap.join(', ')}`);
}

// Validate before injecting
const valid = [
  validateNoDuplicatesWithin(bcTiles, 'brand-collection'),
  validateNoDuplicatesWithin(fpTiles, 'featured-projects'),
  validateNoDuplicatesWithin(pdTiles, 'product-design'),
  validateStaticPages(bcTiles, 'brand-collection'),
  validateStaticPages(fpTiles, 'featured-projects'),
  validateStaticPages(pdTiles, 'product-design'),
].every(Boolean);

if (!valid) {
  console.error('\u2717 Validation failed — fix errors above before deploying');
  process.exit(1);
}

const noscriptBc = buildNoscriptLinks(bcTiles, 'project/');
const noscriptFp = buildNoscriptLinks(fpTiles, 'project/');
const noscriptPd = buildNoscriptLinks(pdTiles, 'project/');

// Inject into index.html — only touch content between @generated markers
let indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');

// Validate marker integrity: walk the HTML linearly and verify strict start→end alternation.
// Catches: orphan markers, inversions, nesting (start before previous end closed), extra markers.
(function validateMarkers(html) {
  // Build a flat list of marker positions in document order
  const tokens = [];
  let pos = 0;
  while (pos < html.length) {
    const si = html.indexOf(NOSCRIPT_START, pos);
    const ei = html.indexOf(NOSCRIPT_END, pos);
    if (si === -1 && ei === -1) break;
    if (si !== -1 && (ei === -1 || si < ei)) {
      tokens.push({ type: 'start', idx: si });
      pos = si + NOSCRIPT_START.length;
    } else {
      tokens.push({ type: 'end', idx: ei });
      pos = ei + NOSCRIPT_END.length;
    }
  }
  // Verify strict alternation: start end start end …
  let expectStart = true;
  for (const tok of tokens) {
    if (expectStart && tok.type !== 'start') {
      console.error(`\u2717 Marker integrity error: unexpected end marker at position ${tok.idx} (expected start)`);
      process.exit(1);
    }
    if (!expectStart && tok.type !== 'end') {
      console.error(`\u2717 Marker integrity error: nested start marker at position ${tok.idx} (previous block not closed)`);
      process.exit(1);
    }
    expectStart = !expectStart;
  }
  if (!expectStart) {
    // Last token was a start with no matching end
    console.error('\u2717 Marker integrity error: unclosed start marker (missing end)');
    process.exit(1);
  }
})(indexHtml);

// Remove only previously generated blocks (between markers)
const escapedStart = NOSCRIPT_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escapedEnd   = NOSCRIPT_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const markerRe = new RegExp(`\\s*${escapedStart}[\\s\\S]*?${escapedEnd}`, 'g');
indexHtml = indexHtml.replace(markerRe, '');

// Inject after each grid container and verify the replacement was made
const injections = [
  { id: 'brand-collection-grid',   block: noscriptBc },
  { id: 'featured-projects-grid',  block: noscriptFp },
  { id: 'product-design-grid',     block: noscriptPd },
];

let injectOk = true;
for (const { id, block } of injections) {
  if (!block) continue;
  const pattern = new RegExp(`(<div id="${id}"[^>]*><\/div>)`);
  if (!pattern.test(indexHtml)) {
    console.error(`\u2717 Grid container #${id} not found in index.html — injection skipped`);
    injectOk = false;
    continue;
  }
  const before = indexHtml;
  indexHtml = indexHtml.replace(pattern, `$1\n${block}`);
  if (indexHtml === before) {
    console.error(`\u2717 Injection into #${id} produced no change — check the pattern`);
    injectOk = false;
  }
}

if (!injectOk) {
  console.error('\u2717 One or more injections failed — index.html not written');
  process.exit(1);
}

writeFileSync(join(ROOT, 'index.html'), indexHtml, 'utf8');
console.log('\u2713 index.html updated with crawlable project links');
