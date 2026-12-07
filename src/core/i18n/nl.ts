// Nederlandse teksten. Het type Messages dwingt af dat elke Engelse sleutel hier ook bestaat.
import type { Messages } from './en.ts';

const s = (n: number, een: string, meer: string): string => `${String(n)} ${n === 1 ? een : meer}`;

export const nl: Messages = {
  locale: 'nl-NL',
  langName: 'Nederlands',
  common: {
    add: 'Toevoegen', none: 'Geen', undo: 'Ongedaan maken', clear: 'Wissen', course: 'Vak', title: 'Titel', date: 'Datum', time: 'Tijd',
    delete: (x) => `${x} verwijderen`, min: (n) => `${String(n)} min`,
  },
  app: {
    greeting: (hour) => (hour < 12 ? 'Goedemorgen' : hour < 18 ? 'Goedemiddag' : 'Goedenavond'),
    yourName: 'Je naam', defaultName: 'Student', sections: 'Onderdelen',
    theme: 'Thema', language: 'English', languageLabel: 'Overschakelen naar Engels',
    tour: 'Uitleg', tourLabel: 'Laat zien hoe deze site werkt',
    savedLocally: 'Alleen opgeslagen in deze browser. Maak een back-up via Koppelen.', clearAll: 'Alle gegevens wissen', cleared: 'Alle lokale gegevens gewist',
  },
  themes: {
    light: 'Licht', dark: 'Donker', ocean: 'Oceaan', forest: 'Bos', sunset: 'Zonsondergang', lavender: 'Lavendel', midnight: 'Middernacht', espresso: 'Koffie',
  },
  tabs: { home: 'Overzicht', agenda: 'Agenda', tasks: 'Taken', study: 'Studie', courses: 'Vakken', ai: 'AI-briefing', sync: 'Koppelen' },
  day: {
    today: 'Vandaag', tomorrow: 'Morgen', late: (n) => `${String(n)} d te laat`,
    inDays: (n) => (n === 0 ? 'vandaag' : n === 1 ? 'morgen' : `over ${String(n)} dagen`),
  },
  categories: { class: 'Les', study: 'Studeren', deadline: 'Deadline', personal: 'Privé', work: 'Werk' },
  priorities: { high: 'Hoog', medium: 'Normaal', low: 'Laag' },
  colors: { indigo: 'Indigo', violet: 'Paars', emerald: 'Groen', amber: 'Oranje', rose: 'Rood', sky: 'Blauw' },
  feeds: { mytimetable: 'MyTimetable', canvas: 'Canvas', portaal: 'Schoolrooster', google: 'Google Agenda', outlook: 'Outlook' },
  home: {
    startTitle: 'Begin met het koppelen van je rooster',
    startBody: 'MyTimetable, Canvas, je schoolrooster, Google of Outlook: plak één keer de agendalink en hij ververst zichzelf.',
    connect: 'Agenda koppelen', today: 'Vandaag', nothingLeft: 'Verder niets meer op de agenda vandaag.',
    overlaps: (day, a, b) => `${day}: ${a} overlapt met ${b}`,
    focus: 'Focus', noFocus: 'Geen vastgezette of verlopen taken.', addToday: 'Taak voor vandaag toevoegen', newToday: 'Nieuwe taak voor vandaag',
    free: 'Vrij vandaag', noFree: 'Geen vrij uur meer vandaag.', block: 'Reserveren', studyBlock: 'Studieblok',
    week: 'Komende 7 dagen', noWeek: 'Niets gepland deze week.',
  },
  task: {
    complete: (x) => `${x} afvinken`, reopen: (x) => `${x} heropenen`, plan: (x) => `${x} inplannen in het eerstvolgende vrije uur`,
    noSlot: 'Geen vrij uur vandaag of morgen.', planned: (day, time) => `Ingepland: ${day.toLowerCase()} om ${time}`, high: 'Hoog',
    tasks: 'Taken', show: 'Toon', allCourses: 'Alle vakken', empty: 'Geen taken hier.', newTask: 'Nieuwe taak', note: 'Notitie', due: 'Deadline',
    priority: 'Prioriteit', lockIn: 'Vastzetten (toon op Overzicht)', addTask: 'Taak toevoegen', added: (x) => `"${x}" toegevoegd`,
    filters: { open: 'Open', locked: 'Vastgezet', done: 'Klaar', all: 'Alles' },
  },
  agenda: {
    next14: 'Komende 14 dagen', clearAll: 'Alles wissen', removed: (n) => `${s(n, 'afspraak', 'afspraken')} verwijderd`, clash: 'Overlap',
    join: (x) => `Online deelnemen aan ${x}`, empty: 'Niets in de komende twee weken. Voeg een afspraak toe of koppel een agenda.',
    addEvent: 'Afspraak toevoegen', start: 'Begin', end: 'Einde', type: 'Soort', location: 'Locatie',
    invalid: 'Een afspraak heeft een titel, datum en begintijd nodig.',
  },
  courses: {
    header: (credits, avg) => `Vakken · ${String(credits)} EC · gemiddeld ${avg}`,
    grade: 'cijfer', topicsDone: 'onderwerpen af', lower: (x) => `${x} verlagen`, raise: (x) => `${x} verhogen`,
    empty: 'Nog geen vakken. Voeg er een toe, of koppel Canvas om ze te importeren.', newCourse: 'Nieuw vak', code: 'Code', name: 'Naam',
    credits: 'Studiepunten (EC)', colour: 'Kleur', addCourse: 'Vak toevoegen',
    cantAdd: (code) => `${code} kan niet worden toegevoegd: de code bestaat al of het maximum aantal vakken is bereikt.`,
  },
  study: {
    days: (n) => (n < 0 ? 'Geweest' : n === 0 ? 'Vandaag' : `Over ${s(n, 'dag', 'dagen')}`),
    topics: (done, total) => `${String(done)}/${String(total)} onderwerpen`,
    addTopic: 'Onderwerp toevoegen, bijv. "Hoofdstuk 3: hypothesetoetsen"', newTopic: (x) => `Nieuw onderwerp voor ${x}`,
    newExam: 'Nieuw tentamen', exam: 'Tentamen', room: 'Zaal', addExam: 'Tentamen toevoegen',
    notes: 'Notities', noteTitle: 'Titel van de notitie', noteText: 'Tekst van de notitie', writeNote: 'Schrijf een notitie', saveNote: 'Notitie opslaan', noNotes: 'Nog geen notities.',
    noteDelete: (x) => `Notitie ${x} verwijderen`,
    noExams: 'Nog geen tentamens. Voeg hieronder je eerstvolgende tentamen toe en verdeel de stof in onderwerpen.',
    planTitle: 'Vandaag studeren', phase: { learn: 'Leerfase', practice: 'Oefenfase', final: 'Laatste dagen', examDay: 'Tentamendag', past: 'Geweest' },
    todayTopics: (list) => `Herhaal vandaag: ${list}`,
    pace: (perDay, left) => `Met ${s(perDay, 'onderwerp', 'onderwerpen')} per dag lig je op schema (${String(left)} open).`,
    allDone: 'Alle onderwerpen herhaald. Gebruik de tijd voor een proeftentamen op tijd.',
    noTopics: 'Voeg eerst de onderwerpen toe uit de studiehandleiding of oude tentamens. Het plan vertelt je dan per dag wat je herhaalt.',
    planIt: (min) => `${String(min)} min inplannen`, planned: (time) => `Studieblok ingepland om ${time}`,
    noSlot: 'Vandaag geen vrije tijd meer. Probeer morgenochtend een korter blok.',
    blockTitle: (exam, topics) => `${exam} herhalen: ${topics}`,
    tips: {
      learn: [
        'Per onderwerp: lees het één keer, sla het boek dicht en schrijf op wat je nog weet. Vergelijk daarna wat je miste. Dat gat is wat je leert.',
        'Begin elke sessie met 5 minuten op het onderwerp van gisteren, pas daarna iets nieuws. Herhalen verspreid over dagen werkt beter dan één lange sessie.',
        'Maak van elke kop een vraag op een flashcard en beantwoord hem hardop.',
      ],
      practice: [
        'Maak oude tentamenvragen met een tijdslimiet. Markeer elke fout en maak die vragen twee dagen later opnieuw.',
        'Wissel onderwerpen af binnen één sessie in plaats van hoofdstuk voor hoofdstuk. Het voelt zwaarder en het werkt beter.',
        'Leg elk onderwerp in drie zinnen uit aan iemand anders, of aan een lege stoel. Waar je vastloopt, kijk je nog eens.',
      ],
      final: [
        'Geen nieuwe stof meer. Maak één volledig proeftentamen met de echte tijdslimiet en bekijk daarna alleen je fouten.',
        'Maak een samenvatting van één A4 met wat je steeds vergeet, en lees die vanavond nog eens.',
        'Slaap minstens 8 uur: tijdens je slaap slaat je geheugen op wat je hebt geoefend.',
      ],
      examDay: [
        'Lees alleen je samenvatting van één A4. Geen nieuwe vragen meer.',
        'Eet iets, drink water en wees er 15 minuten van tevoren.',
        'Lees eerst alle vragen, begin met wat je weet en let per vraag op de tijd.',
      ],
      past: [],
    },
  },
  ai: {
    title: 'AI-briefing', clear: 'Wissen', empty: 'Vraag om je dagoverzicht, een herhaalplan of hoe je een vrij uur goed gebruikt.',
    placeholder: 'Stel een vraag, of laat leeg voor je dagoverzicht', question: 'Vraag aan de AI', thinking: 'Bezig…', ask: 'Vragen',
    dailyBrief: 'Dagoverzicht', settings: 'Modelinstellingen', model: 'Model', localNote: 'Draait in je browser. Er verlaat niets dit apparaat.',
    apiKey: 'API-sleutel (alleen bewaard tijdens deze browsersessie)', ollamaUrl: 'Ollama-adres', customModel: 'Eigen model-ID (optioneel)',
    sentTo: (x) => `Je agenda, taken en tentamens worden naar ${x} gestuurd om het antwoord te schrijven.`,
    modelNames: { 'local-brief': 'Lokaal overzicht (offline)', 'openrouter-auto': 'OpenRouter (elk model)', ollama: 'Ollama (op je eigen computer)' },
    needKey: (x) => `Vul eerst je API-sleutel voor ${x} in bij Modelinstellingen.`, httpError: (x, status) => `${x} gaf HTTP ${String(status)} terug.`,
    noAnswer: 'Geen antwoord ontvangen.', defaultPrompt: 'Geef me mijn dagoverzicht.', replyIn: 'Antwoord in het Nederlands.',
  },
  brief: {
    heading: (name, date) => `**Dagoverzicht voor ${name}** · ${date}`,
    schedule: (n, list) => `**Rooster (${String(n)} vandaag):** ${list || 'leeg'}`,
    clash: (day, a, b) => `**Overlap:** ${day.toLowerCase()}, ${a} overlapt met ${b}`, noClash: '**Overlap:** geen',
    free: (from, to, min) => `**Beste vrije blok:** ${from}–${to} (${String(min)} min)`, noFree: '**Vrije tijd:** geen blok van 60+ min',
    tasks: (list) => `**Belangrijkste taken:** ${list || 'niets open'}`,
    exam: (title, days) => `**Volgend tentamen:** ${title} over ${s(days, 'dag', 'dagen')}`, noExam: '**Tentamens:** geen gepland',
    revise: (list) => `**Herhaal vandaag:** ${list}`, tip: (tip) => `**Tip:** ${tip}`,
  },
  sync: {
    help: {
      mytimetable: 'Log in bij MyTimetable, klik op "Agenda koppelen" en kopieer de link. Die bevat een persoonlijke code: iedereen met de link kan je rooster lezen, dus reset hem in MyTimetable via Instellingen → Applicaties als hij uitlekt.',
      canvas: 'Canvas → Agenda → Agendafeed → kopieer de link. Vakken en deadlines worden geïmporteerd; deadlines worden ook taken.',
      portaal: 'PortaalvoorTalent/MyX, Eduarte, Magister, Zermelo of Xedule: kopieer de iCal-exportlink (.ics) van je rooster.',
      google: 'Google Agenda → Instellingen → je agenda → "Geheim adres in iCal-indeling".',
      outlook: 'Outlook op het web → Instellingen → Agenda → Gedeelde agenda\'s → Een agenda publiceren → kopieer de ICS-link.',
    },
    synced: (x) => `Bijgewerkt ${x}`, syncedToast: (x) => `${x} bijgewerkt`, university: 'Universiteit of hogeschool', choose: 'Kies…',
    openMyTimetable: 'MyTimetable openen', linkPlaceholder: 'Link met https:// of webcal://', linkLabel: (x) => `Agendalink van ${x}`,
    sync: 'Koppelen', syncing: 'Bezig…', disconnect: 'Ontkoppelen', files: 'Bestanden', importAs: 'Een .ics-bestand importeren als', chooseIcs: '.ics kiezen',
    imported: (n) => `${s(n, 'afspraak', 'afspraken')} geïmporteerd`, unreadable: 'Dit bestand kon niet worden gelezen.',
    snapshot: 'Een gedownload .ics-bestand is een momentopname; een geplakte link blijft zelf up-to-date.',
    download: 'Back-up downloaden', restore: 'Back-up terugzetten', restored: 'Back-up teruggezet',
    backupNote: 'Back-ups bevatten nooit API-sleutels. Gebruik ze om naar een andere computer over te stappen.',
    needLink: 'Plak de volledige agendalink die begint met https:// of webcal://.',
  },
  errors: {
    notIcs: 'Dit is geen agendabestand (.ics) of agendafeed.',
    linkEmpty: 'Plak eerst je persoonlijke MyTimetable-agendalink.', linkLong: 'Deze link is te lang voor een MyTimetable-agendalink.',
    linkInvalid: 'Dit is geen geldige link. Kopieer de volledige link uit MyTimetable.', linkScheme: 'MyTimetable-links beginnen met https:// of webcal://.',
    linkCredentials: 'Links met een gebruikersnaam of wachtwoord zijn niet toegestaan.', linkPort: 'MyTimetable-links gebruiken de standaard HTTPS-poort.',
    linkUnsupported: (host, list) => `${host} is geen ondersteunde MyTimetable-site. Ondersteund: ${list}.`,
    linkWrongUni: (link, chosen) => `Deze link hoort bij ${link}, maar ${chosen} is gekozen. Kies de juiste instelling of plak de juiste link.`,
    linkWebsite: 'Dit is de MyTimetable-website, niet je agendalink. Log in bij MyTimetable, klik op "Agenda koppelen" en kopieer de link die je ziet.',
    linkRejected: (uni) => `MyTimetable van ${uni} accepteerde deze link niet. Misschien is hij onvolledig of gereset. Kopieer hem opnieuw via "Agenda koppelen" in MyTimetable.`,
    yourUni: 'je instelling',
    proxy: (status, feed) =>
      status === 403 ? `Deze agendaserver staat niet op de toegestane lijst. Gebruik de link uit ${feed} zelf.`
      : status === 413 ? 'Deze agenda is groter dan 5 MB.'
      : status === 422 ? 'Deze link geeft geen agenda terug. Kopieer de iCal/.ics-link, niet de webpagina.'
      : status === 504 ? `${feed} reageerde te traag. Probeer het over een minuut opnieuw.`
      : status === 400 ? 'Deze link is niet geldig. Plak de volledige agendalink met https://.'
      : `Bijwerken van ${feed} mislukt (HTTP ${String(status)}). Probeer het later opnieuw.`,
    backupTooBig: 'De back-up is groter dan 2 MB.', backupJson: 'De back-up is geen geldige JSON.',
    backupNewer: (v) => `Back-upversie ${String(v)} is nieuwer dan deze app. Herlaad eerst de pagina.`,
    backupShape: 'Ongeldige back-up: vakken, afspraken of taken ontbreken.',
  },
  tour: {
    dialog: 'Uitleg', step: (i, n) => `Stap ${String(i)} van ${String(n)}`,
    next: 'Volgende', back: 'Terug', skip: 'Overslaan', done: 'Aan de slag',
    steps: {
      welcome: ['Welkom bij StudentPlanner', 'Deze korte uitleg laat zien waar elk tabblad voor is en wat je waar invult. Alles wat je invoert blijft in deze browser; je hebt geen account nodig.'],
      name: ['Je naam en kleuren', 'Klik bovenaan op "Student" naast de begroeting en typ je naam; die wordt meteen opgeslagen. Met de knop Thema ernaast kies je een van de acht kleurthema\'s.'],
      sync: ['1. Koppel je rooster', 'Begin bij Koppelen. Kies je instelling, plak de link uit "Agenda koppelen" in MyTimetable en druk op Koppelen. Canvas, je schoolrooster, Google en Outlook werken hetzelfde. Je lessen staan daarna overal en verversen zichzelf.'],
      home: ['2. Je dag', 'Overzicht laat zien wat er nu komt, overlappende afspraken, je focustaken, wat je vandaag herhaalt en je vrije tijd. Druk bij een vrij blok op Reserveren om het voor studeren vast te leggen.'],
      agenda: ['3. Alles in je agenda', 'De komende 14 dagen in één lijst. Voeg met het formulier dingen toe die niet in een gekoppelde agenda staan, zoals een werkdienst of een projectoverleg.'],
      tasks: ['4. Huiswerk en deadlines', 'Voeg elke opdracht toe met de deadline. Vink "Vastzetten" aan om hem op Overzicht te zetten. Het agenda-icoon plant er het eerstvolgende vrije uur voor in.'],
      study: ['5. Tentamens en studieplan', 'Voeg een tentamen toe en daarna de onderwerpen: hoofdstukken, colleges of soorten vragen. Het plan verdeelt ze over de dagen die je nog hebt, laat zien wat je vandaag herhaalt en welke studietechniek nu past.'],
      courses: ['6. Vakken', 'Je vakken met studiepunten (EC) en huidig cijfer, zodat je je gemiddelde ziet. Koppelen met Canvas vult ze voor je in.'],
      ai: ['7. AI-briefing', 'Een samenvatting van je dag. Het lokale overzicht werkt offline. Met je eigen API-sleutel kun je Gemini, Claude of ChatGPT vragen stellen; de sleutel wordt vergeten als je het tabblad sluit.'],
      backup: ['8. Maak een back-up', 'Je gegevens staan alleen in deze browser. Onder Bestanden download je een back-up en zet je hem terug op een andere computer. Deze uitleg kun je opnieuw bekijken met de knop Uitleg.'],
    },
  },
};
