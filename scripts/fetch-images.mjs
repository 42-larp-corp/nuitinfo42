// Télécharge et optimise les images de la frise. À lancer à la racine du projet :
//   bun add -d sharp && node scripts/fetch-images.mjs
// Les images déjà présentes ne sont pas retéléchargées.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const urls = JSON.parse(await readFile(new URL('./image-urls.json', import.meta.url)))
const OUT = 'public/images/timeline'
const UA = 'Humanity2046-timeline/1.0 (projet etudiant, Nuit de l Info)'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sizes = {}
const failed = []
let total = 0
await mkdir(OUT, { recursive: true })

for (const [slug, url] of Object.entries(urls)) {
  const file = `${OUT}/${slug}.webp`
  let data = await access(file).then(() => readFile(file), () => null)
  for (let attempt = 1; attempt <= 4 && !data; attempt++) {
    await sleep(4000 * attempt)
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      data = await sharp(Buffer.from(await res.arrayBuffer()), { limitInputPixels: 100_000_000 })
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer()
      await writeFile(file, data)
    } catch (e) {
      console.warn(`essai ${attempt} ${slug} : ${e.message}`)
    }
  }
  if (!data) {
    failed.push(slug)
    continue
  }
  const { width, height } = await sharp(data).metadata()
  sizes[slug] = { width, height }
  total += data.length
  console.log(`OK ${slug} ${width}x${height} ${(data.length / 1024).toFixed(0)} Ko`)
}
await writeFile('src/data/timeline-image-sizes.json', JSON.stringify(sizes, null, 2) + '\n')
console.log(`Total : ${(total / 1024 / 1024).toFixed(2)} Mo`)
if (failed.length) {
  console.error(`Échecs : ${failed.join(', ')}`)
  process.exitCode = 1
}
