// Version « terminal » : transforme les données (donnees.ts) en texte mis en page,
// 80 colonnes maximum, UTF-8, couleurs ANSI désactivables. Aucune balise HTML.
import { commandes, noticesDeLAge } from './donnees'
import type { Age, Contenu, Notice, Produit } from './donnees'
import { dessin, genreDe } from './dessins'
import type { Credit } from './images'
import { comparatif, guide, NIVEAUX } from './produit'
import type { Niveau } from './produit'

export type Ctx = { base: string; couleur: boolean; votes: Record<string, number> }

const LARGEUR = 78
const ESC = '\x1b['

// ---------------------------------------------------------------
// Couleurs : palette 256 couleurs (la plus largement rendue)
// ---------------------------------------------------------------
function style(actif: boolean) {
  const c = (code: string) => (s: string) => (actif ? `${ESC}${code}m${s}${ESC}0m` : s)
  const ages = [c('1;38;5;39'), c('1;38;5;135'), c('1;38;5;48')]
  const barresAge = [c('1;38;5;16;48;5;39'), c('1;38;5;231;48;5;129'), c('1;38;5;16;48;5;48')]
  return {
    gras: c('1'),
    pale: c('2'),
    barre: c('1;38;5;231;48;5;57'),
    lime: c('1;38;5;51'),
    deca: c('1;38;5;32'), // bleu Decathlon (#0082C3)
    barreDeca: c('1;38;5;231;48;5;32'),
    ok: c('1;38;5;114'),
    age: (n: number) => ages[Math.min(Math.max(n, 1), 3) - 1]!,
    ageBarre: (n: number) => barresAge[Math.min(Math.max(n, 1), 3) - 1]!,
    rgb: (r: number, g: number, b: number) => c(`38;5;${xterm(r, g, b)}`),
  }
}
type Style = ReturnType<typeof style>

function xterm(r: number, g: number, b: number): number {
  if (r === g && g === b) {
    if (r < 8) return 16
    if (r > 248) return 231
    return 232 + Math.round(((r - 8) / 247) * 23)
  }
  const k = (v: number) => Math.round((v / 255) * 5)
  return 16 + 36 * k(r) + 6 * k(g) + k(b)
}

// ---------------------------------------------------------------
// Outils de mise en page
// ---------------------------------------------------------------
const nu = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '')
const larg = (s: string) => [...nu(s)].length
const padFin = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - larg(s)))
const padDebut = (s: string, n: number) => ' '.repeat(Math.max(0, n - larg(s))) + s
const fr = (x: number | string) => String(x).replace('.', ',')
const etoiles = (n: number) => {
  const r = Math.max(0, Math.min(5, Math.round(n)))
  return '★'.repeat(r) + '☆'.repeat(5 - r)
}

function tronque(s: string, max: number): string {
  const t = [...s]
  return t.length <= max ? s : t.slice(0, max - 1).join('') + '…'
}

function resume(texte: string, max: number): string {
  const t = texte.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const coupe = t.slice(0, max)
  return coupe.slice(0, Math.max(coupe.lastIndexOf(' '), 20)).replace(/[ ,;:.]+$/, '') + '…'
}

function wrap(texte: string, largeur = LARGEUR, indent = '', suite = indent): string[] {
  const mots = texte.split(/\s+/).filter(Boolean)
  const lignes: string[] = []
  let cur = indent
  let vide = true
  for (const mot of mots) {
    if (!vide && [...cur].length + 1 + [...mot].length > largeur) {
      lignes.push(cur)
      cur = suite + mot
    } else {
      cur += (vide ? '' : ' ') + mot
    }
    vide = false
  }
  if (!vide) lignes.push(cur)
  return lignes
}

const section = (st: Style, titre: string) =>
  '  ' + st.gras(titre) + ' ' + st.pale('─'.repeat(Math.max(3, LARGEUR - 3 - larg(titre))))

const barreTitre = (st: Style, titre: string) => st.barre(padFin(' ' + titre, LARGEUR))

const sortie = (lignes: string[]) => lignes.join('\n') + '\n'

function barre(n: number, max: number, largeur: number): string {
  if (n <= 0 || max <= 0) return ''
  return '█'.repeat(Math.max(1, Math.round((n / max) * largeur)))
}

const MARQUEUR = { reel: '●', fiction: '○', produit: '◆' } as const
const LIBELLE = { reel: 'repère réel', fiction: 'fiction', produit: 'produit Decathlon' } as const
// Le ◆ des produits Decathlon est aux couleurs de la marque ; les autres suivent la couleur de leur âge
const marqueur = (n: Notice, st: Style) =>
  n.type === 'produit' ? st.deca(MARQUEUR.produit) : st.age(n.age)(MARQUEUR[n.type])
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const nbVotes = (ctx: Ctx, n: Notice) => ctx.votes[n.id] ?? 0

// ---------------------------------------------------------------
// Bandeau et mini-frise
// ---------------------------------------------------------------
const GLYPHES: Record<string, string[]> = {
  H: ['█   █', '█   █', '█████', '█   █', '█   █'],
  U: ['█   █', '█   █', '█   █', '█   █', ' ███ '],
  M: ['█     █', '██   ██', '█ █ █ █', '█  █  █', '█     █'],
  A: [' ███ ', '█   █', '█████', '█   █', '█   █'],
  N: ['█   █', '██  █', '█ █ █', '█  ██', '█   █'],
  I: ['███', ' █ ', ' █ ', ' █ ', '███'],
  T: ['█████', '  █  ', '  █  ', '  █  ', '  █  '],
  Y: ['█   █', ' █ █ ', '  █  ', '  █  ', '  █  '],
  '2': [' ███ ', '█   █', '   █ ', '  █  ', '█████'],
  '0': [' ███ ', '█   █', '█   █', '█   █', ' ███ '],
  '4': ['█   █', '█   █', '█████', '    █', '    █'],
  '6': [' ███ ', '█    ', '████ ', '█   █', ' ███ '],
}

function banniere(st: Style, nom: string): string[] {
  const lettres = [...nom.replace(/\s+/g, '')]
  const lignes: string[] = []
  for (let r = 0; r < 5; r++) {
    const brut = lettres.map((l) => GLYPHES[l]?.[r] ?? '     ').join(' ').trimEnd()
    lignes.push(degrade([brut], st, 0)[0]!)
  }
  return lignes
}

type Cellule = { ch: string; f: (s: string) => string }

function miniFrise(c: Contenu, st: Style, largeur = 72): string[] {
  const debut = c.ages[0]!.debut
  const fin = c.ages[c.ages.length - 1]!.fin
  const pos = (an: number) => Math.round(((an - debut) / (fin - debut)) * (largeur - 1))
  const id = (s: string) => s
  const vide = (): Cellule[] => Array.from({ length: largeur }, () => ({ ch: ' ', f: id }))
  const poser = (ligne: Cellule[], at: number, texte: string, f: (s: string) => string) => {
    ;[...texte].forEach((ch, i) => {
      if (at + i >= 0 && at + i < largeur) ligne[at + i] = { ch, f }
    })
  }
  // Regroupe les cellules voisines de même style : un seul code couleur par série
  const rendu = (ligne: Cellule[]) => {
    let fin = ligne.length
    while (fin > 0 && ligne[fin - 1]!.ch === ' ') fin--
    let out = ''
    for (let i = 0; i < fin; ) {
      let j = i
      let bloc = ''
      while (j < fin && ligne[j]!.f === ligne[i]!.f) bloc += ligne[j++]!.ch
      out += ligne[i]!.f(bloc)
      i = j
    }
    return '  ' + out
  }

  const annees = vide()
  poser(annees, 0, String(debut), st.pale)
  poser(annees, pos(2026) - 2, '2026', st.pale)
  poser(annees, largeur - 4, String(fin), st.pale)

  const axe = vide()
  for (let i = 0; i < largeur; i++) {
    const an = debut + (i / (largeur - 1)) * (fin - debut)
    const age = c.ages.find((a) => an >= a.debut && an < a.fin + 1) ?? c.ages[c.ages.length - 1]!
    axe[i] = { ch: '━', f: st.age(age.n) }
  }
  for (const n of c.notices) poser(axe, pos(n.annee), MARQUEUR[n.type], n.type === 'produit' ? st.deca : st.age(n.age))

  const noms = vide()
  for (const a of c.ages) poser(noms, pos(a.debut), a.titre, st.age(a.n))

  return [rendu(annees), rendu(axe), rendu(noms)]
}

const legende = (st: Style) =>
  '  ' + st.pale(`${MARQUEUR.reel} repère réel   ${MARQUEUR.fiction} fiction   `) + st.deca(MARQUEUR.produit) + st.pale(' produit Decathlon')

// ---------------------------------------------------------------
// Dessin des produits : dégradé bleu → violet → vert
// ---------------------------------------------------------------
const DEGRADE = [[0, 175, 255], [175, 0, 255], [0, 255, 135]] as const

function degrade(lignes: string[], st: Style, phase: number): string[] {
  const teinte = (x: number) => {
    // aller-retour dans la palette, pour que le décalage reste continu
    const u = (x / 71 + phase) % 2
    const p = (u > 1 ? 2 - u : u) * (DEGRADE.length - 1)
    const i = Math.min(Math.floor(p), DEGRADE.length - 2)
    const [r, g, b] = DEGRADE[i]!.map((v, k) => Math.round(v + (DEGRADE[i + 1]![k]! - v) * (p - i)))
    return st.rgb(r!, g!, b!)
  }
  return lignes.map((l) => {
    // un seul code couleur par tranche de 4 colonnes
    const car = [...l]
    let out = '   '
    for (let x = 0; x < car.length; x += 3) out += teinte(x)(car.slice(x, x + 3).join(''))
    return out
  })
}

// Images successives pour ?anim : les couleurs glissent et les roues tournent.
// La dernière est identique au dessin fixe.
export function animationDessin(n: Notice, ctx: Ctx): string[][] {
  const genre = n.produit ? genreDe(n.titre) : null
  if (!genre || !ctx.couleur) return []
  const st = style(true)
  const total = 20
  return Array.from({ length: total + 1 }, (_, i) =>
    degrade(dessin(genre, ((i % total) / total) * Math.PI * 4), st, ((i % total) / total) * 2),
  )
}

function tableau(st: Style, entetes: string[], lignes: string[][]): string[] {
  const n = entetes.length
  const premiere = 14
  const autre = Math.floor((LARGEUR - 2 - premiere - (n * 3 + 1)) / Math.max(1, n - 1))
  const w = entetes.map((_, i) => (i === 0 ? premiere : autre))
  const trait = (g: string, m: string, d: string) => '  ' + st.age(2)(g + w.map((x) => '─'.repeat(x + 2)).join(m) + d)
  const rangee = (cells: string[], f: (s: string) => string) =>
    '  ' + st.age(2)('│') + cells.map((c, i) => ' ' + f(padFin(tronque(c, w[i]!), w[i]!)) + ' ').join(st.age(2)('│')) + st.age(2)('│')
  return [
    trait('┌', '┬', '┐'),
    rangee(entetes, st.lime),
    trait('├', '┼', '┤'),
    ...lignes.map((l) => rangee(l, (x) => x)),
    trait('└', '┴', '┘'),
  ]
}

export function comparer(c: Contenu, ctx: Ctx): string {
  const st = style(ctx.couleur)
  const t = comparatif(c.notices)
  const L = [barreTitre(st, 'COMPARATIF DECATHLON'), '', ...tableau(st, t.entetes, t.lignes), '']
  for (const n of c.notices.filter((x) => x.produit)) {
    L.push('  ' + st.lime(`curl -sL ${ctx.base}/frise/${n.id}/guide`))
  }
  L.push('  ' + st.pale('Accueil : ') + st.lime(`curl -sL ${ctx.base}`))
  return sortie(L)
}

export function pageGuide(ctx: Ctx, n: Notice, niveau: Niveau): string {
  const st = style(ctx.couleur)
  const g = guide(n, niveau)!
  const L = [st.barreDeca(padFin(` GUIDE ${g.profil.toUpperCase()} · ${NIVEAUX[niveau]}`, LARGEUR)), '']
  L.push(...wrap(n.titre, LARGEUR, '  ').map(st.gras), '', ...wrap(g.intro, LARGEUR, '  '))
  for (const b of g.blocs) {
    L.push('', section(st, b.titre.toUpperCase()), '')
    for (const [cle, valeur] of b.lignes) {
      L.push('  ' + st.age(2)('▸ ') + st.lime(cle), ...wrap(valeur, LARGEUR, '    '))
    }
  }
  L.push('', section(st, 'CHANGER DE NIVEAU'), '')
  for (const k of Object.keys(NIVEAUX)) L.push('  ' + st.lime(`curl -sL "${ctx.base}/frise/${n.id}/guide?niveau=${k}"`))
  L.push('', '  ' + st.pale('Fiche : ') + st.lime(`curl -sL ${ctx.base}/frise/${n.id}`))
  L.push('  ' + st.pale('Comparer : ') + st.lime(`curl -sL ${ctx.base}/comparer`))
  return sortie(L)
}

// ---------------------------------------------------------------
// Écrans
// ---------------------------------------------------------------
export function accueil(c: Contenu, ctx: Ctx): string {
  const st = style(ctx.couleur)
  const total = Object.values(ctx.votes).reduce((a, b) => a + b, 0)
  const L: string[] = ['', ...banniere(st, c.site.nom), '']
  L.push('  ' + st.gras(c.site.accroche), '  ' + st.pale(c.site.sousTitre), '')
  L.push(...miniFrise(c, st), legende(st), '')
  L.push(...c.site.propos.map((l) => '  ' + l), '')
  L.push(section(st, 'COMMANDES'), '')
  for (const { cmd, desc } of commandes(ctx.base, c)) {
    L.push('  ' + st.lime(cmd), '    ' + st.pale(desc))
  }
  L.push('', section(st, 'OPTIONS'), '')
  L.push('  ' + st.pale('?plain sans couleurs · ?anim apparition animée · ?format=html version web'))
  L.push(
    '',
    '  ' + st.pale(`${pluriel(c.notices.length, 'repère')} · ${pluriel(c.ages.length, 'âge')} · ${pluriel(total, 'épingle')}`),
    ...wrap('Même application, mêmes données : un navigateur ouvrant cette adresse y voit le site.', LARGEUR, '  ').map(st.pale),
  )
  return sortie(L)
}

function lignesRepere(n: Notice, ctx: Ctx, st: Style): string {
  const v = nbVotes(ctx, n)
  const etoile = v > 0 ? st.ok(`★ ${padDebut(String(v), 3)}`) : st.pale('★   0')
  return (
    '  ' +
    st.age(n.age)(`${n.annee} `) +
    marqueur(n, st) +
    ' ' +
    padFin(tronque(n.titre, 34), 34) +
    ' ' +
    st.pale(padFin(n.id, 18)) +
    ' ' +
    etoile
  )
}

function enteteAge(a: Age, st: Style): string {
  const titre = ` ÂGE ${a.n} · ${a.debut} – ${a.fin} · ${a.titre} `
  return '  ' + st.age(a.n)('━━') + st.ageBarre(a.n)(titre) + st.age(a.n)('━'.repeat(Math.max(3, LARGEUR - 4 - larg(titre))))
}

export function frise(c: Contenu, ctx: Ctx): string {
  const st = style(ctx.couleur)
  const L: string[] = [barreTitre(st, `LA FRISE ${c.ages[0]!.debut} – ${c.ages[c.ages.length - 1]!.fin}`), '']
  L.push(...miniFrise(c, st), legende(st), '')
  for (const a of c.ages) {
    L.push(enteteAge(a, st))
    for (const n of noticesDeLAge(c, a.n)) L.push(lignesRepere(n, ctx, st))
    L.push('')
  }
  const exemple = c.notices.find((n) => n.type === 'produit') ?? c.notices[0]!
  L.push(section(st, 'ET MAINTENANT'), '')
  L.push('  ' + st.lime(`curl -sL ${ctx.base}/frise/${exemple.id}`), '    ' + st.pale('Lire une notice en détail (identifiant = colonne du milieu)'))
  L.push('  ' + st.lime(`curl -sL -X POST ${ctx.base}/frise/${exemple.id}`), '    ' + st.pale('L’épingler (ou la retirer) : ★ change ici et sur le site'))
  return sortie(L)
}

function fiche(p: Produit, st: Style): string[] {
  const L: string[] = []
  const meta = [
    p.brandLabel && `Marque : ${p.brandLabel}`,
    p.natureLabel && `Type : ${p.natureLabel}`,
    p.communicationWeight && `Poids : ${fr(p.communicationWeight)}`,
  ].filter(Boolean) as string[]
  L.push(section(st, 'FICHE PRODUIT'), '')
  if (meta.length) L.push(...wrap(meta.join('  ·  '), LARGEUR, '  '))
  if (p.reviews) {
    L.push('  ' + st.age(2)(etoiles(p.reviews.notation)) + ` ${fr(p.reviews.notation)}/5 · ${p.reviews.count} avis Decathlon`)
  }
  if (p.sports?.length) {
    const noms = p.sports.map((s) => s.sportLabel)
    const reste = noms.length > 6 ? ` (+${noms.length - 6})` : ''
    L.push(...wrap(`Sports : ${noms.slice(0, 6).join(', ')}${reste}`, LARGEUR, '  ').map(st.pale))
  }
  if (p.designedFor) L.push('', ...wrap('Pour qui ? ' + resume(p.designedFor, 260), LARGEUR, '  '))

  if (p.productBenefits?.length) {
    L.push('', section(st, 'CARACTÉRISTIQUES'), '')
    for (const b of p.productBenefits) {
      L.push('  ' + st.gras(tronque(b.productBenefitLabel, 74)))
      L.push(...wrap(b.productBenefitValue, LARGEUR, '    '))
    }
  }

  const couleurs = (p.availableColors ?? []).flatMap((x) => x.values)
  if (couleurs.length) {
    L.push('', section(st, 'COLORIS'), '')
    let ligne = ''
    for (const col of couleurs) {
      const m = /^#?([0-9a-f]{6})$/i.exec(col.hexa ?? '')
      const [r, g, b] = m ? [0, 2, 4].map((i) => parseInt(m[1]!.slice(i, i + 2), 16)) : [128, 128, 128]
      const bloc = st.rgb(r!, g!, b!)('██') + ' ' + col.label
      if (larg(ligne) + 2 + larg(bloc) > LARGEUR) {
        L.push(ligne)
        ligne = ''
      }
      ligne += '  ' + bloc
    }
    L.push(ligne)
  }

  if (p.careInstructions?.length) {
    L.push('', section(st, 'ENTRETIEN'), '')
    for (const i of p.careInstructions) L.push(...wrap(i.name, LARGEUR, '  · ', '    '))
  }

  const garantie = (p.guarantee ?? '').replace(/^\s*\d+\s*\n/, '').replace(/^\d+$/, '').trim()
  if (garantie || p.usageRestriction) {
    L.push('', section(st, 'À SAVOIR'), '')
    if (garantie) L.push(...wrap((/^garantie/i.test(garantie) ? '' : 'Garantie : ') + garantie, LARGEUR, '  ', '    '))
    if (p.usageRestriction) L.push(...wrap('Limite d’usage : ' + p.usageRestriction, LARGEUR, '  ', '    '))
  }

  const clim = p.climateImpactKgCO2e
  if (clim?.total) {
    const kg = (k: string) => fr(Math.round(Number(clim[k] ?? 0) * 100) / 100)
    L.push('', section(st, 'IMPACT CLIMAT'), '')
    L.push(`  ${kg('total')} kg CO2e au total`)
    L.push('  ' + st.pale(`production ${kg('production')} · transport ${kg('transport')} · usage ${kg('use')} · fin de vie ${kg('endOfLife')}`))
  }
  return L
}

export function notice(c: Contenu, ctx: Ctx, n: Notice): string {
  const st = style(ctx.couleur)
  const age = c.ages.find((a) => a.n === n.age)!
  const titreBarre = `${n.annee} · ${LIBELLE[n.type].toUpperCase()}`
  const L: string[] = [n.type === 'produit' ? st.barreDeca(padFin(' ' + titreBarre, LARGEUR)) : barreTitre(st, titreBarre), '']
  L.push(...wrap(n.titre, LARGEUR, '  ').map(st.gras))
  const genre = n.produit ? genreDe(n.titre) : null
  if (genre) L.push('', ...degrade(dessin(genre), st, 0), '')
  L.push('  ' + marqueur(n, st) + st.age(n.age)(` Âge ${age.n} — ${age.titre} (${age.debut} – ${age.fin})`), '')
  L.push(...wrap(n.texte, LARGEUR, '  '))
  if (n.source) L.push('', ...wrap('Source : ' + n.source, LARGEUR, '  ').map(st.pale))
  if (n.produit) {
    const g = guide(n, 'debutant')
    if (g) {
      const p = n.produit
      const faits: string[][] =
        g.profil === 'technique'
          ? (p.productBenefits ?? []).slice(0, 5).map((b) => [b.productBenefitLabel, b.productBenefitValue])
          : [['Lot', '3 paires'], ['Usage', 'Sports de raquette'], ['Entretien', '40 °C au maximum']]
      L.push('', section(st, g.profil === 'technique' ? 'FICHE TECHNIQUE' : 'EN BREF'), '', ...tableau(st, ['Critère', 'Valeur'], faits))
      L.push('', '  ' + st.pale('Guide (taille, accessoires, durée de vie) :'), '  ' + st.lime(`curl -sL ${ctx.base}/frise/${n.id}/guide`))
    }
    // le produit simple reste court ; le détail complet est réservé au produit technique
    if (g?.profil !== 'simple') L.push('', ...fiche(n.produit, st))
  }
  const v = nbVotes(ctx, n)
  L.push('', section(st, 'ÉPINGLES'), '')
  L.push('  ' + st.ok(`★ ${pluriel(v, 'épingle')}`))
  L.push('  ' + st.lime(`curl -sL -X POST ${ctx.base}/frise/${n.id}`), '    ' + st.pale('Épingler ou retirer votre épingle (visible aussi sur le site)'))
  const i = c.notices.findIndex((x) => x.id === n.id)
  const prec = c.notices[i - 1]
  const suiv = c.notices[i + 1]
  L.push('', section(st, 'NAVIGUER'), '')
  if (genre) L.push('  ' + st.pale('▶  ') + st.lime(`curl -sLN "${ctx.base}/frise/${n.id}?anim"`))
  if (prec) L.push('  ' + st.pale('←  ') + st.lime(`curl -sL ${ctx.base}/frise/${prec.id}`))
  if (suiv) L.push('  ' + st.pale('→  ') + st.lime(`curl -sL ${ctx.base}/frise/${suiv.id}`))
  L.push('  ' + st.pale('↑  ') + st.lime(`curl -sL ${ctx.base}/frise`))
  return sortie(L)
}

function blocAge(c: Contenu, ctx: Ctx, a: Age, st: Style, detail: boolean): string[] {
  const nb = noticesDeLAge(c, a.n).length
  const L: string[] = [st.ageBarre(a.n)(padFin(` ÂGE ${a.n} SUR ${c.ages.length}  ·  ${a.debut} – ${a.fin}`, LARGEUR)), '']
  L.push('  ' + st.age(a.n)(st.gras(a.titre.toUpperCase())), '')
  L.push(...wrap(a.accroche, LARGEUR, '  ').map(st.gras), '')
  L.push(...wrap(a.texte, LARGEUR, '  '), '')
  L.push(...wrap(`Objet emblématique : ${a.objet.titre}. ${a.objet.texte}`, LARGEUR, '  ', '    '), '')
  for (const p of a.points) L.push('  · ' + p)
  L.push('')
  if (!detail) {
    L.push('  ' + st.lime(`curl -sL ${ctx.base}/ages/${a.n}`) + st.pale(`   (${pluriel(nb, 'notice')})`))
  }
  return L
}

export function ages(c: Contenu, ctx: Ctx): string {
  const st = style(ctx.couleur)
  const L: string[] = [barreTitre(st, 'LES TROIS ÂGES'), '']
  L.push(...wrap('Que fait-on des machines que l’on construit ? Chaque âge répond à sa manière.', LARGEUR, '  '), '')
  for (const a of c.ages) L.push(...blocAge(c, ctx, a, st, false), '')
  return sortie(L)
}

export function age(c: Contenu, ctx: Ctx, a: Age): string {
  const st = style(ctx.couleur)
  const L: string[] = [...blocAge(c, ctx, a, st, true), section(st, 'LES REPÈRES DE CET ÂGE'), '']
  for (const n of noticesDeLAge(c, a.n)) L.push(lignesRepere(n, ctx, st))
  L.push('', '  ' + st.pale('Détail : ') + st.lime(`curl -sL ${ctx.base}/frise/[identifiant]`))
  const suiv = c.ages.find((x) => x.n === a.n + 1)
  if (suiv) L.push('  ' + st.pale('→  ') + st.lime(`curl -sL ${ctx.base}/ages/${suiv.n}`))
  return sortie(L)
}

export function top(c: Contenu, ctx: Ctx): string {
  const st = style(ctx.couleur)
  const L: string[] = [barreTitre(st, 'LES REPÈRES LES PLUS ÉPINGLÉS'), '']
  const classes = [...c.notices].filter((n) => nbVotes(ctx, n) > 0).sort((a, b) => nbVotes(ctx, b) - nbVotes(ctx, a))
  if (classes.length === 0) {
    const ex = c.notices.find((n) => n.id === 'alphago') ?? c.notices[0]!
    L.push('  Aucune épingle pour l’instant. Soyez le premier :', '')
    L.push('  ' + st.lime(`curl -sL -X POST ${ctx.base}/frise/${ex.id}`))
    return sortie(L)
  }
  const max = nbVotes(ctx, classes[0]!)
  classes.slice(0, 10).forEach((n, i) => {
    L.push(
      `  ${padDebut(String(i + 1), 2)}  ` + st.age(n.age)(padFin(barre(nbVotes(ctx, n), max, 26), 26)) + ' ' + padDebut(String(nbVotes(ctx, n)), 3) + '  ' + tronque(n.titre, 36),
    )
  })
  L.push('', section(st, 'PAR ÂGE'), '')
  const parAge = c.ages.map((a) => noticesDeLAge(c, a.n).reduce((s, n) => s + nbVotes(ctx, n), 0))
  const maxAge = Math.max(...parAge, 1)
  c.ages.forEach((a, i) => {
    L.push('  ' + st.age(a.n)(padFin(a.titre, 14) + padFin(barre(parAge[i]!, maxAge, 30), 30)) + ' ' + parAge[i])
  })
  L.push('', '  ' + st.pale('Épingler : ') + st.lime(`curl -sL -X POST ${ctx.base}/frise/[identifiant]`))
  return sortie(L)
}

export function epingle(c: Contenu, ctx: Ctx, n: Notice, actif: boolean): string {
  const st = style(ctx.couleur)
  const v = nbVotes(ctx, n)
  const max = Math.max(1, ...c.notices.map((x) => nbVotes(ctx, x)))
  const interieur = LARGEUR - 6
  const ligne = (s: string) => '  │ ' + padFin(s, interieur) + ' │'
  const L: string[] = ['']
  L.push('  ┌' + '─'.repeat(interieur + 2) + '┐')
  L.push(ligne(actif ? st.ok('★ Repère épinglé !') : st.pale('☆ Épingle retirée.')))
  L.push(ligne(tronque(n.titre, interieur)))
  L.push(ligne(st.age(n.age)(barre(v, max, 40)) + ` ${pluriel(v, 'épingle')}`))
  L.push('  └' + '─'.repeat(interieur + 2) + '┘', '')
  L.push('  ' + st.pale('Visible aussi sur le site : ') + `${ctx.base}/frise#${n.id}`)
  L.push('  ' + st.pale('Classement : ') + st.lime(`curl -sL ${ctx.base}/top`))
  L.push('  ' + st.pale(actif ? 'Même commande = retirer votre épingle (interrupteur).' : 'Même commande = épingler à nouveau (interrupteur).'))
  return sortie(L)
}

export function credits(liste: Credit[], ctx: Ctx): string {
  const st = style(ctx.couleur)
  const L: string[] = [barreTitre(st, 'CRÉDITS IMAGES'), '']
  for (const i of liste) {
    L.push(...wrap(`${i.year} · ${i.title}`, LARGEUR, '  ').map(st.gras))
    L.push(...wrap(`${i.credit} · ${i.license}`, LARGEUR, '    ').map(st.pale))
  }
  L.push('', '  Visuels Decathlon / Van Rysel : usage limité au cadre du défi.')
  L.push('  ' + st.pale('Liens vers les sources (version web) :'), '  ' + st.lime(`${ctx.base}/credits`))
  return sortie(L)
}

export function introuvable(c: Contenu, ctx: Ctx, quoi: string): string {
  const st = style(ctx.couleur)
  const L: string[] = ['', '  ' + st.gras(`404 · « ${tronque(quoi, 40)} » n’existe pas.`), '']
  L.push('  Identifiants disponibles (curl -sL ' + ctx.base + '/frise/[id]) :')
  L.push(...wrap(c.notices.map((n) => n.id).join(', '), LARGEUR, '    '), '')
  L.push('  ' + st.pale('Accueil : ') + st.lime(`curl -sL ${ctx.base}`))
  return sortie(L)
}
