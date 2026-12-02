# StudentPlanner

Een snel, local-first persoonlijk agenda- en schooldashboard om lessen, tentamens, taken en agenda's overzichtelijk op één rustige plek te houden.

### Belangrijkste functies
- **Dagoverzicht (Home):** Automatische overlapdetectie (*clashes*), deadlines die eraan komen, top-3 focuspunten (*Lock in*), vrije tijdsloten en een interactief 7-daags roosteroverzicht.
- **Agendasynchronisatie:** Koppel **Google Calendar**, **Microsoft Outlook & Teams** (met 1-klik *Join Teams*-links) en **PortaalvoorTalent / Eduarte / MyX / Canvas** via een beveiligde `.ics`-proxy met domein-allowlist.
- **MyTimetable (universiteiten):** Kies je universiteit (UvA, VU, UU, Leiden, TU Delft, Erasmus, Radboud, HvA, HHs, UMC Utrecht) en plak je persoonlijke link uit *Agenda koppelen*; je rooster ververst automatisch. Ook via de CLI: `node cli/studentplanner.mjs mytimetable universities | check <link> | import <ics-bestand>`.
- **Studie & Vakken:** Pomodoro-focustimer, aftellen tot tentamens met leerstof-checklists, snelle studienotities en vakkenoverzicht met gemiddelde/studiepunten.
- **Wisselbare AI Brief:** Werkt direct offline met *Smart Local Brief*, of schakel per vraag tussen Gemini, Claude, OpenAI, OpenRouter en lokale Ollama-modellen.
- **8 Thema's + Dark Mode:** iOS 27 (standaard), Noir, Notebook, Editorial, Japandi, Riviera, Seventies en Arcade — inclusief 1-klik Licht/Donker-knop en Shuffle.
- **Privacy & Draagbaarheid:** Alle gegevens blijven lokaal in je browser, AI API-keys worden alleen per sessie bewaard, veilige 1-klik `.json`-back-up voor meerdere pc's, installeerbaar als PWA en verpakt in een compacte map van ~410 KB (`npm run pack`).
