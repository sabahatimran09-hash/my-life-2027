// Check-ins, self-care and the adaptive Home day. A reflection tool, not medical care.
const MOODS = [['😔', 'Heavy'], ['😕', 'Unsettled'], ['😌', 'Okay'], ['🙂', 'Good'], ['🥰', 'Bright']];
const ENERGY = { low: 'Low', mid: 'Medium', high: 'High' };
const IDEAS = ['Step outside and look at the sky.', 'Make your favourite warm drink.', 'Play one song you love.', 'Wear something that makes you smile.'];
const wellState = { date: '' };
const entriesOf = async type => (await DB.all('entries')).filter(e => e.type === type);
const getCheckin = async day => (await entriesOf('checkin')).find(c => c.date === day) || { id: 'checkin-' + day, type: 'checkin', date: day };

function checkinButtons(c) {
  const b = (key, value, label) => `<button class="mini ${c[key] === value ? 'on' : ''}" data-check="${key}" data-value="${value}" aria-pressed="${c[key] === value}">${label}</button>`;
  return `<p>Mood</p><p>${MOODS.map(([face, word]) => b('mood', word, face + ' ' + word)).join('')}</p>
    <p>Energy</p><p>${Object.entries(ENERGY).map(([v, l]) => b('energy', v, l)).join('')}</p>`;
}
function wireCheckin(view, c, after) {
  view.querySelectorAll('[data-check]').forEach(b => b.onclick = async () => {
    const { check, value } = b.dataset;
    const fresh = await getCheckin(c.date);
    await DB.put('entries', { ...fresh, [check]: fresh[check] === value ? '' : value });
    if (check === 'energy') planState.gentle = null;
    const y = window.scrollY;
    await after();
    window.scrollTo(0, y);
  });
}

// Home: the suggested day changes with today's energy.
async function fillDay(view) {
  const today = iso(new Date());
  const [c, tasks, habits, care] = await Promise.all([getCheckin(today), getTasks(), getHabits(), entriesOf('care')]);
  const box = view.querySelector('#today');
  if (!box) return;
  const mine = tasks.filter(t => t.date === today);
  let list = mine.filter(t => t.top);
  let words = 'Check in above, or simply start with what matters.';
  if (c.energy === 'low') {
    list = mine.filter(t => t.essential);
    if (!list.length) list = mine.filter(t => t.top && !t.done).slice(0, 1);
    words = 'A soft day. Essentials only, and tiny versions are plenty.';
  } else if (c.energy === 'mid') words = 'A steady day: your top things and your habits.';
  else if (c.energy === 'high') {
    list = [...list, ...mine.filter(t => !t.top)];
    words = 'There is room today, if you would like to use it.';
  }
  const due = habits.filter(h => dueOn(h, today));
  const ideas = care.length ? care.map(x => x.text) : IDEAS;
  const habitRow = h => {
    const mark = h.log[today];
    const value = c.energy === 'low' && h.tiny ? 'tiny' : 'full';
    return `<p>${safe(h.icon)} ${safe(c.energy === 'low' && h.tiny ? h.tiny : h.name)} ${mark ? `<b>${MARKS[mark]}</b>` : `<button class="mini" data-habit="${safe(h.id)}" data-mark="${value}">Done</button>`}</p>`;
  };
  box.innerHTML = `<section class="card note" style="--tint:var(--blush)"><h2>How are you today?</h2>${checkinButtons(c)}</section>
    <section class="card note" style="--tint:var(--peri)"><h2>Your suggested day</h2><p>${words}</p>
      ${list.map(t => `<p>${t.done ? '✓' : '○'} ${safe(t.start)} ${safe(t.title)}</p>`).join('') || '<p>No tasks chosen for this. That is allowed.</p>'}
      ${due.map(habitRow).join('')}
      <a class="btn" href="#plan">Add a task</a> <a class="btn soft" href="#habits">Habits</a></section>
    <section class="card note" style="--tint:var(--mint)"><h2>A small joy</h2><p>${safe(ideas[Math.floor(Date.now() / 86400000) % ideas.length])}</p></section>`;
  wireCheckin(box, c, () => fillDay(view));
  box.querySelectorAll('[data-habit]').forEach(b => b.onclick = async () => {
    const h = (await getHabits()).find(x => x.id === b.dataset.habit);
    await DB.put('entries', { ...h, log: { ...h.log, [today]: b.dataset.mark } });
    await fillDay(view);
  });
}

async function wellScreen(view) {
  const today = iso(new Date());
  const day = wellState.date || today;
  const [c, all, care] = await Promise.all([getCheckin(day), entriesOf('checkin'), entriesOf('care')]);
  if (location.hash !== '#wellbeing') return;
  const recent = Array.from({ length: 14 }, (_, i) => shift(today, -i)).map(d => all.find(x => x.date === d)).filter(x => x && (x.mood || x.energy || x.sleep || x.water || x.move || x.note));
  const slept = recent.filter(x => x.sleep);
  const number = (id, label, value, max, step) => `<label>${label}<input type="number" inputmode="decimal" id="${id}" min="0" max="${max}" step="${step}" value="${safe(value)}"></label>`;
  view.innerHTML = `<h1>Wellbeing</h1><p class="note">For noticing, not judging. Everything is optional. This is not medical or mental health care.</p>
    <p><button class="mini" id="prev">Earlier</button><button class="mini" id="now">Today</button>${day < today ? '<button class="mini" id="next">Later</button>' : ''}</p>
    <section class="card" style="--tint:var(--blush)"><h2>${nice(day)}</h2>${checkinButtons(c)}
      ${number('sleep', 'Sleep (hours)', c.sleep, 24, 0.5)}${number('water', 'Water (glasses)', c.water, 40, 1)}${number('move', 'Movement (minutes)', c.move, 1440, 1)}
      <label>Private note<textarea id="wNote" rows="3" maxlength="2000">${safe(c.note)}</textarea></label>
      <button class="btn" id="wSave">Save</button><p id="msg" role="status"></p></section>
    <section class="card" style="--tint:var(--lavender)"><h2>Last 14 days</h2>
      ${slept.length ? `<p>Average sleep on days you recorded it: ${(slept.reduce((s, x) => s + Number(x.sleep), 0) / slept.length).toFixed(1)} hours</p>` : ''}
      ${recent.map(x => `<p><b>${nice(x.date)}</b><br>${safe([x.mood, x.energy && ENERGY[x.energy] + ' energy', x.sleep && x.sleep + ' h sleep', x.water && x.water + ' glasses', x.move && x.move + ' min movement'].filter(Boolean).join(', ') || 'Note only')}</p>`).join('') || '<p>Your check-ins will gather here.</p>'}</section>
    <section class="card" style="--tint:var(--champagne)"><h2>My self-care menu</h2><p>Things that help you feel like yourself. One appears on Home each day.</p>
      ${care.map(x => `<p class="row">${safe(x.text)} <button class="mini" data-care="${safe(x.id)}">Remove</button></p>`).join('')}
      <label>Add something<input id="careText" maxlength="120"></label><button class="btn" id="careAdd">Add</button></section>`;
  const $ = s => view.querySelector(s);
  const redraw = () => wellScreen(view);
  const go = date => { wellState.date = date; redraw(); };
  $('#prev').onclick = () => go(shift(day, -1));
  $('#now').onclick = () => go('');
  if ($('#next')) $('#next').onclick = () => go(shift(day, 1));
  // Keep typed details when a mood or energy button redraws the screen.
  const saveDetails = async () => DB.put('entries', { ...await getCheckin(day), sleep: $('#sleep').value, water: $('#water').value, move: $('#move').value, note: $('#wNote').value.trim() });
  wireCheckin(view, c, redraw);
  view.querySelectorAll('[data-check]').forEach(b => { const tap = b.onclick; b.onclick = async () => { await saveDetails(); await tap(); }; });
  $('#wSave').onclick = async () => {
    try {
      if (['sleep', 'water', 'move'].some(id => !$('#' + id).checkValidity())) return void ($('#msg').textContent = 'Please check the numbers.');
      await saveDetails();
      await redraw();
      view.querySelector('#msg').textContent = 'Saved.';
    } catch { $('#msg').textContent = 'That did not save. Please try again.'; }
  };
  $('#careAdd').onclick = async () => {
    const text = $('#careText').value.trim();
    if (!text) return;
    await saveDetails();
    await DB.put('entries', { id: crypto.randomUUID(), type: 'care', text });
    await redraw();
  };
  view.querySelectorAll('[data-care]').forEach(b => b.onclick = async () => { await saveDetails(); await DB.remove('entries', b.dataset.care); await redraw(); });
}
