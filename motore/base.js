/* ==========================================================================
   ULTIMA ORA — motore/base.js
   Il "contenitore" comune di tutto il gioco (UO = Ultima Ora), le costanti
   e le funzioni che i file dei dati usano per registrarsi:
   registraRuoli, registraProfessore, registraArena.
   ========================================================================== */
'use strict';

window.UO = {
  CASELLA: 64,          // lato di una casella dell'aula, in pixel
  LARGHEZZA: 1280,      // risoluzione "logica" dello schermo
  ALTEZZA: 720,

  ruoli: {},            // valori di partenza per ruolo (professori/ruoli.js)
  professori: {},       // professori registrati: id -> scheda
  arene: {},            // arene registrate: id -> definizione
  elencoProfessori: [], // professori in gioco (professori/elenco.js)
  erroriDati: [],       // problemi trovati nei file dei dati

  // Impostazioni (salvate nel browser di questo computer)
  impostazioni: {
    difficolta: 'normale',   // difficoltà dei bot: facile, normale, difficile
    volumeEffetti: 0.8,      // da 0 a 1
    volumeMusica: 0.5,       // da 0 a 1
    comandi: 'tastiera',     // 'tastiera' (e mouse), 'joystick' (schermo touch), 'tocca' (touchpad / tocca e vai)
    ultimoProfessore: null   // l'ultimo professore scelto
  }
};

UO.caricaImpostazioni = function () {
  try {
    const salvate = localStorage.getItem('ultimaOra.impostazioni');
    if (salvate) Object.assign(UO.impostazioni, JSON.parse(salvate));
  } catch (e) { /* il browser non permette di salvare: si usano i valori di partenza */ }
};

UO.salvaImpostazioni = function () {
  try {
    localStorage.setItem('ultimaOra.impostazioni', JSON.stringify(UO.impostazioni));
  } catch (e) { /* niente da fare */ }
};

/* Piccole funzioni di uso comune */
UO.utile = {
  limita(v, min, max) { return v < min ? min : (v > max ? max : v); },
  distanza(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
  casuale(min, max) { return min + Math.random() * (max - min); },
  gradi(g) { return g * Math.PI / 180; },
  // differenza tra due angoli, sempre tra -180° e +180°
  angoloDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  },
  scegli(lista) { return lista[Math.floor(Math.random() * lista.length)]; },
  // divide un testo in righe che stanno nella larghezza indicata (con il font già impostato)
  aCapo(ctx, testo, larghezza) {
    const righe = [];
    let riga = '';
    for (const parola of String(testo).split(' ')) {
      const prova = riga ? riga + ' ' + parola : parola;
      if (ctx.measureText(prova).width > larghezza && riga) { righe.push(riga); riga = parola; }
      else riga = prova;
    }
    if (riga) righe.push(riga);
    return righe;
  }
};

/* Se un file dei dati contiene un errore di scrittura, lo annotiamo
   per mostrarlo sullo schermo invece di lasciare una pagina vuota. */
window.addEventListener('error', function (e) {
  const file = (e.filename || '').split('/').slice(-2).join('/');
  if (/^(professori|arene)\//.test(file)) {
    UO.erroriDati.push('Errore nel file "' + file + '" alla riga ' + e.lineno + ': ' + e.message);
  }
});

/* ---------- Registrazione dei dati ---------- */

function registraRuoli(ruoli) {
  UO.ruoli = ruoli;
}

function registraProfessore(scheda) {
  const id = scheda && scheda.id ? scheda.id : '?';
  const errore = msg => UO.erroriDati.push('Professore "' + id + '": ' + msg);

  if (!scheda || typeof scheda !== 'object') { errore('la scheda è vuota.'); return; }
  if (!scheda.id) { errore('manca il campo "id".'); return; }
  if (!scheda.nome) { errore('manca il campo "nome".'); return; }

  const ruolo = UO.ruoli[scheda.ruolo];
  if (!ruolo) {
    errore('il ruolo "' + scheda.ruolo + '" non esiste. Ruoli possibili: ' + Object.keys(UO.ruoli).join(', ') + '.');
    return;
  }
  if (!scheda.attacco || !scheda.attacco.tipo) { errore('manca l\'attacco base (con il suo "tipo").'); return; }

  // Le statistiche non scritte nella scheda si prendono dal ruolo.
  scheda.statistiche = Object.assign({}, ruolo.statistiche, scheda.statistiche);
  scheda.aspetto = Object.assign({ colore: ruolo.colore }, scheda.aspetto);
  scheda.frasi = scheda.frasi || {};

  UO.professori[scheda.id] = scheda;
}

function registraArena(arena) {
  const id = arena && arena.id ? arena.id : '?';
  if (!arena || !Array.isArray(arena.mappa) || arena.mappa.length === 0) {
    UO.erroriDati.push('Arena "' + id + '": manca la mappa.');
    return;
  }
  UO.arene[arena.id] = arena;
}
