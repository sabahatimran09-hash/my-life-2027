// Gentle habits: no streaks, no scores. Saved as entries, so backups include them.
const habitState = { date: '', edit: null };
const ICONS = ['🌱', '💧', '📖', '🚶‍♀️', '🧘‍♀️', '🌙', '☀️', '🤲', '✍️', '🥗', '💗', '✨'];
const TINTS = { blush: 'Blush', lavender: 'Lavender', champagne: 'Champagne', mint: 'Mint', rose: 'Rose', peri: 'Periwinkle', peach: 'Peach' };
const WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const MARKS = { full: '●', tiny: '◐', rest: '☾' };
const getHabits = async () => (await DB.all('entries')).filter(e => e.type === 'habit').sort((a, b) => a.created - b.created);
const dueOn = (h, day) => !h.paused && (h.freq !== 'days' || h.days.includes(new Date(day + 'T12:00').getDay()));
const thisWeek = (h, day) => {
  const monday = shift(day, -((new Date(day + 'T12:00').getDay() + 6) % 7));
  return [0, 1, 2, 3, 4, 5, 6].filter(i => ['full', 'tiny'].includes(h.log[shift(monday, i)])).length;
};

async function habitScreen(view) {
  const habits = await getHabits();
  if (location.hash !== '#habits') return;
  const today = iso(new Date());
  const day = habitState.date || today;
  const edit = habits.find(h => h.id === habitState.edit);

  const card = h => {
    const mark = h.log[day];
    const choice = (value, label) => `<button class="mini ${mark === value ? 'on' : ''}" data-mark="${value}" aria-pressed="${mark === value}">${label}</button>`;
    return `<section class="card habit" data-id="${safe(h.id)}" style="--tint:var(--${Object.hasOwn(TINTS, h.color) ? h.color : 'mint'})">
      <h2>${safe(h.icon)} ${safe(h.name)}</h2>
      ${h.tiny ? `<p>Tiny version: ${safe(h.tiny)}</p>` : ''}
      ${h.freq === 'weekly' ? `<p>${thisWeek(h, day)} this week, aiming for ${Number(h.times)}</p>` : ''}
      ${h.paused ? '<p>Paused. It will wait for you.</p>' : `<p>${choice('full', 'Done')}${h.tiny ? choice('tiny', 'Tiny done') : ''}${choice('rest', 'Rest day')}</p>`}
      <p class="dots" aria-label="Last 14 days">${Array.from({ length: 14 }, (_, i) => { const d = shift(day, i - 13); return `<span title="${nice(d)}">${MARKS[h.log[d]] || '·'}</span>`; }).join('')}</p>
      <button class="mini" data-act="edit">Edit</button><button class="mini" data-act="pause">${h.paused ? 'Resume' : 'Pause'}</button><button class="mini" data-act="delete">Delete</button></section>`;
  };

  const due = habits.filter(h => dueOn(h, day));
  const later = habits.filter(h => !h.paused && !dueOn(h, day));
  const paused = habits.filter(h => h.paused);
  const f = edit || { name: '', icon: '🌱', color: 'mint', tiny: '', freq: 'daily', days: [], times: 3 };
  const option = (value, label, chosen) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${label}</option>`;
  const form = `<section class="card" id="form" style="--tint:var(--blush)"><h2>${edit ? 'Edit habit' : 'Plant a new habit'}</h2>
    <label>Habit<input id="hName" maxlength="60" value="${safe(f.name)}"></label>
    <label>Tiny version for hard days (optional)<input id="hTiny" maxlength="80" value="${safe(f.tiny)}"></label>
    <label>Icon<select id="hIcon">${ICONS.map(i => option(i, i, f.icon)).join('')}</select></label>
    <label>Colour<select id="hColor">${Object.entries(TINTS).map(([v, l]) => option(v, l, f.color)).join('')}</select></label>
    <label>How often?<select id="hFreq">${option('daily', 'Every day', f.freq)}${option('days', 'Certain days', f.freq)}${option('weekly', 'Some times a week', f.freq)}</select></label>
    <div id="daysBox">${WEEK.map(([n, l]) => `<label class="inline"><input type="checkbox" class="hDay" value="${n}" ${f.days.includes(n) ? 'checked' : ''}> ${l}</label>`).join('')}</div>
    <label id="timesBox">Times a week<input type="number" id="hTimes" min="1" max="7" value="${Number(f.times)}"></label>
    <button class="btn" id="hSave">${edit ? 'Save changes' : 'Add habit'}</button> ${edit ? '<button class="btn soft" id="hCancel">Cancel</button>' : ''}</section>`;

  view.innerHTML = `<h1>Your habits</h1>
    <p class="note"><button class="mini" id="prev">Earlier</button><button class="mini" id="now">Today</button>${day < today ? '<button class="mini" id="next">Later</button>' : ''}</p>
    <h2>${nice(day)}</h2><p>● done ◐ tiny ☾ rest</p><p class="note" id="msg" role="status"></p>
    ${edit ? form : ''}
    ${due.map(card).join('') || `<p class="card">${habits.length ? 'Nothing is planned for this day. Enjoy the space.' : 'Start with one small habit you would enjoy.'}</p>`}
    ${later.length ? `<h2>Other days</h2>${later.map(card).join('')}` : ''}
    ${paused.length ? `<h2>Paused</h2>${paused.map(card).join('')}` : ''}
    ${edit ? '' : form}`;

  const $ = s => view.querySelector(s);
  const redraw = () => habitScreen(view);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const act = (el, event, fn) => el?.addEventListener(event, async () => {
    try { await fn(); } catch { say('That did not save. Please try again.'); }
  });
  const showFreq = () => { $('#daysBox').hidden = $('#hFreq').value !== 'days'; $('#timesBox').hidden = $('#hFreq').value !== 'weekly'; };
  showFreq();
  $('#hFreq').onchange = showFreq;
  act($('#prev'), 'click', () => { habitState.date = shift(day, -1); return redraw(); });
  act($('#next'), 'click', () => { habitState.date = shift(day, 1); return redraw(); });
  act($('#now'), 'click', () => { habitState.date = ''; return redraw(); });
  act($('#hCancel'), 'click', () => { habitState.edit = null; return redraw(); });
  act($('#hSave'), 'click', async () => {
    const data = { name: $('#hName').value.trim(), tiny: $('#hTiny').value.trim(), icon: $('#hIcon').value, color: $('#hColor').value, freq: $('#hFreq').value,
      days: [...view.querySelectorAll('.hDay:checked')].map(i => Number(i.value)), times: Math.min(7, Math.max(1, Math.round(Number($('#hTimes').value)) || 1)) };
    if (!data.name) return say('Give your habit a name first.');
    if (data.freq === 'days' && !data.days.length) return say('Choose at least one day.');
    await DB.put('entries', edit ? { ...edit, ...data } : { id: crypto.randomUUID(), type: 'habit', paused: false, log: {}, created: Date.now(), ...data });
    habitState.edit = null;
    await redraw();
  });
  view.querySelectorAll('.habit button').forEach(b => act(b, 'click', async () => {
    const h = habits.find(x => x.id === b.closest('.habit').dataset.id);
    const { mark, act: what } = b.dataset;
    if (mark) {
      const log = { ...h.log };
      if (log[day] === mark) delete log[day]; else log[day] = mark;
      await DB.put('entries', { ...h, log });
    } else if (what === 'edit') habitState.edit = h.id;
    else if (what === 'pause') await DB.put('entries', { ...h, paused: !h.paused });
    else {
      if (b.textContent !== 'Tap again to delete') return void (b.textContent = 'Tap again to delete');
      await DB.remove('entries', h.id);
    }
    const y = window.scrollY;
    await redraw();
    window.scrollTo(0, what === 'edit' ? 0 : y);
  }));
}
