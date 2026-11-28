import {request} from "./api.js";
import {element, icon} from "./ui.js";

const categories = {
    ACCOUNT: "Account Management", SUBSCRIPTION: "Subscription and Billing", TECHNICAL: "Technical Issue",
    CATALOG: "Game Catalog", LOGIN: "Login and Authentication", GENERAL: "General Inquiry", OTHER: "Other"
};
const statuses = {
    OPEN: "Open", IN_PROGRESS: "In Progress", AWAITING_CUSTOMER: "Awaiting Customer Response",
    RESOLVED: "Resolved", CLOSED: "Closed"
};
const priorities = {LOW: "Low", NORMAL: "Normal", HIGH: "High", URGENT: "Urgent"};
const dates = new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeStyle: "short"});
let generation = 0;

function link(label, url, className) {
    const anchor = element("a", className, label);
    anchor.href = url;
    return anchor;
}

function button(label, style = "secondary", type = "button") {
    const item = element("button", "button " + style, label);
    item.type = type;
    return item;
}

function badge(status) {
    return element("span", "ticket-status ticket-" + status.toLowerCase(), statuses[status]);
}

function date(value) {
    return value ? dates.format(new Date(value)) : "—";
}

function select(options, empty, selected) {
    const input = element("select");
    if (empty != null) input.add(new Option(empty, ""));
    for (const [value, label] of Object.entries(options)) input.add(new Option(label, value));
    if (selected != null) input.value = String(selected);
    return input;
}

function field(name, label, control, required = false) {
    const wrapper = element("div", "account-field");
    const caption = element("label", required ? "required-field" : null, label);
    control.name = name;
    control.id = "support-" + name;
    control.required = required;
    caption.htmlFor = control.id;
    const error = element("small", "field-error");
    error.id = control.id + "-error";
    error.dataset.field = name;
    error.setAttribute("aria-live", "polite");
    control.setAttribute("aria-describedby", error.id);
    wrapper.append(caption, control, error);
    return wrapper;
}

function statusText() {
    const text = element("p", "form-status");
    text.setAttribute("role", "status");
    return text;
}

function fieldsWithErrors(form, errors) {
    for (const slot of form.querySelectorAll("[data-field]")) {
        slot.textContent = errors[slot.dataset.field] ?? "";
        form.elements[slot.dataset.field].setAttribute("aria-invalid", String(Boolean(slot.textContent)));
    }
    form.querySelector('[aria-invalid="true"]')?.focus();
}

function submit(form, submitButton, status, action, result) {
    form.noValidate = true;
    form.onsubmit = async event => {
        event.preventDefault();
        if (submitButton.disabled) return;
        const inputs = Object.fromEntries(new FormData(form));
        const errors = {};
        for (const input of form.querySelectorAll("[required]")) {
            if (!input.value.trim()) errors[input.name] = "This field is required.";
        }
        fieldsWithErrors(form, errors);
        status.textContent = Object.keys(errors).length ? "Check the highlighted fields." : "";
        if (status.textContent) return;
        submitButton.disabled = true;
        try {
            result(await action(inputs));
        } catch (error) {
            fieldsWithErrors(form, error.fields || {});
            status.textContent = error.status ? error.message || "The request failed." : "The request failed. Try again.";
        } finally {
            submitButton.disabled = false;
        }
    };
}

function panel(title, copy) {
    const item = element("section", "account-card");
    if (title) item.append(element("h2", null, title));
    if (copy) item.append(element("p", "muted", copy));
    return item;
}

function filters(tickets, staff, url) {
    const wrapper = element("div", "ticket-list");
    const controls = element("div", "support-filters");
    const search = element("input");
    search.type = "search";
    search.placeholder = staff ? "Ticket number, subject, or customer" : "Ticket number or subject";
    const status = select(statuses, "All statuses");
    const category = select(categories, "All categories");
    controls.append(field("search", "Search Tickets", search), field("statusFilter", "Status", status),
        field("categoryFilter", "Category", category));
    const priority = staff ? select(priorities, "All priorities") : null;
    if (priority) controls.append(field("priorityFilter", "Priority", priority));
    const results = element("div");
    wrapper.append(controls, results);

    function draw() {
        const query = search.value.trim().toLowerCase();
        const matching = tickets.filter(ticket => {
            const text = [ticket.number, ticket.subject, staff ? ticket.customer : ""].join(" ").toLowerCase();
            return text.includes(query) && (!status.value || status.value === ticket.status)
                && (!category.value || category.value === ticket.category)
                && (!priority?.value || priority.value === ticket.priority);
        });
        results.replaceChildren(matching.length ? table(matching, staff, url)
            : panel(null, "No tickets match your search or filters."));
    }
    controls.addEventListener("input", draw);
    draw();
    return wrapper;
}

function table(tickets, staff, url) {
    const frame = element("div", "support-table-frame");
    const table = element("table", "support-table");
    const head = element("thead");
    const headers = ["Ticket Number", ...(staff ? ["Customer"] : []), "Subject", "Category",
        ...(staff ? ["Priority"] : []), "Status", ...(staff ? ["Assigned To", "Created"] : []), "Last Updated", "Action"];
    const headerRow = element("tr");
    for (const label of headers) {
        const heading = element("th", null, label);
        heading.scope = "col";
        headerRow.append(heading);
    }
    head.append(headerRow);
    const body = element("tbody");
    for (const ticket of tickets) {
        const row = element("tr");
        const action = link("View Ticket", url(ticket.id), "text-button");
        action.setAttribute("aria-label", "View Ticket " + ticket.number);
        const values = [ticket.number, ...(staff ? [ticket.customer] : []), ticket.subject, categories[ticket.category],
            ...(staff ? [priorities[ticket.priority]] : []), badge(ticket.status),
            ...(staff ? [ticket.assigned?.name ?? "Unassigned", date(ticket.createdAt)] : []), date(ticket.updatedAt), action];
        for (const [index, value] of values.entries()) {
            const cell = element("td");
            cell.dataset.label = headers[index];
            cell.append(value);
            row.append(cell);
        }
        body.append(row);
    }
    table.append(head, body);
    frame.append(table);
    return frame;
}

function openTicketForm(profile, send) {
    const dialog = element("dialog", "support-request-dialog");
    const heading = element("h2", null, "New Support Request");
    heading.id = "support-request-heading";
    dialog.setAttribute("aria-labelledby", heading.id);
    const close = element("button", "icon-button close");
    close.type = "button";
    close.setAttribute("aria-label", "Close support request");
    close.append(icon("close"));
    close.onclick = () => dialog.close();
    const identity = element("dl", "support-identity");
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Not provided";
    for (const [label, value] of [["Customer Name", name], ["Email Address", profile.email],
        ["Username", profile.username || "Not provided"]]) {
        const item = element("div");
        item.append(element("dt", "muted", label), element("dd", null, value));
        identity.append(item);
    }
    const form = element("form", "account-form");
    const subject = element("input");
    subject.maxLength = 160;
    const description = element("textarea");
    description.maxLength = 6000;
    const extra = element("textarea");
    extra.maxLength = 2000;
    const related = select({}, "No related game");
    request("/api/games").then(games => {
        for (const game of games) related.add(new Option(game.title, String(game.id)));
    }).catch(() => {
        related.options[0].textContent = "Game list unavailable";
    });
    const actions = element("div", "actions");
    const save = button("Submit Request", "primary", "submit");
    const status = statusText();
    const cancel = button("Cancel");
    cancel.onclick = () => dialog.close();
    actions.append(save, cancel);
    form.append(field("subject", "Subject", subject, true), field("category", "Issue Category", select(categories, "Select a category"), true),
        field("description", "Detailed Description", description, true), field("gameId", "Related Game (optional)", related),
        field("additionalInfo", "Additional Information (optional)", extra), status, actions);
    submit(form, save, status, body => send("/tickets", "POST", {...body, gameId: body.gameId ? Number(body.gameId) : null}), detail => {
        sessionStorage.setItem("gameflix.supportNotice", "Support request submitted.");
        location.assign("/?view=support&ticket=" + detail.ticket.id);
    });
    dialog.append(close, heading, identity, form);
    dialog.addEventListener("close", () => dialog.remove(), {once: true});
    document.body.append(dialog);
    dialog.showModal();
    subject.focus();
}

function conversation(detail, send, update, path) {
    const card = panel("Conversation");
    const list = element("div", "ticket-conversation");
    for (const item of detail.conversation) {
        if (item.newStatus) {
            list.append(element("p", "ticket-event",
                `${item.sender} changed status from ${statuses[item.previousStatus]} to ${statuses[item.newStatus]} · ${date(item.createdAt)}`));
        } else {
            const message = element("article", item.role === "SUPPORT" ? "ticket-message staff-message" : "ticket-message");
            const header = element("div", "message-meta");
            header.append(element("strong", null, item.sender),
                element("span", "muted", item.role === "SUPPORT" ? "Support staff" : "Customer"),
                element("time", "muted", date(item.createdAt)));
            message.append(header, element("p", "ticket-copy", item.content));
            list.append(message);
        }
    }
    if (!detail.conversation.length) list.append(element("p", "muted", "No replies yet."));
    card.append(list);
    if (detail.canReply) {
        const form = element("form", "account-form");
        const text = element("textarea");
        text.maxLength = 6000;
        const reply = button("Reply", "primary", "submit");
        const status = statusText();
        form.append(field("content", "Your Reply", text, true), status, reply);
        submit(form, reply, status, body => send(path + "/messages", "POST", body), result => update(result, "Reply sent."));
        card.append(form);
    }
    return card;
}

function management(detail, staff, assignees, send, update, path) {
    const card = panel(staff ? "Manage Ticket" : "Resolution");
    const ticket = detail.ticket;
    if (staff) {
        const form = element("form", "account-form");
        const status = statusText();
        const save = button("Save Assignment and Priority", "primary", "submit");
        const options = Object.fromEntries(assignees.map(person => [person.id, person.name]));
        if (ticket.assigned && !options[ticket.assigned.id]) options[ticket.assigned.id] = ticket.assigned.name + " (previous assignee)";
        form.append(field("assignedId", "Assigned Staff", select(options, "Unassigned", ticket.assigned?.id)),
            field("priority", "Priority", select(priorities, null, ticket.priority), true), status, save);
        submit(form, save, status, body => send(path + "/management", "PUT", {
            assignedId: body.assignedId ? Number(body.assignedId) : null, priority: body.priority
        }), result => update(result, "Assignment and priority saved."));
        card.append(form);
    }
    if (detail.allowedStatuses.length) {
        const form = element("form", "account-form");
        const status = statusText();
        const save = button(staff ? "Update Status" : "Confirm", "primary", "submit");
        const options = Object.fromEntries(detail.allowedStatuses.map(value => [value, staff ? statuses[value]
            : value === "CLOSED" ? "Confirm resolution and close" : "Request reopening"]));
        form.append(field("status", staff ? "New Status" : "Resolution Action", select(options, "Choose an action"), true), status, save);
        submit(form, save, status, body => send(path + "/status", "PUT", body), result => update(result, "Ticket status updated."));
        card.append(form);
    }
    return card;
}

function ticketDetails(detail, staff, assignees, send, update, path) {
    const ticket = detail.ticket;
    const card = panel();
    const heading = element("div", "ticket-detail-heading");
    const title = element("div");
    title.append(element("p", "accent", ticket.number), element("h2", null, ticket.subject));
    heading.append(title, badge(ticket.status));
    const metadata = element("div", "support-ticket-meta");
    const items = [["Category", categories[ticket.category]], ["Created", date(ticket.createdAt)],
        ["Last Updated", date(ticket.updatedAt)], ["Assigned Staff", ticket.assigned?.name ?? "Unassigned"]];
    if (detail.relatedGame) items.push(["Related Game", detail.relatedGame.title]);
    if (staff) items.push(["Customer", ticket.customer], ["Priority", priorities[ticket.priority]]);
    for (const [label, value] of items) {
        const item = element("p", "muted", label + " · ");
        item.append(element("strong", null, value));
        metadata.append(item);
    }
    card.append(heading, metadata, element("h3", null, "Original Request"), element("p", "ticket-copy", detail.description));
    if (detail.additionalInfo) card.append(element("h3", null, "Additional Information"),
        element("p", "ticket-copy", detail.additionalInfo));
    const result = [card, conversation(detail, send, update, path)];
    if (staff || detail.allowedStatuses.length) result.push(management(detail, staff, assignees, send, update, path));
    return result;
}

export async function supportPage(container, {profile, token, sidebar, signIn, loading, staff, ticketId, announce, canCreate, embedded = false, staffUrl = "/?view=support-staff"}) {
    const version = ++generation;
    document.querySelector(".support-request-dialog[open]")?.close();
    const rootUrl = staff ? staffUrl : "/?view=support";
    const ticketUrl = id => rootUrl + (embedded ? "&id=" : "&ticket=") + id;
    const layout = element("div", sidebar ? "account-layout support-layout" : "support-layout");
    const content = element("div", embedded ? "admin-support-content" : "account-main");
    if (!embedded) content.append(element("h1", "account-title", staff ? "Customer Support Staff" : "Customer Support"));
    content.append(element("p", "muted", staff ? "Review, assign, and respond to customer requests."
        : "Submit a request, track your tickets, and view responses."));
    if (sidebar) layout.append(sidebar);
    layout.append(content);
    container.replaceChildren(layout);

    if (!profile) {
        const gate = panel(null, loading ? "Loading your account…" : "Sign in to submit and view support requests.");
        if (!loading) {
            const action = button("Sign In", "primary");
            action.onclick = () => signIn();
            gate.append(action);
        }
        content.append(gate);
        return;
    }
    if (staff && !profile.supportStaff) {
        content.append(panel(null, "Support staff access is required."));
        return;
    }
    const workspace = element("div", "support-workspace");
    const send = (path, method = "GET", body) => request("/api/support" + path, {token, method, body});
    if (!staff && canCreate) {
        const action = button("New Support Request", "primary");
        action.prepend(icon("plus"));
        action.onclick = () => openTicketForm(profile, send);
        content.append(action);
    }
    if (!staff && !canCreate) content.append(element("p", "muted", "New support requests are currently unavailable."));
    if (ticketId) content.append(link(staff ? "Back to Staff Queue" : "Back to My Tickets", rootUrl, "back-link"));
    content.append(workspace);
    workspace.append(panel(null, "Loading support requests…"));

    const ticketPath = staff ? "/staff/tickets" : "/tickets";
    try {
        if (ticketId) {
            if (!/^[1-9]\d{0,17}$/.test(ticketId)) {
                workspace.replaceChildren(panel(null, "Ticket not found."));
                return;
            }
            const path = ticketPath + "/" + ticketId;
            const [detail, assignees] = await Promise.all([send(path), staff ? send("/staff/assignees") : []]);
            if (version !== generation) return;
            function draw(result, message) {
                if (version !== generation) return;
                workspace.replaceChildren(...ticketDetails(result, staff, assignees, send, draw, path));
                if (message) {
                    const heading = workspace.querySelector("h2");
                    heading.tabIndex = -1;
                    heading.focus();
                    announce(message);
                }
            }
            draw(detail);
        } else {
            const result = await send(ticketPath);
            if (version !== generation) return;
            const tickets = staff ? result.tickets : result;
            workspace.replaceChildren();
            if (staff) {
                const counts = element("div", "support-counts");
                for (const [label, value] of [["Total Tickets", result.total], ...Object.entries(statuses)
                    .filter(([key]) => key !== "CLOSED").map(([key, label]) => [label, result.counts[key] ?? 0])]) {
                    const card = element("div", "account-card");
                    card.append(element("p", "muted", label), element("strong", null, value));
                    counts.append(card);
                }
                workspace.append(counts);
            }
            if (tickets.length) workspace.append(filters(tickets, staff, ticketUrl));
            else {
                const empty = panel(null, staff ? "No support tickets have been submitted." : "You haven’t submitted any support requests yet.");
                workspace.append(empty);
            }
        }
    } catch (error) {
        if (version !== generation) return;
        workspace.replaceChildren(panel(null, error.status === 401 ? "Your session expired. Sign in again to continue."
            : error.status ? error.message || "Support information could not be loaded." : "Support information could not be loaded."));
        if (error.status === 401) signIn("Sign in again to continue.");
    }
}
