// Version « site web » : la même application, servie aux navigateurs.
// Les pages sont fabriquées à partir des mêmes données que l'écran terminal (donnees.ts).
import { commandes, noticesDeLAge } from './donnees'
import type { Age, Contenu, Notice, Produit } from './donnees'
import type { Credit, Image } from './images'
import { comparatif, guide, NIVEAUX } from './produit'
import type { Niveau } from './produit'

export const esc = (t: unknown): string =>
  String(t ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

type Page = 'accueil' | 'frise' | 'ages'
const fr = (x: number | string) => String(x).replace('.', ',')

const LIBELLE = { reel: '', fiction: 'Fiction', produit: 'Produit Decathlon' } as const

function layout(c: Contenu, base: string, titre: string, courant: Page | '', corps: string, cmd: string, script = ''): string {
  const lien = (href: string, nom: string, page: Page) =>
    `<a href="${href}"${courant === page ? ' aria-current="page"' : ''}>${nom}</a>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titre)} — ${esc(c.site.nom)}</title><meta name="description" content="${esc(c.site.sousTitre)}."><link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css"></head><body><a class="skip" href="#main">Aller au contenu</a><header class="top"><a class="brand" href="/"><span>H</span>${esc(c.site.nom)}</a><nav aria-label="Navigation principale">${lien('/', 'Accueil', 'accueil')}${lien('/frise', 'Frise', 'frise')}${lien('/ages', 'Les 3 âges', 'ages')}</nav></header><main id="main">
${corps}</main><footer><span>${esc(c.site.pied)} <a href="/credits">Crédits images</a></span><span class="mono">${esc(cmd.replace('{base}', base))}</span></footer>${script}</body></html>`
}

// ---------------------------------------------------------------
// Accueil
// ---------------------------------------------------------------
export function accueil(c: Contenu, base: string): string {
  const mots = c.site.accroche.split(' ')
  const fin = mots.pop() ?? ''
  const cmds = commandes(base, c)
    .map(
      ({ cmd, desc }) =>
        `<div class="cmd"><div><code>${esc(cmd)}</code><small>${esc(desc)}</small></div><button class="copy" type="button" data-c="${esc(cmd)}">Copier</button></div>`,
    )
    .join('')
  const bandes = c.ages
    .map(
      (a) =>
        `<a href="/ages#age${a.n}" style="--c:var(--a${a.n})"><span class="mono">${a.debut} – ${a.fin}</span><b>${esc(a.titre)}</b>${esc(a.accroche)}</a>`,
    )
    .join('')
  const corps = `<section class="hero"><div><h1>${esc(mots.join(' '))} <em>${esc(fin)}</em></h1>
<p class="lead">${esc(c.site.propos.join(' '))}</p>
<a class="btn" href="/frise">Parcourir la frise</a></div>
<div class="terminal" role="region" aria-label="Essayer avec curl"><div class="bar"><i></i><i></i><i></i></div><p class="mono" style="margin:0 0 .8rem">Pas de navigateur ? Visitez le musée dans votre terminal.</p>
${cmds}</div></section>
<div class="strip">${bandes}</div>`
  const script = `<script>document.querySelectorAll('.copy').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.c);b.textContent='Copié'}catch(e){b.textContent='Sélectionnez la commande'}setTimeout(()=>b.textContent='Copier',1800)})</script>`
  return layout(c, base, 'Accueil', 'accueil', corps, 'curl -sL {base}', script)
}

// ---------------------------------------------------------------
// Frise
// ---------------------------------------------------------------
function ficheProduit(p: Produit): string {
  const atouts = (p.productBenefits ?? [])
    .map((b) => `<div><dt>${esc(b.productBenefitLabel)}</dt><dd>${esc(b.productBenefitValue)}</dd></div>`)
    .join('')
  const couleurs = (p.availableColors ?? [])
    .flatMap((x) => x.values)
    .map((v) => {
      const ok = /^#[0-9a-f]{3,8}$/i.test(v.hexa ?? '')
      return `<li>${ok ? `<span class="pastille" style="background:${esc(v.hexa)}"></span>` : ''}${esc(v.label)}</li>`
    })
    .join('')
  const entretien = (p.careInstructions ?? []).map((i) => `<li>${esc(i.name)}</li>`).join('')
  const note = p.reviews ? `<p>${fr(p.reviews.notation)}/5 · ${p.reviews.count} avis Decathlon</p>` : ''
  return `<details class="fiche"><summary>Fiche produit${p.brandLabel ? ` · ${esc(p.brandLabel)}` : ''}</summary>${note}${atouts ? `<dl>${atouts}</dl>` : ''}${couleurs ? `<ul class="pastilles">${couleurs}</ul>` : ''}${entretien ? `<ul>${entretien}</ul>` : ''}</details>`
}

// Visuels à montrer en entier (schémas, captures, produits) plutôt que recadrés
const ENTIERES = ['crispr', 'alexnet', 'transformer', 'alphafold', 'chatgpt', 'velo', 'chaussettes']

function figure(n: Notice, i: Image): string {
  return `<figure class="visuel${ENTIERES.includes(n.id) ? ' entier' : ''}"><img src="${esc(i.image)}" alt="${esc(i.alt)}" width="${i.width}" height="${i.height}" loading="lazy" decoding="async"><figcaption><a href="/credits#${esc(i.slug)}">© ${esc(i.credit)}</a></figcaption></figure>`
}

function carte(n: Notice, votes: Record<string, number>, mes: string[], image?: Image): string {
  const mien = mes.includes(n.id)
  const libelle = n.type === 'reel' ? '' : LIBELLE[n.type]
  const tag = `<span class="tag${n.type === 'fiction' ? ' fic' : n.type === 'produit' ? ' prod' : ''}">${esc(libelle || `Âge ${n.age}`)}</span>`
  const classes = `ev a${n.age}${n.type === 'fiction' ? ' fic' : ''}${n.type === 'produit' ? ' prod' : ''}`
  return `<li class="${classes}" id="${esc(n.id)}" style="--c:var(--a${n.age})"><div class="yr"><time>${n.annee}</time></div><article${image ? ' class="illustre"' : ''}><div class="contenu">${tag}<h3>${esc(n.titre)}</h3><p>${esc(n.texte)}</p>${n.source ? `<p class="src"><b>Source :</b> ${esc(n.source)}</p>` : ''}${n.produit ? ficheProduit(n.produit) : ''}${guide(n, 'debutant') ? `<p><a class="vers-guide" href="/frise/${esc(n.id)}/guide">Guide produit : taille, usages, durée de vie →</a></p>` : ''}<form class="epingle" method="post" action="/frise/${esc(n.id)}"><button type="submit" aria-pressed="${mien}" data-id="${esc(n.id)}" aria-label="Épingler : ${esc(n.titre)}"><span data-etoile="${esc(n.id)}">${mien ? '★ Épinglé' : '☆ Épingler'}</span> <span data-votes="${esc(n.id)}">${votes[n.id] ?? 0}</span></button></form></div>${image ? figure(n, image) : ''}</article></li>`
}

const SCRIPT_VOTES = `<script>(function(){var maj=function(d){var v=d.votes||{},m=d.mes||[];document.querySelectorAll('[data-votes]').forEach(function(e){e.textContent=v[e.dataset.votes]||0});document.querySelectorAll('button[data-id]').forEach(function(b){var on=m.indexOf(b.dataset.id)>=0;b.setAttribute('aria-pressed',on);b.querySelector('[data-etoile]').textContent=on?'★ Épinglé':'☆ Épingler'})};var rafraichir=function(){fetch('/api/votes').then(function(r){return r.json()}).then(maj).catch(function(){})};document.addEventListener('submit',function(e){var f=e.target;if(!f.classList||!f.classList.contains('epingle'))return;e.preventDefault();fetch(f.action,{method:'POST',headers:{Accept:'application/json'}}).then(function(r){return r.json()}).then(rafraichir).catch(function(){f.submit()})});setInterval(function(){if(!document.hidden)rafraichir()},5000)})()</script>`

export function frise(c: Contenu, base: string, votes: Record<string, number>, mes: string[], images: Record<string, Image>): string {
  const debut = c.ages[0]!.debut
  const fin = c.ages[c.ages.length - 1]!.fin
  const filtres =
    `<input type="radio" name="age" id="f0" checked><label for="f0">Tous</label>` +
    c.ages.map((a) => `<input type="radio" name="age" id="f${a.n}"><label for="f${a.n}">${esc(a.titre)}</label>`).join('') +
    `<input type="radio" name="age" id="f4"><label for="f4">Produits Decathlon</label>`
  const corps = `<div class="page-head"><h1>La frise <em>${debut} – ${fin}</em></h1><p>Les repères jusqu’en 2024 sont réels et sourcés. Les notices marquées <span class="tag" style="color:#fff">Fiction</span> sont des scénarios imaginés pour l’exposition, pas des prévisions. Les notices <span class="tag" style="color:#fff">Produit Decathlon</span> viennent du catalogue 2026 (dossier data/).</p></div>
<section><div class="tl"><fieldset class="filters"><legend>Filtrer</legend>${filtres}</fieldset>
<ol class="events">${c.notices.map((n) => carte(n, votes, mes, images[n.id])).join('')}</ol></div></section>`
  return layout(c, base, 'Frise', 'frise', corps, 'curl -sL {base}/frise', SCRIPT_VOTES)
}

export function notice(c: Contenu, base: string, votes: Record<string, number>, mes: string[], n: Notice, images: Record<string, Image>): string {
  const corps = `<div class="page-head"><h1>${esc(n.titre)}</h1></div>
<section><p class="crumbs"><a href="/frise">← Retour à la frise</a></p><ol class="events">${carte(n, votes, mes, images[n.id])}</ol></section>`
  return layout(c, base, n.titre, 'frise', corps, `curl -sL {base}/frise/${n.id}`, SCRIPT_VOTES)
}

// ---------------------------------------------------------------
// Âges
// ---------------------------------------------------------------
function blocAge(c: Contenu, a: Age): string {
  const nb = noticesDeLAge(c, a.n).length
  return `<div class="age" id="age${a.n}" style="--c:var(--a${a.n})"><div class="side"><span class="mono">ÂGE ${a.n} SUR ${c.ages.length}</span><div class="big">${a.debut}<br>${a.fin}</div></div>
<div class="body"><h2>${esc(a.titre)}</h2><p><b>${esc(a.accroche)}</b></p><p>${esc(a.texte)}</p><div class="obj"><span class="mono">Objet emblématique</span><b>${esc(a.objet.titre)}</b>${esc(a.objet.texte)}</div><ul>${a.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul><a href="/frise">Voir ses ${nb} notices</a></div></div>`
}

export function ages(c: Contenu, base: string): string {
  const corps = `<div class="page-head"><h1>Trois âges, <em>une même question.</em></h1><p>Que fait-on des machines que l’on construit ? Chaque âge répond à sa manière.</p></div>
${c.ages.map((a) => blocAge(c, a)).join('')}`
  return layout(c, base, 'Les 3 âges', 'ages', corps, 'curl -sL {base}/ages')
}

export function credits(c: Contenu, base: string, liste: Credit[]): string {
  const lignes = liste
    .map(
      (i) =>
        `<li id="${esc(i.slug)}"><b>${i.year} · ${esc(i.title)}</b><br>Auteur : ${esc(i.credit)} · Licence : ${esc(i.license)} · <a href="${esc(i.source)}" rel="noopener">Source</a></li>`,
    )
    .join('')
  const corps = `<div class="page-head"><h1>Crédits <em>images.</em></h1><p>Images redimensionnées (1200 px au maximum), converties en WebP, parfois recadrées et fondues sur leur bord gauche. Les visuels Decathlon / Van Rysel sont utilisés dans le seul cadre du défi.</p></div>
<section><ul class="credits">${lignes}</ul></section>`
  return layout(c, base, 'Crédits images', '', corps, 'curl -sL {base}/credits')
}

const SCRIPT_LECTURE = `<script>(function(){var z=document.getElementById('guide');document.querySelectorAll('[data-mode]').forEach(function(b){b.onclick=function(){var on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);z.classList.toggle(b.dataset.mode,on)}});var a=document.getElementById('audio');if(!('speechSynthesis' in window)){a.hidden=true;return}a.onclick=function(){var on=a.getAttribute('aria-pressed')!=='true';speechSynthesis.cancel();a.setAttribute('aria-pressed',on);if(!on)return;var u=new SpeechSynthesisUtterance(z.innerText);u.lang='fr-FR';u.onend=function(){a.setAttribute('aria-pressed',false)};speechSynthesis.speak(u)};addEventListener('pagehide',function(){speechSynthesis.cancel()})})()</script>`

export function pageGuide(c: Contenu, base: string, n: Notice, niveau: Niveau): string {
  const g = guide(n, niveau)!
  const niveaux = Object.entries(NIVEAUX)
    .map(([k, nom]) => `<a href="?niveau=${k}"${k === niveau ? ' aria-current="true"' : ''}>${nom}</a>`)
    .join('')
  const blocs = g.blocs
    .map(
      (b) =>
        `<section class="bloc-guide"><h2>${esc(b.titre)}</h2><dl>${b.lignes.map(([a, v]) => `<div><dt>${esc(a)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>`,
    )
    .join('')
  const corps = `<div class="page-head"><p class="mono">Guide ${g.profil}</p><h1>${esc(n.titre)}</h1></div>
<div class="outils"><p class="crumbs"><a href="/frise#${esc(n.id)}">← Frise</a> · <a href="/comparer">Comparer</a></p>
<nav class="choix" aria-label="Votre niveau">${niveaux}</nav>
<div class="choix" role="group" aria-label="Confort de lecture"><button type="button" data-mode="epure" aria-pressed="false">Lecture épurée</button><button type="button" data-mode="grand" aria-pressed="false">Grands caractères</button><button type="button" id="audio" aria-pressed="false">Écouter</button></div></div>
<div id="guide" class="guide ${g.profil}"><p class="lead">${esc(g.intro)}</p><div class="blocs">${blocs}</div></div>`
  return layout(c, base, `Guide ${n.titre}`, 'frise', corps, `curl -sL {base}/frise/${n.id}/guide`, SCRIPT_LECTURE)
}

export function comparer(c: Contenu, base: string): string {
  const t = comparatif(c.notices)
  const corps = `<div class="page-head"><h1>Comparer <em>les produits.</em></h1></div>
<div class="outils"><table><thead><tr>${t.entetes.map((x) => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.lignes
    .map(([titre, ...v]) => `<tr><th scope="row">${esc(titre)}</th>${v.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table><p>${c.notices
    .filter((n) => guide(n, 'debutant'))
    .map((n) => `<a class="btn" href="/frise/${esc(n.id)}/guide">Guide : ${esc(n.id)}</a>`)
    .join(' ')}</p></div>`
  return layout(c, base, 'Comparer', 'frise', corps, 'curl -sL {base}/comparer')
}

export function introuvable(c: Contenu, base: string): string {
  const corps = `<div class="page-head"><h1>Page <em>introuvable.</em></h1><p>Ce repère n’existe pas dans la frise.</p></div><section><a class="btn" href="/frise">Retour à la frise</a></section>`
  return layout(c, base, 'Introuvable', '', corps, 'curl -sL {base}')
}
