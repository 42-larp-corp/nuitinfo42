// Dessin du vélo gravel pour la réponse curl : 80 colonnes max, dégradé bleu > violet > vert.
const BIKE = String.raw`
                     ____                              __
                     \__/                             /  )
                       \\                            //
                        \\__________________________//
                        /\\                        /\\
                       /  \\                     //  \\
              _.---._ /    \\                  //  _.-\\-._
            .'   |   /.     \\               //  .'    \\  '.
           /  \  |  //  \    \\            //   /  \  | \\   \
          |    \ | //    |    \\         //    |    \ |  \\   |
          |-----(@)/-----|=====(@@)=====//     |-----(o)------|
          |    / | \     |    /    \           |    / | \     |
           \  /  |  \   /    ~      ~           \  /  |  \   /
            '.   |   .'                          '.   |   .'
              '-----'                              '-----'

                   V A N   R Y S E L   -   G R A V E L
`.slice(1, -1).split('\n');

const STOPS = [[40, 120, 255], [150, 80, 240], [30, 200, 130]];

function colorAt(t: number): string {
  const p = t * (STOPS.length - 1);
  const i = Math.min(Math.floor(p), STOPS.length - 2);
  const rgb = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * (p - i)));
  return `\x1b[38;2;${rgb.join(';')}m`;
}

/** phase (0 à 1) décale le dégradé : appeler en boucle pour l'animer. */
export function renderBike(phase = 0): string {
  return BIKE.map((line) =>
    [...line.slice(0, 80)].map((ch, x) => {
      if (ch === ' ') return ch;
      const t = (x / 79 + phase) % 2;
      return colorAt(t > 1 ? 2 - t : t) + ch;
    }).join('') + '\x1b[0m',
  ).join('\n') + '\n';
}
