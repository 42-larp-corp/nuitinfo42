// Les données de l'application : UNE seule source, deux affichages (web et terminal).
// - contenu/*.json : les trois âges, les repères de la frise, les textes du site
// - data/*.json    : les produits Decathlon (1 fichier = 1 produit), ajoutés à la frise
// Ce fichier ne produit aucun affichage : ni HTML, ni texte.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const DATA = process.env.DATA_DIR ?? fileURLToPath(new URL('../data/', import.meta.url))
export const CONTENU =
  process.env.CONTENU_DIR ?? fileURLToPath(new URL('../contenu/', import.meta.url))
export const ID_VALIDE = /^[\w-]+$/ // empêche "../" dans les URL

export type Site = {
  nom: string
  accroche: string
  sousTitre: string
  propos: string[] // 3 lignes
  pied: string
}

export type Age = {
  n: number
  debut: number
  fin: number
  titre: string
  accroche: string
  texte: string
  objet: { titre: string; texte: string }
  points: string[]
}

export type Produit = {
  webLabel: string
  brandLabel?: string
  natureLabel?: string
  catchline?: string
  designedFor?: string | null
  communicationWeight?: string | null
  usageRestriction?: string | null
  guarantee?: string | null
  reviews?: { notation: number; count: number }
  sports?: { sportLabel: string }[]
  climateImpactKgCO2e?: Record<string, string> | null
  availableColors?: { values: { id: string; label: string; hexa: string }[] }[]
  productBenefits?: { productBenefitLabel: string; productBenefitValue: string }[]
  careInstructions?: { name: string }[]
  freshness?: { loaderUpdateDate?: string | null }
}

export type TypeNotice = 'reel' | 'fiction' | 'produit'

export type Notice = {
  id: string
  annee: number
  age: number
  type: TypeNotice
  titre: string
  texte: string
  source?: string
  produit?: Produit
}

export type Contenu = { site: Site; ages: Age[]; notices: Notice[] }

type Evenement = {
  id: string
  annee: number
  titre: string
  texte: string
  source?: string
  fiction?: boolean
}

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

export const propre = (t: unknown): string => String(t ?? '').replace(/\s+/g, ' ').trim()

async function lireJson<T>(chemin: string): Promise<T> {
  return JSON.parse(await readFile(chemin, 'utf8')) as T
}

function noticeProduit(id: string, p: Produit, ageDe: (annee: number) => number): Notice {
  const date = new Date(p.freshness?.loaderUpdateDate ?? '')
  const valide = !Number.isNaN(date.getTime())
  const annee = valide ? date.getUTCFullYear() : 2026
  const quand = valide
    ? `${date.getUTCDate()} ${MOIS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
    : String(annee)
  return {
    id,
    annee,
    age: ageDe(annee),
    type: 'produit',
    titre: propre(p.webLabel) || id,
    texte: propre(p.catchline) || propre(p.designedFor),
    source: `Catalogue Decathlon, données du ${quand}`,
    produit: p,
  }
}

export async function chargerContenu(): Promise<Contenu> {
  const site = await lireJson<Site>(join(CONTENU, 'site.json'))
  const ages = await lireJson<Age[]>(join(CONTENU, 'ages.json'))
  const evenements = await lireJson<Evenement[]>(join(CONTENU, 'frise.json'))

  const ageDe = (annee: number): number => {
    const trouve = ages.find((a) => annee >= a.debut && annee <= a.fin)
    if (trouve) return trouve.n
    return annee < ages[0]!.debut ? ages[0]!.n : ages[ages.length - 1]!.n
  }

  const notices: Notice[] = []
  const vus = new Set<string>()
  for (const e of evenements) {
    if (!ID_VALIDE.test(e.id) || vus.has(e.id)) continue
    vus.add(e.id)
    notices.push({
      id: e.id,
      annee: e.annee,
      age: ageDe(e.annee),
      type: e.fiction ? 'fiction' : 'reel',
      titre: e.titre,
      texte: e.texte,
      source: e.source,
    })
  }

  // Produits Decathlon : data/*.json. Déposer un fichier suffit pour l'ajouter à la frise.
  let fichiers: string[] = []
  try {
    fichiers = (await readdir(DATA)).filter((f) => f.endsWith('.json')).sort()
  } catch {
    console.error(`Dossier data/ introuvable (cherché ici : ${DATA})`)
  }
  for (const f of fichiers) {
    const id = f.replace(/\.json$/, '')
    if (!ID_VALIDE.test(id) || vus.has(id)) continue
    try {
      const produit = await lireJson<Produit>(join(DATA, f))
      if (!produit.webLabel) continue
      vus.add(id)
      notices.push(noticeProduit(id, produit, ageDe))
    } catch (err) {
      console.error(`Produit ignoré (${f}) :`, err)
    }
  }

  notices.sort((a, b) => a.annee - b.annee) // tri stable : l'ordre du fichier est gardé à année égale
  return { site, ages, notices }
}

// Retrouve une notice même avec une majuscule (/frise/AlphaGo)
export function trouverNotice(c: Contenu, id: string): Notice | undefined {
  const bas = id.toLowerCase()
  return c.notices.find((n) => n.id.toLowerCase() === bas)
}

export const noticesDeLAge = (c: Contenu, n: number): Notice[] =>
  c.notices.filter((x) => x.age === n)

// Les commandes que l'on peut taper : même liste pour l'écran texte et pour le site.
export function commandes(base: string, c: Contenu): { cmd: string; desc: string }[] {
  const produit = c.notices.find((n) => n.type === 'produit')?.id
  const repere = c.notices.find((n) => n.id === 'alphago')?.id ?? c.notices[0]?.id ?? 'alphago'
  const liste = [
    { cmd: `curl -sL ${base}`, desc: 'Accueil : cet écran' },
    { cmd: `curl -sL ${base}/frise`, desc: `La frise 2006 – 2046 (${c.notices.length} repères)` },
    {
      cmd: `curl -sL ${base}/frise/${produit ?? repere}`,
      desc: produit ? 'Une notice : ici la fiche d’un produit Decathlon' : 'Une notice en détail',
    },
    { cmd: `curl -sL ${base}/ages`, desc: 'Les trois âges' },
    { cmd: `curl -sL ${base}/ages/3`, desc: 'Un âge et ses repères' },
    { cmd: `curl -sL ${base}/top`, desc: 'Les repères les plus épinglés par le public' },
    {
      cmd: `curl -sL -X POST ${base}/frise/${repere}`,
      desc: 'Épingler / désépingler un repère (interrupteur) : visible aussi sur le site',
    },
  ]
  if (produit) {
    liste.splice(3, 0,
      { cmd: `curl -sL ${base}/frise/${produit}/guide`, desc: 'Guide produit adapté à votre niveau' },
      { cmd: `curl -sL ${base}/comparer`, desc: 'Tableau comparatif des produits' },
      { cmd: `curl -sLN "${base}/frise/velo?anim"`, desc: 'Le vélo en animation' },
    )
  }
  return liste
}
