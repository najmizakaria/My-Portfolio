const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const portrait = document.getElementById('portrait-card');
const scene = document.querySelector('.portrait-scene');
const cards = [...document.querySelectorAll('.project-card')];
const desktop = window.matchMedia('(min-width: 761px)');
let frame = 0;
let pointer = null;

document.getElementById('year').textContent = new Date().getFullYear();

if ('IntersectionObserver' in window && !motionPreference.matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.08 });
  document.documentElement.classList.add('motion-ready');
  document.querySelectorAll('.reveal').forEach(element => observer.observe(element));
}

function resetPortrait() {
  pointer = null;
  portrait.style.removeProperty('--tilt-x');
  portrait.style.removeProperty('--tilt-y');
  portrait.style.removeProperty('--light-x');
  portrait.style.removeProperty('--light-y');
}

function draw() {
  frame = 0;
  if (motionPreference.matches) return;
  if (pointer && desktop.matches) {
    const bounds = scene.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (pointer.x - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (pointer.y - bounds.top) / bounds.height));
    portrait.style.setProperty('--tilt-x', `${(0.5 - y) * 8}deg`);
    portrait.style.setProperty('--tilt-y', `${(x - 0.5) * 10}deg`);
    portrait.style.setProperty('--light-x', `${x * 100}%`);
    portrait.style.setProperty('--light-y', `${y * 100}%`);
  }
  cards.forEach((card, index) => {
    const next = cards[index + 1];
    const progress = next && desktop.matches
      ? Math.max(0, Math.min(1, 1 - (next.getBoundingClientRect().top - 100) / window.innerHeight))
      : 0;
    card.style.transform = `scale(${1 - progress * 0.035})`;
  });
}

function scheduleDraw() {
  if (!frame && !motionPreference.matches) frame = requestAnimationFrame(draw);
}

scene.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || motionPreference.matches) return;
  pointer = { x: event.clientX, y: event.clientY };
  scheduleDraw();
});
scene.addEventListener('pointerleave', resetPortrait);
window.addEventListener('scroll', scheduleDraw, { passive: true });
window.addEventListener('resize', scheduleDraw, { passive: true });
motionPreference.addEventListener('change', () => {
  resetPortrait();
  cards.forEach(card => card.style.removeProperty('transform'));
  if (motionPreference.matches) document.documentElement.classList.remove('motion-ready');
  scheduleDraw();
});
scheduleDraw();
