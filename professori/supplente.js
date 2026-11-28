/* ==========================================================================
   IL SUPPLENTE — professore segnaposto (vedi PROFESSORI.md)
   Questo file è anche l'ESEMPIO da copiare per creare un nuovo professore.
   Regole di scrittura:
     - i testi vanno tra virgolette:  'testo'  (se il testo contiene un
       apostrofo, usa le virgolette doppie:  "Un po' di tutto")
     - dopo ogni voce c'è una virgola
     - i numeri si scrivono senza virgolette e con il PUNTO: 3.6 (non 3,6)
   ========================================================================== */
registraProfessore({
  id: 'supplente',                  // uguale al nome del file e alla voce in elenco.js
  nome: 'Il Supplente',
  materia: "Un po' di tutto",
  soprannome: 'Quello di passaggio',
  ruolo: 'tiratore',                // corazzato, tiratore, assassino, lanciatore, controllore
  personalita: 'Sempre di corsa, non sa mai in che classe si trova, ma non si arrende.',

  aspetto: {
    colore: '#9aa0a6',              // colore del corpo nel segnaposto
    capelli: '#6b4f3a',             // colore dei capelli nel segnaposto
    occhiali: true                  // true = disegna gli occhiali, false = niente occhiali
    // immagine: 'grafica/supplente.png',            (quando ci sarà l'immagine di Gemini)
    // ritratto: 'grafica/supplente_ritratto.png'
  },

  // Le statistiche che non scrivi qui vengono prese dal ruolo (professori/ruoli.js)
  statistiche: {
    salute: 3200,                   // punti vita
    velocita: 3.6,                  // caselle al secondo
    ricarica: 1.4,                  // secondi per ricaricare 1 munizione (su 3)
    colpiPerSuper: 4                // attacchi a segno per caricare la super
  },

  attacco: {
    nome: 'Fotocopia appallottolata',
    tipo: 'proiettile',             // il "mattoncino" usato (vedi GAME_DESIGN.md, par. 6.2)
    danno: 800,
    gittata: 7,                     // in caselle
    velocitaColpo: 16,              // caselle al secondo
    aspetto: 'foglio'
  },

  super: {                          // si carica colpendo; si usa con tasto destro o spazio
    nome: 'Pila di compiti',
    tipo: 'proiettile',
    numero: 5,                      // 5 fogli...
    ventaglio: 40,                  // ...aperti a ventaglio di 40 gradi
    danno: 700,
    gittata: 8,
    velocitaColpo: 16,
    aspetto: 'foglio',
    effetti: ['distruggeCoperture']
  },

  gadget: {                         // 3 usi per partita, tasto E
    nome: 'Fuga in sala prof',
    tipo: 'scatto',                 // scatto veloce verso dove stai mirando
    distanza: 3
  },

  frasi: {
    entrata:   ['Sono il supplente, ma non per molto!'],
    colpo:     ['Questo va sul registro!'],
    vittoria:  ['Ho preso la cattedra!'],
    eliminato: ['Chiamate il titolare...']
  }
});
