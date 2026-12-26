PIATTAFORMA GIOCHI — INSTALLAZIONE

FILE
- index.html: pagina iniziale
- utente.html: interfaccia giocatori
- master.html: gestionale master
- app.js: logica condivisa e collegamento Firebase
- firebase-config.js: configurazione del progetto Firebase
- style.css: grafica
- database.rules.json: regole iniziali del Realtime Database

CARICAMENTO SU GITHUB PAGES
1. Estrai tutti i file da questo ZIP sul computer.
2. Apri il repository GitHub "piattaforma-giochi".
3. Premi Add file > Upload files.
4. Trascina TUTTI i file estratti (non la cartella ZIP).
5. Premi Commit changes.
6. Attendi il deploy di GitHub Pages.

FIREBASE
1. In Firebase Authentication > Sign-in method, abilita Anonymous.
2. In Realtime Database > Rules, sostituisci le regole con il contenuto di database.rules.json e pubblica.
3. Non attivare altri servizi.

IMPORTANTE SULLA SICUREZZA
Queste regole sono volutamente semplici per una serata tra amici: ogni utente autenticato anonimamente può leggere e scrivere nel database. Il PIN Master è verificato nel browser e non costituisce una protezione robusta. Non usare questa configurazione per dati personali, pagamenti o informazioni riservate. Un partecipante tecnicamente esperto potrebbe alterare punteggi o dati.

UTILIZZO
- Apri il sito e scegli "Gestione Master".
- Crea una lobby e comunica il link ai giocatori (o il codice).
- I giocatori entrano dal link o da "Entra come giocatore", inserendo codice e nickname.
- Il master gestisce la coda e assegna i punti con i pulsanti.
- I premi vengono aggiunti dal gestionale; i giocatori possono richiederli e il master approva o rifiuta.

NOTE
- Non è inclusa una schermata TV.
- La configurazione usa Firebase SDK 13.5.1 da CDN.
- Le sessioni anonime sono legate al browser/dispositivo: cancellando i dati del browser, un giocatore può essere riconosciuto come nuovo.
- Il progetto non usa Firebase Storage: le immagini dei premi non sono caricate in questa prima versione.
