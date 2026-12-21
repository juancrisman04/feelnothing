// Generate WebP files alongside the original photos. Run with --rewrite to
// update HTML and JavaScript references and add responsive image candidates.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const rewrite = process.argv.includes('--rewrite');
const files = [
  ...fs.readdirSync(root).filter((name) => name.endsWith('.html')),
  ...['js', 'css'].flatMap((dir) => fs.readdirSync(path.join(root, dir))
    .filter((name) => /\.(js|css)$/.test(name)).map((name) => `${dir}/${name}`))
];
const quotedImage = /(["'])([^"'\r\n]+?\.(?:png|jpe?g|webp))\1/gi;
const isPhoto = (name) => /^(?:img|imgremeras|imgbuzos|imgpantalones|remeras nuevas|pantalones nuevos)\//i.test(name)
  && !/^img\/(?:logo|favicon)\./i.test(name);
const sourceFor = (name) => {
  if (!isPhoto(name)) return null;
  if (/\.(png|jpe?g)$/i.test(name)) return fs.existsSync(path.join(root, name)) ? name : null;
  const stem = name.replace(/(?:-640)?\.webp$/i, '');
  return ['.png', '.jpg', '.jpeg'].map((ext) => stem + ext)
    .find((candidate) => fs.existsSync(path.join(root, candidate))) || null;
};
const url = (name) => name.split('/').map(encodeURIComponent).join('/');
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const addAttr = (tag, name, value) => attr(tag, name) === undefined
  ? tag.replace(/\s*\/>$|>$/, (end) => ` ${name}="${value}"${end}`) : tag;
const setAttr = (tag, name, value) => attr(tag, name) === undefined
  ? addAttr(tag, name, value)
  : tag.replace(new RegExp('(\\s' + name + '=")[^"]*(")'), (_, before, after) => before + value + after);

async function main() {
  const sources = new Set();
  for (const file of files) {
    const content = fs.readFileSync(path.join(root, file), 'utf8');
    for (const match of content.matchAll(quotedImage)) {
      const source = sourceFor(match[2]);
      if (source) sources.add(source);
    }
  }

  const bySource = new Map();
  const byOutput = new Map();
  for (const source of sources) {
    const input = path.join(root, source);
    const meta = await sharp(input).metadata();
    const stem = source.replace(/\.(png|jpe?g)$/i, '');
    const uiWidth = source.includes('feel-nothing-chat') ? 256
      : source.includes('feel-nothing-reviews-cropped') ? 512 : 1600;
    const width = Math.min(meta.width, uiWidth);
    const full = `${stem}.webp`;
    const small = width > 640 ? `${stem}-640.webp` : null;
    const thumb = small ? `${stem}-240.webp` : null;
    const encode = async (output, size, quality) => {
      const destination = path.join(root, output);
      if (fs.existsSync(destination) && fs.statSync(destination).mtimeMs >= fs.statSync(input).mtimeMs) return;
      await sharp(input).resize({ width: size, withoutEnlargement: true })
        .webp({ quality, alphaQuality: 95, effort: 5 }).toFile(destination);
    };
    await encode(full, width, 89);
    if (small) await encode(small, 640, 85);
    if (thumb) await encode(thumb, 240, 84);
    const srcset = small ? `${url(thumb)} 240w, ${url(small)} 640w, ${url(full)} ${width}w` : '';
    const entry = { full, srcset };
    bySource.set(source, entry);
    byOutput.set(full, entry);
  }

  if (rewrite) {
    for (const file of files) {
      const filename = path.join(root, file);
      const original = fs.readFileSync(filename, 'utf8');
      let content = original.replace(quotedImage, (match, quote, name) => {
        const entry = bySource.get(name);
        return entry ? `${quote}${entry.full}${quote}` : match;
      });
      if (file.endsWith('.html')) {
        const stageStart = content.indexOf('data-product-stage');
        const stageEnd = stageStart < 0 ? -1 : content.indexOf('</div>', stageStart);
        let firstStageImage = true;
        content = content.replace(/<img\b[^>]*>/gi, (tag, offset) => {
          const entry = byOutput.get(attr(tag, 'src'));
          if (!entry) return tag;
          const inStage = stageStart >= 0 && offset > stageStart && offset < stageEnd;
          const isHero = /fetchpriority="high"|story-hero__image/.test(tag);
          const isThumb = /alt="Miniatura/i.test(tag);
          const sizes = inStage ? '(max-width: 767px) 100vw, 55vw'
            : isHero || /Etiquetas y stickers/.test(tag) ? '100vw'
            : isThumb ? '80px'
            : /img\/catalogo /.test(tag) ? '(max-width: 600px) 80vw, 33vw'
            : '(max-width: 600px) 46vw, (max-width: 1024px) 31vw, 25vw';
          if (entry.srcset) {
            tag = setAttr(tag, 'srcset', entry.srcset);
            tag = addAttr(tag, 'sizes', sizes);
          }
          for (const [attribute, dataName] of [['data-img-product', 'data-img-product-srcset'], ['data-img-lifestyle', 'data-img-lifestyle-srcset']]) {
            const candidate = byOutput.get(attr(tag, attribute));
            if (candidate?.srcset) tag = setAttr(tag, dataName, candidate.srcset);
          }
          if (inStage && firstStageImage) {
            firstStageImage = false;
            tag = tag.replace(/loading="lazy"/, 'loading="eager"');
            tag = addAttr(tag, 'fetchpriority', 'high');
          }
          return tag;
        });
      }
      if (content !== original) fs.writeFileSync(filename, content);
    }
  }
  console.log(`Generated WebP versions for ${sources.size} photos${rewrite ? ' and updated references' : ''}.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
