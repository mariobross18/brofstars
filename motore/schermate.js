/* ==========================================================================
   ULTIMA ORA — motore/schermate.js
   Le schermate del gioco e il passaggio dall'una all'altra:
     menu → (opzioni, crediti) → scelta del professore → partita → pagella
   Ogni schermata ha: aggiorna(dt), disegna(ctx) e la musica da suonare.
   I testi dei crediti si possono modificare qui sotto (CREDITI).
   ========================================================================== */
'use strict';

UO.schermate = {
  attuale: null,
  GESSO: '"Segoe Print", "Comic Sans MS", "Segoe UI", sans-serif',   // scrittura "a gesso"
  CARTA: 'Georgia, "Times New Roman", serif',                        // scrittura della pagella

  CREDITI: [
    'Un gioco d\'azione ambientato in classe, con i professori come protagonisti.',
    '',
    'Idea, professori e scelte di gioco: il nostro corso',
    'Programmazione: realizzata con l\'aiuto di Claude (Anthropic)',
    'Grafica: segnaposto disegnati dal codice, immagini dei professori generate con Gemini',
    'Suoni e musiche: generati dal codice',
    '',
    'Tutti i professori del gioco sono caricature affettuose.'
  ],

  vai(nome, dati) {
    this.attuale = this[nome](dati || {});
    UO.audio.musica(this.attuale.musica || null);
  },

  aggiorna(dt) {
    if (this.attuale) this.attuale.aggiorna(dt);
    UO.comandi.fineAggiornamento();
  },

  disegna() {
    const ctx = UO.disegno.prepara();
    if (this.attuale) this.attuale.disegna(ctx);
  },

  /* ======================= Disegni comuni ======================= */

  // Sfondo: una grande lavagna appesa al muro
  lavagna(ctx) {
    const W = UO.LARGHEZZA, H = UO.ALTEZZA;
    ctx.fillStyle = '#e9e1cc';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(28, 22, W - 56, H - 64);
    const g = ctx.createLinearGradient(0, 40, 0, H - 60);
    g.addColorStop(0, '#305c46');
    g.addColorStop(1, '#234836');
    ctx.fillStyle = g;
    ctx.fillRect(44, 38, W - 88, H - 96);
    // aloni di gesso cancellato
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let k = 0; k < 14; k++) {
      ctx.beginPath();
      ctx.ellipse(110 + k * 82, 110 + (k * 137) % 460, 95, 28, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    // vaschetta con i gessetti
    ctx.fillStyle = '#6e4626';
    ctx.fillRect(28, H - 44, W - 56, 14);
    ctx.fillStyle = '#fafaf0';
    ctx.fillRect(190, H - 50, 36, 7);
    ctx.fillStyle = '#f6c6c6';
    ctx.fillRect(240, H - 50, 30, 7);
    ctx.fillStyle = '#c8dcf6';
    ctx.fillRect(W - 260, H - 50, 32, 7);
  },

  // Scritta col gesso
  gesso(ctx, testo, x, y, grandezza, opzioni) {
    const o = opzioni || {};
    ctx.save();
    ctx.font = (o.grassetto === false ? '' : 'bold ') + grandezza + 'px ' + this.GESSO;
    ctx.textAlign = o.allinea || 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,255,255,0.45)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = o.colore || 'rgba(255,255,255,0.92)';
    ctx.fillText(testo, x, y);
    ctx.restore();
  },

  testo(ctx, testo, x, y, grandezza, colore, allinea, grassetto) {
    ctx.font = (grassetto ? 'bold ' : '') + grandezza + 'px ' + UO.disegno.FONT;
    ctx.fillStyle = colore;
    ctx.textAlign = allinea || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(testo, x, y);
  },

  // Tasto per tornare indietro (Esc)
  indietroConEsc(azione) {
    if (UO.ui.premutoUno(['Escape', 'Backspace'])) { UO.audio.suona('click'); azione(); return true; }
    return false;
  },

  /* ======================= MENU PRINCIPALE ======================= */

  menu() {
    const W = UO.LARGHEZZA;
    const stato = { fuoco: 0 };
    let tempo = 0;
    const pulsanti = [
      { testo: 'Gioca', x: W / 2 - 160, y: 300, w: 320, h: 60, azione: () => this.vai('scelta') },
      { testo: 'Opzioni', x: W / 2 - 160, y: 374, w: 320, h: 60, azione: () => this.vai('opzioni') },
      { testo: 'Crediti', x: W / 2 - 160, y: 448, w: 320, h: 60, azione: () => this.vai('crediti') }
    ];
    // i professori che passeggiano in fondo alla lavagna
    const schede = UO.elencoProfessori.map(id => UO.professori[id]);

    return {
      musica: 'menu',
      aggiorna: (dt) => { tempo += dt; UO.ui.gestisci(pulsanti, stato); },
      disegna: (ctx) => {
        const H = UO.ALTEZZA, M = UO.comandi.mouse;
        this.lavagna(ctx);
        this.gesso(ctx, '2 + 2 = 5 ?', 170, 95, 24, { grassetto: false, colore: 'rgba(255,255,255,0.3)' });
        this.gesso(ctx, 'E = mc²', 1090, 100, 26, { grassetto: false, colore: 'rgba(255,255,255,0.3)' });
        this.gesso(ctx, 'Compiti: pag. 42, es. 1-100', 1030, 545, 20, { grassetto: false, colore: 'rgba(255,255,255,0.25)' });
        this.gesso(ctx, 'ULTIMA ORA', W / 2, 150, 92);
        this.gesso(ctx, 'Interrogazione a sorpresa', W / 2, 232, 28, { grassetto: false, colore: 'rgba(255,240,170,0.9)' });
        pulsanti.forEach((p, k) => UO.ui.pulsante(ctx, p, p.testo, k === stato.fuoco, { grandezza: 26 }));

        // passeggiata dei professori
        for (let k = 0; k < 5; k++) {
          const scheda = schede[k % schede.length];
          const x = ((k * 270 + tempo * 55) % (W + 200)) - 100;
          const y = 600 - Math.abs(Math.sin(tempo * 7 + k)) * 5;
          UO.disegno.disegnaFigura(ctx, scheda, x, y, 26, Math.atan2(M.y - y, M.x - x), true);
        }
        this.testo(ctx, 'Frecce e INVIO, oppure il mouse', W - 60, H - 72, 13, 'rgba(255,255,255,0.45)', 'right');
      }
    };
  },

  /* ======================= OPZIONI ======================= */

  opzioni() {
    const W = UO.LARGHEZZA, imp = UO.impostazioni;
    const stato = { fuoco: 0 };
    const cambia = (chiave, delta) => {
      imp[chiave] = Math.round(UO.utile.limita(imp[chiave] + delta, 0, 1) * 10) / 10;
      UO.audio.applicaVolumi();
      UO.salvaImpostazioni();
      if (chiave === 'volumeEffetti') UO.audio.suona('tazzina');
    };
    const livello = liv => { imp.difficolta = liv; UO.salvaImpostazioni(); };
    const schema = s => { imp.comandi = s; UO.salvaImpostazioni(); };
    const SPIEGAZIONI = {
      tastiera: 'WASD o frecce per muoverti, mouse per mirare, clic per sparare.',
      joystick: 'Schermo touch: a sinistra ti muovi, a destra trascini e lasci per sparare.',
      tocca: 'Touchpad o un dito: tocca il pavimento per camminare, un avversario per attaccarlo.'
    };
    const pulsanti = [
      { testo: '−', x: 560, y: 186, w: 56, h: 48, azione: () => cambia('volumeEffetti', -0.1) },
      { testo: '+', x: 944, y: 186, w: 56, h: 48, azione: () => cambia('volumeEffetti', 0.1) },
      { testo: '−', x: 560, y: 266, w: 56, h: 48, azione: () => cambia('volumeMusica', -0.1) },
      { testo: '+', x: 944, y: 266, w: 56, h: 48, azione: () => cambia('volumeMusica', 0.1) },
      { id: 'facile', testo: 'Facile', x: 560, y: 346, w: 140, h: 48, azione: () => livello('facile') },
      { id: 'normale', testo: 'Normale', x: 710, y: 346, w: 140, h: 48, azione: () => livello('normale') },
      { id: 'difficile', testo: 'Difficile', x: 860, y: 346, w: 140, h: 48, azione: () => livello('difficile') },
      { schema: 'tastiera', testo: 'Tastiera', x: 560, y: 426, w: 140, h: 48, azione: () => schema('tastiera') },
      { schema: 'joystick', testo: 'Joystick', x: 710, y: 426, w: 140, h: 48, azione: () => schema('joystick') },
      { schema: 'tocca', testo: 'Tocca e vai', x: 860, y: 426, w: 140, h: 48, azione: () => schema('tocca') },
      { testo: 'Indietro', x: W / 2 - 140, y: 556, w: 280, h: 56, azione: () => this.vai('menu') }
    ];
    const barra = (ctx, y, valore) => {
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(630, y + 14, 300, 20);
      ctx.fillStyle = '#ffd25a';
      ctx.fillRect(630, y + 14, 300 * valore, 20);
      this.testo(ctx, Math.round(valore * 100) + '%', 780, y + 24, 14, valore > 0.45 ? '#2a2000' : '#ffffff', 'center', true);
    };

    return {
      musica: 'menu',
      aggiorna: () => {
        if (this.indietroConEsc(() => this.vai('menu'))) return;
        UO.ui.gestisci(pulsanti, stato);
      },
      disegna: (ctx) => {
        this.lavagna(ctx);
        this.gesso(ctx, 'Opzioni', W / 2, 100, 48);
        this.gesso(ctx, 'Volume effetti', 290, 210, 26, { allinea: 'left', grassetto: false });
        this.gesso(ctx, 'Volume musica', 290, 290, 26, { allinea: 'left', grassetto: false });
        this.gesso(ctx, 'Difficoltà dei bot', 290, 370, 26, { allinea: 'left', grassetto: false });
        this.gesso(ctx, 'Comandi', 290, 450, 26, { allinea: 'left', grassetto: false });
        barra(ctx, 186, imp.volumeEffetti);
        barra(ctx, 266, imp.volumeMusica);
        this.testo(ctx, SPIEGAZIONI[imp.comandi] || '', 560, 500, 14, 'rgba(255,255,255,0.75)', 'left');
        pulsanti.forEach((p, k) => UO.ui.pulsante(ctx, p, p.testo, k === stato.fuoco, {
          scelto: (p.id && p.id === imp.difficolta) || (p.schema && p.schema === imp.comandi),
          grandezza: p.testo.length === 1 ? 28 : 19
        }));
      }
    };
  },

  /* ======================= CREDITI ======================= */

  crediti() {
    const W = UO.LARGHEZZA;
    const stato = { fuoco: 0 };
    const pulsanti = [{ testo: 'Indietro', x: W / 2 - 140, y: 556, w: 280, h: 56, azione: () => this.vai('menu') }];
    return {
      musica: 'menu',
      aggiorna: () => {
        if (this.indietroConEsc(() => this.vai('menu'))) return;
        UO.ui.gestisci(pulsanti, stato);
      },
      disegna: (ctx) => {
        this.lavagna(ctx);
        this.gesso(ctx, 'Crediti', W / 2, 100, 48);
        this.CREDITI.forEach((riga, k) => this.gesso(ctx, riga, W / 2, 180 + k * 40, 21, { grassetto: false }));
        UO.ui.pulsante(ctx, pulsanti[0], 'Indietro', true);
      }
    };
  },

  /* ======================= SCELTA DEL PROFESSORE ======================= */

  scelta() {
    const W = UO.LARGHEZZA;
    const ids = UO.elencoProfessori;
    let sel = Math.max(0, ids.indexOf(UO.impostazioni.ultimoProfessore));
    let tempo = 0, ultimoClic = { k: -1, t: -10 };
    const molti = ids.length > 8;
    const colonne = molti ? 5 : 4, lw = molti ? 118 : 150, lh = molti ? 140 : 190, gap = 14;
    const carta = k => ({ x: 70 + (k % colonne) * (lw + gap), y: 140 + Math.floor(k / colonne) * (lh + gap), w: lw, h: lh });
    const gioca = { x: 820, y: 596, w: 340, h: 62 };
    const indietro = { x: 70, y: 606, w: 200, h: 50 };
    const parti = () => {
      UO.impostazioni.ultimoProfessore = ids[sel];
      UO.salvaImpostazioni();
      UO.audio.suona('conferma');
      this.vai('partita', { professore: ids[sel] });
    };

    return {
      musica: 'menu',
      aggiorna: (dt) => {
        tempo += dt;
        const C = UO.comandi, M = C.mouse;
        if (this.indietroConEsc(() => this.vai('menu'))) return;
        const prima = sel;
        if (UO.ui.premutoUno(['ArrowRight', 'KeyD'])) sel = Math.min(ids.length - 1, sel + 1);
        if (UO.ui.premutoUno(['ArrowLeft', 'KeyA'])) sel = Math.max(0, sel - 1);
        if (UO.ui.premutoUno(['ArrowDown', 'KeyS'])) sel = Math.min(ids.length - 1, sel + colonne);
        if (UO.ui.premutoUno(['ArrowUp', 'KeyW'])) sel = Math.max(0, sel - colonne);
        if (sel !== prima) UO.audio.suona('click');
        if (UO.ui.premutoUno(['Enter', 'NumpadEnter', 'Space'])) { parti(); return; }
        if (C.premuto('MouseSinistro')) {
          if (UO.ui.dentro(M, gioca)) { parti(); return; }
          if (UO.ui.dentro(M, indietro)) { UO.audio.suona('click'); this.vai('menu'); return; }
          for (let k = 0; k < ids.length; k++) {
            if (!UO.ui.dentro(M, carta(k))) continue;
            // doppio clic sulla carta = si parte
            if (ultimoClic.k === k && tempo - ultimoClic.t < 0.4) { parti(); return; }
            ultimoClic = { k, t: tempo };
            sel = k;
            UO.audio.suona('click');
          }
        }
      },
      disegna: (ctx) => {
        const M = UO.comandi.mouse;
        this.lavagna(ctx);
        this.gesso(ctx, 'Scegli il tuo professore', 400, 92, 38);

        ids.forEach((id, k) => {
          const s = UO.professori[id], r = carta(k), scelto = k === sel;
          ctx.save();
          UO.ui.rettangoloArrotondato(ctx, r.x, r.y, r.w, r.h, 12);
          ctx.fillStyle = scelto ? 'rgba(255,210,90,0.3)' : 'rgba(0,0,0,0.25)';
          ctx.fill();
          ctx.lineWidth = scelto ? 4 : 2;
          ctx.strokeStyle = scelto ? '#ffd25a' : (UO.ui.dentro(M, r) ? '#ffffff' : 'rgba(255,255,255,0.3)');
          ctx.stroke();
          ctx.restore();
          const ritratto = UO.disegno.immagine(s.aspetto.ritratto);
          if (ritratto) {
            const lato = r.w - 20;
            ctx.drawImage(ritratto, r.x + 10, r.y + 10, lato, lato);
          } else {
            const salto = scelto ? Math.abs(Math.sin(tempo * 6)) * 6 : 0;
            UO.disegno.disegnaFigura(ctx, s, r.x + r.w / 2, r.y + r.h * 0.42 - salto, r.w * 0.27,
              Math.atan2(M.y - (r.y + r.h * 0.4), M.x - (r.x + r.w / 2)), true);
          }
          ctx.font = 'bold 14px ' + UO.disegno.FONT;
          const nome = UO.utile.aCapo(ctx, s.nome, r.w - 12);
          nome.slice(0, 2).forEach((riga, j) => this.testo(ctx, riga, r.x + r.w / 2, r.y + r.h - 40 + j * 16, 14, '#ffffff', 'center', true));
          this.testo(ctx, UO.ruoli[s.ruolo].nome, r.x + r.w / 2, r.y + r.h - 10, 12, UO.ruoli[s.ruolo].colore, 'center', true);
        });

        this.scheda(ctx, UO.professori[ids[sel]]);
        UO.ui.pulsante(ctx, gioca, 'Gioca!', UO.ui.dentro(M, gioca), { scelto: true, grandezza: 28 });
        UO.ui.pulsante(ctx, indietro, 'Indietro', UO.ui.dentro(M, indietro), { grandezza: 18 });
        this.testo(ctx, 'Frecce per scegliere · INVIO per giocare · doppio clic sulla carta', 70, 586, 13, 'rgba(255,255,255,0.5)');
      }
    };
  },

  // Il riquadro a destra con i dati del professore scelto
  scheda(ctx, s) {
    const x = 760, y = 120, w = 440, T = UO.CASELLA;
    const F = UO.disegno.FONT;
    ctx.save();
    UO.ui.rettangoloArrotondato(ctx, x, y, w, 460, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    ctx.restore();

    let yy = y + 30;
    this.testo(ctx, s.nome, x + 20, yy, 26, '#ffffff', 'left', true);
    yy += 28;
    const ruolo = UO.ruoli[s.ruolo];
    const sotto = [s.materia, ruolo.nome].filter(Boolean).join(' · ');
    this.testo(ctx, sotto, x + 20, yy, 15, ruolo.colore, 'left', true);
    if (s.soprannome) this.testo(ctx, '"' + s.soprannome + '"', x + w - 20, yy, 14, 'rgba(255,255,255,0.7)', 'right');
    yy += 26;
    if (s.personalita) {
      ctx.font = '14px ' + F;
      UO.utile.aCapo(ctx, s.personalita, w - 40).slice(0, 2).forEach(riga => {
        this.testo(ctx, riga, x + 20, yy, 14, 'rgba(255,255,255,0.85)');
        yy += 18;
      });
    }
    yy += 8;

    // statistiche a barre
    const st = s.statistiche, att = s.attacco;
    const barre = [
      ['Salute', st.salute, (st.salute - 2000) / 3500, String(st.salute)],
      ['Velocità', st.velocita, (st.velocita - 2.8) / 1.8, String(st.velocita)],
      ['Gittata', UO.abilita.portata(att) / T, (UO.abilita.portata(att) / T - 1) / 9, (Math.round(UO.abilita.portata(att) / T * 10) / 10) + ' caselle'],
      ['Danno', (att.danno || 0) * (att.numero || 1), ((att.danno || 0) * (att.numero || 1) - 300) / 1500, String((att.danno || 0) * (att.numero || 1))],
      ['Ricarica', st.ricarica, 1 - (st.ricarica - 0.8) / 1.2, st.ricarica + ' s']
    ];
    for (const [nome, , frazione, etichetta] of barre) {
      this.testo(ctx, nome, x + 20, yy + 8, 14, '#ffffff', 'left', true);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x + 110, yy, 200, 16);
      ctx.fillStyle = '#ffd25a';
      ctx.fillRect(x + 110, yy, 200 * UO.utile.limita(frazione, 0.05, 1), 16);
      this.testo(ctx, etichetta, x + 322, yy + 8, 13, 'rgba(255,255,255,0.85)');
      yy += 24;
    }
    yy += 8;

    // abilità
    const abilita = [['Attacco', s.attacco], ['Super', s.super], ['Gadget', s.gadget]];
    for (const [tipo, a] of abilita) {
      this.testo(ctx, tipo + ': ' + (a ? (a.nome || '') : 'nessuno'), x + 20, yy, 15, '#ffd25a', 'left', true);
      yy += 18;
      if (a) {
        ctx.font = '13px ' + F;
        UO.utile.aCapo(ctx, this.descrivi(a), w - 40).slice(0, 2).forEach(riga => {
          this.testo(ctx, riga, x + 20, yy, 13, 'rgba(255,255,255,0.85)');
          yy += 16;
        });
      }
      yy += 6;
    }
    // una frase tipica
    const frase = s.frasi && s.frasi.entrata && s.frasi.entrata[0];
    if (frase && yy < y + 440) {
      ctx.font = 'italic 14px ' + F;
      this.testo(ctx, '"' + frase + '"', x + w / 2, Math.min(yy + 6, y + 440), 14, '#ffffff', 'center');
    }
  },

  // Descrizione automatica di un'abilità a partire dal suo mattoncino
  descrivi(a) {
    if (a.descrizione) return a.descrizione;
    const effetti = (a.effetti || []).map(e => (typeof e === 'string' ? e : e.tipo))
      .map(e => ({ rallenta: 'rallenta', stordisce: 'stordisce', respinge: 'respinge', rivela: 'rivela chi è nascosto', distruggeCoperture: 'sfonda gli arredi' })[e])
      .filter(Boolean);
    const coda = effetti.length ? ' · ' + effetti.join(', ') : '';
    const g = a.gittata ? ', gittata ' + a.gittata : '';
    switch (a.tipo) {
      case 'proiettile':
        return ((a.numero || 1) > 1
          ? (a.numero + ' colpi a ventaglio da ' + a.danno + g)
          : ('Colpo dritto da ' + a.danno + g)) + (a.perfora ? ', attraversa i nemici' : '') + coda;
      case 'parabola':
        return 'Lancio a parabola che scavalca gli ostacoli: ' + a.danno + ' ad area' + (a.zona ? ', lascia una zona' : '') + coda;
      case 'corpo_a_corpo':
        return 'Colpo ravvicinato da ' + a.danno + coda;
      case 'scatto':
        return 'Scatto di ' + (a.distanza || 3) + ' caselle' + (a.danno ? ', ' + a.danno + ' a chi tocca' : '') + coda;
      case 'zona':
        return 'Zona ' + (a.dove === 'se' ? 'intorno a sé' : 'a distanza') + ' per ' + (a.durata || 3) + ' s' +
          (a.dannoAlSecondo ? ', ' + a.dannoAlSecondo + ' di danno al secondo' : '') + coda;
      case 'scudo':
        return 'Scudo per ' + (a.durata || 3) + ' s: subisce il ' + Math.round((1 - (typeof a.riduzione === 'number' ? a.riduzione : 0.5)) * 100) + '% dei danni';
      case 'cura':
        return 'Recupera ' + (a.quantita ? a.quantita + ' punti' : (a.percentuale || 30) + '%') + ' di salute';
      case 'invisibilita':
        return 'Invisibile per ' + (a.durata || 3) + ' s';
      default:
        return a.tipo;
    }
  },

  /* ======================= PARTITA ======================= */

  partita(dati) {
    const P = UO.partita.crea({ arena: 'aula-1', professoreGiocatore: dati.professore });
    UO.partitaCorrente = P;           // comodo per fare prove dalla console del browser
    P.statoPausa = { fuoco: 0 };
    UO.comandi.consumaPersoFocus();   // dimentica eventuali "uscite" dalla finestra avvenute prima
    UO.tocco.reset();
    let attesaPagella = 0;
    const imposta = liv => { P.difficolta = liv; UO.impostazioni.difficolta = liv; UO.salvaImpostazioni(); };
    const azioni = {
      riprendi: () => { P.pausa = false; },
      ricomincia: () => this.vai('partita', dati),
      menu: () => this.vai('menu'),
      facile: () => imposta('facile'),
      normale: () => imposta('normale'),
      difficile: () => imposta('difficile')
    };

    return {
      musica: 'partita',
      aggiorna: (dt) => {
        const C = UO.comandi;
        if (C.consumaPersoFocus() && !P.esito) P.pausa = true;
        if (!P.esito && UO.ui.premutoUno(['Escape', 'KeyP'])) {
          P.pausa = !P.pausa;
          P.statoPausa.fuoco = 0;
          UO.audio.suona('click');
        }
        if (P.pausa) {
          for (const [tasto, liv] of [['Digit1', 'facile'], ['Digit2', 'normale'], ['Digit3', 'difficile']]) {
            if (C.premuto(tasto)) imposta(liv);
          }
          const pulsanti = UO.hud.pulsantiPausa().map(p => Object.assign(p, { azione: azioni[p.id] }));
          UO.ui.gestisci(pulsanti, P.statoPausa);
          return;
        }
        // comandi touch (joystick o "tocca e vai"), compreso il pulsante di pausa
        UO.tocco.aggiorna(P);
        if (UO.tocco.richieste.pausa) {
          UO.tocco.richieste.pausa = false;
          if (!P.esito) {
            P.pausa = true;
            P.statoPausa.fuoco = 0;
            UO.audio.suona('click');
            return;
          }
        }
        P.aggiorna(dt);
        UO.audio.ascoltatore = { x: P.camera.x + UO.LARGHEZZA / 2, y: P.camera.y + UO.ALTEZZA / 2 };

        // partita finita per te: qualche secondo di annuncio, poi la pagella
        if (P.esito) {
          attesaPagella += dt;
          if (attesaPagella > 2.8) {
            UO.partita.completa(P);
            UO.audio.ascoltatore = null;
            UO.audio.suona('campanella');
            this.vai('pagella', { partita: P, professore: dati.professore });
          }
        }
      },
      disegna: (ctx) => UO.disegno.disegnaPartita(P)
    };
  },

  /* ======================= PAGELLA ======================= */

  VOTI: ['10 e lode', '9', '7', '6 politico', '5', '4'],
  ESITI: ['Promozione con lode', 'Promozione a pieni voti', 'Promozione', 'Promozione per un pelo',
    'Insufficienza', 'Esame di riparazione a settembre'],
  GIUDIZI: [
    ['Ha dominato l\'interrogazione dall\'inizio alla fine.', 'Il consiglio di classe si alza in piedi ad applaudire.'],
    ['Ottimo lavoro: è mancato davvero pochissimo.', 'Preparazione solida, manca solo la ciliegina sulla torta.'],
    ['Buone idee, qualche distrazione di troppo.', 'Sul podio, ma si può fare di più.'],
    ['Sufficiente, con un piccolo aiuto dal suggeritore.', 'Si salva proprio sul suono della campanella.'],
    ['Si consiglia più caffè e meno distrazioni.', 'Troppo tempo passato a guardare fuori dalla finestra.'],
    ['Ripasso estivo obbligatorio.', 'Prima vittima dell\'interrogazione: si consiglia di studiare la mappa.']
  ],

  pagella(dati) {
    const W = UO.LARGHEZZA;
    const P = dati.partita, g = P.giocatore;
    const pos = UO.utile.limita(g.posizione || 1, 1, 6), idx = pos - 1;
    let giudizio = UO.utile.scegli(this.GIUDIZI[idx]);
    if (g.eliminazioni >= 3) giudizio += ' Nessuna pietà per i colleghi.';
    if (g.tazzine >= 4) giudizio += ' Grande consumo di caffè alla macchinetta.';
    if (g.dannoInflitto === 0) giudizio += ' Non ha disturbato nessuno.';
    const classifica = [...P.professori].sort((a, b) => (a.posizione || 99) - (b.posizione || 99));
    const oggi = new Date(), anno = oggi.getFullYear();
    const annoScolastico = oggi.getMonth() >= 8 ? anno + '/' + (anno + 1) : (anno - 1) + '/' + anno;
    const stato = { fuoco: 0 };
    let tempo = 0;
    const pulsanti = [
      { testo: 'Rigioca', x: W / 2 - 440, y: 636, w: 280, h: 58, azione: () => this.vai('partita', { professore: dati.professore }) },
      { testo: 'Cambia professore', x: W / 2 - 140, y: 636, w: 280, h: 58, azione: () => this.vai('scelta') },
      { testo: 'Menu', x: W / 2 + 160, y: 636, w: 280, h: 58, azione: () => this.vai('menu') }
    ];
    const sufficiente = idx <= 3;
    const coloreVoto = sufficiente ? '#1f4e9a' : '#c0282d';

    return {
      musica: null,
      aggiorna: (dt) => {
        tempo += dt;
        if (this.indietroConEsc(() => this.vai('menu'))) return;
        UO.ui.gestisci(pulsanti, stato);
      },
      disegna: (ctx) => {
        const C = this.CARTA;
        // la cattedra di legno
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(0, 0, W, UO.ALTEZZA);
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 14; k++) {
          ctx.beginPath(); ctx.moveTo(0, 30 + k * 52); ctx.bezierCurveTo(400, 20 + k * 52, 800, 50 + k * 52, W, 35 + k * 52); ctx.stroke();
        }
        // il foglio
        const fx = 120, fy = 22, fw = 1040, fh = 596;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(fx + 8, fy + 8, fw, fh);
        ctx.fillStyle = '#fbf6e6';
        ctx.fillRect(fx, fy, fw, fh);
        ctx.strokeStyle = '#d8c9a3';
        ctx.lineWidth = 2;
        ctx.strokeRect(fx + 10, fy + 10, fw - 20, fh - 20);

        const t = (testo, x, y, grandezza, colore, allinea, stile) => {
          ctx.font = (stile || '') + ' ' + grandezza + 'px ' + C;
          ctx.fillStyle = colore;
          ctx.textAlign = allinea || 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(testo, x, y);
        };
        t('PAGELLA', W / 2, fy + 46, 42, '#2b2b2b', 'center', 'bold');
        t('Anno scolastico ' + annoScolastico + '  ·  ' + P.mondo.nome + '  ·  Interrogazione a sorpresa', W / 2, fy + 84, 16, '#6b6355', 'center', 'italic');

        // docente
        UO.disegno.disegnaFigura(ctx, g.scheda, fx + 74, fy + 136, 24, 0, true);
        t('Docente:', fx + 116, fy + 128, 16, '#6b6355');
        t(g.scheda.nome, fx + 190, fy + 128, 22, '#2b2b2b', 'left', 'bold');
        if (g.scheda.materia) t('Materia: ' + g.scheda.materia, fx + 116, fy + 154, 15, '#6b6355', 'left', 'italic');

        // tabella dei voti
        const tx = fx + 50, tw = 520;
        let ty = fy + 192;
        ctx.strokeStyle = '#bfb08a';
        ctx.lineWidth = 1.5;
        const righe = [
          ['Sopravvivenza (' + pos + '° su ' + P.professori.length + ')', this.VOTI[idx], true],
          ['Eliminazioni', String(g.eliminazioni)],
          ['Danni inflitti', g.dannoInflitto.toLocaleString('it-IT')],
          ['Caffè bevuti', String(g.tazzine)],
          ['Tempo in gioco', UO.hud.orario(g.tempoUscita || P.tempo)]
        ];
        t('Materia', tx + 12, ty, 15, '#6b6355', 'left', 'bold');
        t('Voto', tx + tw - 12, ty, 15, '#6b6355', 'right', 'bold');
        ty += 16;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + tw, ty); ctx.stroke();
        righe.forEach(([materia, voto, principale], k) => {
          const yc = ty + 24 + k * 44;
          t(materia, tx + 12, yc, 19, '#2b2b2b');
          if (principale) {
            // il voto arriva come un timbro
            const comparsa = UO.utile.limita((tempo - 0.5) / 0.25, 0, 1);
            if (comparsa > 0) {
              ctx.save();
              ctx.globalAlpha = comparsa;
              ctx.translate(tx + tw - 12, yc);
              ctx.scale(1 + (1 - comparsa) * 0.8, 1 + (1 - comparsa) * 0.8);
              t(voto, 0, 0, 30, coloreVoto, 'right', 'bold');
              ctx.restore();
            }
          } else {
            t(voto, tx + tw - 12, yc, 20, '#2b2b2b', 'right', 'bold');
          }
          ctx.beginPath(); ctx.moveTo(tx, yc + 22); ctx.lineTo(tx + tw, yc + 22); ctx.stroke();
        });

        // esito e giudizio
        let gy = ty + 24 + righe.length * 44 + 14;
        t('Esito: ' + this.ESITI[idx], tx, gy, 22, coloreVoto, 'left', 'bold');
        gy += 32;
        t('Giudizio del consiglio di classe:', tx, gy, 15, '#6b6355', 'left', 'italic');
        ctx.font = 'italic 17px ' + C;
        UO.utile.aCapo(ctx, giudizio, tw).slice(0, 3).forEach((riga, k) => t(riga, tx, gy + 26 + k * 22, 17, '#2b2b2b', 'left', 'italic'));

        // classifica
        const cx = fx + 640, cw = 350;
        let cy = fy + 192;
        t('Classifica', cx, cy, 20, '#2b2b2b', 'left', 'bold');
        cy += 30;
        classifica.forEach((p, k) => {
          const yc = cy + k * 40;
          if (p.giocatore) {
            ctx.fillStyle = 'rgba(255,210,90,0.45)';
            ctx.fillRect(cx - 8, yc - 17, cw, 34);
          }
          t((p.posizione || '–') + '°', cx + 4, yc, 18, '#2b2b2b', 'left', 'bold');
          ctx.fillStyle = p.coloreSegno;
          ctx.beginPath(); ctx.arc(cx + 54, yc, 7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
          t(p.nome + (p.giocatore ? '  (tu)' : ''), cx + 70, yc, 17, '#2b2b2b', 'left', p.giocatore ? 'bold' : '');
          t(String(p.eliminazioni), cx + cw - 20, yc, 15, '#6b6355', 'right');
        });
        t('eliminazioni', cx + cw - 20, cy - 24, 12, '#6b6355', 'right', 'italic');

        // firma
        t('Il Dirigente Scolastico', fx + fw - 60, fy + fh - 64, 15, '#6b6355', 'right', 'italic');
        ctx.strokeStyle = '#2a3a8a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const sx = fx + fw - 250, sy = fy + fh - 34;
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(sx + 30, sy - 30, sx + 50, sy + 20, sx + 80, sy - 8);
        ctx.bezierCurveTo(sx + 110, sy - 30, sx + 120, sy + 10, sx + 160, sy - 4);
        ctx.lineTo(sx + 190, sy - 10);
        ctx.stroke();

        pulsanti.forEach((p, k) => UO.ui.pulsante(ctx, p, p.testo, k === stato.fuoco, { grandezza: 22 }));
      }
    };
  }
};
