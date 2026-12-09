// Builds the browser playground into site-dist/. `--serve` rebuilds on change and serves it locally.
import { copyFileSync, mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const site = dirname(fileURLToPath(import.meta.url));
const root = join(site, '..');
const out = join(root, 'site-dist');
const serve = process.argv.includes('--serve');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** Self-hosted fonts (SIL OFL 1.1): [served name, package, file in the package's files/]. */
const fonts = [
  ['archivo.woff2', '@fontsource-variable/archivo', 'archivo-latin-wdth-normal.woff2'],
  ['noto-kufi-arabic.woff2', '@fontsource-variable/noto-kufi-arabic', 'noto-kufi-arabic-arabic-wght-normal.woff2'],
  ['markazi-text-latin.woff2', '@fontsource-variable/markazi-text', 'markazi-text-latin-wght-normal.woff2'],
  ['markazi-text-arabic.woff2', '@fontsource-variable/markazi-text', 'markazi-text-arabic-wght-normal.woff2'],
];

function copyStatic() {
  mkdirSync(join(out, 'fonts'), { recursive: true });
  for (const f of ['index.html', 'style.css']) copyFileSync(join(site, f), join(out, f));
  for (const [name, pkg, file] of fonts) copyFileSync(join(root, 'node_modules', pkg, 'files', file), join(out, 'fonts', name));
  const fontLicenses = [...new Set(fonts.map(([, pkg]) => pkg))].map((pkg) => [`${pkg} (font)`, join(root, 'node_modules', pkg, 'LICENSE')]);
  const licenses = [
    ['jofotara-kit', join(root, 'LICENSE')],
    ['@xmldom/xmldom (bundled)', join(root, 'node_modules/@xmldom/xmldom/LICENSE')],
    ...fontLicenses,
  ].map(([name, file]) => `${name}\n${'='.repeat(name.length)}\n\n${readFileSync(file, 'utf8').trim()}\n`);
  writeFileSync(join(out, 'licenses.txt'), licenses.join('\n\n'));
}

/** Browser stand-ins for the only Node built-ins src/ needs; any other node: import fails the build. */
const shims = {
  name: 'node-shims',
  setup(build) {
    build.onResolve({ filter: /^node:crypto$/ }, () => ({ path: join(site, 'shims/crypto.ts') }));
  },
};
const statics = {
  name: 'static-files',
  setup(build) {
    build.onEnd((r) => {
      if (r.errors.length === 0) copyStatic();
    });
  },
};

const options = {
  entryPoints: [join(site, 'app.ts')],
  outfile: join(out, 'app.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  inject: [join(site, 'shims/buffer.ts')],
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [shims, statics],
  logLevel: 'info',
};

if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  // esbuild only watches the bundle's inputs; copy HTML/CSS edits too.
  watch(site, (_, file) => {
    if (file === 'index.html' || file === 'style.css') copyStatic();
  });
  const { hosts, port } = await ctx.serve({ servedir: out, host: '127.0.0.1' });
  console.log(`\n  jofotara-kit playground: http://${hosts[0]}:${port}/\n`);
} else {
  await esbuild.build(options);
}
