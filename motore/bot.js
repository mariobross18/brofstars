/* ==========================================================================
   ULTIMA ORA — motore/bot.js
   L'intelligenza dei professori comandati dal computer.
   Un bot è un "controllore" come il giocatore: produce le stesse
   intenzioni (muoviti, mira, attacca, super, gadget), quindi non bara:
   vede solo fin dove vedresti tu e non vede chi è nascosto.
   Cosa fa, in ordine di importanza:
     1. scappa dalla nube di gesso;
     2. con poca salute si rifugia in un nascondiglio (o scappa);
     3. se vede un avversario lo combatte (si sposta di lato, spara,
        usa super e gadget);
     4. altrimenti raccoglie le tazzine e rompe zaini e scatoloni;
     5. se non c'è niente da fare gira per l'aula.
   ========================================================================== */
'use strict';

UO.bot = {
  // reazione: secondi prima di sparare a un nuovo bersaglio
  // errore: imprecisione della mira (gradi, misurati su un bersaglio a 3 caselle)
  // previsione: quanto anticipa i movimenti dell'avversario (0-1)
  // ritirata: sotto questa salute (0-1) prova a scappare
  DIFFICOLTA: {
    // (la facilità viene da riflessi lenti e pochi colpi al secondo, non da una mira sbagliata:
    //  una mira molto imprecisa penalizzerebbe solo chi spara da lontano)
    facile:    { nome: 'Facile',    reazione: 1.1,  errore: 8, attesaExtra: 3.2, previsione: 0.7,  aggressivita: 0.2,  ritirata: 0.45 },
    normale:   { nome: 'Normale',   reazione: 0.8,  errore: 6, attesaExtra: 2.0, previsione: 0.85, aggressivita: 0.4,  ritirata: 0.45 },
    difficile: { nome: 'Difficile', reazione: 0.45, errore: 4, attesaExtra: 0.9, previsione: 1,    aggressivita: 0.65, ritirata: 0.45 }
  },

  VISTA: 8,       // caselle: fin dove vede (circa quanto vedi tu sullo schermo)
  MEMORIA: 3,     // secondi: per quanto si ricorda di chi l'ha colpito
  FASE_RACCOLTA: 25,   // secondi iniziali in cui pensa soprattutto agli zaini...
  VICINO_RACCOLTA: 3,  // ...e attacca solo chi è entro 3 caselle (o chi lo colpisce)

  crea() {
    const cervello = {
      bersaglio: null,
      ripensa: 0,
      tempoVisto: 0,
      errore: 0,
      attesaSparo: 0.5 + Math.random(),
      percorso: null,
      metaPercorso: '',
      ricalcola: 0,
      lato: Math.random() < 0.5 ? 1 : -1,
      cambiaLato: 1 + Math.random(),
      meta: null,
      rifugio: null,
      cassa: null,
      cercaCassa: 0,
      incastrato: 0,
      controllo: { x: 0, y: 0, tempo: 0 }
    };
    return {
      bot: true,
      cervello,
      leggi(p, partita) { return UO.bot.pensa(p, partita, cervello); }
    };
  },

  pensa(p, partita, c) {
    const dt = UO.ciclo.PASSO, T = UO.CASELLA, U = UO.utile, m = partita.mondo;
    const liv = this.DIFFICOLTA[partita.difficolta] || this.DIFFICOLTA.normale;
    const att = p.scheda.attacco;
    const gittata = Math.max(UO.abilita.portata(att), 1.2 * T);
    const salute = p.salute / p.saluteMax;
    const i = { mx: 0, my: 0, mira: p.mira, distanza: p.distanzaMira, attacca: false, super: false, gadget: false };

    // ---- 1) Chi attaccare (ci ripensa ogni mezzo secondo, o subito se viene colpito) ----
    c.ripensa -= dt;
    const appenaColpito = p.ultimoAggressore && partita.tempo - p.tempoAggressione < dt * 1.5 && p.ultimoAggressore !== c.bersaglio;
    if (c.ripensa <= 0 || appenaColpito || !c.bersaglio || !UO.professore.visibilePer(c.bersaglio, p)) {
      c.ripensa = 0.5;
      const nuovo = this.scegliBersaglio(p, partita, c.bersaglio);
      if (nuovo !== c.bersaglio) { c.bersaglio = nuovo; c.tempoVisto = 0; }
    }
    // Combatte davvero solo se l'avversario è vicino, se l'ha colpito,
    // oppure se si sente più forte (salute e caffè). All'inizio pensa agli zaini.
    let b = c.bersaglio;
    if (b) {
      const dist = U.distanza(p.x, p.y, b.x, b.y);
      const vicino = partita.tempo < this.FASE_RACCOLTA ? dist <= this.VICINO_RACCOLTA * T : dist <= gittata * 1.1;
      const loHaColpito = p.ultimoAggressore === b && partita.tempo - p.tempoAggressione < this.MEMORIA;
      if (!vicino && !loHaColpito) {
        const piuForte = p.salute * p.bonusDanno >= b.salute * b.bonusDanno * (1.4 - 0.6 * liv.aggressivita);
        if (!piuForte || this.cassaVicina(p, partita, c)) b = null;
      }
    }
    const d = b ? U.distanza(p.x, p.y, b.x, b.y) : Infinity;
    const angB = b ? Math.atan2(b.y - p.y, b.x - p.x) : 0;
    const libero = b ? (att.tipo === 'parabola' || this.lineaDiTiro(partita, p, b, d)) : false;
    c.tempoVisto = (b && libero) ? c.tempoVisto + dt : 0;
    const inFuga = !!b && salute < liv.ritirata && salute < b.salute / b.saluteMax;

    c.cambiaLato -= dt;
    if (c.cambiaLato <= 0) { c.lato *= -1; c.cambiaLato = 0.8 + Math.random() * 1.2; }
    c.attesaSparo -= dt;

    // ---- 2) Dove andare ----
    let dir = null, cassa = null;
    const sicuro = UO.nube.puntoSicuro(partita, p.x, p.y, 1.5 * T);

    if (c.incastrato > 0) {
      // era incastrato: per un attimo va verso un altro punto
      c.incastrato -= dt;
      if (!c.meta) c.meta = UO.nube.puntoCasualeSicuro(partita);
      dir = this.vaiVerso(p, partita, c, c.meta.x, c.meta.y);
    } else if (sicuro) {
      // la nube è vicina: prima di tutto mettersi al sicuro
      dir = this.vaiVerso(p, partita, c, sicuro.x, sicuro.y);
    } else if (inFuga || (c.rifugio && salute < 0.7 && !(b && d < 2 * T))) {
      // poca salute: nascondersi per rigenerarsi
      if (!c.rifugio || UO.nube.dentro(partita, c.rifugio.x, c.rifugio.y, T)) c.rifugio = this.cercaRifugio(p, partita, b);
      if (c.rifugio) {
        if (U.distanza(p.x, p.y, c.rifugio.x, c.rifugio.y) > T * 0.3) dir = this.vaiVerso(p, partita, c, c.rifugio.x, c.rifugio.y);
      } else if (b) {
        dir = this.direzioneLibera(p, partita, angB + Math.PI, c);
      }
    } else if (b) {
      c.rifugio = null;
      const ideale = gittata * (0.85 - 0.35 * liv.aggressivita);
      if (!libero || d > gittata * 0.9) {
        dir = this.vaiVerso(p, partita, c, b.x, b.y);
      } else {
        // a distanza di tiro: si sposta di lato e corregge la distanza
        const avanti = d > ideale * 1.15 ? 0.6 : (d < ideale * 0.75 ? -0.8 : 0);
        const lato = angB + Math.PI / 2 * c.lato;
        const vx = Math.cos(lato) + Math.cos(angB) * avanti;
        const vy = Math.sin(lato) + Math.sin(angB) * avanti;
        dir = this.direzioneLibera(p, partita, Math.atan2(vy, vx), c);
      }
    } else {
      c.rifugio = null;
      const tazzina = this.tazzinaVicina(p, partita);
      if (tazzina) {
        dir = this.vaiVerso(p, partita, c, tazzina.x, tazzina.y);
      } else if ((cassa = this.cassaVicina(p, partita, c))) {
        const dc = U.distanza(p.x, p.y, cassa.x, cassa.y);
        const ang = Math.atan2(cassa.y - p.y, cassa.x - p.x);
        const tiroLibero = att.tipo === 'parabola' || UO.mondo.distanzaLibera(m, p.x, p.y, ang, dc) >= dc - T * 0.75;
        if (tiroLibero && dc <= gittata * 0.8) cassa.aTiro = true;
        else dir = this.vaiVerso(p, partita, c, cassa.x, cassa.y);
      } else {
        if (!c.meta || U.distanza(p.x, p.y, c.meta.x, c.meta.y) < T || UO.nube.dentro(partita, c.meta.x, c.meta.y, 2 * T)) {
          c.meta = UO.nube.puntoCasualeSicuro(partita);
        }
        dir = this.vaiVerso(p, partita, c, c.meta.x, c.meta.y);
      }
      if (dir) i.mira = Math.atan2(dir.y, dir.x);
    }

    // ---- 3) Mira e azioni ----
    if (b) {
      // anticipa un po' il movimento dell'avversario, con un po' di errore
      const velColpo = (att.velocitaColpo || 16) * T;
      const tVolo = att.tipo === 'parabola' ? 0.7 : (att.tipo === 'proiettile' ? d / velColpo : 0);
      const px = b.x + b.vx * tVolo * liv.previsione;
      const py = b.y + b.vy * tVolo * liv.previsione;
      // l'errore è uno sbaglio "di lato" (in pixel): così da lontano non diventa enorme
      i.mira = Math.atan2(py - p.y, px - p.x) + Math.atan2(c.errore, Math.max(d, T));
      i.distanza = U.distanza(p.x, p.y, px, py);

      if (libero && d <= gittata && c.tempoVisto >= liv.reazione && c.attesaSparo <= 0 && p.munizioni >= 1) {
        i.attacca = true;
        c.attesaSparo = (att.pausa || 0.3) + liv.attesaExtra * (0.5 + Math.random());
        c.errore = this.sbaglio(liv);
      }
      if (p.caricaSuper >= 1 && p.scheda.super && c.tempoVisto >= liv.reazione &&
          this.conviene(p, p.scheda.super, b, d, libero, salute, false)) {
        i.super = true;
      }
      const g = p.scheda.gadget;
      if (g && p.gadgetRimasti > 0 && p.attesaGadget <= 0 && this.conviene(p, g, b, d, libero, salute, true)) {
        i.gadget = true;
        if (g.tipo === 'scatto' && !(g.danno > 0)) {
          // scatto per scappare: nella direzione opposta all'avversario
          i.mira = angB + Math.PI + U.casuale(-0.5, 0.5);
          i.attacca = false;
          i.super = false;
        }
      }
    } else if (cassa && cassa.aTiro) {
      // rompe zaini e scatoloni per prendere le tazzine (tiene una munizione di scorta)
      i.distanza = U.distanza(p.x, p.y, cassa.x, cassa.y);
      i.mira = Math.atan2(cassa.y - p.y, cassa.x - p.x) + Math.atan2(c.errore * 0.5, Math.max(i.distanza, T));
      if (c.attesaSparo <= 0 && p.munizioni >= 1.5) {
        i.attacca = true;
        c.attesaSparo = (att.pausa || 0.3) + liv.attesaExtra * (0.5 + Math.random());
      }
    }

    // ---- 4) Se è rimasto fermo troppo a lungo, cambia strada ----
    if (dir) {
      c.controllo.tempo += dt;
      if (c.controllo.tempo >= 0.8) {
        if (U.distanza(p.x, p.y, c.controllo.x, c.controllo.y) < 0.25 * T) {
          c.lato *= -1;
          c.meta = UO.nube.puntoCasualeSicuro(partita);
          c.percorso = null;
          c.incastrato = 1;
        }
        c.controllo = { x: p.x, y: p.y, tempo: 0 };
      }
      i.mx = dir.x;
      i.my = dir.y;
    } else {
      c.controllo = { x: p.x, y: p.y, tempo: 0 };
    }
    return i;
  },

  // Di quanto sbaglia la mira, di lato (in pixel): "errore" in gradi vale per un bersaglio a 3 caselle
  sbaglio(liv) {
    return Math.tan(UO.utile.gradi(liv.errore)) * 3 * UO.CASELLA * (Math.random() * 2 - 1);
  },

  // Preferisce avversari vicini e già feriti; tende a restare su quello che ha
  scegliBersaglio(p, partita, attuale) {
    const T = UO.CASELLA;
    let migliore = null, punteggioMigliore = Infinity;
    for (const b of partita.professori) {
      if (b === p || !UO.professore.visibilePer(b, p)) continue;
      const d = UO.utile.distanza(p.x, p.y, b.x, b.y);
      const loHaColpito = p.ultimoAggressore === b && partita.tempo - p.tempoAggressione < this.MEMORIA;
      if (d > this.VISTA * T && !loHaColpito) continue;
      let punti = d + (b.salute / b.saluteMax) * 3 * T;
      if (b === attuale) punti -= 2 * T;
      if (punti < punteggioMigliore) { punteggioMigliore = punti; migliore = b; }
    }
    return migliore;
  },

  lineaDiTiro(partita, p, b, d) {
    const ang = Math.atan2(b.y - p.y, b.x - p.x);
    return UO.mondo.distanzaLibera(partita.mondo, p.x, p.y, ang, d) >= d - b.raggio;
  },

  // La tazzina più vicina che vede (lontana dalla nube)
  tazzinaVicina(p, partita) {
    let migliore = null, dm = this.VISTA * UO.CASELLA;
    for (const t of partita.tazzine) {
      const d = UO.utile.distanza(p.x, p.y, t.x, t.y);
      if (d < dm && !UO.nube.dentro(partita, t.x, t.y, UO.CASELLA)) { dm = d; migliore = t; }
    }
    return migliore;
  },

  // Lo zaino o lo scatolone più vicino (ci ripensa ogni mezzo secondo).
  // Ogni cassa viene "prenotata" da un bot solo, così i bot si sparpagliano.
  cassaVicina(p, partita, c) {
    const T = UO.CASELLA, m = partita.mondo;
    const prenotate = partita.prenotazioni || (partita.prenotazioni = new Map());
    c.cercaCassa -= UO.ciclo.PASSO;
    const k = c.cassa && m.casella(c.cassa.c, c.cassa.r);
    if (c.cercaCassa <= 0 || !k || !k.tazzina) {
      c.cercaCassa = 0.5;
      if (c.cassa && prenotate.get(c.cassa.chiave) === p) prenotate.delete(c.cassa.chiave);
      c.cassa = null;
      let dm = 12 * T;
      for (let r = 0; r < m.altezza; r++) {
        for (let cc = 0; cc < m.larghezza; cc++) {
          const kk = m.caselle[r][cc];
          if (!kk.tazzina) continue;
          const chiave = cc + ',' + r;
          const altro = prenotate.get(chiave);
          if (altro && altro !== p && altro.vivo) continue;
          const x = (cc + 0.5) * T, y = (r + 0.5) * T;
          const d = UO.utile.distanza(p.x, p.y, x, y);
          if (d < dm && !UO.nube.dentro(partita, x, y, T)) { dm = d; c.cassa = { c: cc, r, x, y, chiave }; }
        }
      }
      if (c.cassa) prenotate.set(c.cassa.chiave, p);
    }
    return c.cassa ? { x: c.cassa.x, y: c.cassa.y, aTiro: false } : null;
  },

  // Il nascondiglio più comodo: vicino a sé, lontano dall'avversario, fuori dalla nube
  cercaRifugio(p, partita, b) {
    const T = UO.CASELLA;
    let migliore = null, punteggio = Infinity;
    for (const h of partita.mondo.nascondigli) {
      const d = UO.utile.distanza(p.x, p.y, h.x, h.y);
      if (d > 10 * T || UO.nube.dentro(partita, h.x, h.y, T)) continue;
      const punti = d - (b ? 0.6 * UO.utile.distanza(b.x, b.y, h.x, h.y) : 0);
      if (punti < punteggio) { punteggio = punti; migliore = h; }
    }
    return migliore;
  },

  // Conviene usare questa abilità adesso?
  conviene(p, a, b, d, libero, salute, gadget) {
    const portata = UO.abilita.portata(a), T = UO.CASELLA;
    const bersaglioDebole = b.salute / b.saluteMax < 0.5;
    switch (a.tipo) {
      case 'scudo':
      case 'cura':
        return salute < 0.5 && p.tempoFuoriCombattimento < 2;
      case 'invisibilita':
        return salute < 0.4;
      case 'scatto':
        if ((a.danno || 0) > 0) return libero && d <= portata && d > 1.2 * T;
        return salute < 0.4 && d < 4 * T;
      case 'proiettile':
      case 'corpo_a_corpo':
        return libero && d <= portata * 0.9 && (!gadget || bersaglioDebole);
      case 'parabola':
      case 'zona':
        return d <= portata && (!gadget || bersaglioDebole);
      default:
        return false;
    }
  },

  // Prova la direzione voluta; se è bloccata prova a ruotare un po'
  direzioneLibera(p, partita, angolo, c) {
    const T = UO.CASELLA;
    for (const delta of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const a = angolo + delta * c.lato;
      const x = p.x + Math.cos(a) * T * 0.8, y = p.y + Math.sin(a) * T * 0.8;
      if (UO.mondo.passaggioLibero(partita.mondo, p.x, p.y, x, y, p.raggio * 0.7) &&
          !UO.nube.dentro(partita, x, y, 0)) {
        return { x: Math.cos(a), y: Math.sin(a) };
      }
    }
    return null;
  },

  // Direzione per raggiungere (x, y): in linea retta se si può, altrimenti col percorso
  vaiVerso(p, partita, c, x, y) {
    const T = UO.CASELLA, m = partita.mondo, r = p.raggio * 0.7;
    const d = UO.utile.distanza(p.x, p.y, x, y);
    if (d < 4) return null;
    if (UO.mondo.passaggioLibero(m, p.x, p.y, x, y, r)) {
      c.percorso = null;
      return { x: (x - p.x) / d, y: (y - p.y) / d };
    }
    c.ricalcola -= UO.ciclo.PASSO;
    const meta = Math.floor(x / T) + ',' + Math.floor(y / T);
    if (!c.percorso || c.ricalcola <= 0 || c.metaPercorso !== meta) {
      c.percorso = UO.mondo.percorso(m, p.x, p.y, x, y) || [];
      c.metaPercorso = meta;
      c.ricalcola = 0.6;
    }
    // salta le tappe già raggiunte o che si possono "tagliare"
    while (c.percorso.length > 1 && UO.mondo.passaggioLibero(m, p.x, p.y, c.percorso[1].x, c.percorso[1].y, r)) c.percorso.shift();
    while (c.percorso.length && UO.utile.distanza(p.x, p.y, c.percorso[0].x, c.percorso[0].y) < T * 0.3) c.percorso.shift();
    const tappa = c.percorso[0];
    if (!tappa) return null;
    const dd = UO.utile.distanza(p.x, p.y, tappa.x, tappa.y);
    return { x: (tappa.x - p.x) / dd, y: (tappa.y - p.y) / dd };
  }
};
