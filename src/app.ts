// Le routeur : UNE application, servie différemment selon le client.
// - navigateur → le site (HTML, html.ts)
// - curl & co  → la version terminal (texte, texte.ts)
// Les deux utilisent les mêmes données (donnees.ts) et le même état (etat.ts).
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chargerContenu, trouverNotice } from './donnees'
import type { Contenu } from './donnees'
import { basculer, empreinte, lireVotes, mesEpingles } from './etat'
import * as html from './html'
import { chargerImages, DOSSIER_IMAGES, lireCredits } from './images'
import * as texte from './texte'
import { guide, niveauDe } from './produit'

const SITE = fileURLToPath(new URL('../site/', import.meta.url))
const ANIM_MAX_MS = 6000 // la règle : toute commande répond en moins de 10 s

// « Vary » dit aux caches (CDN, proxy) que la réponse change selon le client :
// sans ça, un cache pourrait servir le HTML à curl, ou le texte au navigateur.
const VARY = { Vary: 'User-Agent, Accept', 'Cache-Control': 'no-cache' }
const ENTETES_TEXTE = { 'Content-Type': 'text/plain; charset=utf-8', ...VARY }
const ENTETES_HTML = { 'Content-Type': 'text/html; charset=utf-8', ...VARY }

type Format = 'texte' | 'html'

// Qui demande ? Un terminal ou un navigateur ?
export function formatDemande(req: Request, force: Format | null): Format {
  if (force) return force
  const param = new URL(req.url).searchParams.get('format')
  if (param === 'text' || param === 'texte' || param === 'txt') return 'texte'
  if (param === 'html') return 'html'

  const ua = req.headers.get('user-agent') ?? ''
  const accept = req.headers.get('accept') ?? ''
  // curl envoie « User-Agent: curl/8.x » et « Accept: */* » (jamais text/html)
  if (/^(curl|wget|httpie|xh|lwp|libwww|python-requests|go-http-client|powershell)/i.test(ua)) {
    return 'texte'
  }
  // Un navigateur annonce « Mozilla » et accepte text/html. Sinon : outil en ligne de commande.
  if (!ua.includes('Mozilla') && !accept.includes('text/html')) return 'texte'
  return 'html'
}

// Adresse publique (derrière un reverse proxy, le Host d'origine est dans X-Forwarded-*)
function baseUrl(req: Request): string {
  const host =
    req.headers.get('x-forwarded-host') ??
    req.headers.get('host') ??
    `localhost:${process.env.PORT ?? 3000}`
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ??
    (/^(localhost|127\.|0\.0\.0\.0)/.test(host) ? 'http' : 'https')
  return `${proto}://${host}`
}

const avecCouleur = (req: Request) => {
  const p = new URL(req.url).searchParams
  return !p.has('plain') && p.get('color') !== '0'
}

// Réponse texte. Avec ?anim, l'écran s'affiche ligne par ligne (6 s maximum) :
// le résultat final est identique à l'écran fixe, seule l'arrivée est animée.
// `images` : versions successives d'un dessin présent dans le corps, rejouées sur place.
const PAUSE_IMAGE = 90

function reponseTexte(req: Request, corps: string, status = 200, images: string[][] = []): Response {
  if (!new URL(req.url).searchParams.has('anim') || req.method === 'HEAD') {
    return new Response(corps, { status, headers: ENTETES_TEXTE })
  }
  const lignes = corps.replace(/\n$/, '').split('\n')
  const fixe = images.at(-1)
  const debut = fixe ? lignes.indexOf(fixe[0]!) : -1
  const budget = ANIM_MAX_MS - (debut >= 0 ? images.length * PAUSE_IMAGE : 0)
  const pause = Math.min(60, budget / Math.max(1, lignes.length))
  const encodeur = new TextEncoder()
  const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms))
  let coupe = false // le visiteur a interrompu curl
  const flux = new ReadableStream<Uint8Array>({
    async start(controleur) {
      const envoyer = async (texte: string, ms: number) => {
        if (coupe) return
        controleur.enqueue(encodeur.encode(texte))
        await attendre(ms)
      }
      for (let i = 0; i < lignes.length; i++) {
        if (i === debut) {
          const hauteur = fixe!.length
          for (const [k, image] of images.entries()) {
            // ESC[nA remonte le curseur, ESC[2K efface la ligne avant de la redessiner
            const retour = k > 0 ? `\x1b[${hauteur}A` : ''
            await envoyer(retour + image.map((l) => `\x1b[2K${l}\n`).join(''), PAUSE_IMAGE)
          }
          i += hauteur - 1
          continue
        }
        await envoyer(lignes[i] + '\n', pause)
      }
      if (!coupe) controleur.close()
    },
    cancel() {
      coupe = true
    },
  })
  return new Response(flux, { status, headers: ENTETES_TEXTE })
}

const reponseHtml = (corps: string, status = 200) =>
  new Response(corps, { status, headers: ENTETES_HTML })

const redirection = (vers: string, status = 302) =>
  new Response(null, { status, headers: { Location: vers, ...VARY } })

const json = (donnees: unknown, status = 200) =>
  Response.json(donnees, { status, headers: { 'Cache-Control': 'no-store' } })

async function route(req: Request, adresse: string): Promise<Response> {
  const url = new URL(req.url)
  let chemin: string
  try {
    chemin = decodeURIComponent(url.pathname)
  } catch {
    return new Response('Requête invalide\n', { status: 400, headers: ENTETES_TEXTE })
  }
  chemin = chemin.replace(/\/+$/, '') || '/'

  // --- fichiers et API (identiques pour tous les clients)
  if (chemin === '/style.css') {
    const css = await readFile(`${SITE}style.css`)
    return new Response(css, { headers: { 'Content-Type': 'text/css; charset=utf-8' } })
  }
  const image = /^\/images\/timeline\/([\w-]+\.webp)$/.exec(chemin)
  if (image) {
    const octets = await readFile(`${DOSSIER_IMAGES}${image[1]}`).catch(() => null)
    if (!octets) return new Response('Image introuvable\n', { status: 404, headers: ENTETES_TEXTE })
    return new Response(octets, {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=86400' },
    })
  }
  if (chemin === '/api/status') return json({ status: 'ok' })
  const client = empreinte(adresse)
  if (chemin === '/api/votes') return json({ votes: lireVotes(), mes: mesEpingles(client) })
  if (chemin === '/api/frise') {
    const c = await chargerContenu()
    return json({ ages: c.ages, notices: c.notices, votes: lireVotes() })
  }

  // --- suffixes pour forcer un format : /frise.txt, /frise.html
  let force: Format | null = null
  if (chemin.endsWith('.txt')) {
    force = 'texte'
    chemin = chemin.slice(0, -4)
  } else if (chemin.endsWith('.html')) {
    force = 'html'
    chemin = chemin.slice(0, -5)
  }
  if (chemin === '/index' || chemin === '') chemin = '/'

  if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
    return new Response('Méthode non autorisée\n', { status: 405, headers: ENTETES_TEXTE })
  }

  const format = formatDemande(req, force)
  const base = baseUrl(req)
  const c: Contenu = await chargerContenu()
  const ctx = () => ({ base, couleur: avecCouleur(req), votes: lireVotes() })
  const mes = mesEpingles(client)
  const segments = chemin.split('/').filter(Boolean)
  const [page, cible] = segments

  const absent = (quoi: string): Response =>
    format === 'texte'
      ? reponseTexte(req, texte.introuvable(c, ctx(), quoi), 404)
      : reponseHtml(html.introuvable(c, base), 404)

  // --- L'ACTION QUI CHANGE L'ÉTAT : curl -X POST .../frise/alphago
  if (req.method === 'POST') {
    if (page !== 'frise' || !cible || segments.length !== 2) {
      return new Response('Pour épingler : POST /frise/<identifiant>\n', {
        status: 405,
        headers: ENTETES_TEXTE,
      })
    }
    const n = trouverNotice(c, cible)
    if (!n) return absent(cible)
    const { actif, total } = basculer(n.id, client)
    if (req.headers.get('accept')?.includes('application/json')) return json({ id: n.id, votes: total, actif })
    if (format === 'texte') return reponseTexte(req, texte.epingle(c, ctx(), n, actif))
    return redirection(`/frise#${n.id}`, 303) // formulaire du site sans JavaScript
  }

  // --- pages (GET / HEAD)
  if (segments.length === 0) {
    return format === 'texte'
      ? reponseTexte(req, texte.accueil(c, ctx()))
      : reponseHtml(html.accueil(c, base))
  }

  if (page === 'frise' && segments.length === 1) {
    return format === 'texte'
      ? reponseTexte(req, texte.frise(c, ctx()))
      : reponseHtml(html.frise(c, base, lireVotes(), mes, await chargerImages()))
  }

  if (page === 'frise' && segments.length === 2 && cible) {
    const n = trouverNotice(c, cible)
    if (!n) return absent(cible)
    return format === 'texte'
      ? reponseTexte(req, texte.notice(c, ctx(), n), 200, texte.animationDessin(n, ctx()))
      : reponseHtml(html.notice(c, base, lireVotes(), mes, n, await chargerImages()))
  }

  if (page === 'credits' && segments.length === 1) {
    const liste = await lireCredits()
    return format === 'texte'
      ? reponseTexte(req, texte.credits(liste, ctx()))
      : reponseHtml(html.credits(c, base, liste))
  }

  if (page === 'frise' && segments.length === 3 && cible && segments[2] === 'guide') {
    const n = trouverNotice(c, cible)
    const niveau = niveauDe(url.searchParams.get('niveau'))
    if (!n || !guide(n, niveau)) return absent(cible)
    return format === 'texte'
      ? reponseTexte(req, texte.pageGuide(ctx(), n, niveau))
      : reponseHtml(html.pageGuide(c, base, n, niveau))
  }

  if (page === 'comparer' && segments.length === 1) {
    return format === 'texte'
      ? reponseTexte(req, texte.comparer(c, ctx()))
      : reponseHtml(html.comparer(c, base))
  }

  if (page === 'ages' && segments.length === 1) {
    return format === 'texte'
      ? reponseTexte(req, texte.ages(c, ctx()))
      : reponseHtml(html.ages(c, base))
  }

  if (page === 'ages' && segments.length === 2 && cible) {
    const a = c.ages.find((x) => String(x.n) === cible)
    if (!a) return absent(cible)
    return format === 'texte'
      ? reponseTexte(req, texte.age(c, ctx(), a))
      : redirection(`/ages#age${a.n}`)
  }

  if (page === 'top' && segments.length === 1) {
    return format === 'texte' ? reponseTexte(req, texte.top(c, ctx())) : redirection('/frise')
  }

  return absent(chemin)
}

// Adresse du visiteur : derrière un proxy, X-Forwarded-For ; sinon celle donnée par le serveur.
export async function handle(req: Request, adresseServeur?: string): Promise<Response> {
  const adresse =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || adresseServeur || 'inconnu'
  try {
    return await route(req, adresse)
  } catch (err) {
    console.error(err)
    return new Response(`Erreur serveur : ${String(err)}\n`, { status: 500, headers: ENTETES_TEXTE })
  }
}
