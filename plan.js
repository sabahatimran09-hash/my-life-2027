// Daily and weekly planner. Tasks are saved as entries, so backups include them.
const planState = { mode: 'day', date: '', gentle: null, guide: false, edit: null };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shift = (day, n) => { const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
const nice = day => new Date(day + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
const getTasks = async () => (await DB.all('entries')).filter(e => e.type === 'task')
  .sort((a, b) => (a.start || '99').localeCompare(b.start || '99') || a.created - b.created);
const saveTask = t => DB.put('entries', t);
const newTask = data => ({ id: crypto.randomUUID(), type: 'task', title: '', date: '', start: '', end: '', top: false, essential: false, done: false, created: Date.now(), ...data });

async function planScreen(view) {
  const tasks = await getTasks();
  if (location.hash !== '#plan') return;
  const today = iso(new Date());
  const day = planState.date || today;
  const edit = tasks.find(t => t.id === planState.edit);
  const energy = (await getCheckin(today)).energy;
  // Low energy today turns on the gentle view, unless you have chosen otherwise.
  const gentle = planState.gentle ?? (energy === 'low' && day === today);
  const shown = list => gentle ? list.filter(t => t.essential) : list;

  const row = t => `<div class="task ${t.done ? 'done' : ''}" data-id="${safe(t.id)}">
    <label class="row"><input type="checkbox" data-act="done" ${t.done ? 'checked' : ''}><span>${t.start ? `<b>${safe(t.start)}${t.end ? '–' + safe(t.end) : ''}</b> ` : ''}${safe(t.title)}${t.essential ? ' 🤍' : ''}</span></label>
    <div>${t.date !== today ? '<button class="mini" data-act="today">Today</button>' : ''}<button class="mini" data-act="tomorrow">Tomorrow</button><button class="mini" data-act="someday">Someday</button><button class="mini" data-act="edit">Edit</button><button class="mini" data-act="delete">Delete</button></div></div>`;
  const box = (title, list, tint, empty = '') => list.length || empty ?
    `<section class="card" style="--tint:var(${tint})"><h2>${title}</h2>${list.map(row).join('') || `<p>${empty}</p>`}</section>` : '';

  let body;
  if (planState.mode === 'week') {
    const monday = shift(day, -((new Date(day + 'T12:00').getDay() + 6) % 7));
    body = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = shift(monday, i);
      const list = shown(tasks.filter(t => t.date === d));
      return `<section class="card" style="--tint:var(${d === today ? '--lavender' : '--blush'})"><h2>${nice(d)}</h2>
        ${list.map(t => `<p>${t.done ? '✓' : '○'} ${safe(t.start)} ${safe(t.title)}</p>`).join('') || '<p>Open space.</p>'}
        <button class="btn soft" data-day="${d}">Open day</button></section>`;
    }).join('');
  } else {
    const mine = shown(tasks.filter(t => t.date === day));
    const waiting = day === today ? shown(tasks.filter(t => t.date && t.date < today && !t.done)) : [];
    body = box('Top three', mine.filter(t => t.top), '--champagne', 'Choose up to three things that matter.')
      + box('Time blocks', mine.filter(t => !t.top && t.start), '--peri')
      + box('Any time', mine.filter(t => !t.top && !t.start), '--mint', 'Nothing else here. That is allowed.')
      + box('Waiting from earlier', waiting, '--peach')
      + box('Someday', shown(tasks.filter(t => !t.date)), '--lavender');
  }

  const f = edit || { title: '', date: day, start: '', end: '' };
  const form = planState.guide
    ? `<section class="card" style="--tint:var(--blush)"><h2>Let’s shape your day</h2>
      <label>How is your energy?<select id="energy"><option value="low">Low: essentials only</option><option value="mid" selected>Medium: a steady day</option><option value="high">High: room for more</option></select></label>
      <label>What matters most?<input class="pick" maxlength="120"></label><label>And second? (optional)<input class="pick" maxlength="120"></label><label>And third? (optional)<input class="pick" maxlength="120"></label>
      <label>Anything at a set time? (optional)<input id="fixed" maxlength="120"></label><label>What time?<input type="time" id="fixedTime"></label>
      <button class="btn" id="build">Add to my day</button> <button class="btn soft" id="cancel">Close</button></section>`
    : `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Edit task' : 'Add a task'}</h2>
      <label>What is it?<input id="title" maxlength="120" value="${safe(f.title)}"></label>
      <label>Day (clear it for Someday)<input type="date" id="date" value="${safe(f.date)}"></label>
      <div class="grid"><label>Starts<input type="time" id="start" value="${safe(f.start)}"></label><label>Ends<input type="time" id="end" value="${safe(f.end)}"></label></div>
      <label class="row"><input type="checkbox" id="top" ${f.top ? 'checked' : ''}> One of my top three</label>
      <label class="row"><input type="checkbox" id="essential" ${f.essential ? 'checked' : ''}> Essential, even on low energy 🤍</label>
      <button class="btn" id="add">${edit ? 'Save changes' : 'Add task'}</button> ${edit ? '<button class="btn soft" id="cancel">Cancel</button>' : ''}</section>`;

  view.innerHTML = `<h1>Your plan</h1>
    <p><button class="btn ${planState.mode === 'day' ? '' : 'soft'}" id="dayMode">Day</button> <button class="btn ${planState.mode === 'week' ? '' : 'soft'}" id="weekMode">Week</button> <button class="btn soft" id="guide">Guide me</button></p>
    <p class="note"><button class="mini" id="prev">Earlier</button><button class="mini" id="now">Today</button><button class="mini" id="next">Later</button></p>
    <h2>${planState.mode === 'day' ? nice(day) : 'Week of ' + nice(day)}</h2>
    <label class="row"><input type="checkbox" id="gentle" ${gentle ? 'checked' : ''}> Low-energy view: essentials only</label>
    <p class="note" id="msg" role="status"></p>${planState.guide || edit ? form + body : body + form}`;

  const $ = s => view.querySelector(s);
  const redraw = () => planScreen(view);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const topFull = (d, id) => d && tasks.filter(t => t.date === d && t.top && t.id !== id).length >= 3;
  const click = (s, fn) => $(s)?.addEventListener('click', async () => {
    try { await fn(); } catch { say('That did not save. Please try again.'); }
  });
  const go = change => { Object.assign(planState, change); redraw(); };

  click('#dayMode', () => go({ mode: 'day' }));
  click('#weekMode', () => go({ mode: 'week' }));
  click('#guide', () => go({ guide: true, edit: null }));
  click('#cancel', () => go({ guide: false, edit: null }));
  click('#prev', () => go({ date: shift(day, planState.mode === 'week' ? -7 : -1) }));
  click('#next', () => go({ date: shift(day, planState.mode === 'week' ? 7 : 1) }));
  click('#now', () => go({ date: '' }));
  $('#gentle').onchange = e => go({ gentle: e.target.checked });
  view.querySelectorAll('[data-day]').forEach(b => b.onclick = () => go({ mode: 'day', date: b.dataset.day }));

  click('#add', async () => {
    const data = { title: $('#title').value.trim(), date: $('#date').value, start: $('#start').value, end: $('#end').value, top: $('#top').checked, essential: $('#essential').checked };
    if (!data.title) return say('Give your task a name first.');
    if (data.end && (!data.start || data.end <= data.start)) return say('The end time needs to be after a start time.');
    if (data.top && topFull(data.date, edit?.id)) return say('That day already has three top things. Untick “top three” to add this one.');
    await saveTask(edit ? { ...edit, ...data } : newTask(data));
    planState.edit = null;
    await redraw();
  });
  click('#build', async () => {
    const energy = $('#energy').value;
    const picks = [...view.querySelectorAll('.pick')].map(i => i.value.trim()).filter(Boolean);
    const fixed = $('#fixed').value.trim();
    if (!picks.length && !fixed) return say('Add at least one thing.');
    let room = 3 - tasks.filter(t => t.date === day && t.top).length;
    for (const title of picks) await saveTask(newTask({ title, date: day, top: room-- > 0, essential: energy === 'low' }));
    if (fixed) await saveTask(newTask({ title: fixed, date: day, start: $('#fixedTime').value, essential: true }));
    Object.assign(planState, { guide: false, mode: 'day', gentle: energy === 'low' });
    await redraw();
  });

  view.querySelectorAll('.task [data-act]').forEach(el => el.addEventListener(el.type === 'checkbox' ? 'change' : 'click', async () => {
    const t = tasks.find(x => x.id === el.closest('.task').dataset.id);
    const act = el.dataset.act;
    if (act === 'edit') return go({ edit: t.id, guide: false });
    if (act === 'delete') {
      if (el.textContent !== 'Tap again to delete') return void (el.textContent = 'Tap again to delete');
      await DB.remove('entries', t.id);
    } else if (act === 'done') await saveTask({ ...t, done: el.checked });
    else {
      const date = act === 'today' ? today : act === 'tomorrow' ? shift(today, 1) : '';
      await saveTask({ ...t, date, top: t.top && !topFull(date, t.id) });
    }
    await redraw();
  }));
  if (edit) $('#title').scrollIntoView({ block: 'center' });
}

// Small "today" card for the Home screen.
async function fillToday(view) {
  const list = (await getTasks()).filter(t => t.date === iso(new Date()) && t.top);
  const box = view.querySelector('#today');
  if (box && list.length) box.innerHTML = `<a class="card wide note" href="#plan" style="--tint:var(--peri)"><h2>Today’s top things</h2>${list.map(t => `<p>${t.done ? '✓' : '○'} ${safe(t.title)}</p>`).join('')}</a>`;
}
