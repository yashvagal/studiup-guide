// Question of the day: pick an answer, see if it's right, read why, share.
(() => {
  const card = document.querySelector('[data-qotd]');
  if (!card) return;
  const answer = card.dataset.answer;
  const reveal = card.querySelector('.reveal');
  const result = card.querySelector('.result');
  const buttons = [...card.querySelectorAll('.choice')];
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      const right = b.dataset.id === answer;
      buttons.forEach((x) => {
        x.disabled = true;
        if (x.dataset.id === answer) x.classList.add('right');
      });
      b.setAttribute('aria-pressed', 'true');
      if (!right) b.classList.add('wrong');
      result.textContent = right ? 'Nice, that’s right.' : `Not this time. The answer is ${answer}.`;
      card.dataset.outcome = right ? 'right' : 'wrong';
      reveal.hidden = false;
      reveal.focus({ preventScroll: true });
      reveal.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    })
  );
  const share = card.querySelector('[data-share]');
  if (share) {
    share.addEventListener('click', async () => {
      const exam = card.dataset.exam;
      const text = card.dataset.outcome === 'right' ? `I got today's ${exam} question right. Can you?` : `Today's ${exam} question got me. Try it:`;
      const url = card.dataset.url;
      try {
        if (navigator.share) await navigator.share({ title: `${exam} question of the day`, text, url });
        else {
          await navigator.clipboard.writeText(`${text} ${url}`);
          share.textContent = 'Link copied';
        }
      } catch { /* closed the share sheet */ }
    });
  }
})();

// Book your test: countdown and a calendar file with reminders. Runs only on this device; nothing is sent anywhere.
(() => {
  const box = document.querySelector('[data-planner]');
  if (!box) return;
  const data = JSON.parse(box.querySelector('[data-plan]').textContent);
  const out = box.querySelector('[data-out]');
  const icsBtn = box.querySelector('[data-ics]');
  const pick = box.querySelector('[data-pick]');
  const dateIn = box.querySelector('[data-date]');
  const DAY = 86400000;
  const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const daysTo = (iso) => Math.round((parse(iso) - today()) / DAY);
  const nice = (iso) => parse(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const shift = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} days ago`);
  let plan = null;
  function current() {
    if (pick) {
      const a = data.admins[Number(pick.value)];
      return a && { test: a.test, testLabel: a.testLabel, deadline: a.deadline, deadlineLabel: a.deadlineLabel, scores: a.scores, scoresLabel: a.scoresLabel };
    }
    if (dateIn && /^\d{4}-\d{2}-\d{2}$/.test(dateIn.value) && daysTo(dateIn.value) >= 0) return { test: dateIn.value, testLabel: nice(dateIn.value) };
    return null;
  }
  function render() {
    plan = current();
    icsBtn.disabled = !plan;
    if (!plan) { out.innerHTML = '<p class="muted" style="margin:0">Pick a date to see your countdown.</p>'; return; }
    const rows = [];
    if (plan.deadline) rows.push([data.deadlineLabel, plan.deadlineLabel, daysTo(plan.deadline)]);
    rows.push(['Check your ID matches your booking', nice(shift(plan.test, -7)), daysTo(shift(plan.test, -7))]);
    rows.push(['Test day', plan.testLabel, daysTo(plan.test)]);
    if (plan.scores) rows.push(['Scores out', plan.scoresLabel, daysTo(plan.scores)]);
    const n = daysTo(plan.test);
    out.innerHTML = `<p class="count"><b>${n}</b> ${n === 1 ? 'day' : 'days'} to test day</p><ul class="timeline">${rows.map(([what, when, d]) => `<li class="${d < 0 ? 'done' : ''}"><span>${what}</span><span>${when} <em>${inDays(d)}</em></span></li>`).join('')}</ul>`;
  }
  const esc = (s) => String(s).replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  function event(iso, title, desc, alarmDays) {
    const d = iso.replace(/-/g, '');
    const end = shift(iso, 1).replace(/-/g, '');
    return ['BEGIN:VEVENT', `UID:${d}-${title.replace(/\W+/g, '').toLowerCase()}@guide.studiup.app`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`,
      ...(alarmDays != null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-P${alarmDays}D`, 'END:VALARM'] : []), 'END:VEVENT'];
  }
  icsBtn.addEventListener('click', () => {
    if (!plan) return;
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StudiUp//Guide planner//EN', 'CALSCALE:GREGORIAN'];
    const where = `Book or change: ${data.book}`;
    if (plan.deadline && daysTo(plan.deadline) >= 0) lines.push(...event(plan.deadline, `${data.exam}: ${data.deadlineLabel.toLowerCase()}`, where, 3));
    if (daysTo(shift(plan.test, -7)) >= 0) lines.push(...event(shift(plan.test, -7), `${data.exam}: check your ID matches your booking`, 'The name on your ID must match your registration exactly.', 0));
    lines.push(...event(plan.test, `${data.exam} test day`, `Bring an accepted ID. ${where}`, 1));
    if (plan.scores) lines.push(...event(plan.scores, `${data.exam} scores out`, 'Check your account with the testing organization.', null));
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${data.exam.toLowerCase()}-test-plan.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    icsBtn.textContent = 'Calendar file saved';
  });
  (pick || dateIn).addEventListener('input', render);
  (pick || dateIn).addEventListener('change', render);
  render();
})();
