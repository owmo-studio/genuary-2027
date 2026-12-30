import {Random} from '@owmo/engine';

/** A plain seed is a string, including "0". Old engine links can also
 * contain a numeric seed, which produces a different sequence. */
export function artworkURL(href: string, fresh = false) {
    const url = new URL(href);
    const params = url.searchParams;
    const raw = params.get('config');
    if (raw !== null) {
        // Engine URL overrides take precedence over init(). Don't leave a
        // second seed in config that could silently override the shared one.
        let config;
        try { config = JSON.parse(raw); } catch { /* The engine reports invalid config. */ }
        if (config?.seed !== undefined) {
            if (!fresh && !params.get('seed')) {
                if (typeof config.seed !== 'string' || !config.seed) return url;
                params.set('seed', config.seed);
            }
            delete config.seed;
            if (Object.keys(config).length) params.set('config', JSON.stringify(config));
            else params.delete('config');
        }
    }
    if (fresh || !params.get('seed')) params.set('seed', Random.generateHashSeed().slice(0, 16));
    if (fresh) params.delete('copy');
    return url;
}

/** The visible page owns the address, whether it's framing the work or
 * showing it on its own. The link to the other view shares its query. */
export function linkArtwork(link: HTMLAnchorElement, refresh: HTMLButtonElement, stage?: HTMLIFrameElement) {
    let artwork = artworkURL(location.href);
    function sync() {
        artwork.hash = location.hash;
        if (location.search !== artwork.search) history.replaceState(history.state, '', artwork);
        link.search = artwork.search;
    }
    sync();
    if (stage) {
        stage.src = link.href;
        // Back out of Replica's full-window view without rewinding the print.
        // A changed query as well as a changed hash needn't fire hashchange.
        window.addEventListener('popstate', sync);
    }
    refresh.addEventListener('click', () => {
        artwork = artworkURL(location.href, true);
        if (!stage) return location.replace(artwork);
        sync();
        // Start a fresh frame history. Even location.replace() can restore
        // the previous frame when backing out of a full-window history entry.
        const place = document.createComment('artwork');
        stage.replaceWith(place);
        stage.src = link.href;
        place.replaceWith(stage);
    });
    const source: EventTarget = stage ?? window;
    source.addEventListener('editionchange', event => {
        const copy = (event as CustomEvent<number>).detail;
        if (copy) artwork.searchParams.set('copy', String(copy));
        else artwork.searchParams.delete('copy');
        sync();
    });
}
