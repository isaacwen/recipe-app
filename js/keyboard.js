// The iPhone keyboard covers the bottom of a web app instead of making room for itself.
// This keeps the field being typed in, and its sheet, above it.
const root = document.documentElement, vv = window.visualViewport;
const isField = (el) => el?.matches?.('input,textarea');
const touch = matchMedia('(pointer: coarse)');
let guess = 0, timer;

const remembered = () => { try { return Number(localStorage.keyboard) || 0; } catch { return 0; } };
const remember = (n) => { try { localStorage.keyboard = n; } catch { /* only a hint */ } };

function apply(px, pan = 0) {
  const kb = Math.max(0, Math.round(px)), was = root.style.getPropertyValue('--kb');
  root.classList.toggle('kb', kb > 0);
  root.style.setProperty('--kb', kb + 'px');
  root.style.setProperty('--pan', Math.max(0, Math.round(pan)) + 'px');
  if (kb && was !== kb + 'px') document.activeElement.scrollIntoView({ block: 'nearest' });
}

function measure() {
  if (!vv || vv.scale > 1.05 || (pressing && !isField(document.activeElement))) return;
  const covered = root.clientHeight - vv.height - vv.offsetTop, el = document.activeElement;
  if (isField(el) && root.clientHeight - vv.height > 120) {
    guess = 0; clearTimeout(timer);
    if (vv.offsetTop < 1) remember(Math.round(covered));
    apply(covered, vv.offsetTop);
  } else if (!guess) apply(0);
}

document.addEventListener('focusin', (e) => {
  if (!isField(e.target) || !vv || !touch.matches || root.classList.contains('kb')) return;
  // Make room before the keyboard arrives, using its height from last time, so the field is never covered.
  const likely = Math.min(remembered() || root.clientHeight * 0.42, root.clientHeight * 0.6);
  if (e.target.closest('.sheet') || e.target.getBoundingClientRect().bottom > root.clientHeight - likely - 20) {
    guess = likely;
    apply(guess);
    clearTimeout(timer);
    timer = setTimeout(() => { guess = 0; measure(); }, 900); // no keyboard came, such as with a Bluetooth one
  }
});
// Leaving a field moves things back down, but never between pressing a button and letting go of it,
// because the tap would then land on something else.
let pressing = false;
function settle() {
  if (pressing || isField(document.activeElement)) return;
  guess = 0; clearTimeout(timer); apply(0); scrollTo(0, 0);
}
document.addEventListener('focusout', () => setTimeout(settle, 60));
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { pressing = false; settle(); }, 120), true);
vv?.addEventListener('resize', measure);
vv?.addEventListener('scroll', measure);
addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) root.classList.add('keys'); });
addEventListener('pointerdown', () => root.classList.remove('keys'));
