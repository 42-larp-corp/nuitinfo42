// Images de la frise : métadonnées (src/data/) et fichiers (public/images/timeline/).
// Une image n'est affichée que si son fichier a été téléchargé (scripts/fetch-images.mjs).
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const DOSSIER_IMAGES = fileURLToPath(new URL('../public/images/timeline/', import.meta.url))

export type Credit = {
  year: number
  title: string
  slug: string
  image: string
  alt: string
  credit: string
  license: string
  source: string
}
export type Image = Credit & { width: number; height: number }

// identifiant du repère → slug de l'image
const SLUGS: Record<string, string> = {
  iphone: 'premier-iphone-2007',
  lhc: 'lhc-cern-2008',
  crispr: 'crispr-cas9-2012',
  alexnet: 'alexnet-imagenet-2012',
  alphago: 'alphago-2016',
  transformer: 'transformer-2017',
  alphafold: 'alphafold-2020',
  chatgpt: 'chatgpt-2022',
  'nobel-ia': 'nobel-chimie-ia-2024',
  chaussettes: 'chaussettes-decathlon-rs100',
  velo: 'velo-gravel-van-rysel',
  'assistant-medical': 'assistant-medical-village-2029',
  'reseau-electrique': 'reseau-electrique-intelligent-2033',
  'ecole-sur-mesure': 'ecole-sur-mesure-2038',
  'modeles-ouverts': 'modeles-ouverts-auditables-2042',
  'carnet-savoirs': 'carnet-savoirs-commun-2046',
}

const lire = async <T>(nom: string): Promise<T> =>
  JSON.parse(await readFile(new URL(`./data/${nom}`, import.meta.url), 'utf8')) as T

export const lireCredits = () => lire<Credit[]>('timeline-images.json')

// identifiant du repère → image disponible
export async function chargerImages(): Promise<Record<string, Image>> {
  const credits = await lireCredits()
  const tailles = await lire<Record<string, { width: number; height: number }>>('timeline-image-sizes.json')
  const out: Record<string, Image> = {}
  for (const [id, slug] of Object.entries(SLUGS)) {
    const c = credits.find((x) => x.slug === slug)
    const t = tailles[slug]
    if (c && t && existsSync(`${DOSSIER_IMAGES}${slug}.webp`)) out[id] = { ...c, ...t }
  }
  return out
}
