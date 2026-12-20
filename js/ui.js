// Small DOM helpers shared by modules.

const toastEl = document.getElementById('toast');
let toastTimer;

export function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
}
