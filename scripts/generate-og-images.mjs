/**
 * generate-og-images.mjs
 * Convierte la imagen de portada de cada proyecto a JPG 1200×630 para og:image.
 * Output: public_html/img/og/[project-id].jpg
 */

import sharp from 'sharp';
import { readFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', 'public_html');
const OUT_DIR = join(ROOT, 'img', 'og');

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

const fp = JSON.parse(readFileSync(join(ROOT, 'data/featured-projects.json'), 'utf8'));
const pd = JSON.parse(readFileSync(join(ROOT, 'data/product-design.json'), 'utf8'));

const projects = [
  ...fp.featuredProjects.map(p => ({ id: p.project, src: p.bgImage || p.heroImage })),
  ...pd.productDesign.map(p => ({ id: p.project, src: p.heroImage || p.bgImage })),
].filter(p => p.id && p.src && !/\.(gif|mp4|webm)$/i.test(p.src));

for (const { id, src } of projects) {
  const inputPath = join(ROOT, src);
  const outputPath = join(OUT_DIR, `${id}.jpg`);

  if (!existsSync(inputPath)) {
    console.warn(`⚠ No encontrado: ${src} (${id})`);
    continue;
  }

  try {
    await sharp(inputPath)
      .resize(1200, 630, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 85, progressive: true })
      .toFile(outputPath);
    console.log(`✓ ${id}.jpg`);
  } catch (e) {
    console.error(`✗ ${id}: ${e.message}`);
  }
}

console.log('\nDone. Archivos en public_html/img/og/');
