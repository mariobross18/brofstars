/* ==========================================================================
   ULTIMA ORA — motore/abilita.js
   I "mattoncini" con cui si costruiscono attacco base, super e gadget.
   Nella scheda di un professore si scrive  tipo: 'proiettile'  (ecc.)
   e il motore usa il mattoncino con quel nome.
   L'elenco dei parametri di ogni mattoncino è in GAME_DESIGN.md (par. 6.2).
   ========================================================================== */
'use strict';

UO.abilita = {
  avvisati: new Set(),

  esegui(prof, a, partita, quale) {
    const mattoncino = this.tipi[a.tipo];
    if (!mattoncino) {
      if (!this.avvisati.has(a.tipo)) {
        this.avvisati.add(a.tipo);
        console.warn('Mattoncino "' + a.tipo + '" sconosciuto.');
      }
      partita.avviso(prof, 'Abilità "' + a.tipo + '" sconosciuta');
      return false;
    }
    if (this.offensiva(a)) UO.professore.entraInCombattimento(prof);
    mattoncino.call(this, prof, a, partita, quale);
    UO.audio.suona(quale === 'super' ? 'super' : (this.SUONI[a.tipo] || 'gadget'), prof);
    return true;
  },

  // Il suono di ogni mattoncino
  SUONI: {
    proiettile: 'sparo', parabola: 'lancio', corpo_a_corpo: 'fendente', scatto: 'scatto',
    zona: 'zona', scudo: 'scudo', cura: 'cura', invisibilita: 'invisibile'
  },

  // Le abilità che fanno male interrompono rigenerazione e invisibilità
  offensiva(a) {
    return ['proiettile', 'parabola', 'corpo_a_corpo', 'zona'].includes(a.tipo) ||
      (a.tipo === 'scatto' && (a.danno || 0) > 0);
  },

  // Fin dove arriva un'abilità, in pixel
  portata(a) {
    const T = UO.CASELLA;
    switch (a.tipo) {
      case 'proiettile': return (a.gittata || 6) * T;
      case 'parabola': return (a.gittata || 7) * T;
      case 'corpo_a_corpo': return (a.gittata || 1.6) * T;
      case 'zona': return a.dove === 'se' ? (a.raggio || 1.5) * T : (a.gittata || 5) * T;
      case 'scatto': return (a.distanza || 3) * T;
      default: return 0;
    }
  },

  // Punto di arrivo per le abilità "a bersaglio": dove si mira, ma non oltre la gittata
  puntoMira(prof, massimo) {
    const d = UO.utile.limita(prof.distanzaMira || massimo, UO.CASELLA, massimo);
    return { x: prof.x + Math.cos(prof.mira) * d, y: prof.y + Math.sin(prof.mira) * d };
  },

  // Le super (e chi ha l'effetto 'distruggeCoperture') rompono subito banchi, zaini e scatoloni
  distrugge(a, quale) {
    return quale === 'super' || (a.effetti || []).some(e => e === 'distruggeCoperture' || (e && e.tipo === 'distruggeCoperture'));
  },

  // Colore dei colpi: 'coloreColpo' può essere un colore o un elenco di colori che si alternano
  coloreColpo(a, prof, k) {
    if (Array.isArray(a.coloreColpo) && a.coloreColpo.length) return a.coloreColpo[(k || 0) % a.coloreColpo.length];
    return a.coloreColpo || prof.colore;
  },

  // Quanta super carica un colpo andato a segno (solo l'attacco base carica la super)
  quota(prof, quale, n) {
    return quale === 'attacco' ? 1 / (prof.scheda.statistiche.colpiPerSuper * (n || 1)) : 0;
  },

  colpisci(b, danno, effetti, autore, partita, quotaSuper, sorgente) {
    if (!b.vivo) return;
    UO.professore.subisciDanno(b, danno * (autore ? autore.bonusDanno : 1), autore, partita);
    if (danno > 0) UO.audio.suona(b.giocatore ? 'colpitoTu' : 'colpo', b);
    if (quotaSuper && autore) {
      const prima = autore.caricaSuper;
      autore.caricaSuper = Math.min(1, autore.caricaSuper + quotaSuper);
      if (autore.giocatore && prima < 1 && autore.caricaSuper >= 1) UO.audio.suona('superPronta');
    }
    // ogni tanto chi colpisce dice una delle sue frasi
    if (autore && autore !== b && danno > 0 && Math.random() < 0.25 && partita.tempo >= (autore.prossimaFrase || 0)) {
      autore.prossimaFrase = partita.tempo + 7;
      partita.dice(autore, 'colpo');
    }
    this.applicaEffetti(b, effetti, sorgente || autore, partita);
  },

  /* Effetti: 'rallenta', 'stordisce', 'respinge', 'rivela', 'distruggeCoperture'.
     Si possono scrivere semplici ('rallenta') o con dettagli ({ tipo: 'rallenta', durata: 2 }). */
  applicaEffetti(b, effetti, sorgente) {
    if (!effetti || !b.vivo) return;
    for (const e of effetti) {
      const ef = typeof e === 'string' ? { tipo: e } : e;
      switch (ef.tipo) {
        case 'rallenta':
          b.stati.rallentato = Math.max(b.stati.rallentato, ef.durata || 1.5);
          break;
        case 'stordisce':
          b.stati.stordito = Math.max(b.stati.stordito, ef.durata || 0.8);
          break;
        case 'rivela':
          b.stati.rivelato = Math.max(b.stati.rivelato, ef.durata || 3);
          break;
        case 'respinge': {
          const ang = Math.atan2(b.y - sorgente.y, b.x - sorgente.x);
          const forza = (ef.forza || 2) * UO.CASELLA, tempo = 0.2;
          b.spinta = { vx: Math.cos(ang) * forza / tempo, vy: Math.sin(ang) * forza / tempo, tempo };
          break;
        }
        // 'distruggeCoperture' agisce sugli arredi: arriva con la tappa 3
      }
    }
  },

  /* ======================= I MATTONCINI ======================= */
  tipi: {
    /* Colpo dritto (uno o più, anche a ventaglio) */
    proiettile(prof, a, partita, quale) {
      const T = UO.CASELLA;
      const n = a.numero || 1;
      const apertura = UO.utile.gradi(a.ventaglio || 0);
      const velocita = (a.velocitaColpo || 16) * T;
      const quotaSuper = this.quota(prof, quale, n);
      const distrugge = this.distrugge(a, quale);

      for (let k = 0; k < n; k++) {
        const angolo = prof.mira + (n > 1 ? -apertura / 2 + apertura * k / (n - 1) : 0);
        const cos = Math.cos(angolo), sin = Math.sin(angolo);
        partita.proiettili.push({
          x: prof.x + cos * prof.raggio * 0.8,
          y: prof.y + sin * prof.raggio * 0.8,
          vx: cos * velocita,
          vy: sin * velocita,
          percorsa: 0,
          gittata: (a.gittata || 6) * T,
          danno: a.danno || 0,
          effetti: a.effetti,
          perfora: !!a.perfora,
          distrugge,
          colpiti: new Set(),
          raggio: a.raggioColpo || 8,
          aspetto: a.aspetto || 'pallina',
          colore: this.coloreColpo(a, prof, k),
          autore: prof,
          quotaSuper,
          eta: 0,
          vivo: true
        });
      }
    },

    /* Lancio a parabola: scavalca gli ostacoli ed esplode in un'area */
    parabola(prof, a, partita, quale) {
      const T = UO.CASELLA, massimo = (a.gittata || 7) * T;
      const arrivo = this.puntoMira(prof, massimo);
      const dist = UO.utile.distanza(prof.x, prof.y, arrivo.x, arrivo.y);
      partita.lanci.push({
        x0: prof.x, y0: prof.y, x1: arrivo.x, y1: arrivo.y,
        t: 0,
        durata: a.durataVolo || (0.45 + 0.35 * dist / massimo),
        altezza: 40 + dist * 0.15,
        area: (a.area || 1.2) * T,
        danno: a.danno || 0,
        effetti: a.effetti,
        zona: a.zona || null,
        distrugge: this.distrugge(a, quale),
        aspetto: a.aspetto || 'pallina',
        colore: this.coloreColpo(a, prof, 0),
        autore: prof,
        quotaSuper: this.quota(prof, quale, 1)
      });
    },

    /* Colpo ravvicinato ad arco davanti a sé */
    corpo_a_corpo(prof, a, partita, quale) {
      const T = UO.CASELLA;
      const portata = (a.gittata || 1.6) * T, arco = UO.utile.gradi(a.arco || 100);
      let primo = true;
      for (const b of partita.professori) {
        if (!b.vivo || b === prof) continue;
        const d = UO.utile.distanza(prof.x, prof.y, b.x, b.y);
        if (d > portata + b.raggio) continue;
        const ang = Math.atan2(b.y - prof.y, b.x - prof.x);
        if (Math.abs(UO.utile.angoloDiff(ang, prof.mira)) > arco / 2 && d > prof.raggio + b.raggio + 4) continue;
        if (UO.mondo.distanzaLibera(partita.mondo, prof.x, prof.y, ang, d) < d - b.raggio) continue;
        this.colpisci(b, a.danno || 0, a.effetti, prof, partita, primo ? this.quota(prof, quale, 1) : 0, prof);
        partita.effetto('colpo', b.x, b.y);
        primo = false;
      }
      // colpisce anche gli arredi che ha davanti
      UO.mondo.danneggiaArea(partita,
        prof.x + Math.cos(prof.mira) * portata * 0.55, prof.y + Math.sin(prof.mira) * portata * 0.55,
        portata * 0.5, (a.danno || 0) * prof.bonusDanno, this.distrugge(a, quale));
      partita.effetto('fendente', prof.x, prof.y, { angolo: prof.mira, raggio: portata, arco, colore: prof.colore });
    },

    /* Scatto rapido nella direzione della mira (può far male a chi tocca) */
    scatto(prof, a, partita, quale) {
      const T = UO.CASELLA;
      const distanza = (a.distanza || 3) * T, durata = a.durata || 0.18;
      prof.scatto = {
        vx: Math.cos(prof.mira) * distanza / durata,
        vy: Math.sin(prof.mira) * distanza / durata,
        tempo: durata,
        danno: a.danno || 0,
        effetti: a.effetti,
        distrugge: this.distrugge(a, quale),   // da super: sfonda gli arredi che incontra
        colpiti: new Set(),
        quotaSuper: this.quota(prof, quale, 1)
      };
    },

    /* Zona a terra che dura qualche secondo (danno e/o effetti) */
    zona(prof, a, partita, quale) {
      const centro = a.dove === 'se'
        ? { x: prof.x, y: prof.y }
        : this.puntoMira(prof, (a.gittata || 5) * UO.CASELLA);
      this.creaZona(partita, prof, centro.x, centro.y, a, quale);
    },

    /* Riduce i danni subiti per un po' */
    scudo(prof, a, partita) {
      prof.stati.scudo = a.durata || 3;
      prof.stati.riduzioneScudo = UO.utile.limita(typeof a.riduzione === 'number' ? a.riduzione : 0.5, 0, 0.9);
      partita.effetto('scudo', prof.x, prof.y);
    },

    /* Recupera salute (punti fissi oppure percentuale della salute massima) */
    cura(prof, a, partita) {
      const q = a.quantita || Math.round(prof.saluteMax * (a.percentuale || 30) / 100);
      UO.professore.cura(prof, q, partita);
    },

    /* Invisibile per un po' (finisce se attacchi o vieni colpito) */
    invisibilita(prof, a, partita) {
      prof.stati.invisibile = a.durata || 3;
      partita.effetto('poof', prof.x, prof.y);
    }
  },

  /* ======================= AGGIORNAMENTI ======================= */

  aggiornaProiettili(partita, dt) {
    const T = UO.CASELLA, mondo = partita.mondo;

    for (const c of partita.proiettili) {
      if (!c.vivo) continue;
      const dx = c.vx * dt, dy = c.vy * dt;
      c.x += dx;
      c.y += dy;
      c.percorsa += Math.hypot(dx, dy);
      c.eta += dt;

      const cc = Math.floor(c.x / T), rr = Math.floor(c.y / T);
      if (mondo.bloccaColpi(cc, rr)) {
        // un arredo che si rompe prende il danno; le super lo sfondano e proseguono
        const k = mondo.casella(cc, rr);
        const fragile = !!(k && k.saluteMax > 0);
        if (fragile) UO.mondo.danneggiaCasella(partita, cc, rr, c.danno * c.autore.bonusDanno, c.distrugge);
        if (!(fragile && c.distrugge)) {
          c.vivo = false;
          partita.effetto('scintilla', c.x - dx * 0.5, c.y - dy * 0.5);
          continue;
        }
      }
      if (c.percorsa >= c.gittata) {
        c.vivo = false;
        partita.effetto('svanisce', c.x, c.y);
        continue;
      }
      for (const p of partita.professori) {
        if (!p.vivo || p === c.autore || c.colpiti.has(p)) continue;
        if (UO.utile.distanza(c.x, c.y, p.x, p.y) < p.raggio + c.raggio) {
          c.colpiti.add(p);
          this.colpisci(p, c.danno, c.effetti, c.autore, partita, c.quotaSuper, c);
          partita.effetto('colpo', c.x, c.y);
          if (!c.perfora) { c.vivo = false; break; }
        }
      }
    }
    partita.proiettili = partita.proiettili.filter(c => c.vivo);
  },

  aggiornaLanci(partita, dt) {
    for (const l of partita.lanci) {
      l.t += dt;
      if (l.t < l.durata) continue;
      l.finito = true;
      partita.effetto('esplosione', l.x1, l.y1, { raggio: l.area, colore: l.colore });
      UO.audio.suona('esplosione', { x: l.x1, y: l.y1 });
      let primo = true;
      for (const b of partita.professori) {
        if (!b.vivo || b === l.autore) continue;
        if (UO.utile.distanza(l.x1, l.y1, b.x, b.y) <= l.area + b.raggio * 0.5) {
          this.colpisci(b, l.danno, l.effetti, l.autore, partita, primo ? l.quotaSuper : 0, { x: l.x1, y: l.y1 });
          primo = false;
        }
      }
      UO.mondo.danneggiaArea(partita, l.x1, l.y1, l.area, l.danno * l.autore.bonusDanno, l.distrugge);
      if (l.zona) this.creaZona(partita, l.autore, l.x1, l.y1, l.zona);
    }
    partita.lanci = partita.lanci.filter(l => !l.finito);
  },

  creaZona(partita, autore, x, y, a, quale) {
    const durata = a.durata || 3;
    const scatti = Math.max(1, Math.round(durata / 0.5));
    partita.zone.push({
      x, y,
      raggio: (a.raggio || 1.5) * UO.CASELLA,
      vita: durata,
      durata,
      dannoAlSecondo: a.dannoAlSecondo || 0,
      effetti: a.effetti,
      autore,
      colore: autore.colore,
      segue: a.dove === 'se' && a.segue ? autore : null,
      tick: 0,
      quotaSuper: quale === 'attacco' ? this.quota(autore, 'attacco', 1) / scatti : 0
    });
  },

  // Le zone agiscono ogni mezzo secondo su chi ci sta dentro
  aggiornaZone(partita, dt) {
    for (const z of partita.zone) {
      z.vita -= dt;
      if (z.segue) {
        if (!z.segue.vivo) z.vita = 0;
        else { z.x = z.segue.x; z.y = z.segue.y; }
      }
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = 0.5;
      let primo = true;
      for (const b of partita.professori) {
        if (!b.vivo || b === z.autore) continue;
        if (UO.utile.distanza(z.x, z.y, b.x, b.y) <= z.raggio + b.raggio * 0.5) {
          this.colpisci(b, z.dannoAlSecondo * 0.5, z.effetti, z.autore, partita, primo ? z.quotaSuper : 0, z);
          primo = false;
        }
      }
    }
    partita.zone = partita.zone.filter(z => z.vita > 0);
  },

  aggiornaScatto(p, dt, partita) {
    const s = p.scatto, x0 = p.x, y0 = p.y;
    p.x += s.vx * dt;
    p.y += s.vy * dt;
    s.tempo -= dt;
    if (s.distrugge) UO.mondo.danneggiaArea(partita, p.x, p.y, p.raggio + 6, 0, true);
    UO.mondo.risolviCollisioni(p, partita.mondo);
    // contro un muro lo scatto si ferma
    if (Math.hypot(p.x - x0, p.y - y0) < Math.hypot(s.vx, s.vy) * dt * 0.3) s.tempo = 0;
    partita.effetto('scia', x0, y0, { colore: p.colore, raggio: p.raggio * 0.8 });

    if (s.danno > 0 || s.effetti) {
      for (const b of partita.professori) {
        if (!b.vivo || b === p || s.colpiti.has(b)) continue;
        if (UO.utile.distanza(p.x, p.y, b.x, b.y) < p.raggio + b.raggio + 6) {
          s.colpiti.add(b);
          this.colpisci(b, s.danno, s.effetti, p, partita, s.colpiti.size === 1 ? s.quotaSuper : 0, p);
          partita.effetto('colpo', b.x, b.y);
        }
      }
    }
    if (s.tempo <= 0) p.scatto = null;
  }
};
