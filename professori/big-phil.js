/* ==========================================================================
   BIG PHIL — professore di italiano (vedi PROFESSORI.md)
   Corazzato: tanta salute, colpi fortissimi da vicino, lento.
   Irascibile e sempre affamato, gira con un hot dog gigante in mano.
   ========================================================================== */
registraProfessore({
  id: 'big-phil',
  nome: 'Big Phil',
  materia: 'Italiano',
  soprannome: 'Il Divoratore di Temi',
  ruolo: 'corazzato',
  personalita: 'Irascibile e sempre affamato: entra in aula con un hot dog gigante e ha poca pazienza con chi sbaglia i congiuntivi.',

  aspetto: {
    colore: '#3f8f4a',                        // maglioncino verde (segnaposto)
    capelli: '#9a9a9a',                       // ricci brizzolati (segnaposto)
    occhiali: true,
    immagine: 'grafica/big_phil.png',
    ritratto: 'grafica/big_phil_ritratto.png',
    scala: 1.1                                // un po' più grande degli altri: è "big"!
  },

  statistiche: {
    salute: 5400,
    velocita: 3.1,
    ricarica: 1.6,
    colpiPerSuper: 4
  },

  attacco: {
    nome: 'Senape e ketchup',
    tipo: 'proiettile',
    numero: 5,                                // 5 schizzi...
    ventaglio: 32,                            // ...a ventaglio: da vicino li prendi tutti
    danno: 280,                               // 280 x 5 = 1400 a bruciapelo
    gittata: 3.5,
    velocitaColpo: 14,
    raggioColpo: 9,
    aspetto: 'pallina',
    coloreColpo: ['#f2c12e', '#d8342a'],      // senape e ketchup, alternati
    descrizione: '5 schizzi di senape e ketchup a ventaglio: 1400 di danno a bruciapelo, gittata corta.'
  },

  super: {
    nome: 'Fidel Castro',
    tipo: 'scatto',                           // carica a testa bassa...
    distanza: 4,
    durata: 0.28,
    danno: 1600,                              // ...travolge, stordisce e sbalza via
    effetti: [{ tipo: 'stordisce', durata: 1 }, { tipo: 'respinge', forza: 1.5 }],
    descrizione: 'Carica urlando per 4 caselle: 1600 di danno, stordisce per 1 secondo e sfonda gli arredi.'
  },

  gadget: {
    nome: 'Merenda',
    tipo: 'cura',
    percentuale: 25,
    descrizione: 'Un morso all\'hot dog: recupera il 25% della salute.'
  },

  frasi: {
    entrata:   ['Fidel Castro! Chi ha toccato la mia merenda?', 'Aprite il libro a pagina 42. E nessuno mangi!'],
    colpo:     ['Fidel Castro, che errore di grammatica!', 'Quattro! In pagella e in salsa!', 'Questa va in nota... con la senape!'],
    vittoria:  ['Interrogazione finita. Ora si mangia!', 'Promossi solo gli hot dog!'],
    eliminato: ['Fidel Castro... avevo ancora fame...', 'Ditelo al bidello: la merenda è sua.']
  }
});
