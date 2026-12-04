// Version "terminal" du site : texte brut + couleurs ANSI, pour `curl`.
// Ce fichier ne dépend de rien (ni Bun, ni navigateur) : il transforme
// des données produit en chaîne de caractères, sur 80 colonnes maximum.

export type Produit = {
  webLabel: string
  brandLabel: string
  natureLabel?: string
  catchline: string
  designedFor?: string | null
  communicationWeight?: string | null
  usageRestriction?: string | null
  guarantee?: string | null
  maintenanceAdv?: string | null
  storageAdv?: string | null
  labTests?: string | null
  reviews?: { notation: number; count: number }
  sports?: { sportLabel: string }[]
  careSymbols?: { careSymbolLabel: string }[]
  climateImpactKgCO2e?: Record<string, string> | null
  availableColors: { values: { id: string; label: string; hexa: string }[] }[]
  productBenefits: {
    productBenefitId: string
    productBenefitLabel: string
    productBenefitValue: string
  }[]
  functionalities?: { functionalityTitle: string; functionalityValue: string }[]
  careInstructions: { id: string; name: string }[]
}

export type Fiche = { id: string; produit: Produit }

export type Vote = { note: number; commentaire: string; date: string }

// Statistiques d'avis : notes officielles Decathlon + votes reçus (curl ou web)
export type AvisStats = {
  officiel?: { notation: number; count: number }
  repartition: number[] // repartition[0] = nombre de 1★ … repartition[4] = nombre de 5★
  nbVotes: number
  moyenneVotes: number | null
  moyenne: number | null // moyenne globale (officiel + votes)
  total: number // nombre d'avis global
  derniers: Vote[] // du plus récent au plus ancien
}

const LARGEUR = 78 // 2 colonnes de marge sous les 80 demandées

// ---------------------------------------------------------------
// 1. Qui demande ? Terminal ou navigateur ?
// ---------------------------------------------------------------
export function formatDemande(req: Request): 'texte' | 'html' {
  // Forçage manuel, pratique pour tester : ?format=text ou ?format=html
  const forcage = new URL(req.url).searchParams.get('format')
  if (forcage === 'text' || forcage === 'texte') return 'texte'
  if (forcage === 'html') return 'html'

  const ua = req.headers.get('user-agent') ?? ''
  const accept = req.headers.get('accept') ?? ''

  // curl envoie "User-Agent: curl/8.x", wget "Wget/1.x", etc.
  if (/^(curl|wget|httpie|xh|lwp|libwww|python-requests|go-http-client|powershell)/i.test(ua)) {
    return 'texte'
  }
  // Un navigateur annonce "Mozilla" et accepte text/html. Sinon : outil en ligne de commande.
  if (!ua.includes('Mozilla') && !accept.includes('text/html')) return 'texte'

  return 'html'
}

// ---------------------------------------------------------------
// 2. Couleurs ANSI (désactivables avec ?plain)
// ---------------------------------------------------------------
function style(actif: boolean) {
  const code = (c: string) => (s: string) => (actif ? `\x1b[${c}m${s}\x1b[0m` : s)
  return {
    gras: code('1'),
    discret: code('2'),
    accent: code('1;38;5;45'),
    jaune: code('33'),
    rouge: code('31'),
    vert: code('32'),
    magenta: code('38;5;213'),
    orange: code('38;5;214'),
    teinte: (n: number, s: string) => (actif ? `\x1b[38;5;${n}m${s}\x1b[0m` : s),
  }
}
type Style = ReturnType<typeof style>

// ---------------------------------------------------------------
// 3. Petits outils de mise en forme
// ---------------------------------------------------------------
const ANSI = /\x1b\[[0-9;]*m/g

// Largeur réellement affichée (les codes couleur ne comptent pas)
function vis(s: string): number {
  return [...s.replace(ANSI, '')].length
}

function pad(s: string, n: number): string {
  return s + ' '.repeat(Math.max(0, n - vis(s)))
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function enveloppe(texte: string, indent = '', largeur = LARGEUR): string[] {
  const lignes: string[] = []
  for (const paragraphe of texte.split(/\n+/)) {
    let ligne = ''
    for (const mot of paragraphe.split(/\s+/).filter(Boolean)) {
      if (ligne && (ligne + ' ' + mot).length > largeur - indent.length) {
        lignes.push(indent + ligne)
        ligne = mot
      } else {
        ligne = ligne ? `${ligne} ${mot}` : mot
      }
    }
    if (ligne) lignes.push(indent + ligne)
  }
  return lignes
}

const ENTITES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  rsquo: '’',
  lsquo: '‘',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  deg: '°',
}

// Retire les balises HTML en gardant les sauts de paragraphe
function retirerHtml(s: string): string {
  return s
    .replace(/<\s*(br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#(\d+)|(\w+));/g, (tout, num?: string, nom?: string) =>
      num ? String.fromCodePoint(Number(num)) : (ENTITES[nom ?? ''] ?? tout),
    )
    .replace(/[ \t\r\f\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

function tronquer(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s
}

function nom(p: Produit): string {
  return cap(p.natureLabel ?? p.webLabel)
}

// "11.3 kg" → "11,3 kg" ; "0.112 kg" → "112 g"
function poids(p: Produit): string | null {
  const m = /^\s*([\d.,]+)\s*kg\s*$/i.exec(p.communicationWeight ?? '')
  if (!m) return p.communicationWeight ? p.communicationWeight : null
  const kg = Number(m[1]!.replace(',', '.'))
  if (!Number.isFinite(kg)) return p.communicationWeight ?? null
  return kg < 1 ? `${Math.round(kg * 1000)} g` : `${String(kg).replace('.', ',')} kg`
}

// "2\nGarantie à vie pour le cadre…" → "2 ans · Garantie à vie pour le cadre…"
function garantie(p: Produit): string | null {
  const brut = (p.guarantee ?? '').trim()
  if (!brut) return null
  const [premiere = '', ...reste] = brut.split('\n')
  const detail = reste.join(' ').trim()
  if (/^\d+$/.test(premiere.trim())) {
    const n = Number(premiere)
    return `${n} ${n > 1 ? 'ans' : 'an'}${detail ? ` · ${detail}` : ''}`
  }
  return brut.replace(/\s*\n\s*/g, ' ')
}

function note(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',')
}

function noteSur5(n: number): string {
  return `${note(n)}/5`
}

// Barre horizontale pleine/vide
function barre(ratio: number, largeur: number, s: Style, plein = 'jaune'): string {
  const n = Math.max(0, Math.min(largeur, Math.round(ratio * largeur)))
  const couleur = plein === 'vert' ? s.vert : plein === 'accent' ? s.accent : s.jaune
  return couleur('█'.repeat(n)) + s.discret('░'.repeat(largeur - n))
}

// Deux colonnes côte à côte (dessin à gauche, texte à droite)
function colonnes(gauche: string[], droite: string[], largeurGauche: number): string[] {
  const n = Math.max(gauche.length, droite.length)
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    out.push(`${pad(gauche[i] ?? '', largeurGauche)}${droite[i] ?? ''}`.trimEnd())
  }
  return out
}

function bandeau(s: Style, titre: string, sousTitre: string): string[] {
  const l = LARGEUR - 2
  const ligne = (texte: string, f: (x: string) => string) =>
    s.accent('│') + f(pad(` ${texte}`, l)) + s.accent('│')
  return [
    s.accent('╭' + '─'.repeat(l) + '╮'),
    ligne(titre, s.gras),
    ligne(sousTitre, s.discret),
    s.accent('╰' + '─'.repeat(l) + '╯'),
  ]
}

function titre(s: Style, libelle: string): string[] {
  return ['', s.accent(libelle), s.discret('─'.repeat(vis(libelle)))]
}

function etoiles(r: Produit['reviews'], s: Style): string {
  if (!r) return ''
  const n = Math.max(0, Math.min(5, Math.round(r.notation)))
  return `${s.jaune('★'.repeat(n) + '☆'.repeat(5 - n))} ${noteSur5(r.notation)} ${s.discret(`(${r.count} avis)`)}`
}

function etoilesNote(valeur: number, s: Style): string {
  const n = Math.max(0, Math.min(5, Math.round(valeur)))
  return s.jaune('★'.repeat(n) + '☆'.repeat(5 - n))
}

// Un carré de la vraie couleur du produit (truecolor), sinon un simple rond
function pastille(hex: string, actif: boolean): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!actif || !m) return '●'
  const n = parseInt(m[1]!, 16)
  return `\x1b[48;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m   \x1b[0m`
}

// Une commande à copier, avec sa description. Si ça ne tient pas sur la
// même ligne (URL longue), la description passe dessous.
function commande(s: Style, cmd: string, desc: string, colonne: number): string[] {
  const gauche = `  ${s.vert('$')} ${s.gras(cmd)}`
  const larg = 4 + vis(cmd)
  if (larg + 2 <= colonne && colonne + vis(desc) <= LARGEUR) {
    return [pad(gauche, colonne) + s.discret(desc)]
  }
  return [gauche, `    ${s.discret('↳ ' + desc)}`]
}

// Tableau à bordures
function tableau(s: Style, entetes: string[], lignes: string[][], largeurs: number[]): string[] {
  const trait = (g: string, m: string, d: string) =>
    s.discret(g + largeurs.map((w) => '─'.repeat(w + 2)).join(m) + d)
  const rangee = (cellules: string[], f: (x: string) => string) =>
    s.discret('│') +
    cellules
      .map((c, i) => ` ${f(pad(tronquer(c, largeurs[i]!), largeurs[i]!))} `)
      .join(s.discret('│')) +
    s.discret('│')
  return [
    trait('┌', '┬', '┐'),
    rangee(entetes, s.accent),
    trait('├', '┼', '┤'),
    ...lignes.map((l) => rangee(l, (x) => x)),
    trait('└', '┴', '┘'),
  ]
}

// Cadre simple autour de lignes de texte
function cadre(s: Style, lignes: string[]): string[] {
  const l = LARGEUR - 2
  return [
    s.discret('╭' + '─'.repeat(l) + '╮'),
    ...lignes.map((x) => s.discret('│') + pad(` ${x}`, l) + s.discret('│')),
    s.discret('╰' + '─'.repeat(l) + '╯'),
  ]
}

// ---------------------------------------------------------------
// 4. Dessins ASCII
// ---------------------------------------------------------------
const CAMELEON = [
  String.raw`            .-""""-.`,
  String.raw`        _.-'  .--.  '-._`,
  String.raw`      .'    .'(o )'.    '.__`,
  String.raw`     /  .-. '.  '-' .'  .-.  '-.`,
  String.raw`    |  (   )  '-..-'  (   )     \ `,
  String.raw`     \  '-' .-""""""-. '-'  .--. |`,
  String.raw`      '-.__.'  _.--._ '.__.'(__)/`,
  String.raw`         '-.__/ /  \ \__.-'--'`,
  String.raw`              '-'  '-'`,
]

const DESSIN_VELO = [
  String.raw`      ,__o`,
  String.raw`    _-\_<,`,
  String.raw`   (*)/'(*)`,
]

const DESSIN_CHAUSSETTE = [
  String.raw`   ┌──────┐`,
  String.raw`   │▒▒▒▒▒▒│`,
  String.raw`   │      │`,
  String.raw`   │      │`,
  String.raw`   │      └──╮`,
  String.raw`   ╰────────╯`,
]

const DESSIN_GENERIQUE = [
  String.raw`   .-------.`,
  String.raw`  /  ★ ★ ★  \ `,
  String.raw`  \_________/`,
]

function dessinPour(p: Produit): string[] {
  const n = `${p.natureLabel ?? ''} ${p.webLabel}`.toLowerCase()
  if (/v[ée]lo|bike|vtt/.test(n)) return DESSIN_VELO
  if (/chaussette|sock/.test(n)) return DESSIN_CHAUSSETTE
  return DESSIN_GENERIQUE
}

// Dégradé "caméléon" : la couleur change de ligne en ligne
function colorier(lignes: string[], palette: number[], s: Style): string[] {
  return lignes.map((l, i) => s.teinte(palette[i % palette.length]!, l))
}

const VERTS = [46, 47, 48, 49, 43, 44, 45, 39]

// ---------------------------------------------------------------
// 5. Les pages
// ---------------------------------------------------------------
export function texteAccueil(fiches: Fiche[], base: string, couleur: boolean): string {
  const s = style(couleur)
  const out: string[] = [
    '',
    ...bandeau(s, 'DESCRIPTION PRODUIT CAMÉLÉON', "Équipe 42 · La Nuit de l'Info 2026 · défi Decathlon"),
    '',
    ...colorier(CAMELEON, VERTS, s),
    '',
    // Le propos, en trois lignes
    s.gras('  Une description produit caméléon : la fiche change de peau selon le produit.'),
    '  Mêmes données Decathlon, deux écrans : ce terminal et le site web.',
    '  Note un produit avec curl : ta note apparaît des deux côtés, aussitôt.',
  ]

  if (fiches.length === 0) {
    out.push('', s.rouge('Aucun produit pour le moment (dossier data/ vide).'), '')
    return out.join('\n')
  }

  out.push(...titre(s, 'PRODUITS'))
  for (const { produit } of fiches) {
    out.push(`  ${s.accent('●')} ${s.gras(tronquer(produit.webLabel, 70))}`)
    out.push(`    ${s.discret(produit.brandLabel)}  ${etoiles(produit.reviews, s)}`)
  }

  const col = Math.min(
    52,
    Math.max(...fiches.map((f) => 4 + `curl ${base}/${f.id}`.length)) + 2,
  )
  const ex = fiches[0]!.id

  out.push(...titre(s, 'COMMANDES'))
  for (const { id, produit } of fiches) {
    out.push(...commande(s, `curl ${base}/${id}`, `fiche · ${nom(produit)}`, col))
  }
  out.push('')
  out.push(`  ${s.discret(`Pour chaque produit (exemple avec ${ex}) :`)}`)
  const c2 = Math.min(
    52,
    Math.max(`curl -d note=5 ${base}/${ex}/avis`.length + 6, `curl ${base}/${ex}/entretien`.length + 6),
  )
  out.push(...commande(s, `curl ${base}/${ex}/details`, 'points forts', c2))
  out.push(...commande(s, `curl ${base}/${ex}/entretien`, 'entretien, garantie', c2))
  out.push(...commande(s, `curl ${base}/${ex}/avis`, 'avis et votes', c2))
  out.push(
    ...commande(s, `curl -d note=5 ${base}/${ex}/avis`, `${s.orange('★')} donne ta note (1 à 5)`, c2),
  )
  out.push('')
  out.push(...commande(s, `curl ${base}/comparer`, 'comparatif des produits', c2))
  out.push(...commande(s, `curl ${base}`, 'cet accueil', c2))

  out.push(
    '',
    s.discret('  Astuces : | less -R pour défiler · ?plain sans couleurs · ?anim en direct'),
    '',
  )
  return out.join('\n')
}

function navigation(s: Style, id: string, base: string, sauf: string): string[] {
  const out = [...titre(s, 'SUITE')]
  const cmds: [string, string, string][] = [
    ['', 'fiche', ''],
    ['/details', 'points forts', 'details'],
    ['/entretien', 'entretien, garantie', 'entretien'],
    ['/avis', 'avis et votes', 'avis'],
  ]
  const col = 46
  for (const [chemin, desc, cle] of cmds) {
    if (cle === sauf || (cle === '' && sauf === '')) continue
    out.push(...commande(s, `curl ${base}/${id}${chemin}`, desc, col))
  }
  out.push(...commande(s, `curl -d note=5 ${base}/${id}/avis`, `${s.orange('★')} donne ta note`, col))
  out.push(...commande(s, `curl ${base}`, '← accueil', col))
  out.push('')
  return out
}

export function texteProduit(
  { id, produit: p }: Fiche,
  base: string,
  couleur: boolean,
  avis: AvisStats,
): string {
  const s = style(couleur)
  const out: string[] = ['', ...bandeau(s, nom(p).toUpperCase(), `${p.brandLabel} · fiche produit`), '']

  const entete = [
    s.discret(p.brandLabel),
    ...enveloppe(p.webLabel, '', LARGEUR - 18).map((l) => s.gras(l)),
    avis.moyenne !== null
      ? `${etoilesNote(avis.moyenne, s)} ${noteSur5(avis.moyenne)} ${s.discret(`(${avis.total} avis)`)}`
      : etoiles(p.reviews, s),
  ]
  out.push(...colonnes(colorier(dessinPour(p), VERTS, s), entete, 18))
  out.push('', ...enveloppe(p.catchline, '  '))

  if (p.designedFor) {
    out.push(...titre(s, 'POUR QUI ?'), ...enveloppe(retirerHtml(p.designedFor), '  '))
  }

  // En chiffres
  const faits: [string, string][] = []
  const w = poids(p)
  if (w) faits.push(['Poids', w])
  const g = garantie(p)
  if (g) faits.push(['Garantie', tronquer(g, 58)])
  const sports = (p.sports ?? []).map((x) => x.sportLabel)
  if (sports.length > 0) {
    faits.push(['Sports', sports.slice(0, 4).join(', ') + (sports.length > 4 ? '…' : '')])
  }
  if (faits.length > 0) {
    out.push(...titre(s, 'EN CHIFFRES'))
    out.push(
      ...tableau(
        s,
        ['Critère', 'Valeur'],
        faits.map(([k, v]) => [k, v]),
        [10, 60],
      ),
    )
  }

  if (p.productBenefits.length > 0) {
    out.push(...titre(s, 'CARACTÉRISTIQUES'))
    for (const b of p.productBenefits) {
      out.push(`  ${s.vert('▸')} ${s.gras(cap(b.productBenefitLabel))}`)
      out.push(...enveloppe(retirerHtml(b.productBenefitValue), '    '))
    }
  }

  // Coloris : pastille + nom, en flux sur plusieurs lignes
  const coloris = p.availableColors.flatMap((c) => c.values)
  if (coloris.length > 0) {
    out.push(...titre(s, 'COLORIS'))
    let ligne = ' '
    for (const c of coloris) {
      const item = `${pastille(c.hexa, couleur)} ${c.label}`
      if (vis(ligne) + 2 + vis(item) > LARGEUR && vis(ligne) > 1) {
        out.push(ligne)
        ligne = ' '
      }
      ligne += `  ${item}`
    }
    out.push(ligne)
  }

  out.push(...navigation(s, id, base, ''))
  return out.join('\n')
}

export function texteDetails({ id, produit: p }: Fiche, base: string, couleur: boolean): string {
  const s = style(couleur)
  const out: string[] = ['', ...bandeau(s, `${nom(p).toUpperCase()} · POINTS FORTS`, p.webLabel)]

  const points = p.functionalities ?? []
  if (points.length === 0) {
    out.push('', s.discret('  Pas de points forts détaillés pour ce produit.'))
  }
  points.forEach((f, i) => {
    out.push('', `${s.teinte(VERTS[i % VERTS.length]!, '▸')} ${s.gras(retirerHtml(f.functionalityTitle))}`)
    out.push(...enveloppe(tronquer(retirerHtml(f.functionalityValue), 330), '  '))
  })

  const impact = p.climateImpactKgCO2e
  if (impact && Number(impact.total) > 0) {
    const total = Number(impact.total)
    const lignes: [string, string][] = [
      ['production', 'production'],
      ['transport', 'transport'],
      ['use', 'utilisation'],
      ['endOfLife', 'fin de vie'],
    ]
    out.push(...titre(s, 'IMPACT CLIMAT'))
    out.push(`  ${s.gras(`${total.toFixed(2).replace('.', ',')} kg CO2e`)} ${s.discret('sur tout le cycle de vie')}`)
    for (const [cle, libelle] of lignes) {
      const v = Number(impact[cle] ?? 0)
      out.push(
        `  ${pad(libelle, 12)} ${barre(v / total, 30, s, 'vert')} ${v.toFixed(2).replace('.', ',')}`,
      )
    }
  }

  const sports = (p.sports ?? []).map((x) => x.sportLabel)
  if (sports.length > 0) {
    out.push(...titre(s, 'SPORTS'))
    out.push(...enveloppe(sports.join(' · '), '  '))
  }

  out.push(...navigation(s, id, base, 'details'))
  return out.join('\n')
}

export function texteEntretien({ id, produit: p }: Fiche, base: string, couleur: boolean): string {
  const s = style(couleur)
  const out: string[] = ['', ...bandeau(s, `${nom(p).toUpperCase()} · ENTRETIEN`, p.webLabel)]

  const vus = new Set<string>()
  const conseils: string[] = []
  for (const brut of [...p.careInstructions.map((i) => i.name), p.maintenanceAdv ?? '']) {
    for (const phrase of retirerHtml(brut).split('\n')) {
      const cle = phrase.toLowerCase().replace(/\W+/g, '')
      if (phrase && !vus.has(cle)) {
        vus.add(cle)
        conseils.push(phrase)
      }
    }
  }
  if (conseils.length > 0) {
    out.push(...titre(s, 'ENTRETIEN'))
    for (const c of conseils) {
      for (const [i, l] of enveloppe(c, '    ').entries()) {
        out.push(i === 0 ? `  ${s.vert('•')} ${l.trimStart()}` : l)
      }
    }
  }

  const symboles = (p.careSymbols ?? []).map((x) => retirerHtml(x.careSymbolLabel))
  if (symboles.length > 0) {
    out.push(...titre(s, 'SYMBOLES'))
    for (const t of symboles) {
      const interdit = /^ne pas|exclu/i.test(t)
      for (const [i, l] of enveloppe(t, '    ').entries()) {
        out.push(i === 0 ? `  ${interdit ? s.rouge('✗') : s.vert('✓')} ${l.trimStart()}` : l)
      }
    }
  }

  if (p.storageAdv) {
    out.push(...titre(s, 'RANGEMENT'), ...enveloppe(retirerHtml(p.storageAdv), '  '))
  }

  const g = garantie(p)
  if (g) out.push(...titre(s, 'GARANTIE'), ...enveloppe(g, '  '))

  if (p.usageRestriction) {
    out.push(...titre(s, 'LIMITES D’USAGE'), ...enveloppe(retirerHtml(p.usageRestriction), '  '))
  }

  if (p.labTests) {
    out.push(...titre(s, 'TESTS'), ...enveloppe(tronquer(retirerHtml(p.labTests), 520), '  '))
  }

  out.push(...navigation(s, id, base, 'entretien'))
  return out.join('\n')
}

// Histogramme des votes reçus (5★ en haut)
function histogramme(avis: AvisStats, s: Style): string[] {
  const max = Math.max(1, ...avis.repartition)
  const out: string[] = []
  for (let n = 5; n >= 1; n--) {
    const c = avis.repartition[n - 1] ?? 0
    out.push(`  ${n} ${s.jaune('★')} ${barre(c / max, 34, s)} ${String(c).padStart(4)}`)
  }
  return out
}

export function texteAvis(
  { id, produit: p }: Fiche,
  base: string,
  couleur: boolean,
  avis: AvisStats,
  merci?: Vote,
): string {
  const s = style(couleur)
  const out: string[] = ['', ...bandeau(s, `${nom(p).toUpperCase()} · AVIS`, p.webLabel)]

  if (merci) {
    out.push(
      '',
      ...cadre(s, [
        `${s.vert('✔')} ${s.gras('Merci ! Ta note est enregistrée.')}`,
        `  ${etoilesNote(merci.note, s)}  ${merci.note}/5${merci.commentaire ? `  « ${tronquer(merci.commentaire, 50)} »` : ''}`,
        `  ${s.discret(`Visible aussi sur le site : ${base}/#${id}`)}`,
      ]),
    )
  }

  out.push(...titre(s, 'NOTE GLOBALE'))
  if (avis.moyenne !== null) {
    out.push(
      `  ${etoilesNote(avis.moyenne, s)}  ${s.gras(noteSur5(avis.moyenne))}  ${s.discret(`sur ${avis.total} avis`)}`,
    )
  } else {
    out.push(s.discret('  Pas encore d’avis.'))
  }
  if (avis.officiel && avis.nbVotes > 0) {
    out.push(
      `  ${s.discret(`dont ${avis.officiel.count} avis Decathlon (${noteSur5(avis.officiel.notation)})`)}`,
    )
  }

  out.push(...titre(s, 'VOTES REÇUS (curl + site web)'))
  if (avis.nbVotes === 0) {
    out.push(s.discret('  Aucun vote pour l’instant : sois le premier !'))
  } else {
    out.push(...histogramme(avis, s))
    out.push(
      `  ${s.discret(`${avis.nbVotes} vote${avis.nbVotes > 1 ? 's' : ''} · moyenne ${noteSur5(avis.moyenneVotes ?? 0)}`)}`,
    )
  }

  if (avis.derniers.length > 0) {
    out.push(...titre(s, 'DERNIERS COMMENTAIRES'))
    for (const v of avis.derniers.filter((x) => x.commentaire).slice(0, 5)) {
      out.push(`  ${etoilesNote(v.note, s)} ${tronquer(v.commentaire, 62)}`)
    }
  }

  out.push(...titre(s, 'DONNER TA NOTE'))
  const col = 46
  out.push(...commande(s, `curl -d note=5 ${base}/${id}/avis`, '5 étoiles', col))
  out.push(
    ...commande(s, `curl -d "note=4&commentaire=Top" ${base}/${id}/avis`, 'avec un mot', col),
  )
  out.push('', s.discret('  Note de 1 à 5. Le commentaire est facultatif (80 caractères).'))
  out.push(...navigation(s, id, base, 'avis'))
  return out.join('\n')
}

export function texteVoteInvalide(
  { id, produit: p }: Fiche,
  base: string,
  couleur: boolean,
  raison: string,
): string {
  const s = style(couleur)
  return [
    '',
    ...bandeau(s, `${nom(p).toUpperCase()} · AVIS`, 'Vote non enregistré'),
    '',
    `  ${s.rouge('✗')} ${s.gras(raison)}`,
    '',
    '  Essaie :',
    ...commande(s, `curl -d note=5 ${base}/${id}/avis`, 'une note de 1 à 5', 46),
    '',
  ].join('\n')
}

export function texteComparer(
  fiches: Fiche[],
  avisParId: Record<string, AvisStats>,
  base: string,
  couleur: boolean,
): string {
  const s = style(couleur)
  const out: string[] = [
    '',
    ...bandeau(s, 'COMPARATIF', `${fiches.length} produit${fiches.length > 1 ? 's' : ''} · mêmes critères, descriptions différentes`),
    '',
  ]
  if (fiches.length === 0) {
    out.push(s.rouge('Aucun produit pour le moment.'), '')
    return out.join('\n')
  }

  const lignes = fiches.map(({ id, produit: p }) => {
    const a = avisParId[id]
    return [
      nom(p),
      cap(p.brandLabel.toLowerCase()),
      poids(p) ?? '–',
      a?.moyenne != null ? `★ ${noteSur5(a.moyenne)}` : '–',
      String(a?.total ?? p.reviews?.count ?? 0),
    ]
  })
  out.push(...tableau(s, ['Produit', 'Marque', 'Poids', 'Note', 'Avis'], lignes, [26, 10, 8, 10, 8]))

  out.push(...titre(s, 'NOTES'))
  for (const [i, { produit: p }] of fiches.entries()) {
    const m = avisParId[fiches[i]!.id]?.moyenne ?? p.reviews?.notation ?? 0
    out.push(`  ${pad(tronquer(nom(p), 20), 20)} ${barre(m / 5, 30, s)} ${noteSur5(m)}`)
  }

  out.push(...titre(s, 'POUR QUI ? (la description s’adapte)'))
  for (const { produit: p } of fiches) {
    out.push(`  ${s.accent('●')} ${s.gras(nom(p))}`)
    const t = retirerHtml(p.designedFor ?? p.catchline.split('\n')[0] ?? '')
    out.push(...enveloppe(tronquer(t, 150), '    '))
  }

  out.push(...titre(s, 'SUITE'))
  for (const { id, produit } of fiches) {
    out.push(...commande(s, `curl ${base}/${id}`, `fiche · ${nom(produit)}`, 46))
  }
  out.push(...commande(s, `curl ${base}`, '← accueil', 46), '')
  return out.join('\n')
}

export function texteIntrouvable(id: string, ids: string[], base: string, couleur: boolean): string {
  const s = style(couleur)
  const out = ['', s.rouge(`Produit « ${tronquer(id, 40)} » introuvable.`), '', 'Essaie :']
  for (const i of ids) out.push(`  ${s.vert('→')} curl ${base}/${i}`)
  out.push(`  ${s.vert('→')} curl ${base}`, '')
  return out.join('\n')
}

export function texteSectionInconnue(id: string, section: string, base: string, couleur: boolean): string {
  const s = style(couleur)
  const out = ['', s.rouge(`Page « ${id}/${tronquer(section, 30)} » introuvable.`), '', 'Pages disponibles :']
  for (const p of ['', '/details', '/entretien', '/avis']) out.push(`  ${s.vert('→')} curl ${base}/${id}${p}`)
  out.push('')
  return out.join('\n')
}
