/* ==========================================================================
   ULTIMA ORA — motore/disegno.js
   Tutto quello che si vede: aula, arredi, professori, colpi, zone, effetti.
   Finché un professore non ha la sua immagine, viene disegnato un
   "segnaposto" con i colori della sua scheda (colore, capelli, occhiali).
   ========================================================================== */
'use strict';

UO.disegno = {
  tela: null,
  ctx: null,
  scalaX: 1,
  scalaY: 1,
  immagini: {},
  suRidimensiona: null,

  FONT: '"Segoe UI", Tahoma, sans-serif',

  // Arredi "alti", visti dall'alto a 3/4: faccia sopra + faccia davanti
  STILI: {
    muro:       { sopra: '#6b7290', fronte: '#4a5068', bordo: '#2c3042', altezza: 20 },
    cattedra:   { sopra: '#a8743f', fronte: '#7a4f28', bordo: '#3d2714', altezza: 16 },
    lavagna:    { sopra: '#2f5d46', fronte: '#8a6a45', bordo: '#1d2b22', altezza: 10 },
    armadietto: { sopra: '#8aa1b8', fronte: '#5f758c', bordo: '#2f3c49', altezza: 20 },
    banco:      { sopra: '#e3bd7f', fronte: '#a4acb6', bordo: '#6b4f2a', altezza: 12 },
    zaino:      { sopra: '#e05a5a', fronte: '#a63c3c', bordo: '#4d1a1a', altezza: 12 },
    scatolone:  { sopra: '#c9a066', fronte: '#9b7646', bordo: '#5a4120', altezza: 12 }
  },

  inizializza(tela) {
    this.tela = tela;
    this.ctx = tela.getContext('2d');
    window.addEventListener('resize', () => {
      this.ridimensiona();
      if (this.suRidimensiona) this.suRidimensiona();
    });
    this.ridimensiona();
  },

  // Lo schermo di gioco (1280x720) si ingrandisce per riempire la finestra
  ridimensiona() {
    const s = Math.min(window.innerWidth / UO.LARGHEZZA, window.innerHeight / UO.ALTEZZA);
    const dpr = window.devicePixelRatio || 1;
    this.tela.style.width = Math.floor(UO.LARGHEZZA * s) + 'px';
    this.tela.style.height = Math.floor(UO.ALTEZZA * s) + 'px';
    this.tela.width = Math.max(1, Math.floor(UO.LARGHEZZA * s * dpr));
    this.tela.height = Math.max(1, Math.floor(UO.ALTEZZA * s * dpr));
    this.scalaX = this.tela.width / UO.LARGHEZZA;
    this.scalaY = this.tela.height / UO.ALTEZZA;
  },

  prepara() {
    const ctx = this.ctx;
    ctx.setTransform(this.scalaX, 0, 0, this.scalaY, 0, 0);
    ctx.globalAlpha = 1;
    return ctx;
  },

  // Carica (una volta sola) un'immagine; restituisce null finché non è pronta
  immagine(percorso) {
    if (!percorso) return null;
    let img = this.immagini[percorso];
    if (!img) {
      img = new Image();
      img.src = percorso;
      this.immagini[percorso] = img;
    }
    return (img.complete && img.naturalWidth > 0) ? img : null;
  },

  /* ---------------------------------------------------------------------- */

  disegnaPartita(partita) {
    const ctx = this.prepara();
    const T = UO.CASELLA, m = partita.mondo, cam = partita.camera;

    ctx.fillStyle = '#12131c';
    ctx.fillRect(0, 0, UO.LARGHEZZA, UO.ALTEZZA);

    // solo le caselle visibili
    const c0 = Math.max(0, Math.floor(cam.x / T) - 1);
    const c1 = Math.min(m.larghezza - 1, Math.floor((cam.x + UO.LARGHEZZA) / T) + 1);
    const r0 = Math.max(0, Math.floor(cam.y / T) - 1);
    const r1 = Math.min(m.altezza - 1, Math.floor((cam.y + UO.ALTEZZA) / T) + 1);

    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    this.disegnaPavimento(ctx, c0, c1, r0, r1);
    this.disegnaZone(ctx, partita);
    for (const t of partita.tazzine) this.disegnaTazzinaATerra(ctx, t, partita.tempo);
    this.disegnaGuide(ctx, partita);

    // Riga per riga: prima gli arredi, poi i professori che stanno in quella riga.
    // Così chi sta "dietro" un banco viene coperto dal banco (effetto 3/4).
    const perRiga = {}, alfa = new Map();
    for (const p of partita.professori) {
      if (!p.vivo) continue;
      const a = this.trasparenza(p, partita);
      if (a <= 0) continue;
      alfa.set(p, a);
      const r = Math.floor(p.y / T);
      (perRiga[r] = perRiga[r] || []).push(p);
    }
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) this.disegnaCasella(ctx, m, c, r, partita.tempo);
      const lista = perRiga[r];
      if (lista) {
        lista.sort((a, b) => a.y - b.y);
        for (const p of lista) this.disegnaProfessore(ctx, p, alfa.get(p), partita.tempo);
      }
    }

    for (const l of partita.lanci) this.disegnaLancio(ctx, l);
    for (const c of partita.proiettili) this.disegnaProiettile(ctx, c);
    for (const e of partita.effetti) this.disegnaEffetto(ctx, e);
    this.disegnaNube(ctx, partita, c0, c1, r0, r1);
    for (const [p, a] of alfa) this.disegnaEtichetta(ctx, p, a);
    // fumetti con le frasi (non quelli di chi è nascosto: lo tradirebbero!)
    for (const f of partita.fumetti) {
      if (f.prof.vivo && this.trasparenza(f.prof, partita) <= 0) continue;
      const cima = f.prof.cimaFigura !== undefined ? f.prof.cimaFigura : f.y - f.prof.raggio - 8;
      this.fumetto(ctx, f.x, Math.min(f.y - f.prof.raggio - 50, cima - 46), f.testo, Math.min(1, f.vita / 0.3));
    }

    ctx.restore();
    UO.hud.disegna(ctx, partita);
  },

  // Quanto si vede un professore: tu ti vedi sempre (semitrasparente se nascosto);
  // gli altri solo se tu (o chi stai guardando) li puoi vedere
  trasparenza(p, partita) {
    const g = partita.giocatore;
    if (p === g) return UO.professore.celato(p) ? 0.5 : 1;
    const osservatore = g.vivo ? g : (partita.osservato || g);
    if (p === osservatore) return UO.professore.celato(p) ? 0.5 : 1;
    if (!UO.professore.visibilePer(p, osservatore)) return 0;
    return UO.professore.celato(p) ? 0.6 : 1;
  },

  /* ---------- Aula ---------- */

  disegnaPavimento(ctx, c0, c1, r0, r1) {
    const T = UO.CASELLA;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#e8dfc9' : '#e0d5bb';
        ctx.fillRect(c * T, r * T, T, T);
      }
    }
  },

  disegnaCasella(ctx, m, c, r, tempo) {
    const k = m.casella(c, r);
    if (!k || k.tipo === 'pavimento') return;
    const T = UO.CASELLA, x = c * T, y = r * T;

    const stile = this.STILI[k.tipo];
    if (stile) {
      const uguale = (dc, dr) => { const v = m.casella(c + dc, r + dr); return !!v && v.tipo === k.tipo; };
      const vicini = { sx: uguale(-1, 0), dx: uguale(1, 0), su: uguale(0, -1), giu: uguale(0, 1) };
      // un arredo appena colpito "trema"
      const appenaColpito = tempo - k.colpitoAlle < 0.1;
      if (appenaColpito) { ctx.save(); ctx.translate(Math.sin(tempo * 90) * 2, 0); }
      this.disegnaBlocco(ctx, x, y, stile, vicini);
      this.dettagli(ctx, k.tipo, x, y, stile, vicini);
      if (k.saluteMax > 0 && k.salute < k.saluteMax) this.crepe(ctx, x, y, 1 - k.salute / k.saluteMax);
      if (appenaColpito) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x + 3, y + 3, T - 6, T - 6);
        ctx.restore();
      }
      return;
    }

    const cx = x + T / 2, cy = y + T / 2;
    switch (k.tipo) {
      case 'detriti': {
        // pezzetti di quello che c'era
        const s = this.STILI[k.resti] || { sopra: '#bbbbbb', bordo: '#666666' };
        ctx.fillStyle = s.sopra;
        ctx.strokeStyle = s.bordo;
        ctx.lineWidth = 1.5;
        for (const [ox, oy, w, h] of [[-18, -10, 12, 7], [6, -14, 9, 9], [-6, 6, 14, 6], [12, 8, 8, 10], [-20, 12, 7, 6]]) {
          ctx.fillRect(cx + ox, cy + oy, w, h);
          ctx.strokeRect(cx + ox, cy + oy, w, h);
        }
        break;
      }
      case 'sedia':
        this.ombra(ctx, cx, cy + 16, 18, 6);
        ctx.fillStyle = '#4f7cc4'; ctx.strokeStyle = '#24406e'; ctx.lineWidth = 2;
        ctx.fillRect(cx - 15, cy - 8, 30, 22); ctx.strokeRect(cx - 15, cy - 8, 30, 22);
        ctx.fillStyle = '#3b62a3';
        ctx.fillRect(cx - 15, cy - 18, 30, 9); ctx.strokeRect(cx - 15, cy - 18, 30, 9);
        break;

      case 'cestino':
        this.ombra(ctx, cx, cy + 16, 17, 6);
        ctx.fillStyle = '#8d949e'; ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 2;
        ctx.fillRect(cx - 14, cy - 10, 28, 24); ctx.strokeRect(cx - 14, cy - 10, 28, 24);
        ctx.beginPath(); ctx.ellipse(cx, cy - 10, 14, 6, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#4b5059'; ctx.fill(); ctx.stroke();
        break;

      case 'pianta':
        this.ombra(ctx, cx, cy + 18, 24, 8);
        ctx.fillStyle = '#3f9a4a'; ctx.strokeStyle = '#1f5226'; ctx.lineWidth = 2;
        for (const [ox, oy, rr] of [[-12, 2, 16], [12, 2, 16], [0, -12, 18], [0, 10, 16]]) {
          ctx.beginPath(); ctx.arc(cx + ox, cy + oy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        break;

      case 'tenda': {
        // tende / cappotti appesi: un attaccapanni con due cappotti colorati
        const colori = ['#8e5aa8', '#d0643c', '#3f7fbf', '#4f9a5a', '#c9a23a', '#b84a6a'];
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, y + T - 10, T, 10);
        ctx.fillStyle = '#5a3d22';
        ctx.fillRect(x, y + 6, T, 5);
        for (let n = 0; n < 2; n++) {
          const col = colori[(c * 3 + r * 5 + n * 2) % colori.length];
          const ox = x + 4 + n * 30;
          ctx.fillStyle = col;
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ox + 8, y + 10); ctx.lineTo(ox + 18, y + 10);
          ctx.lineTo(ox + 26, y + T - 6); ctx.lineTo(ox, y + T - 6);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.moveTo(ox + 13, y + 14); ctx.lineTo(ox + 13, y + T - 8); ctx.stroke();
        }
        break;
      }
    }
  },

  // Crepe sempre più grandi man mano che l'arredo si rompe
  crepe(ctx, x, y, quanto) {
    const T = UO.CASELLA, cx = x + T / 2, cy = y + T / 2 - 6;
    ctx.strokeStyle = 'rgba(40,25,10,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx - 12, cy - 8); ctx.lineTo(cx - 18, cy - 4);
    if (quanto > 0.35) { ctx.moveTo(cx, cy); ctx.lineTo(cx + 10, cy + 6); ctx.lineTo(cx + 20, cy + 2); }
    if (quanto > 0.65) { ctx.moveTo(cx, cy); ctx.lineTo(cx + 4, cy - 14); ctx.moveTo(cx - 6, cy + 4); ctx.lineTo(cx - 14, cy + 10); }
    ctx.stroke();
  },

  // Blocco "alto": si unisce ai vicini dello stesso tipo (es. CCC = una cattedra lunga)
  disegnaBlocco(ctx, x, y, s, v) {
    const T = UO.CASELLA, m = 3;
    const x0 = x + (v.sx ? 0 : m), x1 = x + T - (v.dx ? 0 : m);
    const y0 = y + (v.su ? 0 : m), y1 = y + T - (v.giu ? 0 : m);
    const fronte = v.giu ? 0 : s.altezza;

    if (!v.giu) { // ombra sul pavimento davanti
      ctx.fillStyle = 'rgba(0,0,0,0.13)';
      ctx.fillRect(x0 + 4, y1, x1 - x0 - 4, 9);
    }
    ctx.fillStyle = s.sopra;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0 - fronte);
    if (fronte) {
      ctx.fillStyle = s.fronte;
      ctx.fillRect(x0, y1 - fronte, x1 - x0, fronte);
    }

    ctx.strokeStyle = s.bordo;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (!v.sx) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
    if (!v.dx) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
    if (!v.su) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
    if (!v.giu) {
      ctx.moveTo(x0, y1); ctx.lineTo(x1, y1);
      ctx.moveTo(x0, y1 - fronte); ctx.lineTo(x1, y1 - fronte);
    }
    ctx.stroke();
  },

  // Piccoli dettagli per rendere riconoscibili gli arredi
  dettagli(ctx, tipo, x, y, s, v) {
    const T = UO.CASELLA;
    const fondo = y + T - (v.giu ? 0 : 3);
    const fronte = v.giu ? 0 : s.altezza;
    ctx.lineWidth = 2;

    if (tipo === 'banco') {
      ctx.strokeStyle = 'rgba(120,80,30,0.35)';
      ctx.beginPath(); ctx.moveTo(x + 10, y + 20); ctx.lineTo(x + T - 10, y + 22); ctx.stroke();
    } else if (tipo === 'armadietto') {
      ctx.strokeStyle = s.bordo;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) { ctx.moveTo(x + 18, y + 12 + k * 6); ctx.lineTo(x + T - 18, y + 12 + k * 6); }
      ctx.stroke();
      if (fronte) { ctx.fillStyle = '#d9dee4'; ctx.fillRect(x + T / 2 - 6, fondo - fronte + 7, 12, 4); }
    } else if (tipo === 'lavagna') {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 20); ctx.lineTo(x + 40, y + 18);
      ctx.moveTo(x + 14, y + 32); ctx.quadraticCurveTo(x + 30, y + 24, x + 48, y + 34);
      ctx.stroke();
    } else if (tipo === 'cattedra' && fronte) {
      ctx.fillStyle = '#e8c56a';
      ctx.fillRect(x + T / 2 - 7, fondo - fronte + 6, 14, 4);
    } else if (tipo === 'muro' && fronte) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.moveTo(x, fondo - 6); ctx.lineTo(x + T, fondo - 6); ctx.stroke();
    } else if (tipo === 'zaino') {
      // tasca e spallacci
      ctx.fillStyle = '#c94848';
      ctx.fillRect(x + 18, y + 22, 28, 16);
      ctx.strokeStyle = s.bordo;
      ctx.strokeRect(x + 18, y + 22, 28, 16);
      ctx.beginPath();
      ctx.moveTo(x + 22, y + 6); ctx.lineTo(x + 22, y + 20);
      ctx.moveTo(x + 42, y + 6); ctx.lineTo(x + 42, y + 20);
      ctx.stroke();
    } else if (tipo === 'scatolone') {
      // nastro adesivo
      ctx.fillStyle = 'rgba(240,225,170,0.85)';
      ctx.fillRect(x + T / 2 - 5, y + 3, 10, T - 6 - fronte);
      ctx.strokeStyle = s.bordo;
      ctx.beginPath(); ctx.moveTo(x + 6, y + 18); ctx.lineTo(x + T - 6, y + 18); ctx.stroke();
    }
  },

  /* ---------- Tazzine di caffè ---------- */

  // Disegna una tazzina (usata a terra, sopra le teste e nell'interfaccia)
  tazzina(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#5a3a1c';
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 7, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // piattino
    ctx.beginPath(); ctx.moveTo(-7, -4); ctx.lineTo(7, -4); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();                                                                     // tazza
    ctx.beginPath(); ctx.arc(8, 0, 3, -Math.PI / 2, Math.PI / 2); ctx.stroke();                   // manico
    ctx.fillStyle = '#6b3e1e';
    ctx.beginPath(); ctx.ellipse(0, -4, 7, 2, 0, 0, Math.PI * 2); ctx.fill();                     // caffè
    ctx.restore();
  },

  disegnaTazzinaATerra(ctx, t, tempo) {
    const su = t.z + 3 + Math.sin(tempo * 4 + t.x) * 2;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(tempo * 5);
    ctx.fillStyle = '#ffd25a';
    ctx.beginPath(); ctx.ellipse(t.x, t.y + 8, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    this.ombra(ctx, t.x, t.y + 8, 10, 3);
    this.tazzina(ctx, t.x, t.y - su, 1.1);
    // vapore
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const ox of [-3, 3]) {
      const fase = tempo * 3 + ox;
      ctx.moveTo(t.x + ox, t.y - su - 8);
      ctx.quadraticCurveTo(t.x + ox + Math.sin(fase) * 3, t.y - su - 13, t.x + ox, t.y - su - 18);
    }
    ctx.stroke();
  },

  /* ---------- Nube di polvere di gesso ---------- */

  disegnaNube(ctx, partita, c0, c1, r0, r1) {
    if (partita.tempo < UO.nube.INIZIO) return;
    const T = UO.CASELLA, m = partita.mondo, R = UO.nube.rettangolo(partita), tempo = partita.tempo;
    const W = m.larghezzaPx, H = m.altezzaPx;
    ctx.save();
    ctx.fillStyle = 'rgba(238,236,228,0.62)';
    ctx.fillRect(0, 0, W, R.sy);                     // sopra
    ctx.fillRect(0, R.dy, W, H - R.dy);              // sotto
    ctx.fillRect(0, R.sy, R.sx, R.dy - R.sy);        // sinistra
    ctx.fillRect(R.dx, R.sy, W - R.dx, R.dy - R.sy); // destra

    // sbuffi di polvere lungo il bordo (solo nella parte visibile)
    const x0 = c0 * T, x1 = (c1 + 1) * T, y0 = r0 * T, y1 = (r1 + 1) * T;
    ctx.fillStyle = 'rgba(245,244,238,0.55)';
    const sbuffo = (x, y, k) => {
      ctx.beginPath(); ctx.arc(x, y, 22 + Math.sin(tempo * 2 + k) * 6, 0, Math.PI * 2); ctx.fill();
    };
    for (let x = Math.max(R.sx, x0); x <= Math.min(R.dx, x1); x += 40) {
      if (R.sy > 0) sbuffo(x, R.sy, x * 0.05);
      if (R.dy < H) sbuffo(x, R.dy, x * 0.07);
    }
    for (let y = Math.max(R.sy, y0); y <= Math.min(R.dy, y1); y += 40) {
      if (R.sx > 0) sbuffo(R.sx, y, y * 0.05);
      if (R.dx < W) sbuffo(R.dx, y, y * 0.07);
    }
    ctx.strokeStyle = 'rgba(120,115,100,0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(R.sx, R.sy, R.dx - R.sx, R.dy - R.sy);
    ctx.restore();
  },

  ombra(ctx, x, y, rx, ry) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  },

  /* ---------- Zone a terra ---------- */

  disegnaZone(ctx, partita) {
    for (const z of partita.zone) {
      const a = Math.min(1, z.vita / 0.4);
      ctx.save();
      ctx.globalAlpha = 0.25 * a;
      ctx.fillStyle = z.colore;
      ctx.beginPath(); ctx.arc(z.x, z.y, z.raggio, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9 * a;
      ctx.strokeStyle = z.colore;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.stroke();
      ctx.restore();
    }
  },

  /* ---------- Guide di mira del giocatore ---------- */

  disegnaGuide(ctx, partita) {
    const p = partita.giocatore;
    UO.tocco.disegnaNelMondo(ctx, partita);
    if (!p || !p.vivo || !p.mostraGuida) return;
    if (p.mostraGuida !== 'super') {
      this.guida(ctx, partita, p, p.scheda.attacco, p.munizioni >= 1 ? 'rgba(255,255,255,0.28)' : 'rgba(255,90,90,0.22)');
    }
    if (p.scheda.super && p.caricaSuper >= 1 && p.mostraGuida !== 'attacco') {
      this.guida(ctx, partita, p, p.scheda.super, 'rgba(255,205,60,0.32)');
    }
  },

  // Mostra dove arriverà un'abilità, secondo il suo mattoncino
  guida(ctx, partita, p, a, colore) {
    const T = UO.CASELLA;
    ctx.save();
    ctx.fillStyle = colore;
    ctx.strokeStyle = colore;
    ctx.lineWidth = 3;
    const spicchio = (raggio, apertura) => {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, raggio, p.mira - apertura / 2, p.mira + apertura / 2);
      ctx.closePath();
      ctx.fill();
    };

    switch (a.tipo) {
      case 'proiettile': {
        const max = (a.gittata || 6) * T;
        const n = a.numero || 1, apertura = UO.utile.gradi(a.ventaglio || 0);
        if (n > 1 && apertura > 0) {
          spicchio(max, apertura);
        } else {
          const inizio = p.raggio * 0.8;
          const libero = UO.mondo.distanzaLibera(partita.mondo, p.x, p.y, p.mira, max);
          const largo = (a.raggioColpo || 8) * 2 + 6;
          if (libero > inizio) {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.mira);
            ctx.fillRect(inizio, -largo / 2, libero - inizio, largo);
          }
        }
        break;
      }
      case 'corpo_a_corpo':
        spicchio((a.gittata || 1.6) * T, UO.utile.gradi(a.arco || 100));
        break;
      case 'scatto': {
        const lung = (a.distanza || 3) * T;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.mira);
        ctx.fillRect(0, -p.raggio, lung, p.raggio * 2);
        break;
      }
      case 'parabola':
      case 'zona': {
        const raggio = (a.area || a.raggio || 1.2) * T;
        if (a.tipo === 'zona' && a.dove === 'se') {
          ctx.beginPath(); ctx.arc(p.x, p.y, raggio, 0, Math.PI * 2); ctx.fill();
        } else {
          const punto = UO.abilita.puntoMira(p, UO.abilita.portata(a));
          ctx.setLineDash([8, 8]);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(punto.x, punto.y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(punto.x, punto.y, raggio, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      default: // scudo, cura, invisibilità: agiscono su di sé
        ctx.beginPath(); ctx.arc(p.x, p.y, p.raggio + 14, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  },

  /* ---------- Professori ---------- */

  disegnaProfessore(ctx, p, alfa, tempo) {
    const r = p.raggio, s = p.stati;
    const saltello = p.inMovimento ? Math.abs(Math.sin(p.passo)) * 4 : 0;
    const img = this.immagine(p.scheda.aspetto.immagine);
    const scala = p.scheda.aspetto.scala || 1;                        // es. 1.1 = un po' più grande
    const h = img ? r * 2.9 * scala : 0;                              // altezza dell'immagine
    const cy = img ? p.y + r * 0.7 - saltello - h / 2 : p.y - 8 - saltello;   // centro della figura
    const rf = img ? h * 0.42 : r;                                    // "raggio" della figura
    p.cimaFigura = img ? p.y + r * 0.7 - h : p.y - 8 - r;             // dove arriva la testa

    ctx.save();
    ctx.globalAlpha = alfa;
    this.ombra(ctx, p.x, p.y + r * 0.7, r * 0.95 * (img ? scala : 1), r * 0.38);

    // anello colorato ai piedi (verde = tu)
    ctx.strokeStyle = p.coloreSegno;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.7, r * 1.0, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();

    // super pronta: alone giallo che pulsa
    if (p.caricaSuper >= 1) {
      ctx.save();
      ctx.globalAlpha = alfa * (0.55 + 0.35 * Math.sin(tempo * 8));
      ctx.strokeStyle = '#ffd23c';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.7, r * 1.3, r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    if (img) {
      // immagine vera (disegnata girata a destra: la specchiamo se guarda a sinistra)
      const w = h * img.naturalWidth / img.naturalHeight;
      ctx.save();
      ctx.translate(p.x, p.y + r * 0.7 - saltello);
      if (!p.versoDestra) ctx.scale(-1, 1);
      if (p.lampeggio > 0) ctx.filter = 'brightness(2.2)';   // lampo quando viene colpito
      ctx.drawImage(img, -w / 2, -h, w, h);
      ctx.restore();
    } else {
      this.segnaposto(ctx, p, cy);
    }

    if (s.rallentato > 0) {
      ctx.fillStyle = 'rgba(80,160,255,' + (img ? 0.25 : 0.35) + ')';
      ctx.beginPath(); ctx.arc(p.x, cy, rf + 1, 0, Math.PI * 2); ctx.fill();
    }
    if (s.scudo > 0) {
      ctx.fillStyle = 'rgba(120,200,255,0.15)';
      ctx.strokeStyle = 'rgba(140,215,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, cy, rf + 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (s.stordito > 0) {
      ctx.fillStyle = '#ffe14a';
      for (let k = 0; k < 3; k++) {
        const a = tempo * 6 + k * 2.094;
        ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * rf * 0.8, p.cimaFigura - saltello - 6 + Math.sin(a) * 5, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (p.lampeggio > 0 && !img) {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(p.x, cy, r + 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  },

  // Un professore disegnato fuori dalla partita (menu, scelta, pagella)
  disegnaFigura(ctx, scheda, x, y, raggio, mira, conOmbra) {
    if (conOmbra) this.ombra(ctx, x, y + raggio * 0.7, raggio * 0.95, raggio * 0.38);
    const img = this.immagine(scheda.aspetto.immagine);
    if (img) {
      const h = raggio * 2.9 * (scheda.aspetto.scala || 1), w = h * img.naturalWidth / img.naturalHeight;
      ctx.save();
      ctx.translate(x, y + raggio * 0.7);
      if (Math.cos(mira) < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h, w, h);
      ctx.restore();
    } else {
      this.segnaposto(ctx, { x, y, raggio, colore: scheda.aspetto.colore, mira, scheda }, y - raggio * 0.3);
    }
  },

  // Fumetto con una frase; (x, y) è la punta in basso
  fumetto(ctx, x, y, testo, alfa) {
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.font = 'bold 14px ' + this.FONT;
    const righe = UO.utile.aCapo(ctx, testo, 210);
    const w = Math.max(...righe.map(r => ctx.measureText(r).width)) + 22;
    const h = righe.length * 18 + 14;
    const bx = x - w / 2, by = y - 12 - h;
    UO.ui.rettangoloArrotondato(ctx, bx, by, w, h, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 2;
    ctx.stroke();
    // punta
    ctx.beginPath();
    ctx.moveTo(x - 8, by + h - 1); ctx.lineTo(x, y); ctx.lineTo(x + 8, by + h - 1);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 8, by + h); ctx.lineTo(x, y); ctx.lineTo(x + 8, by + h);
    ctx.stroke();
    ctx.fillStyle = '#1b1b1b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    righe.forEach((r, k) => ctx.fillText(r, x, by + 16 + k * 18));
    ctx.restore();
  },

  // Il professore "provvisorio": un tondo colorato con capelli, occhi e occhiali
  segnaposto(ctx, p, cy) {
    const r = p.raggio, a = p.scheda.aspetto;
    const cosM = Math.cos(p.mira), sinM = Math.sin(p.mira);

    // corpo
    ctx.fillStyle = p.colore;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // capelli
    if (a.capelli) {
      ctx.fillStyle = a.capelli;
      ctx.beginPath(); ctx.arc(p.x, cy, r, Math.PI * 1.1, Math.PI * 1.9); ctx.closePath(); ctx.fill();
    }

    // mano con l'"arma" verso la mira
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x + cosM * (r + 3), cy + sinM * (r + 3), Math.max(7, r * 0.27), 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // occhi che guardano dove mira
    const ox = cosM * r * 0.25, oy = sinM * r * 0.2;
    for (const lato of [-1, 1]) {
      const ex = p.x + ox + lato * r * 0.34, ey = cy - r * 0.12 + oy;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1b1b1b';
      ctx.beginPath(); ctx.arc(ex + cosM * r * 0.08, ey + sinM * r * 0.08, r * 0.11, 0, Math.PI * 2); ctx.fill();
      if (a.occhiali) {
        ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ex, ey, r * 0.28, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (a.occhiali) {
      ctx.beginPath();
      ctx.moveTo(p.x + ox - r * 0.06, cy - r * 0.12 + oy);
      ctx.lineTo(p.x + ox + r * 0.06, cy - r * 0.12 + oy);
      ctx.stroke();
    }
  },

  // Nome, barra della salute e (per il giocatore) munizioni sopra la testa
  disegnaEtichetta(ctx, p, alfa) {
    // sopra la testa (più in alto se l'immagine è alta)
    const cima = p.cimaFigura !== undefined ? p.cimaFigura : p.y - p.raggio - 8;
    const L = 64, bx = p.x - L / 2, by = Math.min(p.y - p.raggio - 40, cima - 30);
    ctx.save();
    ctx.globalAlpha = alfa;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 13px ' + this.FONT;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(p.nome, p.x, by - 5);
    ctx.fillStyle = p.giocatore ? '#b8ffb0' : p.coloreSegno;
    ctx.fillText(p.nome, p.x, by - 5);

    ctx.fillStyle = 'rgba(20,20,30,0.85)';
    ctx.fillRect(bx - 2, by - 2, L + 4, 16);
    ctx.fillStyle = p.giocatore ? '#43d15c' : '#e8454a';
    ctx.fillRect(bx, by, L * UO.utile.limita(p.salute / p.saluteMax, 0, 1), 12);
    ctx.font = 'bold 10px ' + this.FONT;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.ceil(p.salute)), p.x, by + 6.5);

    // tazzine raccolte
    if (p.tazzine > 0) {
      this.tazzina(ctx, bx - 14, by + 5, 0.8);
      ctx.font = 'bold 12px ' + this.FONT;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText(String(p.tazzine), bx - 28, by + 6);
      ctx.fillStyle = '#ffcf7a';
      ctx.fillText(String(p.tazzine), bx - 28, by + 6);
    }

    if (p.giocatore) {
      const my = by + 16;
      ctx.fillStyle = 'rgba(20,20,30,0.85)';
      ctx.fillRect(bx - 2, my, L + 4, 9);
      for (let k = 0; k < 3; k++) {
        const pieno = UO.utile.limita(p.munizioni - k, 0, 1);
        const sx = bx + k * 22;
        ctx.fillStyle = '#5a4a2a';
        ctx.fillRect(sx, my + 2, 20, 5);
        ctx.fillStyle = pieno >= 1 ? '#ffb020' : '#b07a18';
        ctx.fillRect(sx, my + 2, 20 * pieno, 5);
      }
    }
    ctx.restore();
  },

  /* ---------- Colpi ed effetti ---------- */

  disegnaProiettile(ctx, c) {
    this.ombra(ctx, c.x, c.y + 16, c.raggio * 0.8, c.raggio * 0.35);
    this.oggettoVolante(ctx, c.x, c.y, c.raggio, c.aspetto, c.colore, c.eta, Math.atan2(c.vy, c.vx));
  },

  disegnaLancio(ctx, l) {
    const t = UO.utile.limita(l.t / l.durata, 0, 1);
    const x = l.x0 + (l.x1 - l.x0) * t, y = l.y0 + (l.y1 - l.y0) * t;
    const h = Math.sin(Math.PI * t) * l.altezza;
    // dove cadrà
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = l.colore;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(l.x1, l.y1, l.area, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    this.ombra(ctx, x, y, 10, 4);
    this.oggettoVolante(ctx, x, y - h, 10, l.aspetto, l.colore, l.t, 0);
  },

  // Aspetto dei colpi: 'foglio', 'gesso', 'libro', 'pallina'
  oggettoVolante(ctx, x, y, raggio, aspetto, colore, eta, angolo) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 2;
    switch (aspetto) {
      case 'foglio':
        ctx.rotate(eta * 12);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#7d8590';
        ctx.beginPath(); ctx.arc(0, 0, raggio, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-raggio * 0.5, -2); ctx.lineTo(raggio * 0.4, 1);
        ctx.moveTo(-1, raggio * 0.5); ctx.lineTo(2, -raggio * 0.3);
        ctx.stroke();
        break;
      case 'gesso':
        ctx.rotate(angolo);
        ctx.fillStyle = '#fbfbf5';
        ctx.strokeStyle = '#9a9a90';
        ctx.fillRect(-raggio * 1.3, -raggio * 0.45, raggio * 2.6, raggio * 0.9);
        ctx.strokeRect(-raggio * 1.3, -raggio * 0.45, raggio * 2.6, raggio * 0.9);
        break;
      case 'libro':
        ctx.rotate(eta * 8);
        ctx.fillStyle = colore;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(-raggio, -raggio * 0.75, raggio * 2, raggio * 1.5);
        ctx.strokeRect(-raggio, -raggio * 0.75, raggio * 2, raggio * 1.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-raggio * 0.8, -raggio * 0.55, raggio * 1.6, raggio * 0.25);
        break;
      default: // 'pallina'
        ctx.fillStyle = colore;
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath(); ctx.arc(0, 0, raggio, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  },

  disegnaEffetto(ctx, e) {
    const t = 1 - e.vita / e.durata; // avanzamento da 0 a 1
    ctx.save();
    ctx.globalAlpha = UO.utile.limita((1 - t) * 1.6, 0, 1);
    switch (e.tipo) {
      case 'testo':
        ctx.font = 'bold 18px ' + this.FONT;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.strokeText(e.testo, e.x, e.y);
        ctx.fillStyle = e.colore;
        ctx.fillText(e.testo, e.x, e.y);
        break;
      case 'colpo':
        ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(e.x, e.y, 6 + 18 * t, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'scintilla':
        ctx.fillStyle = '#d9d4c7';
        ctx.beginPath(); ctx.arc(e.x, e.y, 4 + 9 * t, 0, Math.PI * 2); ctx.fill();
        break;
      case 'svanisce':
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(e.x, e.y, 7 * (1 - t) + 1, 0, Math.PI * 2); ctx.fill();
        break;
      case 'poof':
        ctx.fillStyle = '#ececec';
        for (let k = 0; k < 6; k++) {
          const ang = k * Math.PI / 3;
          ctx.beginPath();
          ctx.arc(e.x + Math.cos(ang) * 30 * t, e.y - 8 + Math.sin(ang) * 22 * t, 18 * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'comparsa':
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(e.x, e.y - 8, 10 + 40 * (1 - t), 0, Math.PI * 2); ctx.stroke();
        break;
      case 'esplosione':
        ctx.globalAlpha *= 0.55;
        ctx.fillStyle = e.colore || '#ffb04a';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.raggio * (0.6 + 0.4 * t), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha /= 0.55;
        ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 4;
        ctx.stroke();
        break;
      case 'fendente':
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8 * (1 - t) + 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.raggio * (0.7 + 0.3 * t), e.angolo - e.arco / 2, e.angolo + e.arco / 2);
        ctx.stroke();
        break;
      case 'scudo':
        ctx.strokeStyle = '#8cd7ff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(e.x, e.y - 8, 30 + 30 * t, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'scia':
        ctx.globalAlpha *= 0.4;
        ctx.fillStyle = e.colore || '#ffffff';
        ctx.beginPath(); ctx.arc(e.x, e.y - 8, (e.raggio || 20) * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
        break;
      case 'rottura':
        ctx.fillStyle = e.colore || '#cccccc';
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 8; k++) {
          const ang = k * Math.PI / 4 + 0.3;
          const px = e.x + Math.cos(ang) * 40 * t, py = e.y + Math.sin(ang) * 30 * t - 30 * t * (1 - t) * 2;
          ctx.fillRect(px - 5, py - 4, 10, 8);
          ctx.strokeRect(px - 5, py - 4, 10, 8);
        }
        break;
      case 'luccichio':
        ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 3;
        for (let k = 0; k < 6; k++) {
          const ang = k * Math.PI / 3, r1 = 14 + 24 * t, r2 = r1 + 8;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(ang) * r1, e.y - 8 + Math.sin(ang) * r1);
          ctx.lineTo(e.x + Math.cos(ang) * r2, e.y - 8 + Math.sin(ang) * r2);
          ctx.stroke();
        }
        break;
      case 'cura':
        ctx.fillStyle = '#6dff8a';
        for (let k = 0; k < 4; k++) {
          const ox = (k - 1.5) * 14;
          ctx.fillRect(e.x + ox - 2, e.y - 20 - 40 * t - k * 4 - 6, 4, 12);
          ctx.fillRect(e.x + ox - 6, e.y - 20 - 40 * t - k * 4 - 2, 12, 4);
        }
        break;
    }
    ctx.restore();
  },

  /* ---------- Schermata di errore ---------- */

  mostraErrori(errori) {
    errori.forEach(e => console.error(e));
    this.suRidimensiona = () => this.mostraErrori(errori);
    const ctx = this.prepara();
    ctx.fillStyle = '#2a1416';
    ctx.fillRect(0, 0, UO.LARGHEZZA, UO.ALTEZZA);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffb3b3';
    ctx.font = 'bold 30px ' + this.FONT;
    ctx.fillText('Il gioco non riesce a partire', 60, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px ' + this.FONT;
    errori.slice(0, 14).forEach((e, k) => ctx.fillText('• ' + e, 60, 130 + k * 32, UO.LARGHEZZA - 120));
    ctx.fillStyle = '#ffd25a';
    ctx.font = 'bold 17px ' + this.FONT;
    ctx.fillText('Controlla il file indicato: spesso manca una virgola, una virgoletta o una parentesi.', 60, UO.ALTEZZA - 100);
    ctx.fillText('Dopo averlo corretto, ricarica la pagina con F5.', 60, UO.ALTEZZA - 70);
  }
};
