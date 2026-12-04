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

Promise.allSettled([
    fetch("data/brand-collection.json").then(r => r.json()),
    fetch("data/featured-projects.json").then(r => r.json()),
    fetch("data/product-design.json").then(r => r.json())
]).then(([creationResult, devResult, pdResult]) => {
    const errorMsg = '<p style="padding:2rem;opacity:0.5">Error al cargar los proyectos. Recargá la página.</p>';

    if (creationResult.status === 'fulfilled') {
        const sorted = [...creationResult.value.tiles].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        brandCollectionItems = buildBrandCollectionItems(sorted);
        if (document.getElementById("brand-collection-grid")) {
            renderBrandCollectionGrid(brandCollectionItems);
            requestAnimationFrame(() => addCol4Panels());
        }
    } else {
        console.error("Error loading brand-collection.json:", creationResult.reason);
        const el = document.getElementById('brand-collection-grid');
        if (el) el.innerHTML = errorMsg;
    }

    if (devResult.status === 'fulfilled') {
        const devData = devResult.value;
        if (document.getElementById("featured-projects-grid") && devData.featuredProjects) {
            const sortedDev = [...devData.featuredProjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            featuredProjectsItems = buildBrandCollectionItems(sortedDev.map(e => ({ ...e, showLabel: true })));
            renderBrandCollectionGrid(featuredProjectsItems, "featured-projects-grid");
            if (typeof window.initGsapHovers === "function") window.initGsapHovers();
        }
    } else {
        console.error("Error loading featured-projects.json:", devResult.reason);
        const el = document.getElementById('featured-projects-grid');
        if (el) el.innerHTML = errorMsg;
    }

    if (pdResult.status === 'fulfilled') {
        const pdData = pdResult.value;
        if (pdData.productDesign) {
            brandPdItems = [...pdData.productDesign].filter(item => item.enabled !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            if (document.getElementById("product-design-grid")) {
                renderProductDesignGrid(brandPdItems);
                if (typeof window.initGsapHovers === "function") window.initGsapHovers();
            }
        }
    } else {
        console.error("Error loading product-design.json:", pdResult.reason);
        const el = document.getElementById('product-design-grid');
        if (el) el.innerHTML = errorMsg;
    }

    if (typeof window.initGsapHovers === "function") window.initGsapHovers();
    if (typeof window.signalDataReady === "function") window.signalDataReady();
});
