/* ==========================================================================
   ULTIMA ORA — motore/comandi.js
   Legge tastiera, mouse, touchpad e schermo touch e li trasforma in "intenzioni":
     { mx, my }  direzione in cui muoversi (lunghezza da 0 a 1)
     mira        angolo verso cui mirare (in radianti)
     distanza    quanto è lontano il punto mirato (per i lanci a parabola)
     attacca     true finché si tiene premuto l'attacco
     super       true nell'istante in cui si chiede la super
     gadget      true nell'istante in cui si chiede il gadget
   I bot (motore/bot.js) producono le stesse intenzioni.
   Gli schemi touch ('joystick' e 'tocca') sono in motore/tocco.js.
   ========================================================================== */
'use strict';

UO.comandi = {
  tasti: new Set(),      // tasti tenuti premuti adesso
  premuti: new Set(),    // tasti appena premuti (valgono per un solo aggiornamento)
  mouse: { x: UO.LARGHEZZA / 2, y: UO.ALTEZZA / 2, sinistro: false, destro: false },
  puntatori: new Map(),  // dita (o mouse) appoggiati adesso: id -> { x, y, bx, by, nuovo, ruolo }
  puntatoriFiniti: [],   // dita appena sollevate
  ultimoTocco: -1e9,
  persoFocus: false,
  tela: null,

  TASTI_BLOCCATI: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'],

  inizializza(tela) {
    this.tela = tela;

    window.addEventListener('keydown', e => {
      UO.audio.sblocca();   // il browser permette i suoni solo dopo un tasto o un clic
      if (!e.repeat) this.premuti.add(e.code);
      this.tasti.add(e.code);
      // evita che frecce e spazio facciano scorrere la pagina
      if (this.TASTI_BLOCCATI.includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.tasti.delete(e.code));

    // Se la finestra perde il focus, "lasciamo" tutto (niente professori che camminano da soli)
    window.addEventListener('blur', () => {
      this.tasti.clear();
      this.mouse.sinistro = false;
      this.mouse.destro = false;
      for (const pt of this.puntatori.values()) this.puntatoriFiniti.push(pt);
      this.puntatori.clear();
      this.persoFocus = true;
    });

    // ---- Mouse (e touchpad, che per il browser è un mouse) ----
    tela.addEventListener('mousemove', e => this.aggiornaMouse(e));
    tela.addEventListener('mousedown', e => {
      // dopo un tocco sullo schermo il browser "imita" anche un clic: lo ignoriamo
      if (performance.now() - this.ultimoTocco < 800) return;
      UO.audio.sblocca();
      this.aggiornaMouse(e);
      // il clic viene anche "ricordato", così anche un clic rapidissimo spara
      if (e.button === 0) { this.mouse.sinistro = true; this.premuti.add('MouseSinistro'); }
      if (e.button === 2) { this.mouse.destro = true; this.premuti.add('MouseDestro'); }
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.mouse.sinistro = false;
      if (e.button === 2) this.mouse.destro = false;
    });
    // niente menu del tasto destro sopra il gioco
    tela.addEventListener('contextmenu', e => e.preventDefault());

    // ---- Puntatori: dita sullo schermo touch, penna, mouse ----
    tela.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      UO.audio.sblocca();
      const p = this.posizione(e);
      this.puntatori.set(e.pointerId, { id: e.pointerId, tipo: e.pointerType, x: p.x, y: p.y, bx: p.x, by: p.y, nuovo: true, ruolo: null });
      try { tela.setPointerCapture(e.pointerId); } catch (err) { /* non importa */ }
      if (e.pointerType !== 'mouse') {
        // nei menu un tocco vale come un clic
        this.ultimoTocco = performance.now();
        this.mouse.x = p.x;
        this.mouse.y = p.y;
        this.premuti.add('MouseSinistro');
      }
    });
    tela.addEventListener('pointermove', e => {
      const pt = this.puntatori.get(e.pointerId);
      if (!pt) return;
      const p = this.posizione(e);
      pt.x = p.x;
      pt.y = p.y;
    });
    const sollevato = e => {
      const pt = this.puntatori.get(e.pointerId);
      if (!pt) return;
      this.puntatori.delete(e.pointerId);
      this.puntatoriFiniti.push(pt);
      if (e.pointerType !== 'mouse') this.ultimoTocco = performance.now();
    };
    tela.addEventListener('pointerup', sollevato);
    tela.addEventListener('pointercancel', sollevato);
  },

  // Converte una posizione sullo schermo nelle coordinate "logiche" 1280x720
  posizione(e) {
    const r = this.tela.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * UO.LARGHEZZA / r.width,
      y: (e.clientY - r.top) * UO.ALTEZZA / r.height
    };
  },

  aggiornaMouse(e) {
    const p = this.posizione(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
  },

  // true una sola volta se il tasto è stato appena premuto
  premuto(codice) {
    if (this.premuti.has(codice)) { this.premuti.delete(codice); return true; }
    return false;
  },

  consumaPersoFocus() {
    const v = this.persoFocus;
    this.persoFocus = false;
    return v;
  },

  // Da chiamare alla fine di ogni aggiornamento della logica
  fineAggiornamento() {
    this.premuti.clear();
    for (const pt of this.puntatori.values()) pt.nuovo = false;
    this.puntatoriFiniti.length = 0;
  },

  // Il "controllore" del giocatore umano
  controlloreGiocatore() {
    const c = this;
    return {
      leggi(prof, partita) {
        let mx = 0, my = 0;
        if (c.tasti.has('KeyA') || c.tasti.has('ArrowLeft')) mx -= 1;
        if (c.tasti.has('KeyD') || c.tasti.has('ArrowRight')) mx += 1;
        if (c.tasti.has('KeyW') || c.tasti.has('ArrowUp')) my -= 1;
        if (c.tasti.has('KeyS') || c.tasti.has('ArrowDown')) my += 1;
        const lung = Math.hypot(mx, my);
        if (lung > 0) { mx /= lung; my /= lung; }
        const tastiera = {
          mx, my,
          super: c.premuti.has('MouseDestro') || c.premuti.has('Space'),
          gadget: c.premuti.has('KeyE')
        };

        // schemi touch (joystick oppure "tocca e vai")
        if (UO.tocco.attivo()) return UO.tocco.leggi(prof, partita, tastiera);

        // tastiera e mouse: il mouse è sullo schermo, lo riportiamo nell'aula (telecamera)
        prof.mostraGuida = true;
        const wx = partita.camera.x + c.mouse.x;
        const wy = partita.camera.y + c.mouse.y;
        return {
          mx, my,
          mira: Math.atan2(wy - prof.y, wx - prof.x),
          distanza: Math.hypot(wx - prof.x, wy - prof.y),
          attacca: c.mouse.sinistro || c.premuti.has('MouseSinistro'),
          super: tastiera.super,
          gadget: tastiera.gadget
        };
      }
    };
  }
};
