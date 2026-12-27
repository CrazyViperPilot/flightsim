// Bundle a fully local inspection copy, with no server or network dependency.
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const result = await build({
  configFile: false,
  publicDir: false,
  build: { write: false, lib: { entry: 'src/hangar.ts', name: 'Viper', formats: ['iife'] } },
})
const code = (Array.isArray(result) ? result[0] : result).output[0].code
const data = await readFile('public/f16.glb', 'base64')
const page = await readFile('hangar.html', 'utf8')
const credits = await Promise.all(
  ['three', 'meshoptimizer'].map((n) => readFile('public/licenses/' + n + '.txt', 'utf8')),
)
await mkdir('.cache', { recursive: true })
await writeFile(
  '.cache/Viper-Hangar.html',
  page.replace(
    /<script type="module"[^>]+><\/script>/,
    () => `<!-- VIPER GPL-3.0-or-later
${credits.join('\n')} -->
<script type="application/octet-stream" id="glb">${data}</script>
<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`,
  ),
)
