// Dessins des produits Decathlon pour le terminal, en blocs pleins (▀ ▄ █) :
// deux « pixels » par caractère, lisibles dans tous les terminaux UTF-8.
// Les formes sont tracées par le code : les rayons des roues peuvent donc tourner (?anim).

const W = 72
const H = 32
type Point = [number, number]

function toile() {
  const px = Array.from({ length: H }, () => new Array<boolean>(W).fill(false))
  const point = (x: number, y: number, v = true) => {
    const i = Math.round(x)
    const j = Math.round(y)
    if (i >= 0 && j >= 0 && i < W && j < H) px[j]![i] = v
  }
  const ligne = ([x1, y1]: Point, [x2, y2]: Point, gras = false) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2))
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n
      const y = y1 + ((y2 - y1) * i) / n
      point(x, y)
      if (gras) point(x + 1, y)
    }
  }
  const anneau = ([cx, cy]: Point, rMin: number, rMax: number) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const d = Math.hypot(x - cx, y - cy)
        if (d >= rMin && d <= rMax) px[y]![x] = true
      }
  }
  // remplit un polygone ; v = false pour découper des rayures
  const plein = (p: Point[], v = true) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let dedans = false
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const [xi, yi] = p[i]!
          const [xj, yj] = p[j]!
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans
        }
        if (dedans) px[y]![x] = v
      }
  }
  const lignes = () => {
    const out: string[] = []
    for (let y = 0; y < H; y += 2) {
      let l = ''
      for (let x = 0; x < W; x++) {
        const haut = px[y]![x]
        const bas = px[y + 1]![x]
        l += haut && bas ? '█' : haut ? '▀' : bas ? '▄' : ' '
      }
      out.push(l.trimEnd())
    }
    while (out.length && !out[0]) out.shift()
    while (out.length && !out.at(-1)) out.pop()
    return out
  }
  return { point, ligne, anneau, plein, lignes }
}

// angle : rotation des roues, en radians
function velo(angle: number): string[] {
  const t = toile()
  const arriere: Point = [14, 20]
  const avant: Point = [56, 20]
  for (const roue of [arriere, avant]) {
    t.anneau(roue, 9.4, 11.6) // pneu large de gravel
    t.anneau(roue, 0, 1.8)
    for (let i = 0; i < 4; i++) {
      const a = angle + (i * Math.PI) / 2 + 0.4
      t.ligne(roue, [roue[0] + 8 * Math.cos(a), roue[1] + 8 * Math.sin(a)])
    }
  }
  const pedalier: Point = [31, 22]
  const selle: Point = [26, 7]
  const direction: Point = [48, 7]
  t.ligne(arriere, pedalier, true)
  t.ligne(arriere, selle, true)
  t.ligne(pedalier, selle, true)
  t.ligne(selle, direction, true)
  t.ligne(pedalier, direction, true)
  t.ligne(direction, avant, true)
  t.ligne(selle, [25, 3], true)
  t.plein([[20, 1.5], [32, 1.5], [32, 3.5], [20, 3.5]]) // selle
  t.ligne(direction, [47, 3], true)
  t.ligne([47, 3], [55, 3], true) // cintre route
  t.ligne([55, 3], [57, 6], true)
  t.ligne([57, 6], [53, 9], true)
  t.anneau(pedalier, 2.4, 3.8)
  const p = angle
  const pied: Point = [pedalier[0] + 6 * Math.cos(p), pedalier[1] + 6 * Math.sin(p)]
  t.ligne(pedalier, pied)
  t.ligne([pied[0] - 2, pied[1]], [pied[0] + 2, pied[1]])
  return t.lignes()
}

// Trois chaussettes hautes (le lot de trois), à rayures
function chaussettes(): string[] {
  const t = toile()
  for (const x of [2, 26, 50]) {
    const p = (dx: number, y: number): Point => [x + dx, y]
    t.plein([p(0, 0), p(11, 0), p(11, 18), p(18, 23), p(20, 27), p(17, 31), p(11, 31), p(2, 26), p(0, 21)])
    for (const y of [3, 8, 11]) t.plein([p(-1, y - 0.5), p(12, y - 0.5), p(12, y + 0.5), p(-1, y + 0.5)], false) // rayures
    // talon et pointe renforcés, détachés par une couture
    for (let i = 0; i <= 6; i++) t.point(x + 5 - i * 0.7, 20 + i, false)
    for (let i = 0; i <= 7; i++) t.point(x + 15 - i * 0.2, 23 + i, false)
  }
  return t.lignes()
}

export type Genre = 'velo' | 'chaussettes'

export function genreDe(nom: string): Genre | null {
  if (/v[ée]lo|bike|vtt/i.test(nom)) return 'velo'
  if (/chaussette|sock/i.test(nom)) return 'chaussettes'
  return null
}

export const dessin = (genre: Genre, angle = 0): string[] =>
  genre === 'velo' ? velo(angle) : chaussettes()
