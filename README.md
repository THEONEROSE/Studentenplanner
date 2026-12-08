# StudentPlanner

Een snel, local-first agenda- en schooldashboard: lessen, tentamens, taken en roosters op één rustige plek.

### Functies
- **Home:** overlapdetectie (*clashes*), top-3 focustaken, vrije tijdsloten van vandaag en een overzicht van de komende 7 dagen.
- **Agendasynchronisatie via `.ics`-links:** MyTimetable (UvA, VU, UU, Leiden, TU Delft, Erasmus, Radboud, HvA, HHs, UMC Utrecht), Canvas, PortaalvoorTalent / Eduarte / MyX, Google Calendar en Outlook / Teams. Links lopen via een proxy met domein-allowlist; Teams-links in de omschrijving worden een *Join*-knop.
- **Studie & Vakken:** per tentamen een studieplan: welke onderwerpen je vandaag herhaalt, hoeveel per dag, en een studietechniek die past bij hoe dichtbij het tentamen is. Plus notities en vakken met gemiddelde en studiepunten.
- **AI Brief:** werkt offline met een lokale samenvatting, of met Gemini, Claude, OpenAI, OpenRouter of een lokaal Ollama-model.
- **Twee aparte sites:** volledig Nederlands op `/nl/`, volledig Engels op `/en/`. Wie naar `/` gaat, komt op de site die hij het laatst gebruikte, anders op de taal van zijn browser. Je gegevens zijn op beide sites hetzelfde.
- **Uitleg:** een korte rondleiding bij het eerste bezoek laat zien wat je waar invult; later terug te halen met de knop Uitleg.
- **Dagstatus:** onder de begroeting staat wat er vandaag nog over is (afspraken, taken) en het volgende tentamen; elk onderdeel opent het juiste tabblad.
- **Acht thema's:** Licht, Donker, Oceaan, Bos, Zonsondergang, Lavendel, Middernacht en Koffie, te kiezen via de Thema-knop. Tabwissels en afvinken lopen via de View Transitions API, behalve bij `prefers-reduced-motion`.
- **Privacy:** alle gegevens blijven in je browser, API-keys alleen per sessie, `.json`-back-up om tussen pc's te wisselen, installeerbaar als PWA.

### Ontwikkelen
Node 22.18 of nieuwer (draait `.ts` direct).

```bash
npm install
npm run dev     # Vite op 127.0.0.1:5173, inclusief /api/ics-proxy
npm run check   # lint + tests + build
npm run cli -- --help
```

De domeinlogica staat in `src/core/` (getypeerd, zonder React). De CLI (`cli/studentplanner.ts`) en de web-app gebruiken dezelfde code. Lees `read_me_before_coding.md` voordat je iets wijzigt.
