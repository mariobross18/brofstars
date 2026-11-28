/* ==========================================================================
   ULTIMA ORA — motore/tocco.js
   I due schemi di comandi "touch" (si scelgono nel menu Opzioni):

   'joystick'  — schermo touch, tablet, LIM:
       metà sinistra dello schermo = joystick per muoversi;
       metà destra = joystick per mirare: trascini e lasci per sparare,
       un tocco veloce spara da solo all'avversario più vicino;
       pulsante SUPER: trascinandolo prendi la mira, lasciandolo la lanci;
       pulsante GADGET: un tocco.

   'tocca'     — touchpad del portatile (o un dito solo):
       tocchi il pavimento e il professore cammina lì (tenendo premuto lo guidi);
       tocchi un avversario: lo insegue e lo attacca da solo;
       tocchi uno zaino, uno scatolone o un banco: va a romperlo;
       se è fermo, spara da solo a chi gli arriva a tiro.

   In entrambi funzionano anche i tasti (WASD, spazio, E) e c'è un pulsante
   di pausa in alto a sinistra.
   ========================================================================== */
'use strict';

UO.tocco = {
  RAGGIO_STICK: 70,      // pixel: quanto si "allunga" il joystick
  TRASCINA_MIN: 18,      // pixel: sotto questa distanza è un tocco, non un trascinamento
  PAUSA: { x: 176, y: 12, w: 54, h: 44 },

  schema() { return UO.impostazioni.comandi || 'tastiera'; },
  attivo() { return this.schema() !== 'tastiera'; },

  reset() {
    this.muovi = null;          // dito sul joystick di movimento
    this.mira = null;           // dito sul joystick di mira (attacco o super)
    this.richieste = { attacca: null, super: null, gadget: false, pausa: false };
    this.destinazione = null;   // 'tocca': dove camminare
    this.trascina = null;       // 'tocca': dito/puntatore che sta guidando
    this.bersaglio = null;      // 'tocca': avversario da attaccare
    this.cassa = null;          // 'tocca': arredo da rompere { c, r }
    this.cervello = { percorso: null, metaPercorso: '', ricalcola: 0 };
  },

  // Su quale pulsante dello schermo è caduto il tocco?
  suPulsante(pt) {
    if (UO.ui.dentro(pt, this.PAUSA)) return 'pausa';
    const S = UO.hud.SUPER, G = UO.hud.GADGET;
    if (UO.utile.distanza(pt.x, pt.y, S.x, S.y) < S.r + 18) return 'super';
    if (UO.utile.distanza(pt.x, pt.y, G.x, G.y) < G.r + 16) return 'gadget';
    return null;
  },

  /* Chiamato a ogni aggiornamento della partita: assegna un "ruolo" a ogni
     dito appena appoggiato e gestisce quelli appena sollevati. */
  aggiorna(partita) {
    if (!this.attivo()) return;
    const C = UO.comandi;
    for (const pt of C.puntatori.values()) {
      if (pt.nuovo && !pt.ruolo) this.inizia(pt, partita);
      else if (pt.ruolo) this.trascinamento(pt, partita);
    }
    for (const pt of C.puntatoriFiniti) {
      if (pt.nuovo && !pt.ruolo) this.inizia(pt, partita);   // tocco rapidissimo
      if (pt.ruolo) this.fine(pt, partita);
    }
  },

  inizia(pt, partita) {
    const pulsante = this.suPulsante(pt);
    if (pulsante === 'pausa') { pt.ruolo = 'pausa'; this.richieste.pausa = true; return; }
    if (!partita.giocatore.vivo || partita.contoAllaRovescia > 0 || partita.esito) { pt.ruolo = 'niente'; return; }
    if (pulsante === 'gadget') { pt.ruolo = 'gadget'; this.richieste.gadget = true; return; }

    if (this.schema() === 'joystick') {
      pt.bx = pt.x;
      pt.by = pt.y;
      if (pulsante === 'super' && !this.mira) { pt.ruolo = 'super'; this.mira = pt; return; }
      if (pt.x < UO.LARGHEZZA / 2 && !this.muovi) { pt.ruolo = 'muovi'; this.muovi = pt; return; }
      if (pt.x >= UO.LARGHEZZA / 2 && !this.mira) { pt.ruolo = 'mira'; this.mira = pt; return; }
      pt.ruolo = 'niente';
    } else {
      if (pulsante === 'super') { pt.ruolo = 'super'; this.richieste.super = { auto: true }; return; }
      pt.ruolo = 'tocca';
      this.toccaMondo(pt, partita, true);
    }
  },

  trascinamento(pt, partita) {
    if (pt.ruolo === 'muovi') {
      // il joystick "insegue" il dito se lo si porta troppo lontano
      const dx = pt.x - pt.bx, dy = pt.y - pt.by, d = Math.hypot(dx, dy);
      if (d > this.RAGGIO_STICK) {
        pt.bx = pt.x - dx / d * this.RAGGIO_STICK;
        pt.by = pt.y - dy / d * this.RAGGIO_STICK;
      }
    }
    if (pt.ruolo === 'tocca' && this.trascina === pt) this.toccaMondo(pt, partita, false);
  },

  fine(pt) {
    if (pt.ruolo === 'muovi' && this.muovi === pt) this.muovi = null;
    if ((pt.ruolo === 'mira' || pt.ruolo === 'super') && this.mira === pt) {
      this.mira = null;
      const dx = pt.x - pt.bx, dy = pt.y - pt.by, d = Math.hypot(dx, dy);
      const r = d >= this.TRASCINA_MIN
        ? { angolo: Math.atan2(dy, dx), distanza: UO.utile.limita(d / this.RAGGIO_STICK, 0.15, 1) }
        : { auto: true };
      if (pt.ruolo === 'mira') this.richieste.attacca = r;
      else this.richieste.super = r;
    }
    if (pt.ruolo === 'tocca' && this.trascina === pt) this.trascina = null;
    pt.ruolo = 'finito';
  },

  // 'tocca': cosa c'è nel punto toccato?
  toccaMondo(pt, partita, primo) {
    const T = UO.CASELLA, g = partita.giocatore;
    const w = { x: partita.camera.x + pt.x, y: partita.camera.y + pt.y };
    if (primo) {
      // un avversario?
      let migliore = null, dm = 1.1 * T;
      for (const b of partita.professori) {
        if (b === g || !UO.professore.visibilePer(b, g)) continue;
        const d = UO.utile.distanza(w.x, w.y, b.x, b.y);
        if (d < dm) { dm = d; migliore = b; }
      }
      if (migliore) {
        this.bersaglio = migliore; this.cassa = null; this.destinazione = null; this.trascina = null;
        return;
      }
      // un arredo da rompere?
      const c = Math.floor(w.x / T), r = Math.floor(w.y / T), k = partita.mondo.casella(c, r);
      if (k && k.saluteMax > 0 && k.salute > 0) {
        this.cassa = { c, r }; this.bersaglio = null; this.destinazione = null; this.trascina = null;
        return;
      }
      this.bersaglio = null;
      this.cassa = null;
      this.trascina = pt;
      partita.effetto('comparsa', w.x, w.y + 8);
    }
    this.destinazione = w;
  },

  // L'avversario visibile più vicino entro una certa distanza
  piuVicino(p, partita, portata) {
    let migliore = null, dm = portata;
    for (const b of partita.professori) {
      if (b === p || !UO.professore.visibilePer(b, p)) continue;
      const d = UO.utile.distanza(p.x, p.y, b.x, b.y);
      if (d < dm) { dm = d; migliore = b; }
    }
    return migliore;
  },

  // Direzione di un tocco "automatico" o trascinato
  applicaMira(i, p, partita, r, abilita) {
    const portata = UO.abilita.portata(abilita) || 6 * UO.CASELLA;
    if (r.auto) {
      const t = (this.schema() === 'tocca' && this.bersaglio && this.bersaglio.vivo) ? this.bersaglio
        : this.piuVicino(p, partita, portata * 1.15);
      if (t) {
        i.mira = Math.atan2(t.y - p.y, t.x - p.x);
        i.distanza = UO.utile.distanza(p.x, p.y, t.x, t.y);
      }
    } else {
      i.mira = r.angolo;
      i.distanza = r.distanza * portata;
    }
  },

  // Movimento del joystick: da 0 a 1 in ogni direzione
  vettore(pt) {
    const dx = pt.x - pt.bx, dy = pt.y - pt.by, d = Math.hypot(dx, dy);
    const morto = this.RAGGIO_STICK * 0.15;
    if (d < morto) return { x: 0, y: 0 };
    const forza = UO.utile.limita((d - morto) / (this.RAGGIO_STICK * 0.6 - morto), 0, 1);
    return { x: dx / d * forza, y: dy / d * forza };
  },

  /* Le intenzioni del giocatore con i comandi touch.
     "tastiera" contiene quello che arriva comunque dai tasti. */
  leggi(p, partita, tastiera) {
    const T = UO.CASELLA, R = this.richieste;
    const i = { mx: tastiera.mx, my: tastiera.my, mira: p.mira, distanza: p.distanzaMira, attacca: false, super: tastiera.super, gadget: tastiera.gadget };
    const conTasti = tastiera.mx !== 0 || tastiera.my !== 0;
    p.mostraGuida = false;

    if (this.schema() === 'joystick') {
      if (!conTasti && this.muovi) {
        const v = this.vettore(this.muovi);
        i.mx = v.x; i.my = v.y;
      }
      if (i.mx || i.my) i.mira = Math.atan2(i.my, i.mx);
      if (this.mira) {
        const dx = this.mira.x - this.mira.bx, dy = this.mira.y - this.mira.by, d = Math.hypot(dx, dy);
        const abilita = this.mira.ruolo === 'super' ? (p.scheda.super || p.scheda.attacco) : p.scheda.attacco;
        if (d >= this.TRASCINA_MIN) {
          i.mira = Math.atan2(dy, dx);
          i.distanza = UO.utile.limita(d / this.RAGGIO_STICK, 0.15, 1) * UO.abilita.portata(abilita);
          p.mostraGuida = this.mira.ruolo === 'super' ? 'super' : 'attacco';
        }
      }
    } else {
      this.leggiTocca(p, partita, i, conTasti);
    }

    if (R.attacca) { this.applicaMira(i, p, partita, R.attacca, p.scheda.attacco); i.attacca = true; R.attacca = null; }
    if (R.super) { this.applicaMira(i, p, partita, R.super, p.scheda.super || p.scheda.attacco); i.super = true; R.super = null; }
    if (R.gadget) { i.gadget = true; R.gadget = false; }
    return i;
  },

  // Schema 'tocca': cammina, insegue, attacca e rompe da solo
  leggiTocca(p, partita, i, conTasti) {
    const T = UO.CASELLA, m = partita.mondo;
    if (conTasti) { this.destinazione = null; this.bersaglio = null; this.cassa = null; }
    if (this.bersaglio && !UO.professore.visibilePer(this.bersaglio, p)) this.bersaglio = null;
    if (this.cassa) {
      const k = m.casella(this.cassa.c, this.cassa.r);
      if (!k || !(k.saluteMax > 0 && k.salute > 0)) this.cassa = null;
    }
    const att = p.scheda.attacco;
    const portata = Math.max(UO.abilita.portata(att), 1.2 * T);

    let obiettivo = null, inseguire = false;
    if (this.bersaglio) { obiettivo = this.bersaglio; inseguire = true; }
    else if (this.cassa) { obiettivo = { x: (this.cassa.c + 0.5) * T, y: (this.cassa.r + 0.5) * T, raggio: T * 0.5, cassa: true }; inseguire = true; }
    else if (!this.destinazione && !conTasti) {
      // fermo: difesa automatica contro chi arriva a tiro
      const t = this.piuVicino(p, partita, portata);
      if (t && UO.bot.lineaDiTiro(partita, p, t, UO.utile.distanza(p.x, p.y, t.x, t.y))) obiettivo = t;
    }

    let dir = null;
    if (obiettivo) {
      const d = UO.utile.distanza(p.x, p.y, obiettivo.x, obiettivo.y);
      const ang = Math.atan2(obiettivo.y - p.y, obiettivo.x - p.x);
      const libero = att.tipo === 'parabola' || (obiettivo.cassa
        ? UO.mondo.distanzaLibera(m, p.x, p.y, ang, d) >= d - T * 0.75
        : UO.bot.lineaDiTiro(partita, p, obiettivo, d));
      if (inseguire && !conTasti && (!libero || d > portata * 0.9)) dir = UO.bot.vaiVerso(p, partita, this.cervello, obiettivo.x, obiettivo.y);
      i.mira = ang;
      i.distanza = d;
      p.mostraGuida = 'attacco';
      if (libero && d <= portata && p.munizioni >= 1) i.attacca = true;
    } else if (this.destinazione && !conTasti) {
      const d = UO.utile.distanza(p.x, p.y, this.destinazione.x, this.destinazione.y);
      if (d < T * 0.3 && !this.trascina) this.destinazione = null;
      else dir = UO.bot.vaiVerso(p, partita, this.cervello, this.destinazione.x, this.destinazione.y);
      if (!dir && !this.trascina) this.destinazione = null;
    }
    if (dir) { i.mx = dir.x; i.my = dir.y; }
    if (!obiettivo && (i.mx || i.my)) i.mira = Math.atan2(i.my, i.mx);
  },

  /* ---------- Disegno ---------- */

  // Segni nell'aula: dove stai andando, chi stai attaccando, cosa stai rompendo
  disegnaNelMondo(ctx, partita) {
    if (this.schema() !== 'tocca' || !partita.giocatore.vivo) return;
    const T = UO.CASELLA, t = partita.tempo;
    ctx.save();
    ctx.lineWidth = 3;
    if (this.destinazione && !this.bersaglio && !this.cassa) {
      ctx.strokeStyle = '#6dff8a';
      ctx.beginPath(); ctx.ellipse(this.destinazione.x, this.destinazione.y + 8, 16 + Math.sin(t * 6) * 3, 7, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 30;
    if (this.bersaglio && this.bersaglio.vivo) {
      const b = this.bersaglio;
      ctx.strokeStyle = '#ff5a5a';
      ctx.beginPath(); ctx.ellipse(b.x, b.y + b.raggio * 0.7, b.raggio * 1.4, b.raggio * 0.65, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (this.cassa) {
      ctx.strokeStyle = '#ffa53a';
      ctx.strokeRect(this.cassa.c * T + 2, this.cassa.r * T + 2, T - 4, T - 4);
    }
    ctx.restore();
  },

  // Joystick, pulsante di pausa e suggerimenti sullo schermo
  disegnaSulloSchermo(ctx, partita) {
    if (!this.attivo()) return;
    const F = UO.disegno.FONT, W = UO.LARGHEZZA, H = UO.ALTEZZA, P = this.PAUSA;

    // pulsante di pausa
    ctx.save();
    UO.ui.rettangoloArrotondato(ctx, P.x, P.y, P.w, P.h, 10);
    ctx.fillStyle = 'rgba(15,16,28,0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(P.x + 18, P.y + 12, 6, 20);
    ctx.fillRect(P.x + 30, P.y + 12, 6, 20);
    ctx.restore();

    if (this.schema() === 'joystick' && partita.giocatore.vivo) {
      const stick = (pt, colore, x, y, etichetta) => {
        const bx = pt ? pt.bx : x, by = pt ? pt.by : y;
        ctx.save();
        ctx.globalAlpha = pt ? 0.9 : 0.35;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.strokeStyle = colore;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(bx, by, this.RAGGIO_STICK, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        let kx = bx, ky = by;
        if (pt) {
          const dx = pt.x - bx, dy = pt.y - by, d = Math.hypot(dx, dy), k = d > this.RAGGIO_STICK ? this.RAGGIO_STICK / d : 1;
          kx = bx + dx * k; ky = by + dy * k;
        }
        ctx.fillStyle = colore;
        ctx.beginPath(); ctx.arc(kx, ky, 30, 0, Math.PI * 2); ctx.fill();
        if (!pt && etichetta) {
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 14px ' + F;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(etichetta, bx, by - this.RAGGIO_STICK - 14);
        }
        ctx.restore();
      };
      stick(this.muovi, 'rgba(120,200,255,0.85)', 190, H - 200, 'Muoviti');
      const super_ = this.mira && this.mira.ruolo === 'super';
      stick(this.mira, super_ ? 'rgba(255,200,58,0.9)' : 'rgba(255,120,120,0.85)', W - 300, H - 230, 'Mira e spara');
    }

    // suggerimento nei primi secondi
    if (partita.tempo < 8 && partita.contoAllaRovescia <= 0) {
      const testo = this.schema() === 'joystick'
        ? 'Sinistra: muoviti  ·  Destra: trascina e lascia per sparare (tocco = mira automatica)'
        : 'Tocca il pavimento per camminare  ·  tocca un avversario o uno zaino per attaccarlo';
      ctx.save();
      ctx.globalAlpha = Math.min(1, (8 - partita.tempo) / 1.5);
      ctx.font = 'bold 16px ' + F;
      const w = ctx.measureText(testo).width + 36;
      UO.hud.pannello(ctx, W / 2 - w / 2, 64, w, 34);
      ctx.fillStyle = '#ffd25a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(testo, W / 2, 82);
      ctx.restore();
    }
  }
};

UO.tocco.reset();
