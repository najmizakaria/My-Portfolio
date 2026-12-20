// Smooth drag-left photo slider for semester cards on gmi.html

(function () {
  const cards = document.querySelectorAll('.semester-card');
  if (!cards.length) return;

  cards.forEach((card) => {
    const track = card.querySelector('.semester-track');
    const dots = card.querySelectorAll('.slide-dots .dot');
    if (!track) return;

    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let currentIndex = 0;

    function updateDots(index) {
      dots.forEach((dot, i) => dot.classList.toggle('active', i === index));
    }

    function goToSlide(index) {
      currentIndex = Math.max(0, Math.min(1, index));
      track.scrollTo({
        left: currentIndex * track.clientWidth,
        behavior: 'smooth',
      });
      updateDots(currentIndex);
    }

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      isDown = true;
      startX = e.clientX;
      startScroll = track.scrollLeft;
      track.classList.add('is-dragging');
      track.setPointerCapture(e.pointerId);
    });

    track.addEventListener('pointermove', (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      track.scrollLeft = startScroll - dx;
    });

    function finishDrag(e) {
      if (!isDown) return;
      isDown = false;
      track.classList.remove('is-dragging');
      if (track.hasPointerCapture(e.pointerId)) {
        track.releasePointerCapture(e.pointerId);
      }

      const moved = startX - e.clientX; // positive = dragged left
      if (moved > 30) {
        goToSlide(1);
      } else if (moved < -30) {
        goToSlide(0);
      } else {
        goToSlide(currentIndex);
      }
    }

    track.addEventListener('pointerup', finishDrag);
    track.addEventListener('pointercancel', finishDrag);

    track.addEventListener('scroll', () => {
      if (isDown) return;
      const index = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
      currentIndex = index;
      updateDots(index);
    }, { passive: true });

    dots.forEach((dot, i) => {
      dot.addEventListener('click', () => goToSlide(i));
    });
  });
})();
