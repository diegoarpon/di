/**
 * BRAND COLLECTION GRID — carga desde JSONs separados por sección
 */

function buildBrandCollectionItems(logos) {
    function buildLogoArray(entry) {
        const arr = [];
        if (entry.src) {
            arr.push({ src: entry.src, darkSrc: entry.darkSrc, loading: 'lazy', alt: entry.alt, logoSize: entry.logoSize, invertLogo: entry.invertLogo, noFilterDark: entry.noFilterDark });
        }
        if (entry.multi) arr.push({ src: entry.multi, darkSrc: entry.darkSrc, loading: 'lazy', alt: entry.alt, logoSize: entry.multiLogoSize ?? entry.logoSize, invertLogo: entry.invertLogo, noFilterDark: entry.noFilterDark });
        return arr;
    }

    return logos.map(entry => {
        if (entry.type === "text") {
            return {
                layout: "single",
                span: entry.span,
                guides: ["top", "left"],
                type: "text",
                size: entry.size || "tile",
                text: entry.text,
                textSize: entry.textSize,
                panelImage: entry.panelImage
            };
        }
        if (entry.stack) {
            return {
                layout: "stacked",
                span: entry.span,
                guides: ["left"],
                tiles: entry.stack.map((t, i) => ({
                    tileClass: t.size === "tile-xl" ? "tile tile-xl" : "tile",
                    innerClass: t.multi ? "brand-grid-logo-wrap multi-logo" : "brand-grid-logo-wrap",
                    logos: buildLogoArray(t),
                    name: t.alt,
                    bgImage: t.bgImage || "",
                    ...(t.bgVideo && { bgVideo: t.bgVideo }),
                    ...(t.label && { label: t.label }),
                    ...(t.labelSize && { labelSize: t.labelSize }),
                    ...(t.workType && { workType: t.workType }),
                    ...(t.year && { year: t.year }),
                    ...(i > 0 && { separatorBefore: true })
                }))
            };
        }
        const isWide = entry.span === 8 || entry.span === 6;
        return {
            layout: "single",
            span: entry.span,
            tileClass: entry.size === "tile-xl" ? "tile tile-xl" : "tile",
            innerClass: "brand-grid-logo-wrap" + (isWide ? " responsive-padding" : "") + (entry.multi ? " multi-logo" : ""),
            guides: ["top", "left"],
            logos: buildLogoArray(entry),
            name: entry.alt,
            pixelColor: entry.pixelColor || entry.gallery?.find(g => g.type === "color")?.bg,
            ...Object.fromEntries(
                ['label','bgColor','bgImage','bgVideo','bgPosition','project','projectLink','showLabel','title',
                 'panelImage','panelImageSize','workType','year','hoverColor','overlay','overlayOpacity']
                .filter(k => entry[k] != null)
                .map(k => [k, entry[k]])
            )
        };
    });
}

let brandCollectionItems = [];
let featuredProjectsItems = [];
let brandPdItems = [];

Promise.all([
    fetch("brand-collection.json").then(r => r.json()),
    fetch("featured-projects.json").then(r => r.json()),
    fetch("product-design.json").then(r => r.json()),
    fetch("general.json").then(r => r.json()).catch(() => ({ texts: {}, resources: {} }))
]).then(([creationData, devData, pdData, generalData]) => {
    const sorted = [...creationData.tiles].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    brandCollectionItems = buildBrandCollectionItems(sorted);
    if (document.getElementById("brand-collection-grid")) {
        renderBrandCollectionGrid(brandCollectionItems);
        requestAnimationFrame(() => addCol4Panels());
    }
    if (document.getElementById("featured-projects-grid") && devData.featuredProjects) {
        const sortedDev = [...devData.featuredProjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        featuredProjectsItems = buildBrandCollectionItems(sortedDev.map(e => ({ ...e, showLabel: true })));
        renderBrandCollectionGrid(featuredProjectsItems, "featured-projects-grid");
        if (typeof window.initGsapHovers === "function") window.initGsapHovers();
    }
    if (document.getElementById("product-design-grid") && pdData.productDesign) {
        brandPdItems = [...pdData.productDesign].filter(item => item.enabled !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        // renderProductDesignGrid will be called from main.js after it loads
    }

    if (typeof window.initGsapHovers === "function") window.initGsapHovers();
    if (typeof window.signalDataReady === "function") window.signalDataReady();
}).catch(err => {
    console.error("Error loading project data:", err);
    ['brand-collection-grid', 'featured-projects-grid', 'product-design-grid'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '<p style="padding:2rem;opacity:0.5">Error al cargar los proyectos. Recargá la página.</p>';
    });
    if (typeof window.signalDataReady === "function") window.signalDataReady();
});
