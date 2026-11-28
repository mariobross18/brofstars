/* ==========================================================================
   ULTIMA ORA — motore/avvio.js
   All'apertura della pagina: carica i file dei professori indicati in
   professori/elenco.js, controlla che i dati siano in ordine e apre il
   menu principale. Se qualcosa non va, mostra un messaggio chiaro.
   ========================================================================== */
'use strict';

(function () {
  const ARENA = 'aula-1';   // l'aula di prova della tappa 1 è 'aula-prova'

  function caricaScript(percorso) {
    return new Promise(function (fatto) {
      const s = document.createElement('script');
      s.src = percorso;
      s.onload = function () { fatto(true); };
      s.onerror = function () { fatto(false); };
      document.head.appendChild(s);
    });
  }

  async function avvia() {
    const tela = document.getElementById('tela');
    UO.disegno.inizializza(tela);

    if (!UO.elencoProfessori || UO.elencoProfessori.length === 0) {
      UO.erroriDati.push('L\'elenco dei professori è vuoto (file professori/elenco.js).');
    }
    for (const id of UO.elencoProfessori) {
      const trovato = await caricaScript('professori/' + id + '.js');
      if (!trovato) {
        UO.erroriDati.push('Non trovo il file "professori/' + id + '.js": il nome in elenco.js è scritto uguale al nome del file?');
      } else if (!UO.professori[id]) {
        UO.erroriDati.push('Il file "professori/' + id + '.js" non ha registrato il professore "' + id + '": controlla che l\'id sia lo stesso.');
      }
    }
    if (!UO.arene[ARENA]) UO.erroriDati.push('Manca l\'arena "' + ARENA + '" (cartella arene).');

    if (UO.erroriDati.length > 0) {
      UO.disegno.mostraErrori(UO.erroriDati);
      return;
    }

    // impostazioni salvate (volume, difficoltà, ultimo professore)
    UO.caricaImpostazioni();
    if (!UO.bot.DIFFICOLTA[UO.impostazioni.difficolta]) UO.impostazioni.difficolta = 'normale';
    if (!['tastiera', 'joystick', 'tocca'].includes(UO.impostazioni.comandi)) UO.impostazioni.comandi = 'tastiera';
    if (!UO.professori[UO.impostazioni.ultimoProfessore]) UO.impostazioni.ultimoProfessore = UO.elencoProfessori[0];

    UO.comandi.inizializza(tela);
    UO.schermate.vai('menu');
    UO.ciclo.avvia(
      function (dt) { UO.schermate.aggiorna(dt); },
      function () { UO.schermate.disegna(); }
    );
  }

  window.addEventListener('load', avvia);
})();
