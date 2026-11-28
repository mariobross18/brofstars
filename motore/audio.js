/* ==========================================================================
   ULTIMA ORA — motore/audio.js
   Effetti sonori e musiche GENERATI DAL CODICE (Web Audio): nessun file.
   Per sostituire un suono con un file vero (tappa futura) basta scrivere,
   per esempio in un file di dati:
       UO.audio.suoniDaFile.campanella = 'suoni/campanella.mp3';
   e quel suono verrà preso dal file invece di essere generato.
   ========================================================================== */
'use strict';

UO.audio = {
  ctx: null,
  gEffetti: null,
  gMusica: null,
  rumoreBuffer: null,
  muto: false,                 // usato quando il gioco "simula" in silenzio
  ascoltatore: null,           // centro dello schermo: i suoni lontani si sentono meno
  ultimi: {},
  suoniDaFile: {},
  musicaVoluta: null,
  musicaAttiva: null,
  passo: 0,
  prossimaNota: 0,
  timer: null,

  // Il browser permette di produrre suoni solo dopo un clic o un tasto
  sblocca() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      this.gEffetti = this.ctx.createGain();
      this.gMusica = this.ctx.createGain();
      this.gEffetti.connect(this.ctx.destination);
      this.gMusica.connect(this.ctx.destination);
      // rumore bianco riutilizzabile
      const n = this.ctx.sampleRate;
      this.rumoreBuffer = this.ctx.createBuffer(1, n, n);
      const dati = this.rumoreBuffer.getChannelData(0);
      for (let i = 0; i < n; i++) dati[i] = Math.random() * 2 - 1;
      this.applicaVolumi();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.musica(this.musicaVoluta);
  },

  applicaVolumi() {
    if (!this.ctx) return;
    this.gEffetti.gain.value = UO.impostazioni.volumeEffetti;
    this.gMusica.gain.value = UO.impostazioni.volumeMusica * 0.35;
  },

  /* ---------- Effetti ---------- */

  // nome del suono e (facoltativo) posizione nell'aula di chi lo produce
  suona(nome, pos) {
    if (!this.ctx || this.muto || this.ctx.state !== 'running') return;
    const ora = this.ctx.currentTime;
    if (this.ultimi[nome] !== undefined && ora - this.ultimi[nome] < 0.045) return;
    let vol = 1;
    if (pos && this.ascoltatore) {
      const d = UO.utile.distanza(pos.x, pos.y, this.ascoltatore.x, this.ascoltatore.y);
      if (d > 1100) return;
      vol = UO.utile.limita(1 - d / 1300, 0.12, 1);
    }
    this.ultimi[nome] = ora;
    if (this.suoniDaFile[nome]) {
      try {
        const a = new Audio(this.suoniDaFile[nome]);
        a.volume = UO.utile.limita(vol * UO.impostazioni.volumeEffetti, 0, 1);
        a.play().catch(() => {});
      } catch (e) { /* file mancante */ }
      return;
    }
    const s = this.suoni[nome];
    if (s) s.call(this, ora, vol);
  },

  // Nota semplice: frequenza (che può scivolare), durata, forma d'onda
  tono(ora, o, uscita) {
    const c = this.ctx;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.tipo || 'square';
    osc.frequency.setValueAtTime(o.freq, ora);
    if (o.freqFine) osc.frequency.exponentialRampToValueAtTime(o.freqFine, ora + o.durata);
    g.gain.setValueAtTime(0.0001, ora);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol || 0.2), ora + (o.attacco || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, ora + o.durata);
    osc.connect(g);
    g.connect(uscita || this.gEffetti);
    osc.start(ora);
    osc.stop(ora + o.durata + 0.03);
  },

  // Soffio di rumore filtrato (spari, esplosioni, tosse...)
  rumore(ora, o, uscita) {
    const c = this.ctx;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.rumoreBuffer;
    f.type = o.filtro || 'lowpass';
    f.frequency.setValueAtTime(o.freq || 1000, ora);
    if (o.freqFine) f.frequency.exponentialRampToValueAtTime(o.freqFine, ora + o.durata);
    f.Q.value = o.q || 1;
    g.gain.setValueAtTime(0.0001, ora);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol || 0.2), ora + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, ora + o.durata);
    src.connect(f); f.connect(g); g.connect(uscita || this.gEffetti);
    src.start(ora, Math.random() * 0.5);
    src.stop(ora + o.durata + 0.03);
  },

  suoni: {
    sparo(o, v) {
      this.rumore(o, { durata: 0.09, vol: 0.22 * v, filtro: 'bandpass', freq: 2400, freqFine: 900, q: 0.8 });
      this.tono(o, { freq: 520, freqFine: 260, durata: 0.07, tipo: 'triangle', vol: 0.1 * v });
    },
    lancio(o, v) { this.tono(o, { freq: 280, freqFine: 760, durata: 0.2, tipo: 'sine', vol: 0.2 * v }); },
    fendente(o, v) { this.rumore(o, { durata: 0.14, vol: 0.3 * v, filtro: 'highpass', freq: 1500, freqFine: 4500 }); },
    scatto(o, v) { this.rumore(o, { durata: 0.2, vol: 0.25 * v, filtro: 'bandpass', freq: 500, freqFine: 2600, q: 2 }); },
    zona(o, v) { this.tono(o, { freq: 220, freqFine: 110, durata: 0.35, tipo: 'sawtooth', vol: 0.1 * v }); },
    scudo(o, v) { this.tono(o, { freq: 600, freqFine: 1300, durata: 0.25, tipo: 'sine', vol: 0.2 * v }); },
    cura(o, v) { [660, 880, 1100].forEach((f, k) => this.tono(o + k * 0.07, { freq: f, durata: 0.15, tipo: 'sine', vol: 0.16 * v })); },
    invisibile(o, v) { this.tono(o, { freq: 1000, freqFine: 200, durata: 0.3, tipo: 'sine', vol: 0.15 * v }); },
    gadget(o, v) { this.tono(o, { freq: 440, freqFine: 990, durata: 0.12, tipo: 'square', vol: 0.1 * v }); },
    super(o, v) {
      this.rumore(o, { durata: 0.35, vol: 0.25 * v, filtro: 'bandpass', freq: 300, freqFine: 3000, q: 1.5 });
      [392, 494, 587].forEach(f => this.tono(o, { freq: f, durata: 0.35, tipo: 'square', vol: 0.06 * v }));
    },
    colpo(o, v) {
      this.tono(o, { freq: 220, freqFine: 70, durata: 0.1, tipo: 'sine', vol: 0.32 * v });
      this.rumore(o, { durata: 0.04, vol: 0.15 * v, filtro: 'highpass', freq: 3000 });
    },
    colpitoTu(o, v) { this.tono(o, { freq: 160, freqFine: 50, durata: 0.16, tipo: 'square', vol: 0.2 * v }); },
    esplosione(o, v) {
      this.rumore(o, { durata: 0.45, vol: 0.45 * v, filtro: 'lowpass', freq: 1400, freqFine: 90 });
      this.tono(o, { freq: 95, freqFine: 40, durata: 0.3, tipo: 'sine', vol: 0.3 * v });
    },
    rottura(o, v) {
      [0, 0.05, 0.11].forEach((t, k) => this.rumore(o + t, { durata: 0.06, vol: 0.25 * v, filtro: 'bandpass', freq: 1900 - k * 500, q: 3 }));
    },
    tazzina(o, v) {
      this.tono(o, { freq: 1320, durata: 0.12, tipo: 'sine', vol: 0.2 * v });
      this.tono(o + 0.08, { freq: 1760, durata: 0.22, tipo: 'sine', vol: 0.2 * v });
    },
    superPronta(o, v) { [523, 659, 784, 1047].forEach((f, k) => this.tono(o + k * 0.06, { freq: f, durata: 0.12, tipo: 'square', vol: 0.1 * v })); },
    eliminazione(o, v) {
      this.tono(o, { freq: 440, freqFine: 110, durata: 0.5, tipo: 'sawtooth', vol: 0.13 * v });
      this.rumore(o, { durata: 0.3, vol: 0.2 * v, filtro: 'lowpass', freq: 900, freqFine: 200 });
    },
    tosse(o, v) {
      this.rumore(o, { durata: 0.1, vol: 0.25 * v, filtro: 'bandpass', freq: 500, q: 2 });
      this.rumore(o + 0.16, { durata: 0.12, vol: 0.22 * v, filtro: 'bandpass', freq: 420, q: 2 });
    },
    avviso(o, v) { [880, 660, 880, 660].forEach((f, k) => this.tono(o + k * 0.15, { freq: f, durata: 0.13, tipo: 'square', vol: 0.09 * v })); },
    bip(o, v) { this.tono(o, { freq: 880, durata: 0.12, tipo: 'square', vol: 0.12 * v }); },
    // campanella della scuola: tanti piccoli colpi di martelletto
    campanella(o, v) {
      for (let k = 0; k < 14; k++) {
        const t = o + k * 0.09, forza = (k < 11 ? 1 : 1 - (k - 10) * 0.2) * v;
        [1180, 2830, 7020].forEach((f, j) => this.tono(t, { freq: f, durata: 0.22 - j * 0.05, tipo: 'sine', vol: [0.12, 0.05, 0.02][j] * forza, attacco: 0.002 }));
      }
    },
    click(o, v) { this.tono(o, { freq: 1200, durata: 0.04, tipo: 'square', vol: 0.06 * v }); },
    conferma(o, v) {
      this.tono(o, { freq: 880, durata: 0.06, tipo: 'square', vol: 0.08 * v });
      this.tono(o + 0.06, { freq: 1320, durata: 0.1, tipo: 'square', vol: 0.08 * v });
    },
    vittoria(o, v) { [523, 659, 784, 1047, 784, 1047].forEach((f, k) => this.tono(o + k * 0.13, { freq: f, durata: k === 5 ? 0.5 : 0.14, tipo: 'square', vol: 0.12 * v })); },
    sconfitta(o, v) { [392, 370, 349, 330].forEach((f, k) => this.tono(o + k * 0.28, { freq: f, freqFine: f * 0.97, durata: k === 3 ? 0.7 : 0.26, tipo: 'sawtooth', vol: 0.1 * v })); }
  },

  /* ---------- Musica (piccoli motivi in loop, note MIDI: 60 = Do centrale) ---------- */

  MUSICHE: {
    menu: {
      bpm: 104,
      melodia: [72, 76, 79, 76, 77, 81, 79, null, 76, 79, 84, 79, 81, 77, 74, null,
                72, 76, 79, 76, 77, 81, 79, 76, 74, 77, 76, 74, 72, null, 72, null],
      basso:   [48, null, 55, null, 48, null, 55, null, 53, null, 60, null, 53, null, 60, null,
                45, null, 52, null, 45, null, 52, null, 43, null, 50, null, 43, null, 47, null],
      batteria: false
    },
    partita: {
      bpm: 132,
      melodia: [69, null, 72, null, 76, null, 74, 72, 72, null, 69, null, 65, null, 69, null,
                67, null, 71, null, 74, null, 72, 71, 68, null, 71, null, 76, null, 74, null],
      basso:   [45, 45, 57, 45, 45, 45, 57, 45, 41, 41, 53, 41, 41, 41, 53, 41,
                43, 43, 55, 43, 43, 43, 55, 43, 40, 40, 52, 40, 40, 40, 52, 40],
      batteria: true
    }
  },

  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); },

  // nome = 'menu', 'partita' oppure null (silenzio)
  musica(nome) {
    this.musicaVoluta = nome;
    if (!this.ctx || this.musicaAttiva === nome) return;
    this.musicaAttiva = nome;
    this.passo = 0;
    this.prossimaNota = this.ctx.currentTime + 0.1;
    if (!this.timer) this.timer = setInterval(() => this.programmaNote(), 25);
  },

  programmaNote() {
    if (!this.ctx || !this.musicaAttiva || this.ctx.state !== 'running') return;
    const m = this.MUSICHE[this.musicaAttiva];
    if (!m) return;
    const durataPasso = 60 / m.bpm / 2;   // ogni passo è un ottavo
    // se il browser è rimasto fermo, ricomincia da adesso
    if (this.prossimaNota < this.ctx.currentTime - 0.2) this.prossimaNota = this.ctx.currentTime + 0.05;
    while (this.prossimaNota < this.ctx.currentTime + 0.15) {
      const t = this.prossimaNota, k = this.passo % m.melodia.length;
      const nota = m.melodia[k], basso = m.basso[k % m.basso.length];
      if (nota) this.tono(t, { freq: this.midi(nota), durata: durataPasso * 0.9, tipo: 'square', vol: 0.09 }, this.gMusica);
      if (basso) this.tono(t, { freq: this.midi(basso), durata: durataPasso * 0.95, tipo: 'triangle', vol: 0.3 }, this.gMusica);
      if (m.batteria) {
        this.rumore(t, { durata: 0.03, vol: 0.05, filtro: 'highpass', freq: 7000 }, this.gMusica);
        if (k % 4 === 0) this.tono(t, { freq: 130, freqFine: 45, durata: 0.12, tipo: 'sine', vol: 0.45 }, this.gMusica);
        if (k % 8 === 4) this.rumore(t, { durata: 0.1, vol: 0.18, filtro: 'bandpass', freq: 1800, q: 0.7 }, this.gMusica);
      }
      this.prossimaNota += durataPasso;
      this.passo++;
    }
  }
};
