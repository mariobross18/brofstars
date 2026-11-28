/* ==========================================================================
   VALORI DI PARTENZA PER OGNI RUOLO  (gli stessi di PROFESSORI.md)
   Se nella scheda di un professore manca una statistica, si usa quella
   del suo ruolo. Gittata e danno si scrivono invece nell'attacco.
     salute         punti vita
     velocita       caselle al secondo
     ricarica       secondi per ricaricare 1 munizione (su 3)
     colpiPerSuper  attacchi a segno per caricare la super
   ========================================================================== */
registraRuoli({
  corazzato:   { nome: 'Corazzato',   colore: '#c0504d', statistiche: { salute: 5000, velocita: 3.2, ricarica: 1.6, colpiPerSuper: 4 } },
  tiratore:    { nome: 'Tiratore',    colore: '#4f81bd', statistiche: { salute: 2800, velocita: 3.6, ricarica: 1.4, colpiPerSuper: 4 } },
  assassino:   { nome: 'Assassino',   colore: '#8064a2', statistiche: { salute: 3200, velocita: 4.2, ricarica: 1.0, colpiPerSuper: 3 } },
  lanciatore:  { nome: 'Lanciatore',  colore: '#f79646', statistiche: { salute: 2600, velocita: 3.6, ricarica: 1.8, colpiPerSuper: 5 } },
  controllore: { nome: 'Controllore', colore: '#4bacc6', statistiche: { salute: 3600, velocita: 3.6, ricarica: 1.5, colpiPerSuper: 4 } }
});
