/* ==========================================================================
   ULTIMA ORA — motore/hud.js
   Le scritte e i pulsanti fissi sullo schermo durante la partita:
   professori in gioco, tempo e nube, messaggi, super, gadget, tazzine,
   comandi, minimappa, "3, 2, 1, VIA!", pausa e annuncio di fine partita.
   ========================================================================== */
'use strict';

UO.hud = {
  // posizione dei pulsanti tondi di gadget e super (servono anche per toccarli)
  GADGET: { x: UO.LARGHEZZA / 2 - 80, y: UO.ALTEZZA - 64, r: 30 },
  SUPER: { x: UO.LARGHEZZA / 2 + 80, y: UO.ALTEZZA - 64, r: 36 },

  disegna(ctx, partita) {
    const F = UO.disegno.FONT, W = UO.LARGHEZZA;

    // In alto a sinistra: titolo
    this.pannello(ctx, 16, 16, 150, 36);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd25a';
    ctx.font = 'bold 19px ' + F;
    ctx.fillText('ULTIMA ORA', 30, 35);

    // In alto al centro: professori in gioco, tempo e nube
    const N = UO.nube;
    let statoNube;
    if (partita.tempo < N.INIZIO) statoNube = 'Nube tra ' + this.orario(N.INIZIO - partita.tempo + 0.99);
    else if (partita.tempo < N.FINE) statoNube = 'La nube avanza!';
    else statoNube = 'Solo il centro è libero';
    const testo = 'In gioco: ' + partita.vivi().length + ' / ' + partita.professori.length +
      '      ' + this.orario(partita.tempo) + '      ' + statoNube;
    ctx.font = 'bold 16px ' + F;
    const w = ctx.measureText(testo).width + 40;
    this.pannello(ctx, W / 2 - w / 2, 16, w, 36);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(testo, W / 2, 35);

    // In alto a destra: messaggi
    let y = 16;
    ctx.font = 'bold 14px ' + F;
    for (const m of partita.messaggi) {
      const wm = ctx.measureText(m.testo).width + 28;
      ctx.save();
      ctx.globalAlpha = Math.min(1, m.vita);
      this.pannello(ctx, W - 16 - wm, y, wm, 30);
      ctx.textAlign = 'right';
      ctx.fillStyle = m.colore;
      ctx.fillText(m.testo, W - 30, y + 16);
      ctx.restore();
      y += 36;
    }

    if (partita.giocatore.vivo) this.pulsanti(ctx, partita.giocatore, partita.tempo);
    if (!UO.tocco.attivo()) this.comandi(ctx);
    this.minimappa(ctx, partita);
    UO.tocco.disegnaSulloSchermo(ctx, partita);
    if (partita.contoAllaRovescia > 0 || partita.tempo < 0.8) this.contoAllaRovescia(ctx, partita);
    if (partita.esito) this.fine(ctx, partita);
    if (partita.pausa) this.pausa(ctx, partita);
    ctx.textBaseline = 'alphabetic';
  },

  orario(t) {
    const s = Math.max(0, Math.floor(t));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  },

  pannello(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(15,16,28,0.72)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  },

  scrittaGrande(ctx, testo, x, y, grandezza, colore) {
    ctx.font = 'bold ' + grandezza + 'px ' + UO.disegno.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, grandezza / 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(testo, x, y);
    ctx.fillStyle = colore;
    ctx.fillText(testo, x, y);
  },

  // "3, 2, 1, VIA!"
  contoAllaRovescia(ctx, partita) {
    const W = UO.LARGHEZZA, H = UO.ALTEZZA;
    ctx.save();
    if (partita.contoAllaRovescia > 0) {
      const n = Math.ceil(partita.contoAllaRovescia);
      const frazione = partita.contoAllaRovescia - (n - 1);   // da 1 a 0
      ctx.globalAlpha = Math.min(1, frazione * 1.5);
      this.scrittaGrande(ctx, String(n), W / 2, H / 2 - 40, Math.round(110 + (1 - frazione) * 50), '#ffd25a');
      ctx.globalAlpha = 1;
      this.scrittaGrande(ctx, 'Interrogazione a sorpresa!', W / 2, H / 2 + 60, 30, '#ffffff');
    } else {
      ctx.globalAlpha = Math.max(0, 1 - partita.tempo / 0.8);
      this.scrittaGrande(ctx, 'VIA!', W / 2, H / 2 - 40, 150, '#6dff8a');
    }
    ctx.restore();
  },

  // In basso al centro: tazzine, gadget (E) e super (tasto destro / spazio)
  pulsanti(ctx, p, tempo) {
    const F = UO.disegno.FONT, W = UO.LARGHEZZA, H = UO.ALTEZZA;
    const sc = p.scheda;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const tocco = UO.tocco.attivo();

    // --- Gadget ---
    const gx = this.GADGET.x, gy = this.GADGET.y, gr = this.GADGET.r;
    const gadgetPronto = sc.gadget && p.gadgetRimasti > 0 && p.attesaGadget <= 0;
    ctx.fillStyle = 'rgba(15,16,28,0.8)';
    ctx.beginPath(); ctx.arc(gx, gy, gr + 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = gadgetPronto ? '#4fc76c' : '#3a3d4d';
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
    if (sc.gadget && p.gadgetRimasti > 0 && p.attesaGadget > 0) {
      ctx.fillStyle = 'rgba(79,199,108,0.6)';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.arc(gx, gy, gr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.attesaGadget / UO.professore.GADGET_ATTESA));
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px ' + F;
    ctx.fillText(sc.gadget ? '×' + p.gadgetRimasti : '—', gx, gy);
    this.etichettaPulsante(ctx, gx, gy - gr - 14, sc.gadget ? sc.gadget.nome : 'Nessun gadget');
    this.etichettaPulsante(ctx, gx, gy + gr + 14, tocco ? 'Tocca' : 'E');

    // --- Super ---
    const sx = this.SUPER.x, sy = this.SUPER.y, sr = this.SUPER.r;
    const pronta = p.caricaSuper >= 1;
    ctx.fillStyle = 'rgba(15,16,28,0.8)';
    ctx.beginPath(); ctx.arc(sx, sy, sr + 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3d4d';
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffc83a';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, sr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.caricaSuper);
    ctx.closePath(); ctx.fill();
    if (pronta) {
      ctx.strokeStyle = 'rgba(255,230,120,' + (0.5 + 0.4 * Math.sin(tempo * 8)) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(sx, sy, sr + 7, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = pronta ? '#3a2a00' : '#ffffff';
    ctx.font = 'bold ' + (pronta ? 16 : 15) + 'px ' + F;
    ctx.fillText(pronta ? 'SUPER' : Math.floor(p.caricaSuper * 100) + '%', sx, sy);
    this.etichettaPulsante(ctx, sx, sy - sr - 14, sc.super ? sc.super.nome : 'Nessuna super');
    const comeSuper = { tastiera: 'Tasto destro / Spazio', joystick: 'Tocca o trascina', tocca: 'Tocca' }[UO.tocco.schema()];
    this.etichettaPulsante(ctx, sx, sy + sr + 14, comeSuper || '');

    // --- Tazzine di caffè raccolte ---
    const tx = W / 2 - 190, ty = H - 64;
    this.pannello(ctx, tx - 44, ty - 22, 88, 44);
    UO.disegno.tazzina(ctx, tx - 18, ty + 1, 1.3);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcf7a';
    ctx.font = 'bold 18px ' + F;
    ctx.fillText('× ' + p.tazzine, tx + 2, ty + 1);
    ctx.textAlign = 'center';
    if (p.tazzine > 0) this.etichettaPulsante(ctx, tx, ty - 34, '+' + (p.tazzine * 10) + '% danno');
  },

  etichettaPulsante(ctx, x, y, testo) {
    ctx.font = 'bold 12px ' + UO.disegno.FONT;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(testo, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(testo, x, y);
  },

  // In basso a sinistra: promemoria dei comandi
  comandi(ctx) {
    const F = UO.disegno.FONT, H = UO.ALTEZZA;
    this.pannello(ctx, 16, H - 16 - 74, 290, 74);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dfe1f0';
    ctx.font = '13px ' + F;
    ctx.fillText('WASD / frecce: muoviti     Mouse: mira', 28, H - 72);
    ctx.fillText('Click sinistro: attacco     E: gadget', 28, H - 53);
    ctx.fillText('Destro / Spazio: super     Esc: pausa', 28, H - 34);
  },

  // In basso a destra: minimappa (muri, arredi, nascondigli, nube e la tua posizione)
  minimappa(ctx, partita) {
    const m = partita.mondo, T = UO.CASELLA;
    const scala = 5;                               // pixel per casella
    const w = m.larghezza * scala, h = m.altezza * scala;
    const x = UO.LARGHEZZA - 16 - w, y = UO.ALTEZZA - 16 - h;

    // la pianta dell'aula si ridisegna solo quando qualcosa si rompe
    if (!this.cacheMappa || this.cacheMappa.mondo !== m || this.cacheMappa.versione !== m.versione) {
      const tela = document.createElement('canvas');
      tela.width = w; tela.height = h;
      const c2 = tela.getContext('2d');
      c2.fillStyle = '#d9cfb6';
      c2.fillRect(0, 0, w, h);
      const colori = { muro: '#3c4154', cattedra: '#7a4f28', lavagna: '#2f5d46', armadietto: '#5f758c',
        banco: '#c99c5a', zaino: '#e05a5a', scatolone: '#b08850', tenda: '#6faa5f', pianta: '#4f9a5a',
        sedia: '#8fa6c8', cestino: '#9aa0a8' };
      for (let r = 0; r < m.altezza; r++) {
        for (let c = 0; c < m.larghezza; c++) {
          const col = colori[m.caselle[r][c].tipo];
          if (col) { c2.fillStyle = col; c2.fillRect(c * scala, r * scala, scala, scala); }
        }
      }
      this.cacheMappa = { mondo: m, versione: m.versione, tela };
    }

    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(15,16,28,0.8)';
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    ctx.drawImage(this.cacheMappa.tela, x, y);
    const k = scala / T;
    if (partita.tempo >= UO.nube.INIZIO) {
      const R = UO.nube.rettangolo(partita);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(x, y, w, R.sy * k);
      ctx.fillRect(x, y + R.dy * k, w, h - R.dy * k);
      ctx.fillRect(x, y + R.sy * k, R.sx * k, (R.dy - R.sy) * k);
      ctx.fillRect(x + R.dx * k, y + R.sy * k, w - R.dx * k, (R.dy - R.sy) * k);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + partita.camera.x * k, y + partita.camera.y * k, UO.LARGHEZZA * k, UO.ALTEZZA * k);
    const g = partita.giocatore;
    if (g.vivo) {
      ctx.fillStyle = '#43d15c';
      ctx.strokeStyle = '#0b2a10';
      ctx.beginPath(); ctx.arc(x + g.x * k, y + g.y * k, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  },

  // Annuncio di fine partita (poi arriva la pagella)
  fine(ctx, partita) {
    const W = UO.LARGHEZZA, H = UO.ALTEZZA, e = partita.esito;
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,20,0.6)';
    ctx.fillRect(0, H / 2 - 110, W, 200);
    this.scrittaGrande(ctx, e.vittoria ? 'HAI VINTO!' : 'FUORI GIOCO!', W / 2, H / 2 - 40, 72, e.vittoria ? '#ffd25a' : '#ff9a9a');
    this.scrittaGrande(ctx, 'Posizione: ' + e.posizione + '° su ' + partita.professori.length + '  ·  arriva la pagella...', W / 2, H / 2 + 40, 24, '#ffffff');
    ctx.restore();
  },

  // Pulsanti della pausa (le azioni sono in motore/schermate.js)
  pulsantiPausa() {
    const W = UO.LARGHEZZA;
    return [
      { id: 'riprendi',   testo: 'Riprendi',        x: W / 2 - 150, y: 230, w: 300, h: 54 },
      { id: 'ricomincia', testo: 'Ricomincia',      x: W / 2 - 150, y: 296, w: 300, h: 54 },
      { id: 'menu',       testo: 'Menu principale', x: W / 2 - 150, y: 362, w: 300, h: 54 },
      { id: 'facile',     testo: '1  Facile',       x: W / 2 - 260, y: 500, w: 160, h: 46 },
      { id: 'normale',    testo: '2  Normale',      x: W / 2 - 80,  y: 500, w: 160, h: 46 },
      { id: 'difficile',  testo: '3  Difficile',    x: W / 2 + 100, y: 500, w: 160, h: 46 }
    ];
  },

  pausa(ctx, partita) {
    const W = UO.LARGHEZZA, H = UO.ALTEZZA;
    ctx.fillStyle = 'rgba(10,10,20,0.7)';
    ctx.fillRect(0, 0, W, H);
    this.scrittaGrande(ctx, 'PAUSA', W / 2, 160, 64, '#ffd25a');
    const fuoco = partita.statoPausa ? partita.statoPausa.fuoco : 0;
    this.pulsantiPausa().forEach((p, k) => {
      const livello = ['facile', 'normale', 'difficile'].includes(p.id);
      UO.ui.pulsante(ctx, p, p.testo, k === fuoco, { scelto: livello && partita.difficolta === p.id, grandezza: livello ? 18 : 22 });
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px ' + UO.disegno.FONT;
    ctx.fillText('Difficoltà dei bot:', W / 2, 475);
    ctx.font = '15px ' + UO.disegno.FONT;
    ctx.fillStyle = '#c9cbe0';
    ctx.fillText('Esc per riprendere  ·  frecce e INVIO, oppure il mouse', W / 2, 590);
  }
};
