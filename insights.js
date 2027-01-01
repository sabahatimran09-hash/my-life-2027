// Reflections and patterns, worked out on this phone. No scores, no ranking.
const QUESTIONS = { week: ['What felt good this week?', 'What was heavy, and what helped?', 'What would you like next week to feel like?'], month: ['What are you glad happened this month?', 'What did you learn about yourself?', 'What will you carry forward or let go?'] };
const insightState = { period: 'week' };

async function insightScreen(view) {
  const all = await DB.all('entries');
  if (location.hash !== '#insights') return;
  const period = insightState.period, today = iso(new Date());
  const from = shift(today, period === 'week' ? -6 : -29);
  const within = d => d >= from && d <= today;
  const of = type => all.filter(e => e.type === type);
  const checkins = of('checkin').filter(c => within(c.date));
  const habits = of('habit');
  const marks = day => habits.filter(h => ['full', 'tiny'].includes(h.log[day])).length;
  const days = Array.from({ length: period === 'week' ? 7 : 30 }, (_, i) => shift(from, i));
  const average = list => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1);
  const key = period + '-' + (period === 'week' ? shift(today, -((new Date().getDay() + 6) % 7)) : today.slice(0, 7));
  const saved = of('reflection').find(r => r.id === key);

  // A pattern is shown only with at least three days on each side.
  const compare = (label, value) => {
    const side = level => checkins.filter(c => c.energy === level).map(value).filter(v => v !== null);
    const low = side('low'), high = side('high');
    return low.length >= 3 && high.length >= 3 ? `<p>${label}: ${average(high)} on high-energy days, ${average(low)} on low-energy days.</p>` : '';
  };
  const patterns = compare('Average hours of sleep', c => c.sleep ? Number(c.sleep) : null) + compare('Habits done per day', c => marks(c.date));

  const facts = [
    ['Tasks completed (by planned day)', of('task').filter(t => t.done && within(t.date)).length],
    ['Habit moments', days.reduce((s, d) => s + marks(d), 0)],
    ['Journal pages', of('journal').filter(j => within(j.date)).length],
    ['Wins in the jar', of('win').filter(w => within(w.date)).length],
    ['Check-in days', checkins.filter(c => c.mood || c.energy).length]
  ];
  const moods = {};
  checkins.filter(c => c.mood).forEach(c => moods[c.mood] = (moods[c.mood] || 0) + 1);

  view.innerHTML = `<h1>Insights</h1><p class="note">A gentle look back. Quiet weeks are part of life.</p><p id="msg" role="status"></p>
    <p><button class="btn ${period === 'week' ? '' : 'soft'}" data-period="week">Last 7 days</button> <button class="btn ${period === 'month' ? '' : 'soft'}" data-period="month">Last 30 days</button></p>
    <section class="card" style="--tint:var(--mint)"><h2>What you noticed and did</h2>${facts.filter(f => f[1]).map(f => `<p>${f[0]}: <b>${f[1]}</b></p>`).join('') || '<p>Nothing recorded yet. That is fine.</p>'}
      ${Object.keys(moods).length ? `<p>Moods: ${Object.entries(moods).map(([m, n]) => `${safe(m)} ${n}`).join(', ')}</p>` : ''}</section>
    <section class="card" style="--tint:var(--peri)"><h2>Possible patterns</h2>${patterns || '<p>Patterns need at least three low-energy and three high-energy check-ins.</p>'}<p>These are only observations. One thing may not cause the other.</p></section>
    <section class="card" style="--tint:var(--blush)"><h2>${period === 'week' ? 'This week’s' : 'This month’s'} reflection</h2>
      ${QUESTIONS[period].map((q, i) => `<label>${q}<textarea class="answer" rows="3" maxlength="3000">${safe(saved?.answers[i])}</textarea></label>`).join('')}<button class="btn" id="iSave">Save reflection</button></section>
    <section class="card" style="--tint:var(--lavender)"><h2>Past reflections</h2>${of('reflection').filter(r => r.id !== key).sort((a, b) => b.date.localeCompare(a.date)).map(r => `<details><summary>${r.period === 'week' ? 'Week' : 'Month'}, saved ${nice(r.date)}</summary>${r.answers.map((a, i) => a ? `<p><i>${QUESTIONS[r.period]?.[i] || ''}</i></p><p class="words">${safe(a)}</p>` : '').join('')}</details>`).join('') || '<p>Earlier reflections will rest here.</p>'}</section>`;

  view.querySelectorAll('[data-period]').forEach(b => b.onclick = () => { insightState.period = b.dataset.period; insightScreen(view); });
  view.querySelector('#iSave').onclick = async () => {
    const msg = view.querySelector('#msg');
    const answers = [...view.querySelectorAll('.answer')].map(a => a.value.trim());
    try {
      if (answers.some(Boolean)) await DB.put('entries', { id: key, type: 'reflection', period, date: today, answers });
      msg.textContent = answers.some(Boolean) ? 'Reflection saved.' : 'Write a few words first.';
    } catch { msg.textContent = 'That did not save. Your words are still on screen.'; }
    msg.scrollIntoView({ block: 'center' });
  };
}
