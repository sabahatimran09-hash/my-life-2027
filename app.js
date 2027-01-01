// To add a section later: edit its line below and give it its own screen.
const SECTIONS = {
  home:      ['Home', '🏡'],
  plan:      ['Plan', '🗓️', 'Daily and weekly planning', 3, '--peri'],
  habits:    ['Habits', '🌱', 'Gentle habits, rest days included', 4, '--mint'],
  journal:   ['Journal', '📔', 'Guided and free journaling', 6, '--blush'],
  more:      ['More', '✨'],
  wellbeing: ['Wellbeing', '🌸', 'Mood, energy and self-care', 5, '--blush'],
  goals:     ['Growth and goals', '🌟', 'Dreams, goals and small wins', 7, '--champagne'],
  career:    ['Career', '💼', 'Projects, clients and skills', 10, '--peri'],
  finance:   ['Finance', '👛', 'Spending, budgets and savings', 8, '--mint'],
  learning:  ['Learning', '📚', 'Courses, books and notes', 11, '--lavender'],
  admin:     ['Personal admin', '📌', 'Bills, dates and checklists', 11, '--peach'],
  insights:  ['Insights', '🔮', 'Reflections and patterns', 13, '--lavender'],
  reminders: ['Gentle reminders', '🔔', 'Nudges on your terms', 12, '--rose'],
  settings:  ['Settings and backup', '⚙️', 'Privacy, backup and preferences', 2, '--champagne']
};
const TABS = ['home', 'plan', 'habits', 'journal', 'more'];
const MORE = ['wellbeing', 'goals', 'career', 'finance', 'learning', 'admin', 'insights', 'reminders', 'settings'];
const KIND_WORDS = [
  'You are allowed to begin softly.',
  'Small steps still count as steps.',
  'Rest can be part of the plan.',
  'Make room for something that delights you.',
  'You can change your mind and your plans.'
];
let installEvent = null;

const showing = keys => keys.filter(k => !(prefs.hidden || []).includes(k));

const card = key => {
  const [name, icon, about, , tint] = SECTIONS[key];
  return `<a class="card" href="#${key}" style="--tint:var(${tint})"><span>${icon}</span><h2>${name}</h2><p>${about}</p></a>`;
};

function home() {
  const now = new Date();
  const h = now.getHours();
  const hello = h < 5 ? 'Hello, night owl' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const date = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const words = KIND_WORDS[Math.floor(now / 86400000) % KIND_WORDS.length];
  return `<header class="hero"><span class="moon">🌙</span><h1>${hello}${prefs.name ? ', ' + safe(prefs.name) : ''}</h1><p>${date}</p></header>
    ${reminderCard()}
    <div id="reminders"></div>
    <p class="note"><a class="mini" href="#plan">+ Task</a>${showing(['finance']).length ? '<a class="mini" href="#finance">+ Expense</a>' : ''}<a class="mini" href="#journal">+ Journal</a></p>
    <div id="today"></div>
    <div id="dates"></div>
    <section class="card wide note" style="--tint:var(--champagne)"><h2>A little note for today</h2><p>${words}</p></section>
    <div class="grid">${showing(['plan', 'habits', 'journal', 'wellbeing', 'goals', 'finance']).map(card).join('')}</div>
    ${installEvent ? '<button class="install">Install My Life on this phone</button>' : ''}`;
}

function render() {
  let key = location.hash.slice(1);
  if (!Object.hasOwn(SECTIONS, key)) key = 'home';
  const [name, icon, about, phase, tint] = SECTIONS[key];
  const view = document.getElementById('view');
  if (key === 'home') { view.innerHTML = home(); fillDay(view).catch(() => {}); fillDates(view).catch(() => {}); fillReminders(view).catch(() => {}); }
  else if (key === 'reminders') reminderScreen(view).catch(() => view.textContent = 'Could not open reminders. Close the app and try again.');
  else if (key === 'insights') insightScreen(view).catch(() => view.textContent = 'Could not open insights. Close the app and try again.');
  else if (key === 'learning') learningScreen(view).catch(() => view.textContent = 'Could not open learning. Close the app and try again.');
  else if (key === 'admin') adminScreen(view).catch(() => view.textContent = 'Could not open personal admin. Close the app and try again.');
  else if (key === 'career') careerScreen(view).catch(() => view.textContent = 'Could not open your career page. Close the app and try again.');
  else if (key === 'finance') financeScreen(view).catch(() => view.textContent = 'Could not open your finances. Close the app and try again.');
  else if (key === 'goals') goalScreen(view).catch(() => view.textContent = 'Could not open your goals. Close the app and try again.');
  else if (key === 'journal') journalScreen(view).catch(() => view.textContent = 'Could not open your journal. Close the app and try again.');
  else if (key === 'wellbeing') wellScreen(view).catch(() => view.textContent = 'Could not open wellbeing. Close the app and try again.');
  else if (key === 'habits') habitScreen(view).catch(() => view.textContent = 'Could not open your habits. Close the app and try again.');
  else if (key === 'plan') planScreen(view).catch(() => view.textContent = 'Could not open your plan. Close the app and try again.');
  else if (key === 'settings') settingsScreen(view).catch(() => view.textContent = 'Could not open your data. Close the app and try again.');
  else if (key === 'more') view.innerHTML = `<h1>More</h1><p class="note">Every other corner of your life.</p><div class="grid">${showing(MORE).map(card).join('')}</div>`;
  else view.innerHTML = `<header class="hero" style="background:var(${tint})"><span class="moon">${icon}</span><h1>${name}</h1><p>${about}</p></header><p class="card">This room is being prepared. It arrives in Phase ${phase}.</p>`;

  const current = MORE.includes(key) ? 'more' : key;
  document.getElementById('tabs').innerHTML = TABS.map(t =>
    `<a href="#${t}" ${t === current ? 'aria-current="page"' : ''}><b>${SECTIONS[t][1]}</b>${SECTIONS[t][0]}</a>`).join('');

  const snooze = view.querySelector('#snooze');
  if (snooze) snooze.onclick = async () => { await setPref('snooze', Date.now() + DAY); render(); };

  const button = view.querySelector('.install');
  if (button) button.onclick = async () => {
    await installEvent.prompt();
    installEvent = null;
    render();
  };
}

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (location.hash.slice(1) !== 'settings') render(); });
window.addEventListener('appinstalled', () => { installEvent = null; render(); });
loadPrefs()
  .catch(() => {}) // the app still opens if storage is blocked
  .then(() => { render(); navigator.storage?.persist?.(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
