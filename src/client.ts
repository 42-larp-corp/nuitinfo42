type Entree = { id: string; label: string }

type Produit = {
  webLabel: string
  brandLabel: string
  catchline: string
  designedFor: string
  reviews?: { notation: number; count: number }
  availableColors: { values: { id: string; label: string; hexa: string }[] }[]
  productBenefits: {
    productBenefitId: string
    productBenefitLabel: string
    productBenefitValue: string
  }[]
  careInstructions: { id: string; name: string }[]
}

// Statistiques d'avis (même source que `curl .../avis`, voir src/etat.ts)
type Avis = {
  repartition: number[]
  nbVotes: number
  moyenneVotes: number | null
  moyenne: number | null
  total: number
  derniers: { note: number; commentaire: string }[]
}

const app = document.querySelector<HTMLDivElement>('#app')!
let entrees: Entree[] = []
let courant = ''

function esc(texte: string): string {
  return texte
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    const corps = await res.json().catch(() => null)
    throw new Error(corps?.message ?? `Erreur ${res.status} sur ${url}`)
  }
  return (await res.json()) as T
}

function etoiles(n: number): string {
  const r = Math.max(0, Math.min(5, Math.round(n)))
  return '★'.repeat(r) + '☆'.repeat(5 - r)
}

function vueStats(a: Avis): string {
  const max = Math.max(1, ...a.repartition)
  const barres = [5, 4, 3, 2, 1]
    .map((n) => {
      const c = a.repartition[n - 1] ?? 0
      return `<li><span>${n} ★</span><span class="barre"><i style="width:${(c / max) * 100}%"></i></span><span>${c}</span></li>`
    })
    .join('')
  const commentaires = a.derniers
    .filter((d) => d.commentaire)
    .slice(0, 5)
    .map((d) => `<li><span class="etoiles">${etoiles(d.note)}</span> ${esc(d.commentaire)}</li>`)
    .join('')
  return `
    <p class="note-globale">
      ${a.moyenne !== null ? `<strong>${a.moyenne}/5</strong> ${etoiles(a.moyenne)} · ${a.total} avis` : 'Pas encore d’avis'}
    </p>
    <p class="avis">${a.nbVotes} vote${a.nbVotes > 1 ? 's' : ''} reçu${a.nbVotes > 1 ? 's' : ''} depuis le site ou le terminal</p>
    <ul class="histo">${barres}</ul>
    ${commentaires ? `<ul class="commentaires">${commentaires}</ul>` : ''}`
}

function vueAvis(id: string): string {
  const boutons = [1, 2, 3, 4, 5]
    .map((n) => `<button type="button" data-note="${n}" aria-label="${n} sur 5">${n} ★</button>`)
    .join('')
  return `
    <section class="bloc" id="avis">
      <h3>Avis</h3>
      <div id="avis-stats">Chargement…</div>
      <div class="vote">
        <input id="commentaire" maxlength="80" placeholder="Un mot ? (facultatif)" aria-label="Commentaire" />
        <div class="boutons">${boutons}</div>
        <p id="vote-message" class="avis" role="status"></p>
      </div>
      <p class="terminal">Depuis ton terminal :<br /><code>curl -d note=5 ${esc(location.origin)}/${esc(id)}/avis</code></p>
    </section>`
}

function vueProduit(p: Produit): string {
  const couleurs = p.availableColors
    .flatMap((c) => c.values)
    .map(
      (c) => `
        <li>
          <span class="pastille" style="background:${esc(c.hexa)}"></span>
          ${esc(c.label)}
        </li>`,
    )
    .join('')

  const atouts = p.productBenefits
    .map(
      (b) => `
        <div>
          <dt>${esc(b.productBenefitLabel)}</dt>
          <dd>${esc(b.productBenefitValue)}</dd>
        </div>`,
    )
    .join('')

  const entretien = p.careInstructions.map((i) => `<li>${esc(i.name)}</li>`).join('')

  return `
    <article>
      <header>
        <p class="marque">${esc(p.brandLabel)}</p>
        <h2>${esc(p.webLabel)}</h2>
        ${p.reviews ? `<p class="avis">${p.reviews.notation}/5 · ${p.reviews.count} avis</p>` : ''}
      </header>

      <p class="accroche">${esc(p.catchline)}</p>

      <section class="bloc">
        <h3>Pour qui ?</h3>
        <p>${esc(p.designedFor)}</p>
      </section>

      <section class="bloc">
        <h3>Caractéristiques</h3>
        <dl class="caracteristiques">${atouts}</dl>
      </section>

      <section class="bloc">
        <h3>Coloris</h3>
        <ul class="coloris">${couleurs}</ul>
      </section>

      <section class="bloc">
        <h3>Entretien</h3>
        <ul class="entretien">${entretien}</ul>
      </section>

      ${vueAvis(courant)}

      <section class="bloc">
        <h3>Version terminal</h3>
        <p>Cette fiche existe aussi en texte : <code>curl ${esc(location.origin)}/${esc(courant)}</code></p>
      </section>
    </article>`
}

function rendre(actif: string, contenu: string): void {
  const onglets = entrees
    .map(
      (e) =>
        `<a href="#${esc(e.id)}"${e.id === actif ? ' aria-current="page"' : ''}>${esc(e.label)}</a>`,
    )
    .join('')

  app.innerHTML = `
    <main class="page">
      <h1>Description produit caméléon</h1>
      <nav class="onglets" aria-label="Produits">${onglets}</nav>
      ${contenu}
    </main>`
}

async function afficher(id: string): Promise<void> {
  try {
    if (entrees.length === 0) entrees = await getJson<Entree[]>('/api/produits')
    const choix = entrees.find((e) => e.id === id) ?? entrees[0]
    if (!choix) throw new Error('Aucun produit trouvé dans le dossier data/')
    const produit = await getJson<Produit>(`/api/produits/${choix.id}`)
    courant = choix.id
    rendre(choix.id, vueProduit(produit))
    void rafraichirAvis()
  } catch (err) {
    rendre('', `<p class="erreur">${esc(String(err))}</p>`)
  }
}

async function rafraichirAvis(): Promise<void> {
  const zone = document.querySelector<HTMLElement>('#avis-stats')
  if (!zone || !courant) return
  try {
    zone.innerHTML = vueStats(await getJson<Avis>(`/api/produits/${courant}/avis`))
  } catch (err) {
    zone.innerHTML = `<p class="erreur">${esc(String(err))}</p>`
  }
}

async function voter(note: number): Promise<void> {
  const message = document.querySelector<HTMLElement>('#vote-message')
  const champ = document.querySelector<HTMLInputElement>('#commentaire')
  try {
    const res = await fetch(`/api/produits/${courant}/avis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note, commentaire: champ?.value ?? '' }),
    })
    if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? `Erreur ${res.status}`)
    if (champ) champ.value = ''
    if (message) message.textContent = `Merci ! ${note}/5 enregistré.`
    await rafraichirAvis()
  } catch (err) {
    if (message) message.textContent = String(err)
  }
}

app.addEventListener('click', (e) => {
  const bouton = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-note]')
  if (bouton) void voter(Number(bouton.dataset.note))
})

// Les notes données avec curl apparaissent ici sans recharger la page
setInterval(() => {
  if (!document.hidden) void rafraichirAvis()
}, 5000)

window.addEventListener('hashchange', () => void afficher(location.hash.slice(1)))
void afficher(location.hash.slice(1))
