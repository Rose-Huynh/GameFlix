import {adminPage} from "./admin.js";
import {supportPage} from "./support.js";
import {subscriptionPage} from "./subscription.js";
import {registrationPage, accountPage, accountSidebar} from "./account.js";
import {request} from "./api.js";
import {cover, element, empty, gameCard, icon, imageSource} from "./ui.js";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const view = params.get("view");
const gameId = params.get("game");
const accountView = !gameId && view === "account";
const registrationView = !gameId && view === "register";
const subscriptionView = !gameId && view === "subscription";
const signInView = !gameId && view === "signin";
const supportView = !gameId && ["support", "support-staff"].includes(view);
const adminView = !gameId && view === "admin";
const accountShell = adminView || accountView || registrationView || subscriptionView || signInView || supportView;
const home = !gameId && !accountShell && !["browse", "favorites"].includes(view);
const genres = ["Action", "Adventure", "RPG", "Simulation", "Strategy", "Sports"];
const fallback = "/assets/hero.jpg";
const info = {
    about: ["About GameFlix", "GameFlix is a gaming platform for discovering games and saving your favorites."],
    privacy: ["Privacy Policy", "GameFlix stores your account details, optional profile information, and saved games to provide these features. Passwords are stored as hashes. Your profile is visible only to you while signed in. You can edit or remove optional information under My Account."],
    terms: ["Terms of Service", "Use GameFlix to browse the catalog and save favorites. Keep your sign-in details private and upload only profile pictures you have permission to use."]
};

let token = sessionStorage.getItem("gameflix.token");
let profile = null;
let favorites = new Set();
let favoritesUnavailable = false;
let expiration;
let sessionVersion = 0;
let catalog = [];
let popularityRefresh = 0;
let features = {};
const enabled = key => features[key] !== false;
let catalogStatus = "Loading the catalog…";
let detail = null;
let detailStatus = "Loading game details…";
let authMode;
let previousFocus;
let noticeTimeout;
const pendingFavorites = new Set();
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
let heroGames = [];
let heroIndex = 0;
let heroTimer;
let heroPaused = motionPreference.matches;
let heroHovered = false;
const heroInterval = 6000;

function browseUrl(options = {}) {
    return `/?${new URLSearchParams({view: "browse", ...options})}`;
}

function announce(message) {
    const notice = $("notice");
    notice.hidden = false;
    notice.textContent = message;
    clearTimeout(noticeTimeout);
    noticeTimeout = setTimeout(() => { notice.hidden = true; }, 4500);
}

function updateAccount() {
    $("guest-actions").hidden = Boolean(profile);
    $("profile-menu").hidden = !profile;
    $("staff-link").hidden = !profile?.supportStaff;
    $("admin-link").hidden = !profile?.admin;
    $("my-account-link").href = profile?.admin ? "/?view=admin&section=account" : "/?view=account";
    if (!profile) $("profile-menu").open = false;
}

function clearSession() {
    sessionVersion++;
    clearTimeout(expiration);
    sessionStorage.removeItem("gameflix.token");
    sessionStorage.removeItem("gameflix.expiresAt");
    token = null;
    profile = null;
    favorites = new Set();
    favoritesUnavailable = false;
    updateAccount();
    render();
}

async function restoreSession() {
    if (!token) return;
    const version = ++sessionVersion;
    const activeToken = token;
    let account;
    try {
        account = await request("/api/users/me", {token: activeToken});
    } catch (error) {
        if (version !== sessionVersion) return;
        if (error.status === 401) clearSession();
        if (error.status !== 401) {
            clearSession();
            announce("Your account could not be loaded. Please sign in again.");
        }
        return;
    }
    if (version !== sessionVersion) return;
    profile = account;
    updateAccount();
    const expiresAt = Number(sessionStorage.getItem("gameflix.expiresAt"));
    if (expiresAt) {
        clearTimeout(expiration);
        expiration = setTimeout(() => {
            clearSession();
            announce("Your session expired. Sign in again to access your favorites.");
        }, Math.min(2147483647, Math.max(0, expiresAt - Date.now())));
    }
    try {
        const ids = await request("/api/users/me/favorites", {token: activeToken});
        if (version !== sessionVersion) return;
        favorites = new Set(ids);
        favoritesUnavailable = false;
    } catch (error) {
        if (version !== sessionVersion) return;
        if (error.status === 401) {
            clearSession();
            return;
        }
        favoritesUnavailable = true;
    }
    render();
}

function syncFavorite(button, game, withText) {
    const saved = favorites.has(game.id);
    const label = saved ? "Remove from Favorites" : "Add to Favorites";
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", `${label}: ${game.title}`);
    button.dataset.gameId = game.id;
    button.replaceChildren(icon("heart"));
    if (withText) button.append(saved ? "In Favorites" : label);
}

function favoriteButton(game, withText = false) {
    const button = element("button", withText ? "button secondary" : "icon-button favorite");
    button.type = "button";
    button.hidden = !enabled("FAVORITES");
    syncFavorite(button, game, withText);
    button.onclick = () => toggleFavorite(game);
    return button;
}

async function toggleFavorite(game) {
    if (!profile) {
        openAuth("login", "Sign in to save games to your favorites.");
        return;
    }
    if (favoritesUnavailable) {
        announce("Favorites are temporarily unavailable. Reload the page to try again.");
        return;
    }
    if (pendingFavorites.has(game.id)) return;
    const activeToken = token;
    const saved = favorites.has(game.id);
    pendingFavorites.add(game.id);
    const active = document.activeElement;
    active?.setAttribute("aria-busy", "true");
    try {
        await request(`/api/users/me/favorites/${game.id}`, {token, method: saved ? "DELETE" : "PUT"});
        if (activeToken !== token) return;
        if (saved) favorites.delete(game.id);
        else favorites.add(game.id);
        announce(saved ? "Removed from favorites." : "Added to favorites.");
        if (home || (view === "browse" && params.get("sort") === "popular")) await refreshPopularity();
    } catch (error) {
        if (activeToken !== token) return;
        if (error.status === 401) {
            clearSession();
            openAuth("login", "Your session expired. Sign in again to save games.");
        } else {
            announce("The favorite could not be changed. Please try again.");
        }
    } finally {
        pendingFavorites.delete(game.id);
        active?.removeAttribute("aria-busy");
        render();
        if (document.activeElement === document.body && !$("dialog").open) {
            const replacement = document.querySelector(`button[data-game-id="${game.id}"]`);
            (replacement || $("page-heading")).focus();
        }
    }
}

function openDialog(title, copy, mode) {
    const dialog = $("dialog");
    if (!dialog.open) previousFocus = document.activeElement;
    authMode = mode;
    $("dialog-heading").textContent = title;
    $("dialog-copy").textContent = copy;
    $("auth-form").hidden = !mode;
    $("auth-status").textContent = "";
    if (!dialog.open) dialog.showModal();
}

function openAuth(mode, copy = "") {
    const title = "Sign In";
    $("auth-form").reset();
    $("auth-submit").textContent = title;
    openDialog(title, copy, mode);
    $("email").focus();
}

function closeDialog() {
    $("dialog").close();
}

function showInfo(key) {
    openDialog(...info[key]);
}

async function submitAuth(event) {
    event.preventDefault();
    const mode = authMode;
    const submit = $("auth-submit");
    if (submit.disabled) return;
    submit.disabled = true;
    $("auth-status").textContent = "";
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
        const data = await request(`/api/auth/${mode}`, {method: "POST", body});
        const authenticated = await request("/api/users/me", {token: data.token});
        sessionStorage.setItem("gameflix.token", data.token);
        sessionStorage.setItem("gameflix.expiresAt", String(Date.now() + data.expiresIn * 1000));
        const destination = authenticated.admin ? "/?view=admin"
            : authenticated.supportStaff ? "/?view=support-staff"
            : signInView && params.get("next") === "subscription" ? "/?view=subscription"
            : "/";
        location.assign(destination);
    } catch (error) {
        if (mode === "login" && !profile && token) clearSession();
        $("auth-status").textContent = error.status
            ? error.message
            : "The server is unavailable. Please try again.";
    } finally {
        submit.disabled = false;
    }
}

function grid(games) {
    const list = element("div", "grid");
    for (const game of games) list.append(gameCard(game, favoriteButton(game)));
    return list;
}

function shelf(title, url, games, message) {
    const section = element("section", "shelf");
    const heading = element("div", "section-heading");
    const link = element("a", null, "View All");
    link.href = url;
    link.setAttribute("aria-label", `View all ${title.toLowerCase()}`);
    heading.append(element("h2", null, title), link);
    section.append(heading, games.length ? grid(games.slice(0, 4)) : empty(message));
    return section;
}

function recentGames() {
    return [...catalog].sort((first, second) => Date.parse(second.addedAt) - Date.parse(first.addedAt) || second.id - first.id);
}

function savedGames() {
    const games = new Map(catalog.map(game => [game.id, game]));
    return [...favorites].map(id => games.get(id)).filter(Boolean);
}

function displayHero(game) {
    if (!game) return;
    $("hero-label").textContent = "Featured Game";
    $("hero-label").classList.add("featured-label");
    $("hero-title").textContent = game.title;
    $("hero-description").textContent = game.description;
    $("hero-genre").replaceChildren(element("strong", null, "Genre: "), game.genre);
    $("hero-genre").hidden = false;
    const linkLabel = $("hero-link-label");
    if (linkLabel.textContent !== "View Game") {
        linkLabel.textContent = "View Game";
        $("hero-link").prepend(icon("play"));
    }
    $("hero-link").href = `/?game=${game.id}`;
    const image = $("hero-art");
    const src = imageSource(game.bannerUrl) || imageSource(game.coverUrl) || fallback;
    if (image.dataset.source !== src) {
        image.dataset.source = src;
        image.src = src;
    }
    const button = $("hero-favorite");
    button.hidden = !enabled("FAVORITES");
    syncFavorite(button, game, true);
    button.onclick = () => toggleFavorite(game);
}

function showHeroSlide() {
    displayHero(heroGames[heroIndex]);
    $("hero-position").textContent = `${heroIndex + 1} / ${heroGames.length}`;
}

function scheduleHero() {
    clearTimeout(heroTimer);
    if (heroGames.length < 2 || heroPaused || heroHovered || document.hidden ||
        $("hero").contains(document.activeElement)) return;
    heroTimer = setTimeout(() => moveHero(1), heroInterval);
}

function moveHero(direction, manual = false) {
    if (heroGames.length < 2) return;
    heroIndex = (heroIndex + direction + heroGames.length) % heroGames.length;
    showHeroSlide();
    if (manual) {
        $("hero-announcement").textContent = `${heroGames[heroIndex].title}, ${heroIndex + 1} of ${heroGames.length}`;
    }
    scheduleHero();
}

function updateHeroToggle() {
    const button = $("hero-rotation");
    button.setAttribute("aria-label", heroPaused ? "Play banner rotation" : "Pause banner rotation");
    button.replaceChildren(icon(heroPaused ? "play" : "pause"));
    scheduleHero();
}

function setupHero() {
    heroGames = [...catalog].sort((first, second) =>
        Number(second.featured) - Number(first.featured) || second.popularity - first.popularity || second.id - first.id);
    $("hero-controls").hidden = heroGames.length < 2;
    if (heroGames.length) showHeroSlide();
    updateHeroToggle();
}

function renderHome() {
    if (!enabled("CATALOG")) {
        $("shelves").replaceChildren(empty("The game catalog is currently unavailable."));
        return;
    }
    displayHero(heroGames[heroIndex]);
    const shelves = [
        shelf("Popular Games", browseUrl({sort: "popular"}), catalog, catalogStatus),
        shelf("Recently Added", browseUrl({sort: "recent"}), recentGames(), catalogStatus)
    ];
    if (profile && enabled("FAVORITES")) {
        const message = favoritesUnavailable ? "Favorites are temporarily unavailable." : catalog.length ? "Save games with the heart button to find them here." : catalogStatus;
        shelves.push(shelf("My Favorites", "/?view=favorites", savedGames(), message));
    }
    $("shelves").replaceChildren(...shelves);
}

function renderBrowse() {
    const genre = params.get("genre") || "";
    const query = params.get("q") || "";
    const recent = params.get("sort") === "recent";
    const games = recent ? recentGames() : catalog;
    const searching = Boolean(genre || query);
    if (searching) $("page-heading").textContent = genre ? `${genre} Games` : "Search Games";
    else $("page-heading").textContent = recent ? "Recently Added" : params.get("sort") === "popular" ? "Popular Games" : "Browse Games";
    $("search-form").hidden = !enabled("CATALOG") || !enabled("GAME_SEARCH");
    $("page-content").replaceChildren(games.length ? grid(games) : empty(catalogStatus));
}

function renderFavorites() {
    $("page-heading").textContent = "My Favorites";
    const content = $("page-content");
    if (!enabled("FAVORITES") || !enabled("CATALOG")) {
        content.replaceChildren(empty(!enabled("FAVORITES") ? "Favorites are currently unavailable."
            : "The game catalog is currently unavailable."));
        return;
    }
    if (!profile) {
        const panel = empty(token ? "Loading your account…" : "Sign in to see your saved games.");
        if (!token) {
            const button = element("button", "button primary", "Sign In");
            button.onclick = () => openAuth("login");
            panel.append(button);
        }
        content.replaceChildren(panel);
        return;
    }
    const games = savedGames();
    const message = favoritesUnavailable ? "Favorites are temporarily unavailable." : catalog.length ? "You haven’t saved any games yet." : catalogStatus;
    content.replaceChildren(games.length ? grid(games) : empty(message));
}

function renderDetail() {
    $("page-heading").textContent = detail?.title || "Game Details";
    if (!detail) {
        $("page-content").replaceChildren(empty(detailStatus));
        return;
    }
    const layout = element("div", "game-detail");
    const copy = element("div");
    const platforms = element("ul", "platform-tags");
    for (const platform of detail.platforms ?? []) platforms.append(element("li", null, platform));
    copy.append(element("h2", null, detail.genre), element("p", null, detail.description),
        element("h2", null, "Supported Platforms"),
        platforms.childElementCount ? platforms : element("p", null, "Platform information is not available."),
        favoriteButton(detail, true));
    if (detail.releaseDate) {
        const release = new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeZone: "UTC"})
            .format(new Date(detail.releaseDate));
        copy.insertBefore(element("p", null, "Released " + release), copy.lastChild);
    }
    layout.append(cover(detail, detail.bannerUrl), copy);
    $("page-content").replaceChildren(layout);
}

function signIn(message, email) {
    openAuth("login", message);
    if (email) {
        $("email").value = email;
        $("password").focus();
    }
}

function logout() {
    clearSession();
    $("guest-actions").querySelector("button").focus();
    announce("You’re signed out.");
}

function render() {
    if (registrationView || signInView) return;
    if (adminView) {
        const activeToken = token;
        const requested = params.get("section");
        const section = ["games", "users", "subscriptions", "features", "activity", "account", "support-staff"].includes(requested) ? requested : "dashboard";
        const id = params.get("id");
        adminPage($("account-page"), {
            profile, token, signIn, announce, logout, loading: Boolean(token && !profile), section,
            id: id && /^[1-9]\d{0,9}$/.test(id) ? id : null,
            expired(error) {
                if (activeToken !== token) return;
                clearSession();
                announce(error.status === 403 ? "Administrator access is required." : "Sign in again to continue.");
            }
        });
    } else if (supportView) {
        supportPage($("account-page"), {
            token, profile, signIn, announce, loading: Boolean(token && !profile),
            staff: view === "support-staff", ticketId: params.get("ticket"), canCreate: enabled("SUPPORT_CREATE"),
            sidebar: profile ? accountSidebar(view, {logout, supportStaff: profile.supportStaff}) : null
        });
    } else if (subscriptionView) {
        const activeToken = token;
        subscriptionPage($("account-page"), {
            token: profile ? token : null,
            sidebar: profile ? accountSidebar("subscription", {logout, supportStaff: profile.supportStaff}) : null,
            loadingSession: Boolean(token && !profile), announce, canActivate: enabled("SUBSCRIPTION_ACTIVATE"), canChange: enabled("SUBSCRIPTION_CHANGE"),
            unauthorized() {
                if (activeToken !== token) return;
                clearSession();
                location.assign("/?view=signin&next=subscription");
            }
        });
    } else if (accountView) {
        const activeToken = token;
        accountPage($("account-page"), profile, {
            token, signIn, showInfo, logout, announce,
            updated(updated) {
                if (activeToken !== token) return;
                profile = updated;
                render();
                $("account-page").querySelector(".profile-overview button")?.focus();
                announce("Profile updated.");
            },
            unauthorized() {
                if (activeToken !== token) return;
                clearSession();
                signIn("Your session expired. Sign in again to continue.");
            }
        }, params.get("section") === "settings", Boolean(token && !profile));
    }
    else if (home) renderHome();
    else if (gameId) renderDetail();
    else if (view === "favorites") renderFavorites();
    else renderBrowse();
}

function catalogUrl() {
    const search = new URLSearchParams();
    if (home) search.set("sort", "popular");
    if (view === "browse") {
        for (const key of ["q", "genre", "sort"]) if (params.get(key)) search.set(key, params.get(key));
    }
    return "/api/games" + (search.size ? "?" + search : "");
}

async function refreshPopularity() {
    const refresh = ++popularityRefresh;
    try {
        const updated = await request(catalogUrl());
        if (refresh === popularityRefresh) catalog = updated;
    } catch {
        // Leave the current ranking visible when a refresh fails.
    }
}

async function loadGames() {
    if (accountShell) return;
    if (!enabled("CATALOG")) {
        catalogStatus = detailStatus = "The game catalog is currently unavailable.";
        render();
        return;
    }
    if (gameId) {
        if (!/^\d+$/.test(gameId) || Number(gameId) > 2147483647) {
            detailStatus = "This game could not be found.";
        } else {
            try {
                detail = await request(`/api/games/${gameId}`);
            } catch (error) {
                detailStatus = error.status === 404 ? "This game could not be found." : error.message || "Game details are temporarily unavailable.";
            }
        }
    } else {
        try {
            catalog = await request(catalogUrl());
            if (home) setupHero();
            catalogStatus = view === "browse" && (params.get("q") || params.get("genre"))
                ? "No games match your search." : "No games have been added yet.";
        } catch (error) {
            catalogStatus = error.message || "The catalog is temporarily unavailable. Please try again later.";
        }
    }
    render();
}

document.querySelectorAll("[data-icon]").forEach(node => node.append(icon(node.dataset.icon)));
document.querySelectorAll("[data-auth]").forEach(node => {
    node.addEventListener("click", () => openAuth(node.dataset.auth));
});
document.querySelectorAll("[data-info]").forEach(node => {
    node.addEventListener("click", () => showInfo(node.dataset.info));
});
$("profile-menu").querySelector("summary").append(icon("chevron"));
$("hero-art").referrerPolicy = "no-referrer";
$("hero-art").addEventListener("error", event => {
    if (event.currentTarget.getAttribute("src") !== fallback) event.currentTarget.src = fallback;
});
if (home) {
    const hero = $("hero");
    $("hero-previous").onclick = () => moveHero(-1, true);
    $("hero-next").onclick = () => moveHero(1, true);
    $("hero-rotation").onclick = () => {
        heroPaused = !heroPaused;
        updateHeroToggle();
    };
    hero.addEventListener("pointerenter", event => {
        if (event.pointerType === "touch") return;
        heroHovered = true;
        scheduleHero();
    });
    hero.addEventListener("pointerleave", () => {
        heroHovered = false;
        scheduleHero();
    });
    hero.addEventListener("focusin", scheduleHero);
    hero.addEventListener("focusout", () => setTimeout(scheduleHero, 0));
    hero.addEventListener("keydown", event => {
        if (heroGames.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        moveHero(event.key === "ArrowLeft" ? -1 : 1, true);
    });
    document.addEventListener("visibilitychange", scheduleHero);
    motionPreference.addEventListener("change", event => {
        if (event.matches) {
            heroPaused = true;
            updateHeroToggle();
        }
    });
}
$("menu-toggle").addEventListener("click", event => {
    event.currentTarget.setAttribute("aria-expanded", String($("navigation").classList.toggle("open")));
});
$("profile-menu").addEventListener("keydown", event => {
    if (event.key === "Escape" && event.currentTarget.open) {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary").focus();
    }
});
$("logout").addEventListener("click", logout);
$("edit-close").addEventListener("click", () => $("profile-dialog").close());
$("profile-dialog").addEventListener("close", () => $("edit-form").replaceChildren());
$("dialog").querySelector(".close").addEventListener("click", closeDialog);
$("dialog").addEventListener("close", () => {
    $("auth-form").reset();
    if (previousFocus?.isConnected && previousFocus.getClientRects().length) previousFocus.focus();
    else if (profile) $("profile-menu").querySelector("summary").focus();
});
$("auth-form").addEventListener("submit", submitAuth);

for (const genre of genres) {
    const link = element("a", "genre");
    link.href = browseUrl({genre});
    link.append(icon(genre), genre);
    $("genre-links").append(link);
    const option = element("option", null, genre);
    option.value = genre;
    $("genre-filter").append(option);
}
$("search").value = params.get("q") || "";
$("genre-filter").value = genres.find(genre => genre.toLowerCase() === params.get("genre")?.toLowerCase()) || "";

if (!home) {
    $("hero").hidden = true;
    $("genres").hidden = true;
    $("shelves").hidden = true;
    $("subpage").hidden = accountShell;
    $("account-page").hidden = !accountShell;
    $("home-link").removeAttribute("aria-current");
    if (["browse", "favorites", "subscription"].includes(view) && !gameId) {
        const activeLink = document.querySelector(`.navigation nav a[href="/?view=${view}"]`);
        activeLink?.setAttribute("aria-current", "page");
    }
}

if (signInView) {
    const panel = element("div", "account-card");
    const button = element("button", "button primary", "Sign In");
    button.onclick = () => signIn();
    panel.append(element("h1", "account-title", "Sign In"), button);
    $("account-page").replaceChildren(panel);
    signIn(params.get("next") === "subscription" ? "Sign in to select a subscription plan." : undefined);
}
async function initialize() {
    try { features = await request("/api/features"); } catch { /* Backend endpoints still enforce availability. */ }
    document.querySelectorAll("[data-feature]").forEach(node => {
        const key = node.dataset.feature;
        node.hidden = !enabled(key) || key === "GAME_SEARCH" && !enabled("CATALOG");
    });
    if (!enabled("CATALOG") && home) $("hero").hidden = true;
    if (!enabled("CATALOG") || !enabled("GAME_SEARCH")) $("genres").hidden = true;
    if (registrationView) {
        if (enabled("REGISTRATION")) {
            registrationPage($("account-page"), {signIn, showInfo});
            if (params.has("signin")) signIn();
        } else {
            $("account-page").replaceChildren(empty("New account registration is currently unavailable."));
        }
    }
    render();
    if (location.hash === "#search" && view === "browse") $("search").focus();
    loadGames();
    restoreSession();
}

initialize();
if (supportView && sessionStorage.getItem("gameflix.supportNotice")) {
    announce(sessionStorage.getItem("gameflix.supportNotice"));
    sessionStorage.removeItem("gameflix.supportNotice");
}

