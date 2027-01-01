// Career: clients and opportunities, projects, skills and achievements.
const STAGES = ['Lead', 'In conversation', 'Proposal sent', 'Active client', 'Completed', 'Paused'];
const STATUSES = ['Idea', 'In progress', 'Waiting', 'Finished'];
const SHELF = { skill: 'Skills', achievement: 'Achievements', portfolio: 'Portfolio notes' };
const careerState = { edit: null };

// Keeps one planner task per follow-up or deadline, so nothing is duplicated.
async function syncTask(id, title, date) {
  const old = (await DB.all('entries')).find(e => e.id === id);
  if (!date) return old && DB.remove('entries', id);
  const same = old && old.date === date && old.title === title;
  await DB.put('entries', old ? { ...old, title, date, done: same && old.done } : { ...newTask({ title, date }), id });
}

async function careerScreen(view) {
  const all = await DB.all('entries');
  if (location.hash !== '#career') return;
  const of = type => all.filter(e => e.type === type).sort((a, b) => a.created - b.created);
  const clients = of('client'), projects = of('project'), shelf = of('career'), goals = of('goal').filter(g => g.area === 'Career' && !g.done);
  const edit = [...clients, ...projects].find(x => x.id === careerState.edit);
  const taskOf = id => all.find(e => e.id === id);
  const opt = (value, chosen, label = value) => `<option value="${safe(value)}" ${value === chosen ? 'selected' : ''}>${safe(label)}</option>`;
  const when = (id, label) => { const t = taskOf(id); return t ? `<p>${label}: ${t.date ? nice(t.date) : 'Someday'} ${t.done ? '✓' : ''}</p>` : ''; };
  const buttons = x => `<button class="mini" data-act="edit">Edit</button><button class="mini" data-act="delete">Delete</button>`;
  const item = (x, body) => `<div class="task" data-id="${safe(x.id)}">${body}${x.note ? `<p class="words">${safe(x.note)}</p>` : ''}${buttons(x)}</div>`;

  const c = edit?.type === 'client' ? edit : { name: '', stage: 'Lead', service: '', note: '' };
  const p = edit?.type === 'project' ? edit : { title: '', client: '', status: 'Idea', note: '' };
  const dateOf = id => taskOf(id)?.date || '';
  const clientForm = `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Edit client' : 'Add a client or opportunity'}</h2>
    <label>Name<input id="cName" maxlength="80" value="${safe(c.name)}"></label>
    <label>Stage<select id="cStage">${STAGES.map(s => opt(s, c.stage)).join('')}</select></label>
    <label>Service or offer<input id="cService" maxlength="100" value="${safe(c.service)}"></label>
    <label>Follow up on (optional)<input type="date" id="cDate" value="${edit?.type === 'client' ? safe(dateOf('follow-' + c.id)) : ''}"></label>
    <label>Notes<textarea id="cNote" rows="3" maxlength="2000">${safe(c.note)}</textarea></label>
    <button class="btn" id="cSave">Save client</button> ${edit ? '<button class="btn soft" id="cancel">Cancel</button>' : ''}</section>`;
  const projectForm = `<section class="card" style="--tint:var(--champagne)"><h2>${edit ? 'Edit project' : 'Add a project'}</h2>
    <label>Project<input id="pTitle" maxlength="100" value="${safe(p.title)}"></label>
    <label>Client (optional)<select id="pClient">${opt('', p.client, 'My own project')}${clients.map(x => opt(x.id, p.client, x.name)).join('')}</select></label>
    <label>Status<select id="pStatus">${STATUSES.map(s => opt(s, p.status)).join('')}</select></label>
    <label>Deadline (optional)<input type="date" id="pDate" value="${edit?.type === 'project' ? safe(dateOf('due-' + p.id)) : ''}"></label>
    <label>Notes<textarea id="pNote" rows="3" maxlength="2000">${safe(p.note)}</textarea></label>
    <button class="btn" id="pSave">Save project</button> ${edit ? '<button class="btn soft" id="cancel">Cancel</button>' : ''}</section>`;

  view.innerHTML = `<h1>Career</h1><p class="note">Follow-ups and deadlines also appear in your planner.</p><p id="msg" role="status"></p>
    ${edit ? (edit.type === 'client' ? clientForm : projectForm) : ''}
    <section class="card" style="--tint:var(--peri)"><h2>Clients and opportunities</h2>${STAGES.map(s => {
      const list = clients.filter(x => x.stage === s);
      return list.length ? `<details ${['Completed', 'Paused'].includes(s) ? '' : 'open'}><summary><b>${s}</b> (${list.length})</summary>${list.map(x => item(x, `<p><b>${safe(x.name)}</b> ${safe(x.service)}</p>${when('follow-' + x.id, 'Follow up')}`)).join('')}</details>` : '';
    }).join('') || '<p>No one here yet.</p>'}</section>
    <section class="card" style="--tint:var(--mint)"><h2>Projects</h2>${projects.map(x => item(x, `<p><b>${safe(x.title)}</b><br>${safe(x.status)}, ${safe(clients.find(k => k.id === x.client)?.name || 'my own')}</p>${when('due-' + x.id, 'Deadline')}`)).join('') || '<p>No projects yet.</p>'}</section>
    ${edit ? '' : clientForm + projectForm}
    <section class="card" style="--tint:var(--lavender)"><h2>Career goals</h2>${goals.map(g => `<p>🌟 ${safe(g.title)}</p>`).join('') || '<p>Add a goal with the area “Career”.</p>'}<a class="btn soft" href="#goals">Open goals</a></section>
    <section class="card" style="--tint:var(--peach)"><h2>My career shelf</h2>${Object.entries(SHELF).map(([k, label]) => {
      const list = shelf.filter(x => x.kind === k);
      return list.length ? `<p><b>${label}</b></p>${list.map(x => `<p class="row"><span class="words">${safe(x.text)}</span><button class="mini" data-shelf="${safe(x.id)}">Remove</button></p>`).join('')}` : '';
    }).join('')}
      <label>Type<select id="sKind">${Object.entries(SHELF).map(([k, l]) => opt(k, 'skill', l)).join('')}</select></label>
      <label>Add something<textarea id="sText" rows="2" maxlength="1000"></textarea></label><button class="btn" id="sSave">Add</button></section>`;

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await careerScreen(view); window.scrollTo(0, y); };
  const act = (el, fn) => el?.addEventListener('click', async () => {
    try { await fn(); } catch { say('That did not save. Please try again.'); }
  });
  const put = value => DB.put('entries', value);
  const base = type => ({ id: crypto.randomUUID(), type, created: Date.now() });
  const sure = b => b.textContent === 'Tap again to remove' || void (b.textContent = 'Tap again to remove');
  const done = async () => { careerState.edit = null; await careerScreen(view); view.querySelector('#msg').textContent = 'Saved.'; window.scrollTo(0, 0); };

  act($('#cancel'), async () => { careerState.edit = null; await redraw(); });
  act($('#cSave'), async () => {
    const data = { name: $('#cName').value.trim(), stage: $('#cStage').value, service: $('#cService').value.trim(), note: $('#cNote').value.trim() };
    const date = $('#cDate').value;
    if (!data.name) return say('Add a name first.');
    $('#cSave').disabled = true;
    const item = { ...(edit || base('client')), ...data };
    await put(item);
    await syncTask('follow-' + item.id, 'Follow up: ' + item.name, date);
    await done();
  });
  act($('#pSave'), async () => {
    const data = { title: $('#pTitle').value.trim(), client: $('#pClient').value, status: $('#pStatus').value, note: $('#pNote').value.trim() };
    const date = $('#pDate').value;
    if (!data.title) return say('Give the project a name first.');
    $('#pSave').disabled = true;
    const item = { ...(edit || base('project')), ...data };
    await put(item);
    await syncTask('due-' + item.id, 'Deadline: ' + item.title, date);
    await done();
  });
  act($('#sSave'), async () => {
    const text = $('#sText').value.trim();
    if (!text) return say('Write something first.');
    await put({ ...base('career'), kind: $('#sKind').value, text });
    await redraw();
  });
  view.querySelectorAll('[data-shelf]').forEach(b => act(b, async () => { if (!sure(b)) return; await DB.remove('entries', b.dataset.shelf); await redraw(); }));
  view.querySelectorAll('[data-act]').forEach(b => act(b, async () => {
    const id = b.closest('[data-id]').dataset.id;
    if (b.dataset.act === 'edit') { careerState.edit = id; await careerScreen(view); return window.scrollTo(0, 0); }
    if (!sure(b)) return;
    await DB.remove('entries', id);
    await DB.remove('entries', 'follow-' + id);
    await DB.remove('entries', 'due-' + id);
    if (careerState.edit === id) careerState.edit = null;
    await redraw();
  }));
}
