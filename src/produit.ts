// Description produit « caméléon » (défi Decathlon) : le contenu s'adapte au produit
// (technique ou simple) et au niveau choisi. Règles écrites par l'équipe : ce n'est pas une IA.
// Les caractéristiques viennent de data/*.json ; les conseils sont ceux de l'équipe.
import { genreDe } from './dessins'
import type { Notice } from './donnees'

export const NIVEAUX = { debutant: 'Débutant', regulier: 'Régulier', expert: 'Expert' } as const
export type Niveau = keyof typeof NIVEAUX
export const niveauDe = (v: string | null): Niveau => (v === 'regulier' || v === 'expert' ? v : 'debutant')

export type Bloc = { titre: string; lignes: [string, string][] }
export type Guide = { profil: 'technique' | 'simple'; intro: string; blocs: Bloc[] }

const CONSEILS = {
  velo: {
    intro: {
      debutant: 'Première sortie gravel : commencez court, sur chemin roulant, et apprenez à freiner et changer de vitesse.',
      regulier: 'Vous roulez déjà : réglez la pression des pneus selon le terrain et surveillez l’usure des plaquettes.',
      expert: 'L’essentiel : 1x12, mono 40T, cassette 11/44, disques 160 mm, 11,3 kg. Vérifiez couple de serrage et transmission.',
    },
    lexique: [
      ['Mono plateau 40T', 'Un seul plateau de 40 dents : une seule manette de vitesses.'],
      ['Cassette 11/44', 'Pignons de 11 à 44 dents : 44 pour monter, 11 pour la vitesse.'],
      ['Disques hydrauliques', 'Un liquide transmet l’appui du levier : freinage dosable.'],
    ],
    taille: [
      ['Enjambement', 'Debout au-dessus du cadre, gardez un espace avec le tube.'],
      ['Selle', 'Pédale en bas, la jambe reste très légèrement fléchie.'],
      ['Taille de cadre', 'Suivre le guide officiel de la fiche Decathlon.'],
    ],
    avec: [
      ['Sécurité', 'Casque, éclairage avant et arrière.'],
      ['Autonomie', 'Chambre à air, démonte-pneus, pompe, multi-outil.'],
      ['Confort', 'Bidon, gants, sacoches pour le bikepacking.'],
    ],
    situation: [
      ['Semaine', 'Trajet domicile-travail avec éclairage.'],
      ['Week-end', 'Boucle sur chemins et petites routes.'],
      ['Aventure', 'Deux jours en bikepacking, sacoches chargées.'],
    ],
  },
  chaussettes: {
    intro: {
      debutant: 'Vous débutez un sport de raquette : une chaussette haute à zones épaissies limite les frottements.',
      regulier: 'Plusieurs séances par semaine : alternez les trois paires et lavez-les avant de les reporter.',
      expert: 'L’essentiel : 79 % coton, bouclette sous le talon et l’avant du pied, lot de 3, lavage 40 °C.',
    },
    lexique: [['Bouclette', 'Tissu plus épais aux points d’appui et de frottement.']],
    taille: [
      ['Pointure', 'Choisissez la plage qui contient votre pointure.'],
      ['Ajustement', 'Talon bien placé, aucun pli sous le pied.'],
    ],
    avec: [
      ['Au pied', 'Chaussures adaptées à votre surface de jeu.'],
      ['Dans le sac', 'Une paire de rechange et une serviette.'],
    ],
    situation: [
      ['Initiation', 'Premier cours de tennis ou de badminton.'],
      ['Match', 'Une paire sèche pour le second set.'],
    ],
  },
} as const

export function guide(n: Notice, niveau: Niveau): Guide | null {
  const p = n.produit
  const genre = p ? genreDe(n.titre) : null
  if (!p || !genre) return null
  const c = CONSEILS[genre]
  const profil = genre === 'velo' ? 'technique' : 'simple'
  const blocs: Bloc[] = []
  const bloc = (titre: string, lignes: readonly (readonly [string, string])[]) =>
    blocs.push({ titre, lignes: lignes.map(([a, b]) => [a, b]) })
  if (niveau === 'debutant') bloc('Les mots expliqués', c.lexique)
  bloc('Bien choisir sa taille', c.taille)
  bloc('Autour du produit (conseils de l’équipe)', c.avec)
  bloc('En situation', c.situation)
  const vie: [string, string][] = []
  const ans = (p.guarantee ?? '').split('\n')[0]!.trim()
  if (ans) vie.push(['Garantie', `${ans} an${Number(ans) > 1 ? 's' : ''}`])
  vie.push(
    genre === 'velo'
      ? ['Réparer', 'Pneus, plaquettes, chaîne : des pièces d’usure à remplacer.']
      : ['Faire durer', 'Programme délicat, 40 °C au maximum.'],
  )
  vie.push(['Seconde vie', genre === 'velo' ? 'Revendre ou donner un vélo entretenu.' : 'Usées : point de collecte textile.'])
  bloc('Durée de vie', vie)
  return { profil, intro: c.intro[niveau], blocs }
}

// Tableau comparatif des produits (mêmes critères pour tous)
export function comparatif(notices: Notice[]): { entetes: string[]; lignes: string[][] } {
  const produits = notices.filter((n) => n.produit)
  return {
    entetes: ['Critère', ...produits.map((n) => n.id)],
    lignes: [
      ['Marque', ...produits.map((n) => n.produit!.brandLabel ?? '–')],
      ['Profil', ...produits.map((n) => (genreDe(n.titre) === 'velo' ? 'technique' : 'simple'))],
      ['Poids', ...produits.map((n) => (n.produit!.communicationWeight ?? '–').replace('.', ','))],
      ['Note', ...produits.map((n) => (n.produit!.reviews ? `${String(n.produit!.reviews.notation).replace('.', ',')}/5` : '–'))],
      ['Avis', ...produits.map((n) => String(n.produit!.reviews?.count ?? '–'))],
    ],
  }
}
