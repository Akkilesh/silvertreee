/*
 * Builds assets/dist/bundle.min.css and assets/dist/vendor.min.js.
 *
 *   cd tools && npm install && node build.js
 *
 * Re-run after: editing a CSS file listed below, changing a vendor script, or using a
 * theme component / icon in index.html that was not used before.
 * NOT needed for edits to assets/css/style.css or for utility classes (never purged).
 */
const fs = require('fs');
const path = require('path');
const { PurgeCSS } = require('purgecss');
const CleanCSS = require('clean-css');

const root = path.join(__dirname, '..');
const cache = path.join(__dirname, '.cache');
const dist = path.join(root, 'assets/dist');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const V = 'https://cdn.jsdelivr.net/gh/Akkilesh/my-cdn-files/vendors/';
const ESSENTIALS = V + 'liquid-icon/lqd-essentials/lqd-essentials.min.css';
const SWIPER_CSS = 'https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css';

// Order matters.
const vendorJs = [
  V + 'jquery.min.js',
  V + 'bootstrap/js/bootstrap.min.js',
  V + 'fastdom/fastdom.min.js',
  V + 'lity/lity.min.js',
  V + 'gsap/minified/gsap.min.js',
  V + 'gsap/utils/CustomEase.min.js',
  V + 'gsap/minified/ScrollTrigger.min.js',
  V + 'fontfaceobserver.js',
  V + 'tinycolor-min.js',
  V + 'gsap/utils/SplitText.min.js',
  V + 'flickity/flickity.pkgd.min.js',
  V + 'matter/matter.min.js',
  V + 'throwable/liquidThrowable.min.js',
  V + 'isotope/isotope.pkgd.min.js',
  V + 'isotope/packery-mode.pkgd.min.js',
  V + 'section-flow/liquidSectionFlow.min.js',
  'https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js',
  'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js',
];

async function get(url) {
  const file = path.join(cache, url.replace(/[^a-z0-9.]+/gi, '_'));
  if (!fs.existsSync(file)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(file, await r.text());
  }
  return fs.readFileSync(file, 'utf8');
}

(async () => {
  fs.mkdirSync(dist, { recursive: true });

  // ---- JS ----
  const js = await Promise.all(vendorJs.map(get));

  // imagesLoaded (inside Flickity) downloads a copy of every image it watches, which
  // defeats loading="lazy". Treat lazy images as ready: their size is known up front.
  const probe = 'this.proxyImage=new Image;';
  const f = vendorJs.findIndex(u => u.includes('flickity.pkgd'));
  if (js[f].split(probe).length !== 2) throw new Error('imagesLoaded patch no longer applies');
  js[f] = js[f].replace(probe,
    'if(this.img.loading==="lazy"){this.confirm(true,"lazy");return}' + probe);

  const vendor = js
    .map(s => ';' + s.replace(/\/\/# sourceMappingURL=.*$/gm, '').trim())
    .join('\n');
  fs.writeFileSync(path.join(dist, 'vendor.min.js'), vendor);

  // ---- CSS ----
  // Classes that scripts add at runtime come from scanning the scripts themselves.
  const content = [read('index.html'), read('assets/js/theme.min.js'), ...js]
    .map(raw => ({ raw, extension: 'txt' }));
  const purge = async css =>
    (await new PurgeCSS().purge({
      content,
      css: [{ raw: css }],
      defaultExtractor: s => [
        ...(s.match(/[^\s"'`<>=;,(){}[\]]+/g) || []),
        ...(s.match(/[\w-]+/g) || []),
      ],
      safelist: {
        greedy: [/lqd-cc/, /flickity/, /lity/, /collaps/, /carousel/, /sticky/, /stuck/,
          /nav-trigger/, /mobile/, /preloader/, /highlight/, /text-rotat/, /txt-rotat/],
      },
      dynamicAttributes: ['aria-expanded', 'aria-hidden', 'disabled', 'style', 'type', 'class'],
    }))[0].css;

  const icons = (await get(ESSENTIALS)).replace(/\.\/fonts\//g, '../fonts/');
  const demo = p => read(p).replace(/\.\.\/\.\.\/images\//g, '../images/');

  const css = [
    read('assets/css/fonts.css'),
    await purge(icons),
    await purge(read('assets/css/theme.min.css')),
    await purge(demo('assets/css/demo/asymmetric-9.css')),
    await purge(demo('assets/css/demo/start-hub-x.css')),
    read('assets/css/utility.min.css'),
    await purge(demo('assets/css/demo/saas.css')),
    await purge(await get(SWIPER_CSS)),
  ];
  const out = css
    .map(c => {
      const r = new CleanCSS({ level: 1, rebase: false }).minify(c);
      if (r.errors.length) throw new Error(r.errors.join('\n'));
      return r.styles;
    })
    .join('\n');
  fs.writeFileSync(path.join(dist, 'bundle.min.css'), out);

  for (const f of fs.readdirSync(dist))
    console.log(f, Math.round(fs.statSync(path.join(dist, f)).size / 1024) + ' KB');
})();
