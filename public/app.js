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
