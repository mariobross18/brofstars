/* ==========================================================================
   ULTIMA ORA — motore/professore.js
   Un professore in partita: posizione, salute, munizioni, super, gadget,
   stati (rallentato, stordito, scudo, invisibile...).
   Le sue caratteristiche arrivano dalla scheda (professori/<id>.js);
   chi lo guida (giocatore o bot) è il suo "controllore".
   ========================================================================== */
'use strict';

UO.professore = {
  RAGGIO: 0.4,                 // ingombro del professore, in caselle
  MUNIZIONI: 3,
  PAUSA_TRA_COLPI: 0.3,        // secondi minimi tra due attacchi
  RIGENERA_DOPO: 3,            // secondi senza sparare né essere colpiti...
  RIGENERA_PERCENTUALE: 0.10,  // ...poi recupera il 10% della salute al secondo
  GADGET_USI: 3,
  GADGET_ATTESA: 5,            // secondi tra un gadget e l'altro
  RALLENTAMENTO: 0.6,          // da rallentato si muove al 60%
  STATI: ['rallentato', 'stordito', 'scudo', 'invisibile', 'rivelato'],

  crea(scheda, opzioni) {
    return {
      scheda,
      nome: opzioni.nome || scheda.nome,
      colore: scheda.aspetto.colore,
      coloreSegno: opzioni.coloreSegno || '#ffffff', // anello ai piedi e colore del nome
      giocatore: !!opzioni.giocatore,
      controllore: opzioni.controllore || null,
      x: opzioni.x,
      y: opzioni.y,
      vx: 0,
      vy: 0,
      raggio: this.RAGGIO * UO.CASELLA,
      saluteMax: scheda.statistiche.salute,
      salute: scheda.statistiche.salute,
      bonusDanno: 1,               // +10% per ogni tazzina di caffè
      tazzine: 0,
      nascosto: false,             // dentro un nascondiglio (tende, cappotti, piante)
      scoperto: 0,                 // secondi in cui resta visibile anche se nascosto
      munizioni: this.MUNIZIONI,
      attesaColpo: 0,
      mira: opzioni.mira || 0,
      distanzaMira: 0,
      mostraGuida: true,           // true, 'attacco', 'super' oppure false (comandi touch)
      versoDestra: true,
      inMovimento: false,
      passo: 0,
      caricaSuper: 0,              // da 0 a 1
      gadgetRimasti: this.GADGET_USI,
      attesaGadget: 0,
      tempoFuoriCombattimento: 0,  // secondi dall'ultimo colpo dato o ricevuto
      stati: { rallentato: 0, stordito: 0, scudo: 0, riduzioneScudo: 0, invisibile: 0, rivelato: 0 },
      scatto: null,
      spinta: null,
      vivo: true,
      lampeggio: 0,
      ultimoAggressore: null,
      tempoAggressione: -99,
      eliminazioni: 0,
      dannoInflitto: 0,
      posizione: 0
    };
  },

  aggiorna(p, dt, partita) {
    if (!p.vivo) return;
    const st = p.scheda.statistiche, s = p.stati;
    const x0 = p.x, y0 = p.y;

    for (const k of this.STATI) if (s[k] > 0) s[k] = Math.max(0, s[k] - dt);
    p.attesaColpo = Math.max(0, p.attesaColpo - dt);
    p.attesaGadget = Math.max(0, p.attesaGadget - dt);
    p.lampeggio = Math.max(0, p.lampeggio - dt);
    p.scoperto = Math.max(0, p.scoperto - dt);
    p.tempoFuoriCombattimento += dt;

    // Il controllore decide cosa fare. Da stordito non si può fare nulla.
    const i = (p.controllore && s.stordito <= 0) ? p.controllore.leggi(p, partita) : null;

    // Movimento: lo scatto e le spinte hanno la precedenza sui comandi
    p.inMovimento = false;
    if (p.scatto) {
      UO.abilita.aggiornaScatto(p, dt, partita);
    } else if (p.spinta) {
      p.x += p.spinta.vx * dt;
      p.y += p.spinta.vy * dt;
      p.spinta.tempo -= dt;
      if (p.spinta.tempo <= 0) p.spinta = null;
    } else if (i) {
      const v = st.velocita * UO.CASELLA * (s.rallentato > 0 ? this.RALLENTAMENTO : 1);
      p.x += i.mx * v * dt;
      p.y += i.my * v * dt;
      p.inMovimento = (i.mx !== 0 || i.my !== 0);
    }
    if (i) {
      if (typeof i.mira === 'number') p.mira = i.mira;
      if (typeof i.distanza === 'number') p.distanzaMira = i.distanza;
    }
    UO.mondo.risolviCollisioni(p, partita.mondo);
    p.vx = (p.x - x0) / dt;
    p.vy = (p.y - y0) / dt;
    const sotto = partita.mondo.casella(Math.floor(p.x / UO.CASELLA), Math.floor(p.y / UO.CASELLA));
    p.nascosto = !!(sotto && sotto.nascondiglio);
    if (p.inMovimento) p.passo += dt * 12;
    p.versoDestra = Math.cos(p.mira) >= 0;

    // Munizioni: si ricaricano da sole, una alla volta
    if (p.munizioni < this.MUNIZIONI) {
      p.munizioni = Math.min(this.MUNIZIONI, p.munizioni + dt / st.ricarica);
    }
    // Salute: si rigenera se per un po' non spari e non vieni colpito
    if (p.tempoFuoriCombattimento >= this.RIGENERA_DOPO && p.salute < p.saluteMax) {
      p.salute = Math.min(p.saluteMax, p.salute + p.saluteMax * this.RIGENERA_PERCENTUALE * dt);
    }

    if (!i || p.scatto) return;
    this.azioni(p, i, partita);
  },

  // Attacco base, super e gadget
  azioni(p, i, partita) {
    const sc = p.scheda;

    if (i.attacca && p.munizioni >= 1 && p.attesaColpo <= 0) {
      p.munizioni -= 1;
      p.attesaColpo = sc.attacco.pausa || this.PAUSA_TRA_COLPI;
      UO.abilita.esegui(p, sc.attacco, partita, 'attacco');
    }

    if (i.super) {
      if (!sc.super) partita.avviso(p, 'Questo professore non ha una super');
      else if (p.caricaSuper < 1) partita.avviso(p, 'La super non è ancora carica');
      else if (UO.abilita.esegui(p, sc.super, partita, 'super')) {
        p.caricaSuper = 0;
        partita.annunciaSuper(p);
      }
    }

    if (i.gadget) {
      if (!sc.gadget) partita.avviso(p, 'Questo professore non ha un gadget');
      else if (p.gadgetRimasti <= 0) partita.avviso(p, 'Gadget esauriti');
      else if (p.attesaGadget > 0) partita.avviso(p, 'Gadget in ricarica');
      else if (UO.abilita.esegui(p, sc.gadget, partita, 'gadget')) {
        p.gadgetRimasti--;
        p.attesaGadget = this.GADGET_ATTESA;
      }
    }
  },

  // Chi spara o viene colpito smette di rigenerarsi, perde l'invisibilità
  // e per 1 secondo si vede anche se è in un nascondiglio
  entraInCombattimento(p) {
    p.tempoFuoriCombattimento = 0;
    p.stati.invisibile = 0;
    p.scoperto = 1;
  },

  // Tazzina di caffè: +10% di salute massima (e la salute in più) e +10% di danno
  raccogliTazzina(p, partita) {
    const extra = p.scheda.statistiche.salute * 0.1;
    p.tazzine++;
    p.saluteMax += extra;
    p.salute += extra;
    p.bonusDanno = 1 + 0.1 * p.tazzine;
    partita.testo(p.x, p.y - p.raggio - 50, '+1 caffè', '#ffcf7a');
    partita.effetto('luccichio', p.x, p.y);
    UO.audio.suona('tazzina', p);
  },

  subisciDanno(p, danno, autore, partita) {
    if (!p.vivo || danno <= 0) return;
    if (p.stati.scudo > 0) danno *= (1 - p.stati.riduzioneScudo);
    danno = Math.round(danno);
    p.salute -= danno;
    p.lampeggio = 0.12;
    this.entraInCombattimento(p);
    if (autore && autore !== p) {
      autore.dannoInflitto += danno;
      p.ultimoAggressore = autore;     // i bot reagiscono a chi li colpisce
      p.tempoAggressione = partita.tempo;
    }
    partita.testo(p.x + UO.utile.casuale(-10, 10), p.y - p.raggio - 50, '-' + danno, p.giocatore ? '#ff9a3c' : '#ffffff');

    if (p.salute <= 0) {
      p.salute = 0;
      p.vivo = false;
      p.scatto = null;
      p.spinta = null;
      partita.eliminato(p, autore);
    }
  },

  cura(p, quantita, partita) {
    if (!p.vivo) return;
    const prima = p.salute;
    p.salute = Math.min(p.saluteMax, p.salute + quantita);
    const q = Math.round(p.salute - prima);
    if (q > 0) partita.testo(p.x, p.y - p.raggio - 50, '+' + q, '#6dff8a');
    partita.effetto('cura', p.x, p.y);
  },

  // L'osservatore può vedere b?
  //  - invisibile: solo da vicinissimo (1,5 caselle)
  //  - in un nascondiglio: solo entro 2 caselle, o per 1 secondo dopo che ha sparato
  visibilePer(b, osservatore) {
    if (!b.vivo) return false;
    if (b === osservatore || b.stati.rivelato > 0) return true;
    const d = UO.utile.distanza(b.x, b.y, osservatore.x, osservatore.y);
    if (b.stati.invisibile > 0) return d < 1.5 * UO.CASELLA;
    if (b.nascosto && b.scoperto <= 0) return d < 2 * UO.CASELLA;
    return true;
  },

  // Nascosto agli occhi degli altri (per disegnarlo semitrasparente a chi lo guida)
  celato(p) {
    return (p.stati.invisibile > 0 || (p.nascosto && p.scoperto <= 0)) && p.stati.rivelato <= 0;
  }
};
