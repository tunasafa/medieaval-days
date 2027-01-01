// The start menu's pictures and its full screen controls.
//
// One of the pictures is picked at random when the page opens. While the menu is in view another
// one fades in every fifteen seconds, in shuffled order, so none returns before all were shown.

// Which part of each picture stays in view when the window is wider or narrower than the picture.
const MENU_ART = {
    review: '80% 40%',
    horizon: '50% 55%',
    window: '70% 45%',
    crown: '80% 60%',
    skydisc: '75% 45%',
    tapestry: '85% 45%'
};
const MENU_ART_SECONDS = 15;
const FULL_SCREEN_KEY = 'medieval-days-start-full-screen';

function setupMenuArt() {
    const frame = document.getElementById('menu-art');
    if (!frame) return;
    let queue = [], shown = null, busy = false, since = performance.now();
    const nextName = () => {
        if (!queue.length) {
            queue = Object.keys(MENU_ART).filter(name => name !== shown);
            for (let i = queue.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [queue[i], queue[j]] = [queue[j], queue[i]];
            }
        }
        return queue.pop();
    };
    const inView = () => !document.hidden && document.body.classList.contains('menu-open')
        && !document.body.classList.contains('match-menu');
    const change = async () => {
        busy = true;
        const name = nextName(), picture = new Image();
        picture.alt = '';
        picture.src = `assets/ui/menu/${name}.webp`;
        picture.style.objectPosition = MENU_ART[name];
        // Fade only once the picture is ready to paint, so nothing half loaded shows.
        try { await picture.decode(); } catch { busy = false; since = performance.now(); return; }
        since = performance.now();
        const old = [...frame.children];
        frame.append(picture);
        shown = name;
        frame.dataset.shown = name;
        if (old.length) {
            const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
            await picture.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 1 : 2200, easing: 'ease-in-out' }).finished.catch(() => {});
            old.forEach(element => element.remove());
        }
        busy = false;
    };
    change();
    setInterval(() => {
        if (!inView()) since = performance.now();
        else if (!busy && performance.now() - since >= MENU_ART_SECONDS * 1000) change();
    }, 500);
}

// A browser goes full screen only in answer to a click or a key. With "Start in full screen" on,
// the first click on the menu, whatever it is on, does it.
function setupMenuFullScreen() {
    const button = document.getElementById('btn-menu-fullscreen');
    const option = document.getElementById('start-full-screen');
    if (!button || !option) return;
    if (!document.fullscreenEnabled) {
        button.closest('.menu-screen').hidden = true;
        return;
    }
    try { option.checked = localStorage.getItem(FULL_SCREEN_KEY) === 'yes'; } catch { /* Storage is optional. */ }
    const label = () => {
        const full = !!document.fullscreenElement;
        button.classList.toggle('leave', full);
        button.title = full ? 'Leave full screen' : 'Full screen';
        button.setAttribute('aria-label', button.title);
    };
    document.addEventListener('fullscreenchange', label);
    label();
    button.addEventListener('click', () => toggleFullscreen());
    option.addEventListener('change', () => {
        try { localStorage.setItem(FULL_SCREEN_KEY, option.checked ? 'yes' : 'no'); } catch { /* optional */ }
        if (option.checked && !document.fullscreenElement) toggleFullscreen();
    });
    // A page that loads anew leaves full screen: after Restart or Quit game the next click goes back.
    let again = false;
    try { again = sessionStorage.getItem('medieval-days-full-screen') === 'yes'; sessionStorage.removeItem('medieval-days-full-screen'); } catch { /* optional */ }
    document.addEventListener('click', event => {
        if ((option.checked || again) && !document.fullscreenElement && !event.target.closest?.('.menu-screen')) toggleFullscreen();
    }, { capture: true, once: true });
}

setupMenuArt();
setupMenuFullScreen();
