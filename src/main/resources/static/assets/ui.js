const paths = {
    play: '<path d="m8 5 12 7-12 7V5Z" fill="currentColor" stroke="none"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    ticket: '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Z"/><path d="M15 8v2m0 4v2"/>',
    logout: '<path d="M11 4H4v16h7m3-4 4-4-4-4m4 4H9"/>',
    diamond: '<path d="m3 9 4-5h10l4 5-9 11L3 9Zm0 0h18M8 9l4 11 4-11-3-5h-2L8 9Z"/>',
    plan: '<path d="m3 6 4 5 5-6 5 6 4-5-2 12H5L3 6Z"/>',
    previous: '<path d="m14 6-6 6 6 6"/>',
    next: '<path d="m10 6 6 6-6 6"/>',
    pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 5 0 0 1 14 0v2"/>',
    heart: '<path d="M20.8 8.9c0 4.2-8.8 9.7-8.8 9.7s-8.8-5.5-8.8-9.7a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/>',
    game: '<path d="M7 7h10c2 0 3 2 3.5 4l1 4c.7 3-2.4 4.2-4 2.5L15 15H9l-2.5 2.5c-1.6 1.7-4.7.5-4-2.5l1-4C4 9 5 7 7 7Z"/><path d="M8 9.5v4M6 11.5h4m5 0h.1m2.4-1h.1"/>',
    Action: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
    Adventure: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    RPG: '<path d="M12 3l7 3v5c0 4.5-3 7.5-7 10-4-2.5-7-5.5-7-10V6l7-3Z"/><path d="M12 8v7m-3.5-3.5h7"/>',
    Simulation: '<rect x="4" y="5" width="16" height="12" rx="2"/><path d="M8 21h8m-4-4v4M8 12l2-2 2 2 4-4"/>',
    Strategy: '<path d="M5 20h14v-3H5zm2-3 2-6-2-3 5-4 5 4-2 3 2 6M10 8h.1"/>',
    Sports: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6a9 9 0 0 1 0 12.8m12.8-12.8a9 9 0 0 0 0 12.8"/>'
};

export function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = paths[name];
    return svg;
}

export function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
}

export function imageSource(value) {
    if (!value) return null;
    try {
        const url = new URL(value, location.origin);
        if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch {
        // An invalid catalog URL uses the placeholder.
    }
    return null;
}

export function cover(game, fallbackUrl) {
    const box = element("div", "cover");
    box.append(icon("game"));
    const fallback = imageSource(fallbackUrl);
    const src = imageSource(game.coverUrl) || fallback;
    if (src) {
        const image = element("img");
        image.alt = "";
        image.loading = "lazy";
        image.referrerPolicy = "no-referrer";
        image.addEventListener("error", () => {
            if (fallback && image.src !== fallback) image.src = fallback;
            else image.remove();
        });
        image.src = src;
        box.append(image);
    }
    return box;
}

export function empty(message) {
    const panel = element("div", "empty");
    panel.append(icon("game"), element("p", null, message));
    return panel;
}

export function gameCard(game, favoriteButton) {
    const card = element("article", "card");
    const link = element("a");
    link.href = `/?game=${game.id}`;
    const copy = element("div", "card-copy");
    copy.append(element("h3", null, game.title), element("p", null, game.genre));
    link.append(cover(game), copy);
    card.append(link, favoriteButton);
    return card;
}
