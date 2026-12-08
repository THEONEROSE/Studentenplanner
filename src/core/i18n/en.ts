// English UI text. nl.ts must provide every key with the same shape (checked by the type).
import type { Category, CourseColor, FeedKind, Priority, Theme } from '../types.ts';
import type { StudyPhase } from '../study.ts';

const s = (n: number, one: string, many: string): string => `${String(n)} ${n === 1 ? one : many}`;

/** Display names for models whose label is not just a product name. */
const MODEL_NAMES: Record<string, string> = {
  'local-brief': 'Local brief (offline)', 'openrouter-auto': 'OpenRouter (any model)', ollama: 'Ollama (on your computer)',
};

export const en = {
  locale: 'en-GB',
  langName: 'English',
  common: {
    add: 'Add', none: 'None', undo: 'Undo', clear: 'Clear', course: 'Course', title: 'Title', date: 'Date', time: 'Time',
    delete: (x: string) => `Delete ${x}`, min: (n: number) => `${String(n)} min`,
  },
  app: {
    greeting: (hour: number): string => (hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'),
    yourName: 'Your name', defaultName: 'Student', sections: 'Sections',
    theme: 'Theme', language: 'Nederlands', languageLabel: 'Switch to Dutch',
    tour: 'Tour', tourLabel: 'Show how this site works',
    savedLocally: 'Saved only in this browser. Back up from Sync.', clearAll: 'Clear all data', cleared: 'All local data cleared',
  },
  status: {
    label: 'Today at a glance',
    events: (n: number) => (n === 1 ? '1 event left' : `${String(n)} events left`),
    tasks: (n: number) => (n === 1 ? '1 task due' : `${String(n)} tasks due`),
    exam: (title: string, when: string) => `${title} ${when}`,
    clear: 'Nothing left for today',
  },
  themes: {
    light: 'Light', dark: 'Dark', ocean: 'Ocean', forest: 'Forest', sunset: 'Sunset', lavender: 'Lavender', midnight: 'Midnight', espresso: 'Coffee',
  } satisfies Record<Theme, string>,
  tabs: { home: 'Home', agenda: 'Agenda', tasks: 'Tasks', study: 'Study', courses: 'Courses', ai: 'AI Brief', sync: 'Sync' },
  day: {
    today: 'Today', tomorrow: 'Tomorrow', late: (n: number) => `${String(n)}d late`,
    inDays: (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${String(n)} days`),
  },
  categories: { class: 'Class', study: 'Study', deadline: 'Deadline', personal: 'Personal', work: 'Work' } satisfies Record<Category, string>,
  priorities: { high: 'High', medium: 'Medium', low: 'Low' } satisfies Record<Priority, string>,
  colors: { indigo: 'Indigo', violet: 'Violet', emerald: 'Green', amber: 'Amber', rose: 'Red', sky: 'Blue' } satisfies Record<CourseColor, string>,
  feeds: {
    mytimetable: 'MyTimetable', canvas: 'Canvas', portaal: 'School timetable', google: 'Google Calendar', outlook: 'Outlook',
  } satisfies Record<FeedKind, string>,
  home: {
    startTitle: 'Start by connecting your timetable',
    startBody: 'MyTimetable, Canvas, your school timetable, Google or Outlook: paste the calendar link once and it refreshes itself.',
    connect: 'Connect a calendar', today: 'Today', nothingLeft: 'Nothing else on the agenda today.',
    overlaps: (day: string, a: string, b: string) => `${day}: ${a} overlaps ${b}`,
    focus: 'Focus', noFocus: 'No locked-in or overdue tasks.', addToday: 'Add a task for today', newToday: 'New task for today',
    free: 'Free today', noFree: 'No free hour left today.', block: 'Block', studyBlock: 'Study block',
    week: 'Next 7 days', noWeek: 'Nothing planned this week.',
  },
  task: {
    complete: (x: string) => `Complete ${x}`, reopen: (x: string) => `Reopen ${x}`, plan: (x: string) => `Plan ${x} in the next free hour`,
    noSlot: 'No free hour today or tomorrow.', planned: (day: string, time: string) => `Planned for ${day} at ${time}`, high: 'High',
    tasks: 'Tasks', show: 'Show', allCourses: 'All courses', empty: 'No tasks here.', newTask: 'New task', note: 'Note', due: 'Due',
    priority: 'Priority', lockIn: 'Lock in (show on Home)', addTask: 'Add task', added: (x: string) => `Added "${x}"`,
    filters: { open: 'Open', locked: 'Locked in', done: 'Done', all: 'All' },
  },
  agenda: {
    next14: 'Next 14 days', clearAll: 'Clear all', removed: (n: number) => `Removed ${s(n, 'event', 'events')}`, clash: 'Clash',
    join: (x: string) => `Join ${x} online`, empty: 'Nothing in the next two weeks. Add an event or connect a calendar in Sync.',
    addEvent: 'Add event', start: 'Start', end: 'End', type: 'Type', location: 'Location',
    invalid: 'An event needs a title, date and start time.',
  },
  courses: {
    header: (credits: number, avg: string) => `Courses · ${String(credits)} EC · average ${avg}`,
    grade: 'grade', topicsDone: 'topics done', lower: (x: string) => `Lower ${x}`, raise: (x: string) => `Raise ${x}`,
    empty: 'No courses yet. Add one, or sync Canvas to import them.', newCourse: 'New course', code: 'Code', name: 'Name',
    credits: 'Credits (EC)', colour: 'Colour', addCourse: 'Add course',
    cantAdd: (code: string) => `Can't add ${code}: duplicate code or course limit reached.`,
  },
  study: {
    days: (n: number) => (n < 0 ? 'Done' : n === 0 ? 'Today' : `In ${s(n, 'day', 'days')}`),
    topics: (done: number, total: number) => `${String(done)}/${String(total)} topics`,
    addTopic: 'Add a revision topic, e.g. "Chapter 3: hypothesis tests"', newTopic: (x: string) => `New topic for ${x}`,
    newExam: 'New exam', exam: 'Exam', room: 'Room', addExam: 'Add exam',
    notes: 'Notes', noteTitle: 'Note title', noteText: 'Note text', writeNote: 'Write a note', saveNote: 'Save note', noNotes: 'No notes yet.',
    noteDelete: (x: string) => `Delete note ${x}`,
    noExams: 'No exams yet. Add your next exam below, then split the material into topics.',
    planTitle: 'Study today', phase: { learn: 'Learning phase', practice: 'Practice phase', final: 'Final days', examDay: 'Exam day', past: 'Done' } satisfies Record<StudyPhase, string>,
    todayTopics: (list: string) => `Revise today: ${list}`,
    pace: (perDay: number, left: number) => `${s(perDay, 'topic', 'topics')} a day keeps you on track (${String(left)} open).`,
    allDone: 'All topics revised. Use the time for a timed practice exam.',
    noTopics: 'Add the topics from the course guide or past exams first. The plan then tells you which ones to revise each day.',
    planIt: (min: number) => `Plan ${String(min)} min`, planned: (time: string) => `Study block planned at ${time}`,
    noSlot: 'No free time left today. Try a shorter block tomorrow morning.',
    blockTitle: (exam: string, topics: string) => `Revise ${exam}: ${topics}`,
    tips: {
      learn: [
        'Per topic: read it once, close the book and write down everything you remember. Then check what you missed. That gap is what you study.',
        'Start each session with 5 minutes on yesterday\'s topic before the new one. Spreading repeats over days beats one long session.',
        'Turn every heading into a question on a flashcard and answer it out loud.',
      ],
      practice: [
        'Do past exam questions under a time limit. Mark every mistake and redo those questions two days later.',
        'Mix topics in one session instead of finishing one chapter at a time. It feels harder and works better.',
        'Explain each topic in three sentences to someone else, or to an empty chair. Where you stall is where to look again.',
      ],
      final: [
        'No new material. Do one full practice exam with the real time limit, then review only your mistakes.',
        'Make a one-page summary of what you keep forgetting, and read it again tonight.',
        'Sleep at least 8 hours: sleep is when your memory stores what you practised.',
      ],
      examDay: [
        'Only read your one-page summary. No new questions.',
        'Eat, drink water and arrive 15 minutes early.',
        'Read all questions first, start with the ones you know, and watch the clock per question.',
      ],
      past: [],
    } satisfies Record<StudyPhase, string[]>,
  },
  ai: {
    title: 'AI Brief', clear: 'Clear', empty: 'Ask for your daily brief, a revision plan or how to use a free window.',
    placeholder: 'Ask anything, or leave empty for the daily brief', question: 'Question for the AI', thinking: 'Thinking…', ask: 'Ask',
    dailyBrief: 'Daily brief', settings: 'Model settings', model: 'Model', localNote: 'Runs in your browser. Nothing leaves this device.',
    apiKey: 'API key (kept for this browser session only)', ollamaUrl: 'Ollama URL', customModel: 'Custom model ID (optional)',
    sentTo: (x: string) => `Your agenda, tasks and exams are sent to ${x} to write the answer.`,
    modelNames: MODEL_NAMES,
    needKey: (x: string) => `Add your ${x} API key in Model settings first.`, httpError: (x: string, status: number) => `${x} returned HTTP ${String(status)}.`,
    noAnswer: 'No answer returned.', defaultPrompt: 'Give me my daily brief.', replyIn: 'Answer in English.',
  },
  brief: {
    heading: (name: string, date: string) => `**Daily brief for ${name}** · ${date}`,
    schedule: (n: number, list: string) => `**Schedule (${String(n)} today):** ${list || 'clear'}`,
    clash: (day: string, a: string, b: string) => `**Clash:** ${day}, ${a} overlaps ${b}`, noClash: '**Clashes:** none',
    free: (from: string, to: string, min: number) => `**Best free window:** ${from}–${to} (${String(min)} min)`, noFree: '**Free windows:** none of 60+ min',
    tasks: (list: string) => `**Top tasks:** ${list || 'none open'}`,
    exam: (title: string, days: number) => `**Next exam:** ${title} in ${s(days, 'day', 'days')}`, noExam: '**Exams:** none planned',
    revise: (list: string) => `**Revise today:** ${list}`, tip: (tip: string) => `**Tip:** ${tip}`,
  },
  sync: {
    help: {
      mytimetable: 'Log in to MyTimetable, click "Connect calendar" and copy the link. It contains a personal code: anyone with it can read your timetable, so reset it in MyTimetable under Settings → Applications if it leaks.',
      canvas: 'Canvas → Calendar → Calendar feed → copy the link. Courses and deadlines are imported; deadlines also become tasks.',
      portaal: 'PortaalvoorTalent/MyX, Eduarte, Magister, Zermelo or Xedule: copy the iCal (.ics) export link of your timetable.',
      google: 'Google Calendar → Settings → your calendar → "Secret address in iCal format".',
      outlook: 'Outlook on the web → Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link.',
    } satisfies Record<FeedKind, string>,
    synced: (x: string) => `Synced ${x}`, syncedToast: (x: string) => `${x} synced`, university: 'University', choose: 'Choose…',
    openMyTimetable: 'Open MyTimetable', linkPlaceholder: 'https:// or webcal:// link', linkLabel: (x: string) => `${x} calendar link`,
    sync: 'Sync', syncing: 'Syncing…', disconnect: 'Disconnect', files: 'Files', importAs: 'Import an .ics file as', chooseIcs: 'Choose .ics',
    imported: (n: number) => `Imported ${s(n, 'event', 'events')}`, unreadable: 'Could not read that file.',
    snapshot: 'A downloaded .ics file is a one-time snapshot; a pasted link keeps itself up to date.',
    download: 'Download backup', restore: 'Restore backup', restored: 'Backup restored',
    backupNote: 'Backups never contain API keys. Use them to move to another computer.',
    needLink: 'Paste the full https:// or webcal:// calendar link.',
  },
  errors: {
    notIcs: 'This is not a calendar (.ics) file or feed.',
    linkEmpty: 'Paste your personal MyTimetable calendar link first.', linkLong: 'That link is too long to be a MyTimetable calendar link.',
    linkInvalid: 'That is not a valid link. Copy the full link from MyTimetable.', linkScheme: 'MyTimetable links start with https:// or webcal://.',
    linkCredentials: 'Links with a username or password are not allowed.', linkPort: 'MyTimetable links use the standard HTTPS port.',
    linkUnsupported: (host: string, list: string) => `${host} is not a supported MyTimetable site. Supported: ${list}.`,
    linkWrongUni: (link: string, chosen: string) => `This link belongs to ${link}, but ${chosen} is selected. Pick the right university or paste the right link.`,
    linkWebsite: 'That is the MyTimetable website, not your calendar link. In MyTimetable, log in, click "Connect calendar" and copy the link it shows.',
    linkRejected: (uni: string) => `${uni} MyTimetable did not accept this link. It may be incomplete, or it was reset. Copy it again from "Connect calendar" in MyTimetable.`,
    yourUni: 'Your university',
    proxy: (status: number, feed: string) =>
      status === 403 ? `This calendar host is not on the allowed list. Use the link from ${feed} itself.`
      : status === 413 ? 'This calendar is larger than 5 MB.'
      : status === 422 ? 'This link does not return a calendar. Copy the iCal/.ics link, not the web page.'
      : status === 504 ? `${feed} took too long to answer. Try again in a minute.`
      : status === 400 ? 'This link is not valid. Paste the full https:// calendar link.'
      : `${feed} sync failed (HTTP ${String(status)}). Try again later.`,
    backupTooBig: 'Backup exceeds the 2 MB limit.', backupJson: 'Backup is not valid JSON.',
    backupNewer: (v: number) => `Backup version ${String(v)} is newer than this app. Reload the page first.`,
    backupShape: 'Invalid backup: missing courses, events or tasks.',
  },
  tour: {
    dialog: 'Tutorial', step: (i: number, n: number) => `Step ${String(i)} of ${String(n)}`,
    next: 'Next', back: 'Back', skip: 'Skip', done: 'Start planning',
    steps: {
      welcome: ['Welcome to StudentPlanner', 'This short tour shows what each tab is for and where to put things. Everything you enter stays in this browser; there is no account.'],
      name: ['Your name and colours', 'Click on "Student" next to the greeting at the top and type your name; it is saved straight away. With the Theme button next to it you choose one of eight colour themes.'],
      sync: ['1. Connect your timetable', 'Start in Sync. Choose your university, paste the link from "Connect calendar" in MyTimetable and press Sync. Canvas, your school timetable, Google and Outlook work the same way. Your lessons then show up everywhere and refresh by themselves.'],
      home: ['2. Your day', 'Home shows what is next, clashes between events, your focus tasks, what to revise today and your free time. Press Block on a free slot to reserve it for studying.'],
      agenda: ['3. Everything on your calendar', 'The next 14 days in one list. Use the form to add things that are not in a synced calendar, like a work shift or a project meeting.'],
      tasks: ['4. Homework and deadlines', 'Add each assignment with its due date. Tick "Lock in" to put it on Home. The calendar icon books the next free hour for it.'],
      study: ['5. Exams and study plan', 'Add an exam, then its topics: chapters, lectures or question types. The plan spreads them over the days left, shows what to revise today and which study technique fits this phase.'],
      courses: ['6. Courses', 'Your courses with credits (EC) and current grade, so you see your average. Canvas sync fills them in for you.'],
      ai: ['7. AI Brief', 'A summary of your day. The local brief works offline. With your own API key you can ask Gemini, Claude or ChatGPT; the key is forgotten when you close the tab.'],
      backup: ['8. Make a backup', 'Your data lives only in this browser. Under Files you download a backup and restore it on another computer. You can replay this tour with the Tour button.'],
    },
  },
};

export type Messages = typeof en;
