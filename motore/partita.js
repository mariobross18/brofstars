/* ==========================================================================
   ULTIMA ORA — motore/partita.js
   Una partita "Interrogazione a sorpresa": 6 professori (tu + 5 bot),
   tutti contro tutti, niente respawn, vince l'ultimo in piedi.
   Qui ci sono l'aula, i professori, i colpi in volo, le zone, le tazzine,
   la nube, gli effetti, i fumetti, i messaggi e la telecamera.
   (Pausa e passaggio alla pagella sono in motore/schermate.js.)
   ========================================================================== */
'use strict';

UO.partita = {
  CONTO_ALLA_ROVESCIA: 3,   // secondi di "3, 2, 1, VIA!"
  COLORE_GIOCATORE: '#43d15c',
  COLORI_BOT: [
    { nome: 'Rosso', colore: '#ff5a5a' },
    { nome: 'Arancio', colore: '#ffa53a' },
    { nome: 'Viola', colore: '#b77bff' },
    { nome: 'Azzurro', colore: '#4fc3f7' },
    { nome: 'Rosa', colore: '#ff7ad9' }
  ],
  DURATA_EFFETTI: {
    colpo: 0.25, scintilla: 0.2, svanisce: 0.2, poof: 0.5, comparsa: 0.4,
    esplosione: 0.35, fendente: 0.18, scudo: 0.4, scia: 0.25, cura: 0.6,
    rottura: 0.5, luccichio: 0.5
  },

  crea(opzioni) {
    const mondo = UO.mondo.crea(UO.arene[opzioni.arena]);

    const partita = {
      mondo,
      professori: [],
      proiettili: [],
      lanci: [],
      zone: [],
      tazzine: [],           // tazzine di caffè a terra
      nube: { tick: 0 },     // stato della nube di gesso (vedi motore/nube.js)
      effetti: [],
      fumetti: [],           // frasi dei professori
      messaggi: [],
      camera: { x: 0, y: 0 },
      giocatore: null,
      osservato: null,       // chi segue la telecamera dopo che sei stato eliminato
      difficolta: UO.impostazioni.difficolta,
      contoAllaRovescia: this.CONTO_ALLA_ROVESCIA,
      pausa: false,
      tempo: 0,
      esito: null,           // { vittoria, posizione } quando la partita finisce per te
      finita: false,
      vincitore: null,
      ultimoAvviso: { testo: '', tempo: -10 },

      aggiorna(dt) { UO.partita.aggiorna(this, dt); },
      vivi() { return this.professori.filter(p => p.vivo); },

      // testo che sale e svanisce (danni, avvisi)
      testo(x, y, testo, colore) {
        this.effetti.push({ tipo: 'testo', x, y, testo, colore, vita: 0.9, durata: 0.9 });
      },
      effetto(tipo, x, y, extra) {
        const durata = UO.partita.DURATA_EFFETTI[tipo] || 0.3;
        this.effetti.push(Object.assign({ tipo, x, y, vita: durata, durata }, extra));
      },
      // messaggio per il giocatore, senza ripeterlo di continuo
      avviso(p, testo) {
        if (!p.giocatore) return;
        if (this.ultimoAvviso.testo === testo && this.tempo - this.ultimoAvviso.tempo < 1.5) return;
        this.ultimoAvviso = { testo, tempo: this.tempo };
        this.testo(p.x, p.y - p.raggio - 72, testo, '#ffd25a');
      },
      annunciaSuper(p) {
        this.testo(p.x, p.y - p.raggio - 72, (p.scheda.super.nome || 'Super') + '!', '#ffd25a');
      },
      // messaggi in alto a destra (eliminazioni, nube)
      messaggio(testo, colore) {
        this.messaggi.unshift({ testo, colore, vita: 5 });
        if (this.messaggi.length > 5) this.messaggi.length = 5;
      },
      // un professore dice una delle sue frasi (entrata, colpo, vittoria, eliminato)
      dice(p, tipo) { UO.partita.dice(this, p, tipo); },
      eliminato(p, autore) { UO.partita.eliminato(this, p, autore); }
    };

    // Chi gioca: tu + 5 bot scelti a caso tra i professori disponibili
    const elenco = UO.elencoProfessori;
    const schede = [UO.professori[opzioni.professoreGiocatore]];
    for (let k = 0; k < 5; k++) schede.push(UO.professori[elenco[Math.floor(Math.random() * elenco.length)]]);
    const quanti = {};
    schede.forEach(s => { quanti[s.id] = (quanti[s.id] || 0) + 1; });

    schede.forEach((scheda, k) => {
      const pos = mondo.partenza(String(k + 1));
      if (k === 0) {
        partita.giocatore = UO.professore.crea(scheda, {
          x: pos.x, y: pos.y, giocatore: true, mira: -Math.PI / 2,
          coloreSegno: this.COLORE_GIOCATORE,
          controllore: UO.comandi.controlloreGiocatore()
        });
        partita.professori.push(partita.giocatore);
      } else {
        const col = this.COLORI_BOT[k - 1];
        // se lo stesso professore è in gioco più volte, si distingue col colore
        const nome = quanti[scheda.id] > 1 ? scheda.nome + ' ' + col.nome : scheda.nome;
        partita.professori.push(UO.professore.crea(scheda, {
          x: pos.x, y: pos.y, nome, coloreSegno: col.colore,
          mira: Math.atan2(mondo.altezzaPx / 2 - pos.y, mondo.larghezzaPx / 2 - pos.x),
          controllore: UO.bot.crea()
        }));
      }
    });

    this.aggiornaCamera(partita, 1);
    return partita;
  },

  aggiorna(partita, dt) {
    if (partita.pausa) return;

    // "3, 2, 1, VIA!": tutti fermi
    if (partita.contoAllaRovescia > 0) {
      if (partita.contoAllaRovescia === this.CONTO_ALLA_ROVESCIA) UO.audio.suona('bip');
      const prima = Math.ceil(partita.contoAllaRovescia);
      partita.contoAllaRovescia -= dt;
      if (partita.contoAllaRovescia <= 0) this.via(partita);
      else if (Math.ceil(partita.contoAllaRovescia) !== prima) UO.audio.suona('bip');
      this.aggiornaCamera(partita, 1);
      return;
    }

    partita.tempo += dt;
    for (const p of partita.professori) UO.professore.aggiorna(p, dt, partita);
    this.separaProfessori(partita);
    UO.abilita.aggiornaProiettili(partita, dt);
    UO.abilita.aggiornaLanci(partita, dt);
    UO.abilita.aggiornaZone(partita, dt);
    this.aggiornaTazzine(partita, dt);
    UO.nube.aggiorna(partita, dt);
    this.aggiornaFumetti(partita, dt);

    for (const e of partita.effetti) {
      e.vita -= dt;
      if (e.tipo === 'testo') e.y -= 40 * dt;
    }
    partita.effetti = partita.effetti.filter(e => e.vita > 0);
    for (const m of partita.messaggi) m.vita -= dt;
    partita.messaggi = partita.messaggi.filter(m => m.vita > 0);

    this.aggiornaCamera(partita, 1 - Math.exp(-8 * dt));
  },

  // Suona la campanella: si parte! Ognuno dice la sua frase d'entrata
  via(partita) {
    partita.contoAllaRovescia = 0;
    UO.audio.suona('campanella');
    partita.messaggio('Interrogazione a sorpresa: via!', '#ffd25a');
    for (const p of partita.professori) p.attesaFrase = p.giocatore ? 0.3 : UO.utile.casuale(0.8, 3);
  },

  /* ---------- Fumetti con le frasi ---------- */

  dice(partita, p, tipo) {
    const frasi = p.scheda.frasi && p.scheda.frasi[tipo];
    if (!frasi || !frasi.length) return;
    partita.fumetti = partita.fumetti.filter(f => f.prof !== p);
    partita.fumetti.push({ prof: p, x: p.x, y: p.y, testo: UO.utile.scegli(frasi), vita: 2.6 });
  },

  aggiornaFumetti(partita, dt) {
    for (const p of partita.professori) {
      if (p.attesaFrase > 0) {
        p.attesaFrase -= dt;
        if (p.attesaFrase <= 0 && p.vivo) this.dice(partita, p, 'entrata');
      }
    }
    for (const f of partita.fumetti) {
      f.vita -= dt;
      if (f.prof.vivo) { f.x = f.prof.x; f.y = f.prof.y; }
    }
    partita.fumetti = partita.fumetti.filter(f => f.vita > 0);
  },

  /* ---------- Eliminazioni e fine partita ---------- */

  eliminato(partita, p, autore) {
    const rimasti = partita.vivi().length;
    p.posizione = rimasti + 1;
    p.tempoUscita = partita.tempo;
    partita.effetto('poof', p.x, p.y);
    UO.audio.suona('eliminazione', p);
    this.dice(partita, p, 'eliminato');
    // lascia cadere tutte le sue tazzine (almeno una)
    this.lasciaTazzine(partita, p.x, p.y, Math.max(1, p.tazzine));
    const daAltri = autore && autore !== p;
    if (daAltri) autore.eliminazioni++;

    // messaggio in alto a destra (senza autore = colpa della nube di gesso)
    let testo, colore = '#ffffff';
    if (p.giocatore) {
      testo = daAltri ? autore.nome + ' ti ha eliminato!' : 'La polvere di gesso ti ha messo fuori gioco!';
      colore = '#ff9a9a';
    } else if (daAltri && autore.giocatore) {
      testo = 'Hai eliminato ' + p.nome + '!';
      colore = '#b8ffb0';
    } else {
      testo = daAltri ? autore.nome + ' ha eliminato ' + p.nome : p.nome + ' non regge la polvere di gesso';
    }
    partita.messaggio(testo, colore);

    // la telecamera segue chi ti ha eliminato (o un altro rimasto)
    const altroVivo = () => (daAltri && autore.vivo) ? autore : (partita.vivi()[0] || null);
    if (p.giocatore) {
      partita.esito = { vittoria: false, posizione: p.posizione };
      partita.osservato = altroVivo();
      UO.audio.suona('sconfitta');
    } else if (partita.osservato === p) {
      partita.osservato = altroVivo();
    }

    // è rimasto un solo professore: fine partita
    if (rimasti === 1) {
      const v = partita.vivi()[0];
      v.posizione = 1;
      v.tempoUscita = partita.tempo;
      partita.vincitore = v;
      partita.finita = true;
      this.dice(partita, v, 'vittoria');
      if (v.giocatore) {
        partita.esito = { vittoria: true, posizione: 1 };
        UO.audio.suona('vittoria');
      }
      partita.messaggio(v.giocatore ? 'Hai vinto!' : v.nome + ' vince la partita!', '#ffd25a');
    }
  },

  /* ---------- Tazzine di caffè ---------- */

  // Fa "saltare fuori" n tazzine intorno a (x, y)
  lasciaTazzine(partita, x, y, n) {
    const T = UO.CASELLA, m = partita.mondo;
    for (let k = 0; k < n; k++) {
      const ang = Math.random() * Math.PI * 2, dist = n > 1 ? UO.utile.casuale(0.3, 0.8) * T : 0;
      let px = x + Math.cos(ang) * dist, py = y + Math.sin(ang) * dist;
      if (m.bloccaPassaggio(Math.floor(px / T), Math.floor(py / T))) { px = x; py = y; }
      partita.tazzine.push({ x: px, y: py, z: 0, vz: 160 + Math.random() * 60, eta: 0 });
    }
  },

  aggiornaTazzine(partita, dt) {
    for (const t of partita.tazzine) {
      t.eta += dt;
      // piccolo salto quando escono
      if (t.vz !== 0 || t.z > 0) {
        t.z += t.vz * dt;
        t.vz -= 700 * dt;
        if (t.z <= 0) { t.z = 0; t.vz = 0; }
      }
      if (t.eta < 0.35) continue;
      for (const p of partita.professori) {
        if (p.vivo && UO.utile.distanza(p.x, p.y, t.x, t.y) < p.raggio + 14) {
          UO.professore.raccogliTazzina(p, partita);
          t.presa = true;
          break;
        }
      }
    }
    partita.tazzine = partita.tazzine.filter(t => !t.presa);
  },

  // I professori non si possono sovrapporre: si spingono a vicenda
  separaProfessori(partita) {
    const vivi = partita.vivi();
    for (let i = 0; i < vivi.length; i++) {
      for (let j = i + 1; j < vivi.length; j++) {
        const a = vivi[i], b = vivi[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy), minimo = a.raggio + b.raggio;
        if (d < minimo && d > 0.001) {
          const spinta = (minimo - d) / 2, nx = dx / d, ny = dy / d;
          a.x -= nx * spinta; a.y -= ny * spinta;
          b.x += nx * spinta; b.y += ny * spinta;
        }
      }
    }
    for (const p of vivi) UO.mondo.risolviCollisioni(p, partita.mondo);
  },

  // La telecamera segue il giocatore (o chi stai guardando) senza uscire dall'aula
  aggiornaCamera(partita, fattore) {
    const g = partita.giocatore.vivo ? partita.giocatore : (partita.osservato || partita.giocatore);
    const m = partita.mondo;
    const tx = UO.utile.limita(g.x - UO.LARGHEZZA / 2, 0, Math.max(0, m.larghezzaPx - UO.LARGHEZZA));
    const ty = UO.utile.limita(g.y - UO.ALTEZZA / 2, 0, Math.max(0, m.altezzaPx - UO.ALTEZZA));
    partita.camera.x += (tx - partita.camera.x) * fattore;
    partita.camera.y += (ty - partita.camera.y) * fattore;
  },

  // Fa finire in un attimo (e in silenzio) una partita in cui tu sei già fuori,
  // per sapere la classifica completa da mettere nella pagella
  completa(partita) {
    UO.audio.muto = true;
    partita.pausa = false;
    let passi = 0;
    while (!partita.finita && passi < 60 * 300) { this.aggiorna(partita, 1 / 60); passi++; }
    UO.audio.muto = false;
  }
};
