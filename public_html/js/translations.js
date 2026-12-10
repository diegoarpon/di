let currentLang = localStorage.getItem("language");
if (!currentLang) {
  const browserLang = (navigator.language || 'es').slice(0, 2);
  currentLang = browserLang === 'es' ? 'es' : 'en';
}

const APP_VERSION = "7.4";

const _MONTHS_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const _MONTHS_EN = ["january","february","march","april","may","june","july","august","september","october","november","december"];

function updateVersionLabel() {
  const el = document.getElementById("version-label");
  if (!el) return;
  const d = new Date();
  const months = currentLang === "en" ? _MONTHS_EN : _MONTHS_ES;
  el.textContent = `v${APP_VERSION} — ${months[d.getMonth()]} ${d.getFullYear()}`;
}

const translations = {
  en: {
    // Navigation
    brandCollection: "Brand Collection",
    featuredProjects: "Featured Projects",
    productDesign: "Product Design",

    // Contact
    whatsapp: "whatsapp",
    linkedin: "linkedin",

    // Language
    langES: "es",
    langEN: "en",

    // Main intro
    intro:
      "Hi, I’m Diego (D) — a graphic designer specializing in <strong>branding, web, and product design</strong>. I solve communication problems by creating clear, scalable, and consistent visual systems. <br> <strong>Designed for humans, by a human.</strong> <span class='d-block mt-4'> Available for freelance work <span class='intro-arrow'>→</span> <a href='mailto:hola@estudiod.site' class='fw-bold link'>hola@estudiod.site</a></span>",

    // Tab intros
    featuredProjectsIntro:
      "Featured projects across contexts: <strong>identity, communication, and creative direction</strong> applied to <strong>products, spaces, and experiences</strong>. <br> Systems designed to adapt and perform within their context.",
    productDesignIntro:
      "Designing products focused on shaping complex ideas into <strong>intuitive and refined digital experiences</strong>.",

    back: "back",

    // Accessibility labels
    menuToggle: "Open menu",
    skipLink: "Skip to content",
    sections: "Sections",
    goHomeIndex: "Go to Brand Collection",
    goHomeProject: "Back to home",
  },
  es: {
    // Navigation
    brandCollection: "Colección de Marcas",
    featuredProjects: "Proyectos Destacados",
    productDesign: "Diseño de Producto",

    // Contact
    whatsapp: "whatsapp",
    linkedin: "linkedin",

    // Language
    langES: "es",
    langEN: "en",

    // Main intro
    intro:
      "Hola, soy Diego (D) — diseñador gráfico especializado en <strong>branding, web y producto</strong>. <br> Resuelvo problemas de comunicación creando sistemas visuales claros, escalables y consistentes. <strong>Diseño humano, para humanos.</strong> <span class='d-block mt-4'> Disponible para trabajo freelance <span class='intro-arrow'>→</span> <a href='mailto:hola@estudiod.site' class='fw-bold link'>hola@estudiod.site</a></span>",
    // Tab intros
    featuredProjectsIntro:
      "Proyectos de marca en acción: <strong>identidad, comunicación y dirección creativa</strong> aplicadas a <strong>productos, espacios y experiencias</strong>. <br> Sistemas que se adaptan y funcionan de acuerdo al contexto.",
    productDesignIntro:
      "Diseño de producto enfocado en transformar ideas complejas en <strong>experiencias digitales intuitivas y funcionales</strong>.",

    back: "volver",

    // Accessibility labels
    menuToggle: "Abrir menú",
    skipLink: "Saltar al contenido",
    sections: "Secciones",
    goHomeIndex: "Ir a Brand Collection",
    goHomeProject: "Volver al inicio",
  },
};

// Función helper para obtener texto traducido
function t(key) {
  const keys = key.split(".");
  let obj = translations[currentLang || "en"];

  for (let k of keys) {
    obj = obj[k];
    if (!obj) return key; // Fallback si la clave no existe
  }

  return obj;
}



const _footerQuotes = {
  'brand-collection': [
    {
      es: { quote: 'La creatividad no es improvisación sin método.', author: 'Bruno Munari, <em>Da cosa nasce cosa</em>, 1981' },
      en: { quote: 'Creativity is not improvisation without method.', author: 'Bruno Munari, <em>Da cosa nasce cosa</em>, 1981' }
    },
    {
      es: { quote: 'El diseño responde a una necesidad.', author: 'Charles Eames, <em>Design Q&A</em>, 1972' },
      en: { quote: 'Design addresses itself to the need.', author: 'Charles Eames, <em>Design Q&A</em>, 1972' }
    },
    {
      es: { quote: 'El buen diseño comunica.', author: 'Paul Rand, <em>A Designer\'s Art</em>, 1985' },
      en: { quote: 'Good design communicates.', author: 'Paul Rand, <em>A Designer\'s Art</em>, 1985' }
    }
  ],
  'featured-projects': [
    {
      es: { quote: 'La simplicidad es el resultado de un largo trabajo.', author: 'Bruno Munari, <em>Da cosa nasce cosa</em>, 1981' },
      en: { quote: 'Simplicity is the result of a long process of work.', author: 'Bruno Munari, <em>Da cosa nasce cosa</em>, 1981' }
    },
    {
      es: { quote: 'El buen diseño es la menor cantidad de diseño posible.', author: 'Dieter Rams, <em>Ten Principles for Good Design</em>, c. 1970s' },
      en: { quote: 'Good design is as little design as possible.', author: 'Dieter Rams, <em>Ten Principles for Good Design</em>, c. 1970s' }
    },
    {
      es: { quote: 'El buen diseño es honesto.', author: 'Dieter Rams, <em>Ten Principles for Good Design</em>, c. 1970s' },
      en: { quote: 'Good design is honest.', author: 'Dieter Rams, <em>Ten Principles for Good Design</em>, c. 1970s' }
    }
  ],
  'product-design': [
    {
      es: { quote: 'Complicar es fácil, simplificar es difícil.', author: 'Bruno Munari, <em>Da cosa nasce cosa</em>, 1981' },
      en: { quote: "It's easy to complicate, but hard to simplify.", author: 'Bruno Munari, <em>Da cosa nasce cosa</em>, 1981' }
    },
    {
      es: { quote: 'El buen diseño es la menor cantidad de diseño posible.', author: 'Dieter Rams, <em>Ten Principles for Good Design</em>, c. 1970s' },
      en: { quote: 'Good design is as little design as possible.', author: 'Dieter Rams, <em>Ten Principles for Good Design</em>, c. 1970s' }
    }
  ]
};

// ── Cargar textos generales desde general.json y fusionar en translations ──

window.generalTextsPromise = (async () => {
  try {
    const response = await fetch("/data/general.json");
    if (!response.ok) return;
    const data = await response.json();
    const texts = data.texts || {};

    const bilingualKeys = ["intro", "featuredProjectsIntro", "productDesignIntro",
                           "brandCollection", "featuredProjects", "productDesign",
                           "whatsapp", "linkedin", "cv"];
    const stringKeys = ["langES", "langEN"];

    for (const key of bilingualKeys) {
      if (texts[key] && typeof texts[key] === "object") {
        if (texts[key].es) translations.es[key] = texts[key].es;
        if (texts[key].en) translations.en[key] = texts[key].en;
      }
    }
    for (const key of stringKeys) {
      if (texts[key] !== undefined) {
        translations.es[key] = texts[key];
        translations.en[key] = texts[key];
      }
    }

    const _imgKeys = new Set(['logo', 'logoDark', 'favicon']);
    window.__generalResources = Object.fromEntries(
      Object.entries(data.resources || {}).map(([k, v]) =>
        [k, _imgKeys.has(k) && typeof v === 'string' && v && !v.startsWith('/') && !v.startsWith('http') ? '/' + v : v]
      )
    );
    window.__footerQuotes = data.texts.footerQuotes || null;
  } catch(e) {
    console.warn('No se pudo cargar general.json:', e);
  }
})();

const _lastFooterIndex = {};

function updateFooter(category, keepCurrent = false) {
  const q = document.getElementById('footer-quote');
  const a = document.getElementById('footer-author');
  if (!q || !a) return;
  const pool = (window.__footerQuotes && window.__footerQuotes[category]) || _footerQuotes[category];
  if (!pool) return;
  if (!keepCurrent || _lastFooterIndex[category] === undefined) {
    let idx;
    do {
      idx = Math.floor(Math.random() * pool.length);
    } while (pool.length > 1 && idx === _lastFooterIndex[category]);
    _lastFooterIndex[category] = idx;
  }
  const entry = pool[_lastFooterIndex[category]];
  const data = entry[currentLang] || entry.es;
  q.textContent = `\u201c${data.quote}\u201d`;
  const authorText = entry.author || data.author || '';
  const _aDoc = new DOMParser().parseFromString(`\u2014 ${authorText}`, 'text/html');
  // Walk the parsed nodes and only keep safe content (em, strong, text)
  const _allowed = new Set(['em', 'strong', 'span']);
  function _cleanNode(node) {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) return;
      if (child.nodeType !== Node.ELEMENT_NODE) { child.remove(); return; }
      if (!_allowed.has(child.tagName.toLowerCase())) {
        child.replaceWith(...child.childNodes);
      } else {
        [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
        _cleanNode(child);
      }
    });
  }
  _cleanNode(_aDoc.body);
  a.innerHTML = '';
  [..._aDoc.body.childNodes].forEach(n => a.appendChild(document.importNode(n, true)));
}
