// Routes "terminal" : choisit l'écran texte à renvoyer pour curl & co.
// Ne dépend que de Request/Response : testable sans serveur.

import { listeIds, lireProduit, toutesLesFiches } from './donnees'
import { ajouterVote, lireVote, statsAvis } from './etat'
import {
  texteAccueil,
  texteAvis,
  texteComparer,
  texteDetails,
  texteEntretien,
  texteIntrouvable,
  texteProduit,
  texteSectionInconnue,
  texteVoteInvalide,
  type Fiche,
} from './terminal'

// "Vary" dit aux caches (CDN, proxy) que la réponse change selon le client :
// sans ça, un cache pourrait servir le HTML à curl, ou le texte au navigateur.
export const VARY = { Vary: 'User-Agent, Accept', 'Cache-Control': 'no-cache' }

const ENTETES_TEXTE = { 'Content-Type': 'text/plain; charset=utf-8', ...VARY }
const ANIM_MAX_MS = 6000 // la règle : toute commande répond en moins de 10 s

// Adresse publique (derrière un reverse proxy, le Host d'origine est dans X-Forwarded-*)
export function baseUrl(req: Request): string {
  const host =
    req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? `localhost:${process.env.PORT ?? 3000}`
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ??
    (/^(localhost|127\.|0\.0\.0\.0)/.test(host) ? 'http' : 'https')
  return `${proto}://${host}`
}

export function avecCouleur(req: Request): boolean {
  const { searchParams } = new URL(req.url)
  return !searchParams.has('plain') && searchParams.get('color') !== '0'
}

// Réponse texte. Avec ?anim, l'écran s'affiche ligne par ligne (6 s maximum) :
// le résultat final est identique à l'écran fixe, seule l'arrivée est animée.
export function reponseTexte(req: Request, corps: string, status = 200): Response {
  if (!new URL(req.url).searchParams.has('anim') || req.method === 'HEAD') {
    return new Response(corps, { status, headers: ENTETES_TEXTE })
  }
  const lignes = corps.split('\n')
  const pause = Math.min(60, ANIM_MAX_MS / Math.max(1, lignes.length))
  const encodeur = new TextEncoder()
  const flux = new ReadableStream<Uint8Array>({
    async start(controleur) {
      for (const [i, ligne] of lignes.entries()) {
        controleur.enqueue(encodeur.encode(ligne + (i < lignes.length - 1 ? '\n' : '')))
        await new Promise((r) => setTimeout(r, pause))
      }
      controleur.close()
    },
  })
  return new Response(flux, { status, headers: ENTETES_TEXTE })
}

// Retrouve un produit même si l'utilisateur a mis une majuscule (/Velo)
async function trouver(id: string): Promise<Fiche | null> {
  const ids = await listeIds()
  const vrai = ids.includes(id) ? id : ids.find((i) => i.toLowerCase() === id.toLowerCase())
  if (!vrai) return null
  const produit = await lireProduit(vrai)
  return produit ? { id: vrai, produit } : null
}

export type Page = { page: 'accueil' } | { page: 'comparer' } | { page: 'produit'; id: string; section?: string }

export async function ecranTexte(req: Request, cible: Page): Promise<Response> {
  const base = baseUrl(req)
  const couleur = avecCouleur(req)
  const texte = (corps: string, status = 200) => reponseTexte(req, corps, status)

  try {
    if (cible.page === 'accueil') {
      return texte(texteAccueil(await toutesLesFiches(), base, couleur))
    }

    if (cible.page === 'comparer') {
      const fiches = await toutesLesFiches()
      const avis = Object.fromEntries(fiches.map((f) => [f.id, statsAvis(f.id, f.produit.reviews)]))
      return texte(texteComparer(fiches, avis, base, couleur))
    }

    const fiche = await trouver(cible.id)
    if (!fiche) {
      const ids = await listeIds().catch(() => [])
      return texte(texteIntrouvable(cible.id, ids, base, couleur), 404)
    }
    const stats = () => statsAvis(fiche.id, fiche.produit.reviews)
    const section = cible.section

    // L'action qui change l'état : curl -d note=5 .../velo/avis  (ou .../velo)
    if (req.method === 'POST' && (section === undefined || section === 'avis')) {
      const { note, commentaire } = lireVote(await req.text())
      if (note === null) {
        return texte(texteVoteInvalide(fiche, base, couleur, 'La note doit être un entier de 1 à 5.'), 400)
      }
      const vote = ajouterVote(fiche.id, note, commentaire)
      return texte(texteAvis(fiche, base, couleur, stats(), vote))
    }

    switch (section) {
      case undefined:
        return texte(texteProduit(fiche, base, couleur, stats()))
      case 'details':
        return texte(texteDetails(fiche, base, couleur))
      case 'entretien':
        return texte(texteEntretien(fiche, base, couleur))
      case 'avis':
        return texte(texteAvis(fiche, base, couleur, stats()))
      default:
        return texte(texteSectionInconnue(fiche.id, section, base, couleur), 404)
    }
  } catch (err) {
    console.error(err)
    return texte(`Erreur serveur : ${String(err)}\n`, 500)
  }
}
