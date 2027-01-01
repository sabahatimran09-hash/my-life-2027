// Personal administration: dates and bills, checklists and household notes.
const DATE_KINDS = ['Bill', 'Renewal', 'Important date', 'Appointment'];
const adminState = { edit: null };
// Moves a repeating date forward, keeping its usual day (31st becomes the month's last day).
function nextDate(item) {
  const [y, m] = item.date.split('-').map(Number);
  const first = new Date(y, m - 1 + (item.repeat === 'yearly' ? 12 : 1), 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(item.anchor, last));
  return iso(first);
}
const openDates = all => all.filter(e => e.type === 'date' && !e.done).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
const dateLine = d => `<b>${safe(d.title)}</b> (${safe(d.kind)})<br>${nice(d.date)} ${safe(d.date.slice(0, 4))} ${safe(d.time)}`;

async function fillDates(view) {
  const list = openDates(await DB.all('entries')).filter(d => d.date <= shift(iso(new Date()), 30));
  const box = view.querySelector('#dates');
  if (box && list.length) box.innerHTML = `<a class="card wide note" href="#admin" style="--tint:var(--peach)"><h2>Coming up</h2>${list.slice(0, 5).map(d => `<p>${dateLine(d)}</p>`).join('')}${list.length > 5 ? `<p>And ${list.length - 5} more.</p>` : ''}</a>`;
}

async function adminScreen(view) {
  const all = await DB.all('entries');
  if (location.hash !== '#admin') return;
  const of = type => all.filter(e => e.type === type).sort((a, b) => a.created - b.created);
  const dates = openDates(all), finished = of('date').filter(d => d.done), lists = of('list'), notes = of('homenote');
  const edit = all.find(x => x.id === adminState.edit);
  const d = edit?.type === 'date' ? edit : { title: '', kind: 'Bill', date: '', time: '', repeat: 'none', note: '' };
  const n = edit?.type === 'homenote' ? edit : { title: '', text: '' };
  const opt = (v, l, chosen) => `<option value="${v}" ${v === chosen ? 'selected' : ''}>${l}</option>`;
  const remove = '<button class="mini" data-act="delete">Delete</button>';
  const row = x => `<div class="task" data-id="${safe(x.id)}"><p>${dateLine(x)}</p>${x.note ? `<p class="words">${safe(x.note)}</p>` : ''}
    <button class="mini" data-act="done">${x.done ? 'Reopen' : x.kind === 'Bill' ? 'Paid' : 'Done'}</button><button class="mini" data-act="edit">Edit</button>${remove}</div>`;
  const dateForm = `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Edit date' : 'Add a date or bill'}</h2>
    <label>Title<input id="dTitle" maxlength="100" value="${safe(d.title)}"></label>
    <label>Type<select id="dKind">${DATE_KINDS.map(k => opt(k, k, d.kind)).join('')}</select></label>
    <label>Date<input type="date" id="dDate" value="${safe(d.date)}"></label><label>Time (optional)<input type="time" id="dTime" value="${safe(d.time)}"></label>
    <label>Repeats<select id="dRepeat">${opt('none', 'No', d.repeat)}${opt('monthly', 'Every month', d.repeat)}${opt('yearly', 'Every year', d.repeat)}</select></label>
    <label>Note (optional)<input id="dNote" maxlength="200" value="${safe(d.note)}"></label>
    <button class="btn" id="dSave">Save date</button> ${edit ? '<button class="btn soft" id="cancel">Cancel</button>' : ''}</section>`;
  const noteForm = `<section class="card" style="--tint:var(--champagne)"><h2>${edit ? 'Edit note' : 'Add a household or document note'}</h2>
    <label>Title, such as Where the passport is kept<input id="nTitle" maxlength="100" value="${safe(n.title)}"></label>
    <label>Note<textarea id="nText" rows="3" maxlength="3000">${safe(n.text)}</textarea></label>
    <button class="btn" id="nSave">Save note</button> ${edit ? '<button class="btn soft" id="cancel">Cancel</button>' : ''}</section>`;

  view.innerHTML = `<h1>Personal admin</h1><p class="note">Never type passwords, card numbers or ID numbers here.</p><p id="msg" role="status"></p>
    ${edit?.type === 'date' ? dateForm : edit?.type === 'homenote' ? noteForm : ''}
    <section class="card" style="--tint:var(--peach)"><h2>Dates and bills</h2>${dates.map(row).join('') || '<p>Nothing waiting. Lovely.</p>'}
      ${finished.length ? `<details><summary>Done (${finished.length})</summary>${finished.map(row).join('')}</details>` : ''}</section>
    ${edit ? '' : dateForm}
    <section class="card" style="--tint:var(--mint)"><h2>Checklists</h2>${lists.map(l => `<div class="task" data-id="${safe(l.id)}"><p><b>${safe(l.title)}</b></p>
      ${l.items.map(i => `<label class="row"><input type="checkbox" data-tick="${safe(i.id)}" ${i.done ? 'checked' : ''}><span>${safe(i.text)}</span></label>`).join('')}
      <label>New item<input class="itemText" maxlength="120"></label><button class="mini" data-act="item">Add item</button><button class="mini" data-act="reset">Untick all</button>${remove}</div>`).join('')}
      <label>New checklist<input id="listName" maxlength="80"></label><button class="btn" id="listAdd">Create</button></section>
    <section class="card" style="--tint:var(--peri)"><h2>Household and documents</h2>${notes.map(x => `<div class="task" data-id="${safe(x.id)}"><p><b>${safe(x.title)}</b></p><p class="words">${safe(x.text)}</p><button class="mini" data-act="edit">Edit</button>${remove}</div>`).join('') || '<p>No notes yet.</p>'}</section>
    ${edit ? '' : noteForm}`;

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await adminScreen(view); window.scrollTo(0, y); };
  const act = (el, event, fn) => el?.addEventListener(event, async () => { try { await fn(); } catch { say('That did not save. Please try again.'); } });
  const put = value => DB.put('entries', value);
  const base = type => ({ id: crypto.randomUUID(), type, created: Date.now() });
  const save = async value => { await put(value); adminState.edit = null; await redraw(); };

  act($('#cancel'), 'click', async () => { adminState.edit = null; await redraw(); });
  act($('#dSave'), 'click', async () => {
    const data = { title: $('#dTitle').value.trim(), kind: $('#dKind').value, date: $('#dDate').value, time: $('#dTime').value, repeat: $('#dRepeat').value, note: $('#dNote').value.trim() };
    if (!data.title || !data.date) return say('Add a title and a date.');
    $('#dSave').disabled = true;
    // Keep the usual day unless the date itself was changed.
    const anchor = edit && edit.date === data.date ? edit.anchor : Number(data.date.slice(8));
    await save({ ...(edit || base('date')), done: false, ...data, anchor });
  });
  act($('#nSave'), 'click', async () => {
    const data = { title: $('#nTitle').value.trim(), text: $('#nText').value.trim() };
    if (!data.title) return say('Give the note a title.');
    $('#nSave').disabled = true;
    await save({ ...(edit || base('homenote')), ...data });
  });
  act($('#listAdd'), 'click', async () => {
    const title = $('#listName').value.trim();
    if (!title) return say('Name your checklist.');
    await save({ ...base('list'), title, items: [] });
  });
  view.querySelectorAll('[data-tick]').forEach(box => act(box, 'change', async () => {
    const l = (await DB.all('entries')).find(x => x.id === box.closest('[data-id]').dataset.id);
    await put({ ...l, items: l.items.map(i => i.id === box.dataset.tick ? { ...i, done: box.checked } : i) });
  }));
  view.querySelectorAll('[data-act]').forEach(b => act(b, 'click', async () => {
    const id = b.closest('[data-id]').dataset.id, what = b.dataset.act;
    const x = (await DB.all('entries')).find(e => e.id === id);
    if (what === 'edit') { adminState.edit = id; await adminScreen(view); return window.scrollTo(0, 0); }
    if (what === 'done') {
      b.disabled = true;
      await put(x.done || x.repeat === 'none' ? { ...x, done: !x.done } : { ...x, date: nextDate(x) });
    } else if (what === 'item') {
      const text = b.closest('[data-id]').querySelector('.itemText').value.trim();
      if (!text) return say('Write the item first.');
      await put({ ...x, items: [...x.items, { id: crypto.randomUUID(), text, done: false }] });
    } else if (what === 'reset') await put({ ...x, items: x.items.map(i => ({ ...i, done: false })) });
    else {
      if (b.textContent !== 'Tap again to delete') return void (b.textContent = 'Tap again to delete');
      await DB.remove('entries', id);
    }
    await redraw();
  }));
}
