// Gentle reminders. In-app cards while the app is open; Google Calendar or your clock when it is closed.
const REPEATS = { daily: 'Every day', weekly: 'Every week', once: 'Once' };
const reminderState = { edit: null };
const clock = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const notified = new Set();

function isQuiet(time) {
  const from = prefs.quietFrom, to = prefs.quietTo;
  if (!from || !to || from === to) return false;
  return from < to ? time >= from && time < to : time >= from || time < to; // second case runs overnight
}
function isDue(r, now) {
  const today = iso(now), time = clock(now);
  if (!r.on || r.dismissed === today || now.getTime() < (r.snooze || 0) || isQuiet(time) || time < r.time) return false;
  if (r.repeat === 'once') return r.date === today;
  if (r.repeat === 'weekly') return today >= r.date && new Date(r.date + 'T12:00').getDay() === now.getDay();
  return today >= r.date;
}
const getReminders = async () => (await DB.all('entries')).filter(e => e.type === 'reminder').sort((a, b) => a.time.localeCompare(b.time));

// Opens Google Calendar with the event filled in. Nothing is saved until you tap Save there.
function calendarLink(r, discreet) {
  const stamp = d => iso(d).replace(/-/g, '') + 'T' + clock(d).replace(':', '') + '00';
  const start = new Date(`${r.date}T${r.time}`);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: discreet ? 'My Life reminder' : r.text, dates: `${stamp(start)}/${stamp(new Date(start.getTime() + 15 * 60000))}`, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
  if (r.repeat !== 'once') q.set('recur', 'RRULE:FREQ=' + r.repeat.toUpperCase());
  return 'https://calendar.google.com/calendar/render?' + q;
}

async function fillReminders(view) {
  const due = (await getReminders()).filter(r => isDue(r, new Date()));
  const box = view.querySelector('#reminders');
  if (!box) return;
  box.innerHTML = due.map(r => `<section class="card note" data-due="${safe(r.id)}" style="--tint:var(--rose)"><h2>🔔 ${safe(r.text)}</h2><p>Whenever you are ready.</p><button class="btn" data-answer="ok">Okay</button> <button class="btn soft" data-answer="later">In an hour</button></section>`).join('');
  box.querySelectorAll('[data-answer]').forEach(b => b.onclick = async () => {
    const r = due.find(x => x.id === b.closest('[data-due]').dataset.due);
    await DB.put('entries', { ...r, ...(b.dataset.answer === 'ok' ? { dismissed: iso(new Date()) } : { snooze: Date.now() + 3600000 }) });
    await fillReminders(view);
  });
}

// Runs each half minute while the app is open.
async function checkReminders() {
  const view = document.getElementById('view');
  if (view.querySelector('#reminders')) await fillReminders(view);
  if (!prefs.notify || window.Notification?.permission !== 'granted') return;
  const now = new Date();
  for (const r of (await getReminders()).filter(x => isDue(x, now))) {
    const key = r.id + iso(now) + (r.snooze || '');
    if (notified.has(key)) continue;
    notified.add(key);
    (await navigator.serviceWorker.ready).showNotification('My Life', { body: prefs.discreet === false ? r.text : 'A gentle reminder is waiting.', icon: 'icon-192.png', tag: r.id });
  }
}
setInterval(() => checkReminders().catch(() => {}), 30000);

async function reminderScreen(view) {
  const list = await getReminders();
  if (location.hash !== '#reminders') return;
  const edit = list.find(r => r.id === reminderState.edit);
  const f = edit || { text: '', time: '09:00', repeat: 'daily', date: iso(new Date()) };
  const discreet = prefs.discreet !== false;
  const form = `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Edit reminder' : 'New reminder'}</h2>
    <label>Remind me to<input id="rText" maxlength="100" value="${safe(f.text)}"></label><label>Time<input type="time" id="rTime" value="${safe(f.time)}"></label>
    <label>Repeat<select id="rRepeat">${Object.entries(REPEATS).map(([v, l]) => `<option value="${v}" ${v === f.repeat ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Date (starting day)<input type="date" id="rStart" value="${safe(f.date)}"></label>
    <button class="btn" id="rSave">Save reminder</button> ${edit ? '<button class="btn soft" id="rCancel">Cancel</button>' : ''}</section>`;
  view.innerHTML = `<h1>Gentle reminders</h1><p class="note">In-app cards appear on Home while you use the app. For alerts when it is closed, add a reminder to Google Calendar or set your phone’s clock.</p><p id="msg" role="status"></p>
    ${edit ? form : ''}
    ${list.map(r => `<section class="card" data-id="${safe(r.id)}" style="--tint:var(${r.on ? '--mint' : '--lavender'})"><h2>${safe(r.time)} ${safe(r.text)}</h2><p>${REPEATS[r.repeat]}, from ${nice(r.date)} · ${r.on ? 'On' : 'Off'}</p>
      <button class="mini" data-act="toggle">Turn ${r.on ? 'off' : 'on'}</button><button class="mini" data-act="edit">Edit</button><button class="mini" data-act="delete">Delete</button>
      <p><a class="btn soft" href="${safe(calendarLink(r, discreet))}" target="_blank" rel="noopener noreferrer">Add to Google Calendar</a></p></section>`).join('') || '<p class="card">No reminders. Add only what would feel helpful.</p>'}
    ${edit ? '' : form}
    <section class="card" style="--tint:var(--champagne)"><h2>Comfort and privacy</h2>
      <label>Quiet from<input type="time" id="qFrom" value="${safe(prefs.quietFrom)}"></label><label>Quiet until<input type="time" id="qTo" value="${safe(prefs.quietTo)}"></label>
      <label class="row"><input type="checkbox" id="discreet" ${discreet ? 'checked' : ''}> Private wording in calendar and notifications</label>
      <label class="row"><input type="checkbox" id="notify" ${prefs.notify ? 'checked' : ''}> Phone notification while the app is running</label>
      <button class="btn" id="qSave">Save choices</button></section>
    <section class="card" style="--tint:var(--peri)"><h2>Using your phone’s clock</h2><p>Open Clock, tap Alarm, add the time and choose repeat days. Label it with something private.</p>
      <p>Calendar events and alarms are separate copies: change or delete them there too.</p></section>`;

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await reminderScreen(view); window.scrollTo(0, y); };
  const act = (el, fn) => el?.addEventListener('click', async () => { try { await fn(); } catch { say('That did not save. Please try again.'); } });
  act($('#rCancel'), async () => { reminderState.edit = null; await redraw(); });
  act($('#rSave'), async () => {
    const data = { text: $('#rText').value.trim(), time: $('#rTime').value, repeat: $('#rRepeat').value, date: $('#rStart').value };
    if (!data.text || !data.time || !data.date) return say('Add the words, a time and a date.');
    $('#rSave').disabled = true;
    await DB.put('entries', { ...(edit || { id: crypto.randomUUID(), type: 'reminder', on: true, created: Date.now() }), ...data, dismissed: '', snooze: 0 });
    reminderState.edit = null;
    await redraw();
  });
  act($('#qSave'), async () => {
    let notify = $('#notify').checked, note = 'Choices saved.';
    if (notify && (!window.Notification || await Notification.requestPermission() !== 'granted')) {
      notify = false;
      note = 'Choices saved. Notifications are blocked or unavailable, so they stay off.';
    }
    await setPref('quietFrom', $('#qFrom').value);
    await setPref('quietTo', $('#qTo').value);
    await setPref('discreet', $('#discreet').checked);
    await setPref('notify', notify);
    await reminderScreen(view);
    say(note);
  });
  view.querySelectorAll('[data-act]').forEach(b => act(b, async () => {
    const r = list.find(x => x.id === b.closest('[data-id]').dataset.id);
    if (b.dataset.act === 'edit') { reminderState.edit = r.id; await reminderScreen(view); return window.scrollTo(0, 0); }
    if (b.dataset.act === 'toggle') await DB.put('entries', { ...r, on: !r.on });
    else {
      if (b.textContent !== 'Tap again to delete') return void (b.textContent = 'Tap again to delete');
      await DB.remove('entries', r.id);
    }
    await redraw();
  }));
}
