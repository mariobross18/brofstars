/* ==========================================================================
   ULTIMA ORA — motore/mondo.js
   Trasforma la mappa "disegnata a lettere" in un'aula vera:
   caselle, ostacoli, arredi che si rompono, nascondigli, punti di partenza,
   collisioni e percorsi per i bot.
   La legenda dei simboli è in GAME_DESIGN.md (paragrafo 7.2).
   ========================================================================== */
'use strict';

UO.mondo = {
  // resistenza = punti di danno prima di rompersi; tazzina = contiene una tazzina di caffè
  SIMBOLI: {
    '.': { tipo: 'pavimento' },
    '#': { tipo: 'muro',       bloccaPassaggio: true, bloccaColpi: true },
    'C': { tipo: 'cattedra',   bloccaPassaggio: true, bloccaColpi: true },
    'L': { tipo: 'lavagna',    bloccaPassaggio: true, bloccaColpi: true },
    'A': { tipo: 'armadietto', bloccaPassaggio: true, bloccaColpi: true },
    'B': { tipo: 'banco',      bloccaPassaggio: true, bloccaColpi: true, resistenza: 4000 },
    's': { tipo: 'sedia',      bloccaPassaggio: true, bloccaColpi: false }, // ostacolo basso
    'c': { tipo: 'cestino',    bloccaPassaggio: true, bloccaColpi: false }, // ostacolo basso
    'z': { tipo: 'zaino',      bloccaPassaggio: true, bloccaColpi: true, resistenza: 1600, tazzina: true },
    'x': { tipo: 'scatolone',  bloccaPassaggio: true, bloccaColpi: true, resistenza: 2800, tazzina: true },
    '~': { tipo: 'tenda',      nascondiglio: true },
    '*': { tipo: 'pianta',     nascondiglio: true }
  },

  crea(arena) {
    const T = UO.CASELLA;
    const righe = arena.mappa;
    const altezza = righe.length;
    const larghezza = Math.max(...righe.map(r => r.length));
    const caselle = [];
    const partenze = {};
    const nascondigli = [];
    const sconosciuti = new Set();

    for (let r = 0; r < altezza; r++) {
      const riga = [];
      for (let c = 0; c < larghezza; c++) {
        let s = righe[r][c] || '.';
        // i numeri da 1 a 6 sono i punti di partenza (sotto c'è pavimento)
        if (s >= '1' && s <= '6') {
          partenze[s] = { x: (c + 0.5) * T, y: (r + 0.5) * T };
          s = '.';
        }
        let def = this.SIMBOLI[s];
        if (!def) { sconosciuti.add(s); def = this.SIMBOLI['.']; }
        if (def.nascondiglio) nascondigli.push({ x: (c + 0.5) * T, y: (r + 0.5) * T });
        riga.push({
          tipo: def.tipo,
          bloccaPassaggio: !!def.bloccaPassaggio,
          bloccaColpi: !!def.bloccaColpi,
          nascondiglio: !!def.nascondiglio,
          salute: def.resistenza || 0,
          saluteMax: def.resistenza || 0,
          tazzina: !!def.tazzina,
          colpitoAlle: -10
        });
      }
      caselle.push(riga);
    }
    sconosciuti.forEach(s =>
      console.warn('Arena "' + arena.id + '": simbolo "' + s + '" sconosciuto, trattato come pavimento.'));

    return {
      id: arena.id,
      nome: arena.nome || arena.id,
      larghezza, altezza,
      larghezzaPx: larghezza * T,
      altezzaPx: altezza * T,
      caselle,
      partenze,
      nascondigli,
      versione: 0,            // cresce quando qualcosa si rompe (serve alla minimappa)
      casella(c, r) {
        return (r >= 0 && r < altezza && c >= 0 && c < larghezza) ? caselle[r][c] : null;
      },
      // fuori dall'aula è tutto "muro"
      bloccaPassaggio(c, r) { const k = this.casella(c, r); return !k || k.bloccaPassaggio; },
      bloccaColpi(c, r) { const k = this.casella(c, r); return !k || k.bloccaColpi; },
      partenza(n) { return partenze[n] || { x: larghezza * T / 2, y: altezza * T / 2 }; }
    };
  },

  /* ---------- Arredi che si rompono ---------- */

  // Toglie resistenza a una casella; con "distruggi" (le super) la rompe subito
  danneggiaCasella(partita, c, r, danno, distruggi) {
    const k = partita.mondo.casella(c, r);
    if (!k || !k.saluteMax || k.salute <= 0) return false;
    k.salute = distruggi ? 0 : k.salute - danno;
    k.colpitoAlle = partita.tempo;
    if (k.salute <= 0) this.rompi(partita, c, r, k);
    return true;
  },

  rompi(partita, c, r, k) {
    const T = UO.CASELLA, x = (c + 0.5) * T, y = (r + 0.5) * T;
    const resti = k.tipo, tazzina = k.tazzina;
    Object.assign(k, {
      tipo: 'detriti', resti,
      bloccaPassaggio: false, bloccaColpi: false, nascondiglio: false,
      salute: 0, saluteMax: 0, tazzina: false
    });
    partita.mondo.versione++;
    const stile = UO.disegno.STILI[resti];
    partita.effetto('rottura', x, y, { colore: stile ? stile.sopra : '#cccccc' });
    UO.audio.suona('rottura', { x, y });
    if (tazzina) UO.partita.lasciaTazzine(partita, x, y, 1);
  },

  // Danneggia gli arredi dentro un cerchio (esplosioni, colpi corpo a corpo)
  danneggiaArea(partita, x, y, raggio, danno, distruggi) {
    const T = UO.CASELLA, m = partita.mondo;
    for (let r = Math.floor((y - raggio) / T); r <= Math.floor((y + raggio) / T); r++) {
      for (let c = Math.floor((x - raggio) / T); c <= Math.floor((x + raggio) / T); c++) {
        const k = m.casella(c, r);
        if (!k || !k.saluteMax || k.salute <= 0) continue;
        const px = UO.utile.limita(x, c * T, c * T + T), py = UO.utile.limita(y, r * T, r * T + T);
        if (UO.utile.distanza(x, y, px, py) <= raggio) this.danneggiaCasella(partita, c, r, danno, distruggi);
      }
    }
  },

  /* ---------- Collisioni ---------- */

  /* Spinge fuori dagli ostacoli un personaggio rotondo (x, y, raggio),
     facendolo "scivolare" lungo muri e spigoli. */
  risolviCollisioni(ent, mondo) {
    const T = UO.CASELLA, r = ent.raggio;
    for (let giro = 0; giro < 3; giro++) {
      let spostato = false;
      const c0 = Math.floor((ent.x - r) / T), c1 = Math.floor((ent.x + r) / T);
      const r0 = Math.floor((ent.y - r) / T), r1 = Math.floor((ent.y + r) / T);
      for (let rr = r0; rr <= r1; rr++) {
        for (let cc = c0; cc <= c1; cc++) {
          if (!mondo.bloccaPassaggio(cc, rr)) continue;
          const bx = cc * T, by = rr * T;
          const px = UO.utile.limita(ent.x, bx, bx + T);
          const py = UO.utile.limita(ent.y, by, by + T);
          const dx = ent.x - px, dy = ent.y - py;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2), spinta = r - d;
            ent.x += dx / d * spinta;
            ent.y += dy / d * spinta;
          } else {
            // il centro è finito dentro l'ostacolo: esce dal lato più vicino
            const sx = ent.x - bx, dxx = bx + T - ent.x, su = ent.y - by, giu = by + T - ent.y;
            const m = Math.min(sx, dxx, su, giu);
            if (m === sx) ent.x = bx - r;
            else if (m === dxx) ent.x = bx + T + r;
            else if (m === su) ent.y = by - r;
            else ent.y = by + T + r;
          }
          spostato = true;
        }
      }
      if (!spostato) break;
    }
  },

  /* Quanta strada libera c'è partendo da (x, y) in una direzione,
     prima di sbattere contro qualcosa che blocca i colpi. */
  distanzaLibera(mondo, x, y, angolo, massimo) {
    const T = UO.CASELLA, passo = 8;
    const cx = Math.cos(angolo), cy = Math.sin(angolo);
    for (let d = 0; d < massimo; d += passo) {
      if (mondo.bloccaColpi(Math.floor((x + cx * d) / T), Math.floor((y + cy * d) / T))) return d;
    }
    return massimo;
  },

  /* Un personaggio "largo" r può camminare in linea retta da (x1,y1) a (x2,y2)? */
  passaggioLibero(mondo, x1, y1, x2, y2, r) {
    const T = UO.CASELLA;
    const passi = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 16);
    for (let k = 0; k <= passi; k++) {
      const t = passi === 0 ? 0 : k / passi;
      const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      if (mondo.bloccaPassaggio(Math.floor((x - r) / T), Math.floor((y - r) / T)) ||
          mondo.bloccaPassaggio(Math.floor((x + r) / T), Math.floor((y - r) / T)) ||
          mondo.bloccaPassaggio(Math.floor((x - r) / T), Math.floor((y + r) / T)) ||
          mondo.bloccaPassaggio(Math.floor((x + r) / T), Math.floor((y + r) / T))) return false;
    }
    return true;
  },

  /* ---------- Percorsi per i bot ---------- */

  /* Percorso tra gli ostacoli (algoritmo A*): elenco di punti da seguire */
  percorso(mondo, x1, y1, x2, y2) {
    const T = UO.CASELLA, L = mondo.larghezza, H = mondo.altezza;
    const sc = Math.floor(x1 / T), sr = Math.floor(y1 / T);
    let gc = Math.floor(x2 / T), gr = Math.floor(y2 / T);
    if (mondo.bloccaPassaggio(gc, gr)) {
      const v = this.casellaLiberaVicina(mondo, gc, gr);
      if (!v) return null;
      gc = v.c; gr = v.r;
    }
    const N = L * H, inizio = sr * L + sc;
    const g = new Float32Array(N).fill(Infinity);
    const f = new Float32Array(N).fill(Infinity);
    const da = new Int32Array(N).fill(-1);
    const chiuso = new Uint8Array(N);
    const h = (c, r) => {
      const dx = Math.abs(c - gc), dy = Math.abs(r - gr);
      return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
    };
    g[inizio] = 0;
    f[inizio] = h(sc, sr);
    const aperti = [inizio];

    while (aperti.length) {
      let mi = 0;
      for (let k = 1; k < aperti.length; k++) if (f[aperti[k]] < f[aperti[mi]]) mi = k;
      const cur = aperti[mi];
      aperti[mi] = aperti[aperti.length - 1];
      aperti.pop();
      if (chiuso[cur]) continue;
      chiuso[cur] = 1;
      const cc = cur % L, cr = (cur - cc) / L;

      if (cc === gc && cr === gr) {
        const punti = [];
        for (let n = cur; n !== inizio && n !== -1; n = da[n]) {
          const c = n % L;
          punti.push({ x: (c + 0.5) * T, y: ((n - c) / L + 0.5) * T });
        }
        return punti.reverse();
      }
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const nc = cc + dc, nr = cr + dr;
          if (mondo.bloccaPassaggio(nc, nr)) continue;
          // in diagonale non si "tagliano" gli spigoli
          if (dc && dr && (mondo.bloccaPassaggio(cc + dc, cr) || mondo.bloccaPassaggio(cc, cr + dr))) continue;
          const ni = nr * L + nc;
          if (chiuso[ni]) continue;
          const ng = g[cur] + (dc && dr ? 1.414 : 1);
          if (ng < g[ni]) {
            g[ni] = ng;
            f[ni] = ng + h(nc, nr);
            da[ni] = cur;
            aperti.push(ni);
          }
        }
      }
    }
    return null;
  },

  casellaLiberaVicina(mondo, c, r) {
    for (let raggio = 1; raggio <= 3; raggio++) {
      for (let dr = -raggio; dr <= raggio; dr++) {
        for (let dc = -raggio; dc <= raggio; dc++) {
          if (!mondo.bloccaPassaggio(c + dc, r + dr)) return { c: c + dc, r: r + dr };
        }
      }
    }
    return null;
  },

  // Un punto a caso dove si può camminare (facoltativo: dentro un rettangolo)
  puntoCasuale(mondo, rett) {
    const T = UO.CASELLA;
    const c0 = rett ? Math.max(0, Math.floor(rett.sx / T)) : 0;
    const c1 = rett ? Math.min(mondo.larghezza - 1, Math.floor(rett.dx / T)) : mondo.larghezza - 1;
    const r0 = rett ? Math.max(0, Math.floor(rett.sy / T)) : 0;
    const r1 = rett ? Math.min(mondo.altezza - 1, Math.floor(rett.dy / T)) : mondo.altezza - 1;
    for (let tentativo = 0; tentativo < 60; tentativo++) {
      const c = c0 + Math.floor(Math.random() * (c1 - c0 + 1));
      const r = r0 + Math.floor(Math.random() * (r1 - r0 + 1));
      if (!mondo.bloccaPassaggio(c, r)) return { x: (c + 0.5) * T, y: (r + 0.5) * T };
    }
    return { x: mondo.larghezzaPx / 2, y: mondo.altezzaPx / 2 };
  }
};
