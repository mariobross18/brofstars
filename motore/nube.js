/* ==========================================================================
   ULTIMA ORA — motore/nube.js
   La nube di polvere di gesso: dopo 15 secondi avanza dai muri e
   restringe l'aula fino a lasciare libera solo una piccola zona al centro.
   Chi resta nella nube perde salute ogni mezzo secondo, sempre di più.
   Tutti i numeri qui sotto si possono regolare.
   ========================================================================== */
'use strict';

UO.nube = {
  INIZIO: 15,            // secondi: quando comincia ad avanzare
  FINE: 105,             // secondi: quando si ferma (1:45)
  DANNO_MIN: 600,        // danno al secondo all'inizio...
  DANNO_MAX: 1500,       // ...e al massimo (verso i 3 minuti)
  ZONA_FINALE: { larghezza: 7, altezza: 5 }, // zona libera finale, in caselle

  // Il rettangolo di aula ancora libero dalla nube (in pixel)
  rettangolo(partita) {
    const m = partita.mondo, T = UO.CASELLA;
    const t = UO.utile.limita((partita.tempo - this.INIZIO) / (this.FINE - this.INIZIO), 0, 1);
    const cx = m.larghezzaPx / 2, cy = m.altezzaPx / 2;
    const fx = this.ZONA_FINALE.larghezza * T / 2, fy = this.ZONA_FINALE.altezza * T / 2;
    return {
      sx: (cx - fx) * t,
      dx: m.larghezzaPx + (cx + fx - m.larghezzaPx) * t,
      sy: (cy - fy) * t,
      dy: m.altezzaPx + (cy + fy - m.altezzaPx) * t
    };
  },

  attiva(partita) { return partita.tempo >= this.INIZIO; },

  // (x, y) è nella nube? Con "margine" si considera anche la fascia vicina al bordo
  dentro(partita, x, y, margine) {
    if (partita.tempo < this.INIZIO - 8) return false;
    const r = this.rettangolo(partita), m = margine || 0;
    return x < r.sx + m || x > r.dx - m || y < r.sy + m || y > r.dy - m;
  },

  // Un punto al sicuro vicino a (x, y); null se (x, y) è già al sicuro
  puntoSicuro(partita, x, y, margine) {
    if (!this.dentro(partita, x, y, margine)) return null;
    const r = this.rettangolo(partita), T = UO.CASELLA, m = margine + T;
    const px = r.sx + m < r.dx - m ? UO.utile.limita(x, r.sx + m, r.dx - m) : (r.sx + r.dx) / 2;
    const py = r.sy + m < r.dy - m ? UO.utile.limita(y, r.sy + m, r.dy - m) : (r.sy + r.dy) / 2;
    const mondo = partita.mondo;
    let c = Math.floor(px / T), rr = Math.floor(py / T);
    if (mondo.bloccaPassaggio(c, rr)) {
      const v = UO.mondo.casellaLiberaVicina(mondo, c, rr);
      if (v) { c = v.c; rr = v.r; }
    }
    return { x: (c + 0.5) * T, y: (rr + 0.5) * T };
  },

  // Un punto a caso dove camminare, lontano dalla nube
  puntoCasualeSicuro(partita) {
    const r = this.rettangolo(partita), T = UO.CASELLA, m = 1.5 * T;
    const rett = { sx: r.sx + m, sy: r.sy + m, dx: r.dx - m, dy: r.dy - m };
    if (rett.dx <= rett.sx || rett.dy <= rett.sy) return { x: (r.sx + r.dx) / 2, y: (r.sy + r.dy) / 2 };
    return UO.mondo.puntoCasuale(partita.mondo, rett);
  },

  dannoAlSecondo(partita) {
    const t = UO.utile.limita((partita.tempo - this.INIZIO) / (this.FINE + 30 - this.INIZIO), 0, 1);
    return this.DANNO_MIN + (this.DANNO_MAX - this.DANNO_MIN) * t;
  },

  aggiorna(partita, dt) {
    const n = partita.nube;
    // avvisi
    if (!n.avvisoPresto && partita.tempo >= this.INIZIO - 10) {
      n.avvisoPresto = true;
      partita.messaggio('Tra 10 secondi arriva la polvere di gesso!', '#ffd25a');
    }
    if (!n.avvisoInizio && partita.tempo >= this.INIZIO) {
      n.avvisoInizio = true;
      partita.messaggio('La polvere di gesso avanza dai muri!', '#ffd25a');
      UO.audio.suona('avviso');
    }
    if (!n.avvisoFine && partita.tempo >= this.FINE) {
      n.avvisoFine = true;
      partita.messaggio('Resta libero solo il centro dell\'aula!', '#ffd25a');
    }
    if (!this.attiva(partita)) return;

    // danno ogni mezzo secondo a chi è nella nube
    n.tick -= dt;
    if (n.tick > 0) return;
    n.tick = 0.5;
    const danno = this.dannoAlSecondo(partita) * 0.5;
    for (const p of partita.professori) {
      if (!p.vivo || !this.dentro(partita, p.x, p.y, 0)) continue;
      UO.professore.subisciDanno(p, danno, null, partita);
      p.tosse = (p.tosse || 0) - 0.5;
      if (p.tosse <= 0 && p.vivo) {
        p.tosse = 1.5;
        partita.testo(p.x, p.y - p.raggio - 72, 'Coff! Coff!', '#e6e6e6');
        UO.audio.suona('tosse', p);
      }
    }
  }
};
