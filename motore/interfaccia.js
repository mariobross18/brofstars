/* ==========================================================================
   ULTIMA ORA — motore/interfaccia.js
   Pulsanti disegnati sullo schermo, usabili con il mouse (passaggio e clic)
   e con la tastiera (frecce o WASD per spostarsi, INVIO o spazio per scegliere).
   ========================================================================== */
'use strict';

UO.ui = {
  dentro(m, r) {
    return m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
  },

  rettangoloArrotondato(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  /* Disegna un pulsante.
     fuoco = è quello selezionato; scelto = è l'opzione attiva (es. la difficoltà attuale) */
  pulsante(ctx, r, testo, fuoco, opzioni) {
    const o = opzioni || {};
    const F = UO.disegno.FONT;
    ctx.save();
    this.rettangoloArrotondato(ctx, r.x, r.y, r.w, r.h, 12);
    if (o.disabilitato) ctx.fillStyle = 'rgba(255,255,255,0.07)';
    else if (o.scelto) ctx.fillStyle = '#ffd25a';
    else if (fuoco) ctx.fillStyle = 'rgba(255,210,90,0.35)';
    else ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = fuoco ? 4 : 2;
    ctx.strokeStyle = fuoco ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + (o.grandezza || 22) + 'px ' + F;
    ctx.fillStyle = o.disabilitato ? 'rgba(255,255,255,0.35)' : (o.scelto ? '#2a2000' : '#ffffff');
    ctx.fillText(testo, r.x + r.w / 2, r.y + r.h / 2 + 1);
    ctx.restore();
  },

  // true se almeno uno dei tasti è stato appena premuto (e li "consuma" tutti)
  premutoUno(codici) {
    return codici.map(c => UO.comandi.premuto(c)).some(Boolean);
  },

  /* Gestisce un gruppo di pulsanti { x, y, w, h, azione, disabilitato }.
     stato = { fuoco, mx, my } ricorda quale pulsante è selezionato. */
  gestisci(pulsanti, stato) {
    const C = UO.comandi, M = C.mouse;
    if (stato.fuoco === undefined) stato.fuoco = 0;
    const mosso = M.x !== stato.mx || M.y !== stato.my;
    stato.mx = M.x;
    stato.my = M.y;
    if (mosso) pulsanti.forEach((p, k) => { if (!p.disabilitato && this.dentro(M, p)) stato.fuoco = k; });

    if (this.premutoUno(['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'])) { stato.fuoco = this.prossimo(pulsanti, stato.fuoco, 1); UO.audio.suona('click'); }
    if (this.premutoUno(['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'])) { stato.fuoco = this.prossimo(pulsanti, stato.fuoco, -1); UO.audio.suona('click'); }

    if (C.premuto('MouseSinistro')) {
      const k = pulsanti.findIndex(p => !p.disabilitato && this.dentro(M, p));
      if (k >= 0) {
        stato.fuoco = k;
        UO.audio.suona('conferma');
        pulsanti[k].azione();
        return true;
      }
    }
    if (this.premutoUno(['Enter', 'NumpadEnter', 'Space'])) {
      const p = pulsanti[stato.fuoco];
      if (p && !p.disabilitato) {
        UO.audio.suona('conferma');
        p.azione();
        return true;
      }
    }
    return false;
  },

  prossimo(pulsanti, k, verso) {
    let n = k;
    for (let i = 0; i < pulsanti.length; i++) {
      n = (n + verso + pulsanti.length) % pulsanti.length;
      if (!pulsanti[n].disabilitato) return n;
    }
    return k;
  }
};
