(() => {
  const agenda = document.querySelector('#agenda');
  const buttons = agenda.querySelectorAll('button.filter-chip');
  const cards = agenda.querySelectorAll('.card');
  const message = document.createElement('p');
  message.setAttribute('role','status');
  agenda.querySelector('.grid').after(message);
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.classList.contains('active')));
    button.addEventListener('click', () => {
      for (const other of buttons) {
        other.classList.toggle('active', other === button);
        other.setAttribute('aria-pressed', String(other === button));
      }
      const category = button.textContent.trim().replace(/es$/, '');
      let count = 0;
      for (const card of cards) {
        const show = category === 'Todos' || card.querySelector('.badge').textContent.trim() === category;
        card.hidden = !show;
        if (show) count++;
      }
      message.textContent = count ? '' : 'No hay encuentros publicados para esta modalidad.';
    });
  }
})();
