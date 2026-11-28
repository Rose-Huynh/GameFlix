import {supportPage} from "./support.js";
import {request} from "./api.js";
import {element, icon, imageSource} from "./ui.js";

const nav = {
    dashboard: "Dashboard", games: "Manage Games", users: "Manage Users", subscriptions: "Subscriptions",
    features: "Access Control", "support-staff": "Support Tickets", activity: "Activity Logs"
};
const platforms = ["PC", "PlayStation 4", "PlayStation 5", "Xbox One", "Xbox Series X/S", "Nintendo Switch", "macOS"];
const roles = ["USER", "SUPPORT", "ADMIN"];
const statuses = ["NONE", "ACTIVE", "CANCELED", "EXPIRED"];
const thisPage = (section, id) => "/?view=admin&section=" + section + (id ? "&id=" + id : "");
const money = new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"});
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeZone: "UTC"});
const dateTime = new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeStyle: "short"});
const readable = value => String(value ?? "").toLowerCase().replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
const date = value => value ? dateFormat.format(new Date(value)) : "—";
const timestamp = value => value ? dateTime.format(new Date(value)) : "—";
const fullName = row => [row.firstName, row.lastName].filter(Boolean).join(" ") || row.username || "Not provided";

let version = 0;

function anchor(label, href, style) {
    const node = element("a", style, label);
    node.href = href;
    return node;
}

function button(label, style = "secondary", handler) {
    const node = element("button", "button " + style, label);
    node.type = "button";
    if (handler) node.onclick = handler;
    return node;
}

function badge(value) {
    const label = value === "NONE" ? "No subscription" : readable(value);
    return element("span", "admin-badge " + (["ACTIVE", "AVAILABLE", "ENABLED"].includes(value) ? "admin-positive"
        : ["SUSPENDED", "ARCHIVED", "DISABLED"].includes(value) ? "admin-negative" : ""), label);
}

function panel(heading, ...nodes) {
    const card = element("section", "account-card admin-card");
    if (heading) card.append(element("h2", null, heading));
    card.append(...nodes);
    return card;
}

function note(copy) { return element("p", "muted", copy); }

function avatar(value) {
    const frame = element("span", "admin-avatar");
    if (value && /^data:image\/(png|jpeg);base64,/.test(value)) {
        const image = element("img");
        image.alt = "";
        image.src = value;
        frame.append(image);
    } else frame.append(icon("user"));
    return frame;
}

function table(headers, rows) {
    const frame = element("div", "admin-table-frame");
    frame.tabIndex = 0;
    frame.setAttribute("aria-label", headers.slice(0, 3).join(", ") + " table");
    const grid = element("table", "admin-table");
    const head = element("thead");
    const top = element("tr");
    for (const name of headers) {
        const header = element("th", null, name);
        header.scope = "col";
        top.append(header);
    }
    head.append(top);
    const body = element("tbody");
    for (const row of rows) {
        const tr = element("tr");
        for (const value of row) {
            const td = element("td");
            td.append(value ?? "—");
            tr.append(td);
        }
        body.append(tr);
    }
    grid.append(head, body);
    frame.append(grid);
    return frame;
}

function select(options, placeholder) {
    const input = element("select");
    if (placeholder != null) input.add(new Option(placeholder, ""));
    for (const option of options) {
        const [id, name] = Array.isArray(option) ? option : [option, readable(option)];
        input.add(new Option(name, id));
    }
    return input;
}

function field(label, input) {
    const wrapper = element("label", "admin-field");
    wrapper.append(element("span", null, label), input);
    return wrapper;
}

function listing(rows, headers, toRow, {search, filters = []} = {}) {
    let page = 0;
    const perPage = 10;
    const wrapper = element("div");
    const toolbar = element("div", "admin-toolbar");
    const query = element("input");
    query.type = "search";
    query.placeholder = "Search";
    if (search) toolbar.append(field("Search", query));
    const controls = filters.map(([name, options, test]) => {
        const control = select(options, "All");
        toolbar.append(field(name, control));
        return {control, test};
    });
    const contents = element("div");
    if (toolbar.childElementCount) wrapper.append(toolbar);
    wrapper.append(contents);

    function draw() {
        const q = query.value.trim().toLowerCase();
        const found = rows.filter(row => (!search || search(row).toLowerCase().includes(q)) &&
            controls.every(({control, test}) => !control.value || test(row, control.value)));
        const pages = Math.max(1, Math.ceil(found.length / perPage));
        page = Math.min(Math.max(0, page), pages - 1);
        const pagination = element("div", "admin-pagination");
        const back = button("Previous", "secondary", () => { page--; draw(); });
        const next = button("Next", "secondary", () => { page++; draw(); });
        back.disabled = page === 0;
        next.disabled = page >= pages - 1;
        pagination.append(back, note(`Page ${page + 1} of ${pages} · ${found.length} results`), next);
        contents.replaceChildren(found.length ? table(headers, found.slice(page * perPage, (page + 1) * perPage).map(toRow))
            : panel(null, note("No matching records.")), pagination);
    }
    toolbar.addEventListener("input", () => { page = 0; draw(); });
    draw();
    return wrapper;
}

function formDialog(title, fields, confirm, {danger = false, copy, onSaved}) {
    const previous = document.activeElement;
    const modal = element("dialog", "admin-dialog");
    modal.setAttribute("aria-labelledby", "admin-dialog-title");
    const heading = element("h2", null, title);
    heading.id = "admin-dialog-title";
    const form = element("form", "account-form");
    if (copy) form.append(note(copy));
    for (const item of fields) form.append(item);
    const feedback = element("p", "form-status");
    feedback.setAttribute("role", "status");
    const actions = element("div", "actions");
    const dismiss = button("Cancel", "secondary", () => modal.close());
    const save = button(confirm, danger ? "danger" : "primary");
    save.type = "submit";
    actions.append(dismiss, save);
    form.append(feedback, actions);
    form.onsubmit = async event => {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = dismiss.disabled = true;
        feedback.textContent = "";
        try {
            await onSaved(new FormData(form));
            modal.close();
        } catch (error) {
            feedback.textContent = error.status ? error.message : "Unable to save. Try again.";
        } finally {
            save.disabled = dismiss.disabled = false;
        }
    };
    modal.addEventListener("cancel", event => { if (save.disabled) event.preventDefault(); });
    modal.append(heading, form);
    modal.addEventListener("close", () => {
        modal.remove();
        (previous?.isConnected ? previous : document.querySelector(".admin-main h1"))?.focus();
    }, {once: true});
    document.body.append(modal);
    modal.showModal();
    if (danger) dismiss.focus();
}

function input(name, label, value, {type = "text", required = true, max, options, step} = {}) {
    const item = options ? select(options) : element(type === "textarea" ? "textarea" : "input");
    if (!options && type !== "textarea") item.type = type;
    item.name = name;
    item.value = value ?? "";
    item.required = required;
    if (max) item.maxLength = max;
    if (step) item.step = step;
    return field(label, item);
}

function platformChoices(used) {
    const group = element("fieldset", "choice-group");
    group.append(element("legend", null, "Supported Platforms"));
    const choices = element("div", "choice-options");
    for (const platform of platforms) {
        const label = element("label", "choice");
        const check = element("input");
        check.type = "checkbox";
        check.name = "platforms";
        check.value = platform;
        check.checked = used.includes(platform);
        label.append(check, platform);
        choices.append(label);
    }
    group.append(choices);
    return group;
}

const availability = [["true", "Available"], ["false", "Archived"]];
const accountStates = [["false", "Active"], ["true", "Suspended"]];
const uniq = values => [...new Set(values)].filter(Boolean).sort().map(value => [value, value]);

function gameEditor(game, api, saved) {
    formDialog(game ? "Edit Game" : "Add Game", [
        input("title", "Game Title", game?.title, {max: 255}),
        input("description", "Description", game?.description, {type: "textarea", max: 4000}),
        input("genre", "Genre (comma-separated for multiple genres)", game?.genre, {max: 32}),
        platformChoices(game?.platforms ?? []),
        input("coverUrl", "Cover Image URL", game?.coverUrl, {required: false, max: 2048}),
        input("bannerUrl", "Banner Image URL", game?.bannerUrl, {required: false, max: 2048}),
        input("releaseDate", "Release Date", game?.releaseDate, {type: "date", required: false}),
        input("available", "Availability", String(game?.available ?? true), {options: availability})
    ], "Save Game", {onSaved: async data => {
        const payload = Object.fromEntries(data);
        payload.platforms = data.getAll("platforms");
        payload.available = payload.available === "true";
        payload.releaseDate ||= null;
        await api(game ? "/games/" + game.id : "/games", game ? "PUT" : "POST", payload);
        await saved(game ? "Game updated." : "Game added.");
    }});
}

function gameCover(game) {
    const url = imageSource(game.coverUrl);
    if (!url) return avatar();
    const img = element("img", "admin-cover");
    img.src = url;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.loading = "lazy";
    img.onerror = () => img.replaceWith(avatar());
    return img;
}

async function gamesPage(api, saved) {
    const games = await api("/games");
    const add = button("Add Game", "primary", () => gameEditor(null, api, saved));
    const list = listing(games, ["ID", "Cover", "Title", "Genre", "Platforms", "Availability", "Date Added", "Actions"], game => {
        const actions = element("div", "admin-row-actions");
        actions.append(button("Edit", "secondary", () => gameEditor(game, api, saved)));
        const title = game.available ? "Archive Game" : "Restore Game";
        actions.append(button(game.available ? "Remove" : "Restore", game.available ? "danger-outline" : "secondary",
            () => formDialog(title, [], title, {danger: game.available, copy: game.available
                ? `Archive ${game.title}? Existing favorites and support links will be preserved.`
                : `Restore ${game.title} to the public catalog?`, onSaved: async () => {
                await api("/games/" + game.id + "/availability", "PUT", {available: !game.available});
                await saved(game.available ? "Game archived." : "Game restored.");
            }})));
        return [game.id, gameCover(game), game.title, game.genre, game.platforms.join(", ") || "—",
            badge(game.available ? "AVAILABLE" : "ARCHIVED"), date(game.addedAt), actions];
    }, {search: game => game.title, filters: [
        ["Genre", uniq(games.flatMap(game => game.genre.split(",").map(value => value.trim()))),
            (game, filter) => game.genre.split(",").some(value => value.trim() === filter)],
        ["Platform", uniq(games.flatMap(game => game.platforms)), (game, filter) => game.platforms.includes(filter)],
        ["Availability", availability, (game, filter) => String(game.available) === filter]
    ]});
    const actions = element("div", "admin-page-actions");
    actions.append(add);
    return [actions, list];
}

function accountFilters() {
    return [
        ["Account Status", accountStates, (user, filter) => String(user.suspended) === filter],
        ["Role", roles.map(role => [role, role]), (user, filter) => user.role === filter],
        ["Subscription", statuses, (user, filter) => user.subscriptionStatus === filter]
    ];
}

async function usersPage(api) {
    const users = await api("/users");
    return [listing(users, ["ID", "Avatar", "Name", "Username", "Email", "Role", "Status", "Subscription", "Registered", "Actions"],
        user => [user.id, avatar(), fullName(user), user.username, user.email, user.role,
            badge(user.suspended ? "SUSPENDED" : "ACTIVE"), badge(user.subscriptionStatus), date(user.createdAt),
            anchor("View Account", thisPage("users", user.id), "text-button")],
        {search: user => [fullName(user), user.username, user.email].join(" "), filters: accountFilters()})];
}

function detailsList(values) {
    const list = element("dl", "account-info");
    for (const [label, value] of values) {
        const row = element("div", "account-info-row");
        const dd = element("dd");
        dd.append(value ?? "—");
        row.append(element("dt", null, label), dd);
        list.append(row);
    }
    return list;
}

function adminRows(headers, rows) { return rows.length ? table(headers, rows) : note("No records yet."); }

async function userDetails(id, actor, api, saved) {
    const {user, favorites, subscription, tickets, activity} = await api("/users/" + id);
    const edit = button("Edit Account", "primary", () => formDialog("Edit Account", [
        input("firstName", "First Name", user.firstName, {max: 80}),
        input("lastName", "Last Name", user.lastName, {max: 80}),
        input("username", "Username", user.username, {max: 30}),
        input("email", "Email Address", user.email, {type: "email", max: 255})
    ], "Save Changes", {onSaved: async data => {
        await api("/users/" + id, "PUT", Object.fromEntries(data));
        await saved("Account updated.");
    }}));
    const actions = element("div", "actions");
    actions.append(edit);
    if (user.id !== actor.id) {
        actions.append(button("Change Role", "secondary", () => formDialog("Change User Role", [
            input("role", "Role", user.role, {options: roles.map(role => [role, role])})
        ], "Confirm Role Change", {copy: "Changing a role revokes the account’s existing sessions.", onSaved: async data => {
            await api("/users/" + id + "/access", "PUT", {role: data.get("role"), suspended: user.suspended});
            await saved("Role updated.");
        }})));
        const title = user.suspended ? "Reactivate Account" : "Suspend Account";
        actions.append(button(title, user.suspended ? "secondary" : "danger-outline", () => formDialog(title, [], title,
            {danger: !user.suspended, copy: user.suspended ? "Allow this account to sign in again?"
                : "Suspend this account and revoke its existing sessions?", onSaved: async () => {
                await api("/users/" + id + "/access", "PUT", {role: user.role, suspended: !user.suspended});
                await saved(user.suspended ? "Account reactivated." : "Account suspended.");
            }})));
    }
    return [anchor("Back to Manage Users", thisPage("users"), "back-link"),
        panel(fullName(user), avatar(user.avatar), detailsList([
            ["User ID", user.id], ["Username", user.username], ["Email", user.email], ["Role", user.role],
            ["Status", badge(user.suspended ? "SUSPENDED" : "ACTIVE")], ["Registered", date(user.createdAt)],
            ["Favorites", favorites], ["Subscription", badge(subscription.status)]
        ]), actions),
        panel("Subscription", anchor("Manage Subscription and History", thisPage("subscriptions", id), "text-button")),
        panel("Support Ticket History", adminRows(["Ticket", "Subject", "Status", "Updated"], tickets.map(ticket => [
            anchor(ticket.number, thisPage("support-staff", ticket.id), "text-button"),
            ticket.subject, badge(ticket.status), timestamp(ticket.updatedAt)]))),
        panel("Account Activity", adminRows(["Action", "Details", "Time"], activity.map(row => [readable(row.action), row.details, timestamp(row.createdAt)])))];
}

function planEditor(plan, api, saved) {
    formDialog("Edit " + plan.name, [
        input("name", "Plan Name", plan.name, {max: 60}),
        input("description", "Description", plan.description, {type: "textarea", max: 255}),
        input("monthlyPrice", "Monthly Price (USD)", plan.monthlyPrice, {type: "number", step: ".01"}),
        input("benefits", "Benefits (one per line)", plan.benefits.join("\n"), {type: "textarea", max: 1000}),
        input("available", "Available for New Selection", String(plan.available), {options: [["true", "Available"], ["false", "Unavailable"]]})
    ], "Save Plan", {copy: "Existing subscription agreements keep their original terms and price.", onSaved: async data => {
        await api("/subscription-plans/" + plan.id, "PUT", {
            name: data.get("name"), description: data.get("description"), monthlyPrice: data.get("monthlyPrice"),
            benefits: data.get("benefits").split(/\r?\n/).map(line => line.trim()).filter(Boolean),
            available: data.get("available") === "true"
        });
        await saved("Subscription plan updated.");
    }});
}

async function subscriptionList(api, saved) {
    const [records, plans] = await Promise.all([api("/subscriptions"), api("/subscription-plans")]);
    return [listing(records, ["ID", "Customer", "Email", "Plan", "Monthly Price", "Status", "Start", "Next Billing", "Canceled", "Actions"],
        row => [row.id, fullName(row), row.email, row.planName, money.format(row.monthlyPrice), badge(row.status),
            date(row.startDate), date(row.nextBillingDate), timestamp(row.canceledAt),
            anchor("Manage", thisPage("subscriptions", row.userId), "text-button")],
        {search: row => [fullName(row), row.email].join(" "), filters: [
            ["Plan", plans.map(plan => [plan.id, plan.name]), (row, filter) => row.planId === filter],
            ["Status", statuses.filter(status => status !== "NONE"), (row, filter) => row.status === filter]
        ]}),
        panel("Subscription Plans", adminRows(["Plan", "Price", "Availability", "Actions"], plans.map(plan => [
            plan.name, money.format(plan.monthlyPrice), badge(plan.available ? "AVAILABLE" : "DISABLED"),
            button("Edit Plan", "secondary", () => planEditor(plan, api, saved))
        ]))),
        panel("Start a Subscription", note("Open a customer's account to activate a plan when they have no active subscription."),
            anchor("Find Customer", thisPage("users"), "text-button"))];
}

async function subscriptionDetails(id, api, saved) {
    const [detail, plans] = await Promise.all([api("/subscriptions/users/" + id), api("/subscription-plans")]);
    const state = detail.current;
    const current = state.subscription;
    const active = state.status === "ACTIVE";
    const choices = plans.filter(plan => plan.available && (!active || plan.id !== current.plan.id));
    const actions = element("div", "actions");
    const path = "/subscriptions/users/" + id;
    if (!detail.suspended && choices.length) {
        const title = active ? "Change Plan" : "Activate Subscription";
        actions.append(button(title, "primary", () => formDialog(title, [
            input("planId", "Subscription Plan", choices[0].id,
                {options: choices.map(plan => [plan.id, plan.name + " · " + money.format(plan.monthlyPrice) + "/month"])})
        ], active ? "Confirm Change" : "Confirm Activation", {copy: "This starts a new simulated monthly period. No payment is collected.", onSaved: async data => {
            const planId = data.get("planId");
            const quote = await request("/api/subscriptions/plans/" + planId + "/quote");
            await api(path, active ? "PUT" : "POST", {planId, currentId: current?.id ?? null,
                startDate: quote.startDate, monthlyPrice: choices.find(plan => plan.id === planId).monthlyPrice});
            await saved(active ? "Plan changed." : "Subscription activated.");
        }})));
    }
    if (active) actions.append(button("Cancel Subscription", "danger-outline", () => formDialog("Cancel Subscription", [
        input("reason", "Reason (optional)", "", {type: "textarea", max: 500, required: false})
    ], "Confirm Cancellation", {danger: true, copy: "Simulated access continues until " + date(current.nextBillingDate) + ".", onSaved: async data => {
        await api(path + "/cancel", "POST", {currentId: current.id, reason: data.get("reason")});
        await saved("Subscription canceled.");
    }})));
    return [anchor("Back to Subscriptions", thisPage("subscriptions"), "back-link"),
        panel(detail.name, note(detail.email), detailsList([
            ["Status", badge(state.status)], ["Plan", current?.plan.name], ["Monthly Price", current ? money.format(current.monthlyPrice) : null],
            ["Start Date", date(current?.startDate)], ["Next Billing", date(current?.nextBillingDate)],
            ["Access Ends", date(current?.endDate)], ["Canceled", timestamp(current?.canceledAt)]
        ]), ...(current ? [note("Benefits: " + current.plan.benefits.join(" · "))] : []), actions),
        panel("Subscription History", adminRows(["ID", "Plan", "Price", "Status", "Started", "Ended", "Canceled"], detail.history.map(row => [
            row.id, row.plan.name, money.format(row.monthlyPrice), badge(row.status), date(row.startDate), date(row.endDate), timestamp(row.canceledAt)
        ])))];
}

async function featurePage(api, saved) {
    const features = await api("/features");
    const form = element("form", "admin-feature-form");
    for (const feature of features) {
        const card = panel(feature.name, note(feature.description), badge(feature.enabled ? "ENABLED" : "DISABLED"),
            note("Last updated " + timestamp(feature.updatedAt) + (feature.updatedBy ? " by administrator " + feature.updatedBy : "")));
        card.append(input(feature.key, "Availability", String(feature.enabled),
            {options: [["true", "Enable"], ["false", "Disable"]]}));
        form.append(card);
    }
    const save = button("Save Changes", "primary");
    save.type = "submit";
    form.append(save);
    form.onsubmit = event => {
        event.preventDefault();
        const formData = new FormData(form);
        const flags = Object.fromEntries(features.flatMap(feature => {
            const enabled = formData.get(feature.key) === "true";
            return enabled === feature.enabled ? [] : [[feature.key, enabled]];
        }));
        if (!Object.keys(flags).length) {
            saved("No feature settings changed.");
            return;
        }
        formDialog("Save Feature Changes", [], "Confirm Changes", {copy: "These settings affect the customer-facing site and APIs.",
            onSaved: async () => {
                await api("/features", "PUT", {features: flags});
                await saved("Feature settings saved.");
            }});
    };
    return [form];
}

function activityRows(row) {
    return [row.id, row.adminId, readable(row.action), readable(row.entityType), row.entityId, row.details, timestamp(row.createdAt)];
}

const activityHeaders = ["ID", "Admin ID", "Action", "Entity", "Entity ID", "Details", "Time"];

async function activityPage(api) {
    const rows = await api("/activity-logs");
    return [listing(rows, activityHeaders, activityRows, {
        search: row => [row.adminId, row.entityId, readable(row.action), row.details].join(" "),
        filters: [["Action", uniq(rows.map(row => row.action)).map(([key]) => [key, readable(key)]), (row, value) => row.action === value],
            ["Entity", uniq(rows.map(row => row.entityType)).map(([key]) => [key, readable(key)]), (row, value) => row.entityType === value]]
    })];
}

async function dashboard(api) {
    const data = await api("/dashboard");
    const totals = element("div", "admin-totals");
    for (const [label, value] of Object.entries(data.totals)) {
        totals.append(panel(null, note(label), element("strong", null, value)));
    }
    const sections = element("div", "admin-overview");
    sections.append(
        panel("Subscription Distribution", adminRows(["Plan", "Active Subscriptions"], data.distribution.map(row => [row.name, row.total]))),
        panel("Recent Registrations", adminRows(["Name", "Registered"], data.users.map(row => [
            anchor(fullName(row), thisPage("users", row.id), "text-button"), date(row.createdAt)]))),
        panel("Recently Added Games", adminRows(["Game", "Genre", "Added"], data.games.map(row => [row.title, row.genre, date(row.addedAt)]))),
        panel("Recent Support Requests", adminRows(["Ticket", "Subject", "Status"], data.tickets.map(row => [
            anchor(row.number, thisPage("support-staff", row.id), "text-button"), row.subject, badge(row.status)]))));
    return [totals, sections, panel("Recent Administrative Activity", adminRows(activityHeaders, data.activity.map(activityRows)))];
}

export async function adminPage(container, {profile, token, loading, section, id, announce, signIn, logout, expired}) {
    const run = ++version;
    if (!profile?.admin) {
        document.body.classList.remove("admin-mode");
        const card = panel("Admin Portal", note(loading ? "Loading your account…" : profile
            ? "Administrator access is required." : "Sign in with an administrator account."));
        if (!profile && !loading) card.append(button("Sign In", "primary", () => signIn()));
        card.append(anchor("Return to GameFlix", "/", "back-link"));
        container.replaceChildren(card);
        return;
    }
    document.body.classList.add("admin-mode");
    const wrap = element("div", "admin-portal");
    const header = element("header", "admin-top");
    const brand = anchor("GAME", thisPage("dashboard"), "brand");
    brand.append(element("span", null, "FLIX"));
    const mark = element("span", "brand-mark");
    mark.append(icon("game"));
    brand.prepend(mark);
    const profileMenu = element("details");
    const summary = element("summary", "icon-button");
    summary.setAttribute("aria-label", "Administrator account");
    summary.append(icon("user"));
    const dropdown = element("div", "dropdown");
    dropdown.append(anchor("My Account", thisPage("account")), button("Logout", "quiet", logout));
    profileMenu.append(summary, dropdown);
    header.append(brand, element("span", "admin-portal-label", "Admin Portal"), profileMenu);
    const sidebar = element("nav", "admin-sidebar");
    sidebar.setAttribute("aria-label", "Administrative navigation");
    for (const [value, label] of Object.entries(nav)) {
        const item = anchor(label, thisPage(value));
        if (value === section) item.setAttribute("aria-current", "page");
        sidebar.append(item);
    }
    sidebar.append(button("Logout", "secondary", logout));
    const main = element("div", "admin-main");
    const heading = element("h1", null, section === "account" ? "My Account" : nav[section] || "Dashboard");
    heading.tabIndex = -1;
    const workspace = element("div", "admin-workspace");
    main.append(heading, workspace);
    wrap.append(header, sidebar, main);
    container.replaceChildren(wrap);

    if (section === "support-staff") {
        await supportPage(workspace, {
            profile, token, signIn, announce, staff: true, ticketId: id, embedded: true,
            staffUrl: thisPage("support-staff")
        });
        return;
    }

    const api = (path, method = "GET", body) => request("/api/admin" + path, {method, token, body});
    async function display() {
        workspace.replaceChildren(note("Loading…"));
        try {
            const results = await (section === "games" ? gamesPage(api, saved)
                : section === "users" ? id ? userDetails(id, profile, api, saved) : usersPage(api)
                : section === "subscriptions" ? id ? subscriptionDetails(id, api, saved) : subscriptionList(api, saved)
                : section === "account" ? userDetails(profile.id, profile, api, saved)
                : section === "features" ? featurePage(api, saved)
                : section === "activity" ? activityPage(api) : dashboard(api));
            if (run === version) workspace.replaceChildren(...results);
        } catch (error) {
            if (run !== version) return;
            if (error.status === 401 || error.status === 403) expired(error);
            else workspace.replaceChildren(panel(null, note(error.message || "The admin data could not be loaded.")));
        }
    }

    async function saved(message) {
        if (run !== version) return;
        await display();
        if (run === version) announce(message);
    }

    await display();
}
