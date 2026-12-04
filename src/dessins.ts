// Dessins des produits Decathlon pour le terminal, en caractères braille (UTF-8) :
// chaque caractère porte 2 × 4 points, bien plus fin que l'ASCII classique.
// Les formes sont tracées par le code : les rayons des roues peuvent donc tourner (?anim).

const COLS = 64
const ROWS = 16
type Point = [number, number]

function toile() {
  const grille = Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0))
  const BITS = [[1, 8], [2, 16], [4, 32], [64, 128]]
  const point = (x: number, y: number) => {
    const px = Math.round(x)
    const py = Math.round(y)
    if (px < 0 || py < 0 || px >= COLS * 2 || py >= ROWS * 4) return
    grille[py >> 2]![px >> 1]! |= BITS[py & 3]![px & 1]!
  }
  const ligne = ([x1, y1]: Point, [x2, y2]: Point) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))))
    for (let i = 0; i <= n; i++) point(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n)
  }
  const trace = (...p: Point[]) => p.slice(1).forEach((b, i) => ligne(p[i]!, b))
  const cercle = ([cx, cy]: Point, r: number) => {
    for (let a = 0; a < 360; a += 1) point(cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180))
  }
  const lignes = () =>
    grille.map((l) => l.map((b) => (b ? String.fromCodePoint(0x2800 + b) : ' ')).join('').trimEnd())
  return { trace, cercle, lignes }
}

// angle : rotation des roues, en radians
function velo(angle: number): string[] {
  const t = toile()
  const arriere: Point = [28, 43]
  const avant: Point = [99, 43]
  for (const roue of [arriere, avant]) {
    t.cercle(roue, 20)
    t.cercle(roue, 18) // pneu large de gravel
    t.cercle(roue, 2)
    for (let i = 0; i < 6; i++) {
      const a = angle + (i * Math.PI) / 3
      t.trace(roue, [roue[0] + 17 * Math.cos(a), roue[1] + 17 * Math.sin(a)])
    }
  }
  const pedalier: Point = [58, 46]
  const selle: Point = [49, 17]
  const direction: Point = [86, 18]
  t.trace(arriere, pedalier, selle, arriere) // bases, tube de selle, haubans
  t.trace(selle, direction, pedalier) // tube supérieur et diagonal
  t.trace([85, 14], direction, avant) // douille et fourche
  t.trace(selle, [47, 10])
  t.trace([40, 9], [55, 9], [52, 11], [43, 11], [40, 9]) // selle
  t.trace([85, 14], [94, 11], [100, 13], [102, 18], [99, 22], [94, 22]) // cintre route
  t.cercle(pedalier, 6)
  const p = angle / 2
  const pied: Point = [pedalier[0] + 10 * Math.cos(p), pedalier[1] + 10 * Math.sin(p)]
  t.trace(pedalier, pied)
  t.trace([pied[0] - 3, pied[1]], [pied[0] + 3, pied[1]])
  return t.lignes()
}

// Trois chaussettes hautes (le lot de trois)
function chaussettes(): string[] {
  const t = toile()
  for (const x of [8, 48, 88]) {
    const p = (dx: number, y: number): Point => [x + dx, y]
    t.trace(p(0, 2), p(16, 2), p(16, 38), p(28, 48), p(32, 54), p(29, 60), p(22, 62), p(14, 61), p(2, 50), p(0, 44), p(0, 2))
    for (const y of [5, 8, 11]) t.trace(p(1, y), p(15, y)) // bord-côte
    t.trace(p(0, 17), p(16, 17))
    t.trace(p(0, 21), p(16, 21))
    t.trace(p(1, 40), p(7, 43), p(10, 48), p(9, 55)) // talon
    t.trace(p(21, 61), p(23, 54), p(29, 50)) // pointe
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
