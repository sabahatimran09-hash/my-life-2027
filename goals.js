// Growth and goals: gentle next steps, a wins jar and the things that light you up.
const AREAS = ['Self and rediscovery', 'Wellbeing', 'Learning', 'Career', 'Money', 'Home', 'Relationships', 'Faith', 'Joy and creativity'];
const goalState = { edit: null };

async function goalScreen(view) {
  const all = await DB.all('entries');
  if (location.hash !== '#goals') return;
  const byAge = type => all.filter(e => e.type === type).sort((a, b) => a.created - b.created);
  const goals = byAge('goal'), wins = byAge('win').reverse(), sparks = byAge('spark'), tasks = byAge('task');
  const edit = goals.find(g => g.id === goalState.edit);
  const f = edit || { title: '', area: AREAS[0], vision: '' };

  const step = (g, s) => {
    const linked = tasks.filter(t => t.stepId === s.id);
    const done = s.done || linked.some(t => t.done);
    const planned = linked.find(t => !t.done);
    return `<div class="task ${done ? 'done' : ''}" data-step="${safe(s.id)}"><label class="row"><input type="checkbox" data-act="tick" ${done ? 'checked' : ''}><span>${safe(s.text)}</span></label>
      ${done ? '' : planned ? `<p>In your planner: ${planned.date ? nice(planned.date) : 'Someday'}</p>` : g.paused ? '' : '<button class="mini" data-act="today">Add to today</button><button class="mini" data-act="tomorrow">Add to tomorrow</button>'}
      <button class="mini" data-act="removeStep">Remove step</button></div>`;
  };
  const card = g => `<section class="card goal" data-id="${safe(g.id)}" style="--tint:var(${g.done ? '--mint' : g.paused ? '--lavender' : '--champagne'})">
    <h2>${safe(g.title)}</h2><p>${safe(g.area)}${g.done ? ' · reached 🌟' : g.paused ? ' · paused' : ''}</p>
    ${g.vision ? `<p class="words">${safe(g.vision)}</p>` : ''}${g.steps.map(s => step(g, s)).join('')}
    ${g.done || g.paused ? '' : '<label>Next small step<input class="stepText" maxlength="120"></label><button class="mini" data-act="addStep">Add step</button>'}
    <p><button class="mini" data-act="edit">Change</button><button class="mini" data-act="pause">${g.paused ? 'Resume' : 'Pause'}</button><button class="mini" data-act="reach">${g.done ? 'Reopen' : 'I reached it'}</button><button class="mini" data-act="delete">Delete</button></p></section>`;

  const list = (items, type) => items.map(x => `<p class="row">${x.date ? `<b>${nice(x.date)}</b> ` : ''}${safe(x.text)} <button class="mini" data-remove="${safe(x.id)}" data-type="${type}">Remove</button></p>`).join('');
  const form = `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Change goal' : 'Plant a dream'}</h2>
    <label>Goal<input id="gTitle" maxlength="100" value="${safe(f.title)}"></label>
    <label>Life area<select id="gArea">${AREAS.map(a => `<option ${a === f.area ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
    <label>Vision note: why it matters, how it feels<textarea id="gVision" rows="3" maxlength="2000">${safe(f.vision)}</textarea></label>
    <button class="btn" id="gSave">${edit ? 'Save changes' : 'Add goal'}</button> ${edit ? '<button class="btn soft" id="gCancel">Cancel</button>' : ''}</section>`;

  const order = [...goals.filter(g => !g.done && !g.paused), ...goals.filter(g => g.paused && !g.done), ...goals.filter(g => g.done)];
  view.innerHTML = `<h1>Growth and goals</h1><p class="note">Goals may change as you do.</p><p id="msg" role="status"></p>
    ${edit ? form : ''}${order.map(card).join('') || '<p class="card">What would you love to grow? Start with one small dream.</p>'}${edit ? '' : form}
    <section class="card" style="--tint:var(--peach)"><h2>Wins jar 🫙</h2><p>Big or tiny, it counts.</p><label>Add a win<input id="winText" maxlength="200"></label><button class="btn" id="winAdd">Drop it in</button>${list(wins, 'win')}</section>
    <section class="card" style="--tint:var(--peri)"><h2>Things that light me up ✨</h2>${list(sparks, 'spark')}<label>Add something<input id="sparkText" maxlength="200"></label><button class="btn" id="sparkAdd">Add</button></section>`;

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await goalScreen(view); window.scrollTo(0, y); };
  const act = (el, event, fn) => el?.addEventListener(event, async () => {
    try { await fn(); } catch { say('That did not save. Please try again.'); }
  });
  const put = value => DB.put('entries', value);

  act($('#gSave'), 'click', async () => {
    const data = { title: $('#gTitle').value.trim(), area: $('#gArea').value, vision: $('#gVision').value.trim() };
    if (!data.title) return say('Give your goal a name first.');
    await put(edit ? { ...edit, ...data } : { id: crypto.randomUUID(), type: 'goal', steps: [], paused: false, done: false, created: Date.now(), ...data });
    goalState.edit = null;
    await redraw();
  });
  act($('#gCancel'), 'click', async () => { goalState.edit = null; await redraw(); });
  for (const [kind, button, input] of [['win', '#winAdd', '#winText'], ['spark', '#sparkAdd', '#sparkText']]) {
    act($(button), 'click', async () => {
      const text = $(input).value.trim();
      if (!text) return say('Write a few words first.');
      await put({ id: crypto.randomUUID(), type: kind, text, created: Date.now(), ...(kind === 'win' ? { date: iso(new Date()) } : {}) });
      await redraw();
    });
  }
  const confirmTap = b => b.textContent === 'Tap again to remove' || void (b.textContent = 'Tap again to remove');
  view.querySelectorAll('[data-remove]').forEach(b => act(b, 'click', async () => {
    if (!confirmTap(b)) return;
    await DB.remove('entries', b.dataset.remove);
    await redraw();
  }));
  view.querySelectorAll('.goal [data-act]').forEach(el => act(el, el.type === 'checkbox' ? 'change' : 'click', async () => {
    const g = goals.find(x => x.id === el.closest('.goal').dataset.id);
    const s = g.steps.find(x => x.id === el.closest('[data-step]')?.dataset.step);
    const what = el.dataset.act;
    const steps = change => put({ ...g, steps: change });
    if (what === 'edit') { goalState.edit = g.id; await goalScreen(view); return window.scrollTo(0, 0); }
    if (what === 'addStep') {
      const text = el.closest('.goal').querySelector('.stepText').value.trim();
      if (!text) return say('Write the step first.');
      await steps([...g.steps, { id: crypto.randomUUID(), text, done: false }]);
    } else if (what === 'tick') {
      await steps(g.steps.map(x => x === s ? { ...x, done: el.checked } : x));
      for (const t of tasks.filter(t => t.stepId === s.id)) await put({ ...t, done: el.checked });
    } else if (what === 'today' || what === 'tomorrow') {
      const today = iso(new Date());
      await put(newTask({ title: s.text, date: what === 'today' ? today : shift(today, 1), stepId: s.id }));
    } else if (what === 'removeStep') {
      if (!confirmTap(el)) return;
      await steps(g.steps.filter(x => x !== s)); // any planner task stays in your plan
    } else if (what === 'pause') await put({ ...g, paused: !g.paused });
    else if (what === 'reach') await put({ ...g, done: !g.done });
    else { if (!confirmTap(el)) return; await DB.remove('entries', g.id); }
    await redraw();
  }));
}
