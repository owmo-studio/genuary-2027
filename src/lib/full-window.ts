import './full-window.css';

// Keep the iframe (and the work in progress) alive when enlarging the artwork.
// The original link still opens a standalone sketch in a new tab.
const stage = document.querySelector<HTMLIFrameElement>('.stage')!;
const link = document.querySelector<HTMLAnchorElement>('.actions a')!;
const icon = link.querySelector('path')!;
const expand = icon.getAttribute('d')!;

function showWindow() {
    const full = location.hash === '#full-window';
    document.body.classList.toggle('artwork-full', full);
    link.title = full ? 'Exit full window (Esc)' : 'Full window';
    link.setAttribute('aria-label', full ? 'Exit full window' : 'Full window');
    icon.setAttribute('d', full ? 'M3 3L13 13M13 3L3 13' : expand);
    if (full) stage.focus({preventScroll: true});
}
function closeWindow() {
    if (history.state?.artworkFull) history.back();
    else {
        history.replaceState(null, '', location.pathname + location.search);
        showWindow();
    }
}
link.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    if (location.hash === '#full-window') return closeWindow();
    history.pushState({artworkFull: true}, '', '#full-window');
    showWindow();
});
function escape(e: KeyboardEvent) {
    if (e.key === 'Escape' && !e.repeat && location.hash === '#full-window') closeWindow();
}
window.addEventListener('keydown', escape);
const bindFrame = () => stage.contentWindow?.addEventListener('keydown', escape);
stage.addEventListener('load', bindFrame);
bindFrame();
window.addEventListener('popstate', showWindow);
window.addEventListener('hashchange', showWindow);
showWindow();
