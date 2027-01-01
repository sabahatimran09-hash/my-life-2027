// Guided and free journaling. Entries and your own prompts stay on this phone.
const PROMPTS = {
  'Free writing': ['What would you like to put down today?'],
  Gratitude: ['What small thing felt kind today?', 'Who or what made life a little easier lately?', 'What do you have now that you once hoped for?', 'What did your body help you do today?'],
  Rediscovery: ['What did you love doing before life got busy?', 'When did you last feel most like yourself?', 'What would you try if nobody was watching?', 'Which colours, sounds or places feel like you?'],
  Reflection: ['What went gently today?', 'What are you learning about yourself?', 'What would you like to leave behind this week?', 'What deserves more of your time?'],
  Dreams: ['Describe a lovely ordinary day a year from now.', 'What dream keeps coming back?', 'What is one tiny step toward something magical?'],
  'Busy mind': ['What is taking up the most room in your mind?', 'What is in your hands, and what is not?', 'What do you need right now?']
};
const journalState = { category: 'Gratitude', index: 0, edit: null, query: '' };

async function journalScreen(view) {
  const all = await DB.all('entries');
  const draft = (await DB.all('settings')).find(s => s.key === 'journalDraft')?.value;
  if (location.hash !== '#journal') return;
  const entries = all.filter(e => e.type === 'journal').sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const own = all.filter(e => e.type === 'prompt');
  const lists = { ...PROMPTS, ...(own.length ? { 'My prompts': own.map(p => p.text) } : {}) };
  const edit = entries.find(e => e.id === journalState.edit);
  // Restore unfinished writing after the app is closed.
  const f = draft && draft.editId === (edit?.id || null) ? draft : edit || { text: '' };
  if (draft && draft.editId === null && !edit && draft.text) Object.assign(journalState, { category: draft.category });
  if (!lists[journalState.category]) journalState.category = 'Gratitude';
  const prompts = lists[journalState.category];
  const prompt = edit ? edit.prompt : draft?.editId === null && draft.text ? draft.prompt : prompts[journalState.index % prompts.length];

  view.innerHTML = `<h1>Your journal</h1><p class="note">Write a line or a whole page. Both are enough.</p><p id="msg" role="status"></p>
    <section class="card" style="--tint:var(--blush)">
      ${edit ? '<h2>Edit entry</h2>' : `<label>What kind of writing?<select id="cat">${Object.keys(lists).map(k => `<option ${k === journalState.category ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`}
      <h2>${safe(prompt)}</h2>${edit ? '' : '<button class="mini" id="shuffle">Another prompt</button>'}
      <label>Your words<textarea id="text" rows="8" maxlength="20000">${safe(f.text)}</textarea></label>
      <label>Date<input type="date" id="jDate" value="${safe(f.date || iso(new Date()))}"></label>
      <button class="btn" id="jSave">${edit ? 'Save changes' : 'Save entry'}</button> ${edit ? '<button class="btn soft" id="jCancel">Cancel</button>' : ''}</section>
    <section class="card" style="--tint:var(--lavender)"><h2>Your pages</h2>
      <label>Search<input type="search" id="search" value="${safe(journalState.query)}"></label><div id="pages"></div></section>
    <section class="card" style="--tint:var(--champagne)"><h2>My own prompts</h2>
      ${own.map(p => `<p class="row">${safe(p.text)} <button class="mini" data-prompt="${safe(p.id)}">Remove</button></p>`).join('')}
      <label>New prompt<input id="newPrompt" maxlength="200"></label><button class="btn" id="addPrompt">Add prompt</button></section>`;

  const $ = s => view.querySelector(s);
  const redraw = () => journalScreen(view);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const act = (el, fn) => el?.addEventListener('click', async () => {
    try { await fn(el); } catch { say('That did not save. Your words are still on screen.'); }
  });
  const keep = () => setPref('journalDraft', { editId: edit?.id || null, category: journalState.category, prompt, text: $('#text').value, date: $('#jDate').value });
  const clear = () => setPref('journalDraft', null);

  function showPages() {
    const q = journalState.query.trim().toLowerCase();
    const found = entries.filter(e => !q || `${e.text} ${e.prompt} ${e.category}`.toLowerCase().includes(q));
    $('#pages').innerHTML = found.slice(0, 30).map(e => `<details data-id="${safe(e.id)}"><summary><b>${nice(e.date)} ${safe(e.date.slice(0, 4))}</b> ${safe(e.category)}: ${safe(e.text.slice(0, 50))}${e.text.length > 50 ? '…' : ''}</summary>
      <p><i>${safe(e.prompt)}</i></p><p class="words">${safe(e.text)}</p><button class="mini" data-act="edit">Edit</button><button class="mini" data-act="delete">Delete</button></details>`).join('')
      + (found.length > 30 ? '<p>Showing the newest 30. Search to find older pages.</p>' : found.length ? '' : `<p>${q ? 'No pages match that search.' : 'Your first page is waiting.'}</p>`);
    view.querySelectorAll('#pages [data-act]').forEach(b => act(b, async () => {
      const id = b.closest('details').dataset.id;
      if (b.dataset.act === 'edit') { await clear(); journalState.edit = id; await redraw(); return window.scrollTo(0, 0); }
      if (b.textContent !== 'Tap again to delete') return void (b.textContent = 'Tap again to delete');
      await DB.remove('entries', id);
      if (journalState.edit === id) journalState.edit = null;
      await redraw();
    }));
  }
  showPages();

  $('#search').oninput = e => { journalState.query = e.target.value; showPages(); };
  $('#text').oninput = $('#jDate').onchange = () => keep().catch(() => {});
  if ($('#cat')) $('#cat').onchange = async e => {
    Object.assign(journalState, { category: e.target.value, index: 0 });
    // Keep the words, but use the newly chosen prompt.
    await setPref('journalDraft', { editId: null, category: e.target.value, prompt: lists[e.target.value][0], text: $('#text').value, date: $('#jDate').value });
    await redraw();
  };
  act($('#shuffle'), async () => {
    journalState.index = (prompts.indexOf(prompt) + 1) % prompts.length;
    await setPref('journalDraft', { editId: null, category: journalState.category, prompt: prompts[journalState.index], text: $('#text').value, date: $('#jDate').value });
    await redraw();
  });
  act($('#jCancel'), async () => { await clear(); journalState.edit = null; await redraw(); });
  act($('#jSave'), async () => {
    const text = $('#text').value.trim();
    if (!text) return say('Write a few words first.');
    const date = $('#jDate').value || iso(new Date());
    await DB.put('entries', edit ? { ...edit, text, date } : { id: crypto.randomUUID(), type: 'journal', category: journalState.category, prompt, text, date, created: Date.now() });
    await clear();
    journalState.edit = null;
    await redraw();
    view.querySelector('#msg').textContent = 'Saved to your journal.';
    window.scrollTo(0, 0);
  });
  act($('#addPrompt'), async () => {
    const text = $('#newPrompt').value.trim();
    if (!text) return say('Type a prompt first.');
    await keep();
    await DB.put('entries', { id: crypto.randomUUID(), type: 'prompt', text });
    await redraw();
  });
  view.querySelectorAll('[data-prompt]').forEach(b => act(b, async () => { await keep(); await DB.remove('entries', b.dataset.prompt); await redraw(); }));
}
