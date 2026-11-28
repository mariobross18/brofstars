/* ==========================================================================
   ULTIMA ORA — motore/ciclo.js
   Il "battito" del gioco: aggiorna la logica 60 volte al secondo
   (sempre a passo fisso, così il gioco va uguale su ogni computer)
   e ridisegna lo schermo a ogni fotogramma.
   ========================================================================== */
'use strict';

UO.ciclo = {
  PASSO: 1 / 60,

  avvia(aggiorna, disegna) {
    let accumulo = 0;
    let ultimo = performance.now();

    const fotogramma = (ora) => {
      let trascorso = Math.max(0, (ora - ultimo) / 1000);
      ultimo = ora;
      // Se il browser è rimasto fermo (es. scheda nascosta) non recuperiamo tutto il tempo perso.
      if (trascorso > 0.25) trascorso = 0.25;

      accumulo += trascorso;
      while (accumulo >= this.PASSO) {
        aggiorna(this.PASSO);
        accumulo -= this.PASSO;
      }
      disegna();
      requestAnimationFrame(fotogramma);
    };

    requestAnimationFrame(fotogramma);
  }
};
