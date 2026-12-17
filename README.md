# Cantina

App web (PWA) in italiano per scegliere e ricordare i vini: si scansiona l'etichetta o il codice a barre, l'app cerca la bottiglia, dà un parere e tiene traccia di ciò che è piaciuto. Pensata per iPhone, pubblicata con GitHub Pages. È un sito statico: la logica è in moduli ES puri, provati con `node --test`.

## Sviluppo

```
npm test                  # veloce, senza altri programmi
npm run test:emulatori    # regole, archivio e accesso, con gli emulatori di Firebase (servono Java e la Firebase CLI)
npm run servi             # il sito su http://127.0.0.1:8080/
```

Con gli emulatori accesi, `http://127.0.0.1:8080/?emulatore=1` prova l'accesso senza toccare un progetto vero.

## Attribuzioni e licenze

- Vini: [Open Food Facts](https://world.openfoodfacts.org/), licenza ODbL. Il file `dati/catalogo.json` deriva da Open Food Facts ed è distribuito con la stessa licenza, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- Foto delle bottiglie: Open Food Facts, licenza [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/deed.it).
- Denominazioni: Wikipedia, i siti delle Regioni (per esempio Regione Piemonte e BuonaLombardia), Federdoc, Quattrocalici e altri siti del vino. Non è l'elenco ufficiale del Ministero.
- Schede e prezzi: indicativi, scritti con l'aiuto di Claude (un'intelligenza artificiale) e controllati sulle fonti scritte in ogni scheda.
- X-Wines: de Azambuja, R.X.; Morais, A.J.; Filipe, V. X-Wines: A Wine Dataset for Recommender Systems and Machine Learning. Big Data Cogn. Comput. 2023, 7, 20. https://doi.org/10.3390/bdcc7010020
- Icone: [Lucide](https://lucide.dev/) (licenza ISC), alcune ridisegnate nello stesso stile.
