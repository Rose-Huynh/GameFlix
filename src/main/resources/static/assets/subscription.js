import {request} from "./api.js";
import {element, icon} from "./ui.js";

const labels = {ACTIVE: "Active", CANCELED: "Canceled", EXPIRED: "Expired", NONE: "No Subscription"};
const priceFormat = new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"});
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeZone: "UTC"});
const endpoint = "/api/subscriptions";
const signInUrl = "/?view=signin&next=subscription";
let generation = 0;
let plansRequest;

export const subscriptionLabel = status => labels[status] || "Not available";
export const currentSubscription = token => request(`${endpoint}/me`, {token});

const date = value => value ? dateFormat.format(new Date(value)) : "—";

function button(label, style = "secondary") {
    const item = element("button", `button ${style}`, label);
    item.type = "button";
    return item;
}

function signInLink() {
    const item = element("a", "button primary", "Sign In");
    item.href = signInUrl;
    return item;
}

function benefits(items) {
    const list = element("ul", "plan-benefits");
    for (const item of items) list.append(element("li", null, item));
    return list;
}

function rows(values) {
    const list = element("dl", "subscription-dates");
    for (const [label, value] of values) {
        const row = element("div");
        row.append(element("dt", null, label), element("dd", null, value));
        list.append(row);
    }
    return list;
}

function badge(status) {
    return element("span", `subscription-status status-${status.toLowerCase()}`, subscriptionLabel(status));
}

function card(plan, current, choose, allowed) {
    const highlighted = plan.id === "standard";
    const selected = current?.status === "ACTIVE" && current.plan.id === plan.id;
    const panel = element("article", highlighted ? "plan-card plan-highlight" : "plan-card");
    if (highlighted) panel.append(element("p", "plan-featured", "Most Popular"));
    panel.append(icon(plan.id === "basic" ? "game" : plan.id === "premium" ? "diamond" : "plan"),
        element("h2", null, plan.name));
    const price = element("p", "plan-price", priceFormat.format(plan.monthlyPrice));
    price.append(element("span", null, "per month"));
    panel.append(price, benefits(plan.benefits));
    const action = button(selected ? "Current Plan" : !allowed ? "Unavailable" : current?.status === "ACTIVE" ? "Change Plan" : "Select Plan",
        highlighted ? "primary" : "secondary");
    action.disabled = selected || !allowed;
    action.setAttribute("aria-label", `${action.textContent} · ${plan.name}`);
    action.onclick = () => choose(plan.id);
    panel.append(action);
    return panel;
}

function dialog(title, content, cancelLabel, confirmLabel, style, submit, successFocus) {
    const modal = element("dialog", "subscription-dialog");
    modal.setAttribute("aria-labelledby", "subscription-dialog-heading");
    const heading = element("h2", null, title);
    heading.id = "subscription-dialog-heading";
    const status = element("p", "form-status");
    status.setAttribute("role", "status");
    const actions = element("div", "actions");
    const dismiss = button(cancelLabel);
    const confirm = button(confirmLabel, style);
    dismiss.onclick = () => modal.close();
    modal.addEventListener("cancel", event => {
        if (confirm.disabled) event.preventDefault();
    });
    let completed = false;
    confirm.onclick = async () => {
        status.textContent = "";
        confirm.disabled = dismiss.disabled = true;
        try {
            await submit();
            completed = true;
            modal.close();
        } catch (error) {
            status.textContent = error.status ? error.message : "The request failed. Try again.";
        } finally {
            confirm.disabled = dismiss.disabled = false;
        }
    };
    actions.append(dismiss, confirm);
    modal.append(heading, ...content, status, actions);
    modal.addEventListener("close", () => {
        modal.remove();
        if (completed) successFocus.focus();
    }, {once: true});
    document.body.append(modal);
    modal.showModal();
    dismiss.focus();
}

function history(token) {
    const details = element("details", "subscription-history");
    details.append(element("summary", null, "Subscription History"));
    const items = element("div", "history-entries");
    details.append(items);
    details.addEventListener("toggle", async () => {
        if (!details.open) return;
        items.replaceChildren(element("p", "muted", "Loading history…"));
        try {
            const entries = await request(`${endpoint}/me/history`, {token});
            items.replaceChildren();
            for (const item of entries) {
                const row = element("div", "history-entry");
                row.append(element("strong", null, item.plan.name), badge(item.status),
                    element("p", "muted", `${date(item.startDate)} · ${item.endDate ? date(item.endDate) : "Current period"}`));
                items.append(row);
            }
            if (!entries.length) items.append(element("p", "muted", "No subscription history yet."));
        } catch {
            items.replaceChildren(element("p", "muted", "History could not be loaded. Close and reopen to retry."));
        }
    });
    return details;
}

function currentPanel(state, token, loading, failed, manage, cancel) {
    const panel = element("aside", "account-card subscription-current");
    panel.append(element("h2", null, "Current Subscription"));
    if (loading || failed) {
        panel.append(element("p", "muted", loading ? "Loading your subscription…" : "Your subscription could not be loaded. Reload to retry."));
        return panel;
    }
    panel.append(badge(state.status));
    const current = state.subscription;
    if (!current) {
        panel.append(element("p", "muted", token ? "Select a plan to start a simulated subscription."
            : "Sign in to view your subscription or select a plan."));
        if (!token) panel.append(signInLink());
    } else {
        panel.append(element("h3", null, current.plan.name), element("p", null, `${priceFormat.format(current.monthlyPrice)} per month`));
        const dates = [["Start date", date(current.startDate)],
            ["Next simulated billing date", current.status === "ACTIVE" ? date(current.nextBillingDate) : "—"]];
        if (current.endDate) dates.push(["Access ends", date(current.endDate)]);
        panel.append(rows(dates));
        if (current.status === "CANCELED") {
            panel.append(element("p", "muted", "Simulated access remains available until the end date. You can select a new plan at any time."));
        } else if (current.status === "EXPIRED") {
            panel.append(element("p", "muted", "This subscription period ended. Select a plan to start a new one."));
        }
        const manageButton = button("Manage Subscription");
        manageButton.onclick = manage;
        panel.append(manageButton);
        if (current.status === "ACTIVE") {
            const cancelButton = button("Cancel Subscription", "danger-outline");
            cancelButton.onclick = cancel;
            panel.append(cancelButton);
        }
    }
    if (token) panel.append(history(token));
    return panel;
}

export async function subscriptionPage(container, {token, sidebar, announce, unauthorized, loadingSession, canActivate, canChange}) {
    const version = ++generation;
    const layout = element("div", sidebar ? "account-layout subscription-layout" : "subscription-layout");
    const content = element("div", "account-main");
    content.append(element("h1", "account-title", "Subscription Plans"),
        element("p", "muted", "Choose a plan that fits your gaming needs."),
        element("p", "subscription-disclosure",
            "This is a simulation. Prices and benefits describe proposed plans. No payments are collected, and plan benefits are not enforced."));
    const grid = element("div", "subscription-grid");
    const plansGrid = element("div", "plan-grid");
    plansGrid.id = "subscription-plan-options";
    plansGrid.tabIndex = -1;
    plansGrid.setAttribute("aria-label", "Available subscription plans");
    plansGrid.append(element("p", "muted", "Loading plans…"));
    content.append(grid);
    if (sidebar) layout.append(sidebar);
    layout.append(content);
    container.replaceChildren(layout);

    let state = {status: "NONE", subscription: null};
    let plans = [];
    let failed = false;
    let plansFailed = false;
    let loading = Boolean(token) || loadingSession;
    let opening = false;

    function draw() {
        if (version !== generation) return;
        plansGrid.replaceChildren();
        if (plans.length) {
            for (const plan of plans) plansGrid.append(card(plan, state.subscription, choose, state.status === "ACTIVE" ? canChange : canActivate));
        } else {
            plansGrid.append(element("p", "muted", plansFailed ? "Plans could not be loaded. Reload to retry." : "There are no plans available."));
        }
        if (state.status === "ACTIVE" ? !canChange : !canActivate) {
            plansGrid.append(element("p", "muted", state.status === "ACTIVE" ? "Plan changes are currently unavailable."
                : "New subscription activation is currently unavailable."));
        }
        const summary = currentPanel(state, token, loading, failed,
            () => plansGrid.focus(), cancel);
        grid.replaceChildren(plansGrid, summary);
    }

    function changed(result, message) {
        if (version !== generation) return;
        state = result;
        draw();
        announce(message);
    }

    async function mutation(path, options) {
        try {
            return await request(path, {...options, token});
        } catch (error) {
            if (error.status === 401) unauthorized();
            if (error.status === 409 && version === generation) {
                try {
                    state = await currentSubscription(token);
                    draw();
                } catch {
                    // Keep the server's conflict message in the confirmation dialog.
                }
            }
            throw error;
        }
    }

    async function choose(planId) {
        if (loading || opening) return;
        if (!token) {
            location.assign(signInUrl);
            return;
        }
        if (failed) {
            announce("Your current subscription could not be loaded. Reload before choosing a plan.");
            return;
        }
        opening = true;
        try {
            const quote = await request(`${endpoint}/plans/${encodeURIComponent(planId)}/quote`);
            if (version !== generation) return;
            const change = state.status === "ACTIVE";
            const currentId = state.subscription?.id ?? null;
            const title = change ? "Confirm Plan Change" : "Confirm Subscription";
            const details = [element("h3", null, quote.plan.name), benefits(quote.plan.benefits),
                rows([["Monthly price", priceFormat.format(quote.plan.monthlyPrice)],
                    ["Start date", date(quote.startDate)], ["Next simulated billing date", date(quote.nextBillingDate)]]),
                element("p", "muted", change
                    ? "This change starts a new simulated month immediately. No payment is collected."
                    : "Your simulated subscription ends on the next billing date unless you choose another plan. No payment is collected.")];
            dialog(title, details, "Cancel", change ? "Confirm Plan Change" : "Confirm Subscription", "primary", async () => {
                const result = await mutation(`${endpoint}/me`, {method: change ? "PUT" : "POST",
                    body: {planId, currentId, startDate: quote.startDate, monthlyPrice: quote.plan.monthlyPrice}});
                changed(result, change ? "Subscription plan changed." : "Subscription activated.");
            }, plansGrid);
        } catch (error) {
            if (version === generation) announce(error.status ? error.message : "Plan details could not be loaded.");
        } finally {
            opening = false;
        }
    }

    function cancel() {
        const current = state.subscription;
        const label = element("label", null, "Cancellation reason (optional)");
        label.htmlFor = "subscription-cancel-reason";
        const reason = element("textarea");
        reason.id = label.htmlFor;
        reason.maxLength = 500;
        const field = element("div", "account-field cancellation-reason");
        field.append(label, reason);
        dialog("Cancel Subscription", [element("h3", null, current.plan.name), benefits(current.plan.benefits),
            rows([["Access ends", date(current.nextBillingDate)]]), field],
        "Keep Subscription", "Confirm Cancellation", "danger", async () => {
            const result = await mutation(`${endpoint}/me/cancel`, {method: "POST",
                body: {currentId: current.id, reason: reason.value}});
            changed(result, "Subscription canceled. Access continues until the end date.");
        }, plansGrid);
    }

    grid.append(plansGrid, currentPanel(state, token, loading, false));
    plansRequest ??= request(`${endpoint}/plans`).catch(error => {
        plansRequest = null;
        throw error;
    });
    const [planResult, stateResult] = await Promise.allSettled([
        plansRequest, token ? currentSubscription(token) : Promise.resolve(state)
    ]);
    if (version !== generation) return;
    plansFailed = planResult.status === "rejected";
    if (!plansFailed) plans = planResult.value;
    failed = stateResult.status === "rejected";
    if (failed && stateResult.reason.status === 401) {
        unauthorized();
        return;
    }
    if (!failed) state = stateResult.value;
    loading = loadingSession;
    draw();
}
