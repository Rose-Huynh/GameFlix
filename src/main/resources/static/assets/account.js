import {currentSubscription, subscriptionLabel} from "./subscription.js";
import {countries} from "./countries.js";
import {request} from "./api.js";
import {element, icon} from "./ui.js";

const $ = id => document.getElementById(id);
const platformOptions = ["PC", "PlayStation 4", "PlayStation 5", "Xbox One", "Xbox Series X/S", "Nintendo Switch", "macOS"];
const genreOptions = ["Action", "Adventure", "RPG", "Simulation", "Strategy", "Sports"];
const profileFields = [
    ["firstName", "First Name", "text", "given-name", 80],
    ["lastName", "Last Name", "text", "family-name", 80],
    ["username", "Username", "text", "username", 30],
    ["email", "Email Address", "email", "email", 255],
    ["dateOfBirth", "Date of Birth", "date", "bday"],
    ["country", "Country / Region", "select", "country-name"]
];
let editAccountId;

function button(label, className = "button secondary", type = "button") {
    const control = element("button", className, label);
    control.type = type;
    return control;
}

function link(label, href, className) {
    const anchor = element("a", className, label);
    anchor.href = href;
    return anchor;
}

function field(form, [name, label, type, autocomplete, maxLength], value = "", required = false) {
    const wrapper = element("div", "account-field");
    const id = `${form.id}-${name}`;
    const caption = element("label", null, label);
    caption.htmlFor = id;
    if (required) caption.classList.add("required-field");
    const input = element(["select", "textarea"].includes(type) ? type : "input");
    if (input.tagName === "INPUT") input.type = type;
    if (type === "select") {
        input.add(new Option("Select a country or region", ""));
        for (const country of countries) input.add(new Option(country, country));
        if (value && !countries.includes(value)) input.add(new Option(value, value));
    }
    input.id = id;
    input.name = name;
    input.value = value ?? "";
    input.required = required;
    if (autocomplete) input.autocomplete = autocomplete;
    if (maxLength) input.maxLength = maxLength;
    const error = fieldError(wrapper, name, input, id);
    wrapper.prepend(caption, input);
    if (type === "password") {
        const row = element("div", "password-field");
        const toggle = button("Show", "quiet password-toggle");
        toggle.setAttribute("aria-controls", id);
        toggle.setAttribute("aria-label", `Show ${label.toLowerCase()}`);
        toggle.onclick = () => {
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            toggle.textContent = show ? "Hide" : "Show";
            toggle.setAttribute("aria-label", `${toggle.textContent} ${label.toLowerCase()}`);
        };
        row.append(input, toggle);
        wrapper.insertBefore(row, error);
    }
    return wrapper;
}

function fieldError(wrapper, name, control, id) {
    const error = element("small", "field-error");
    error.dataset.field = name;
    error.id = `${id}-error`;
    error.setAttribute("aria-live", "polite");
    control.setAttribute("aria-describedby", error.id);
    wrapper.append(error);
    return error;
}

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeZone: "UTC"}).format(new Date(value));
}

function avatar(source) {
    const picture = element("span", "profile-avatar");
    if (source) {
        const image = element("img");
        image.src = source;
        image.alt = "Profile picture";
        picture.append(image);
    } else {
        picture.append(icon("user"));
        picture.setAttribute("aria-label", "Default avatar");
        picture.setAttribute("role", "img");
    }
    return picture;
}

function pictureField(form, initial) {
    const wrapper = element("div", "account-field picture-field");
    const label = element("label", null, "Profile Picture (optional)");
    const id = `${form.id}-picture`;
    label.htmlFor = id;
    const upload = element("input");
    upload.id = id;
    upload.type = "file";
    upload.accept = "image/png,image/jpeg";
    const remove = button("Remove Picture", "quiet");
    const preview = element("div", "picture-preview");
    const help = element("small", "muted", "PNG or JPEG, up to 512 KB and 1024 × 1024 pixels.");
    const status = fieldError(wrapper, "avatar", upload, id);
    let selected = initial ?? null;
    let selection = 0;
    let loading = false;
    let localError = "";

    function show() {
        preview.replaceChildren(avatar(selected));
        remove.hidden = !selected && !localError && !loading;
        status.textContent = localError;
        upload.setAttribute("aria-invalid", String(Boolean(localError)));
    }

    upload.onchange = async () => {
        const file = upload.files[0];
        if (!file) return;
        const version = ++selection;
        if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 512 * 1024) {
            loading = false;
            localError = "Choose a PNG or JPEG file up to 512 KB.";
            show();
            return;
        }
        loading = true;
        localError = "";
        show();
        let source;
        try {
            source = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });
            const image = new Image();
            image.src = source;
            await image.decode();
            if (version !== selection) return;
            if (image.naturalWidth > 1024 || image.naturalHeight > 1024) {
                localError = "Choose an image up to 1024 × 1024 pixels.";
            } else {
                selected = source;
            }
        } catch {
            if (version === selection) localError = "This image could not be read.";
        } finally {
            if (version === selection) {
                loading = false;
                show();
            }
        }
    };

    remove.onclick = () => {
        selection++;
        loading = false;
        selected = null;
        upload.value = "";
        localError = "";
        show();
    };

    wrapper.prepend(label, preview, upload, help, remove);
    show();
    return {wrapper, value: () => selected, error: () => loading ? "Wait for the image to load." : localError};
}

function choices(form, name, label, options, selected) {
    const group = element("fieldset", "choice-group account-field");
    const row = element("div", "choice-options");
    group.append(element("legend", null, label), row);
    for (const option of options) {
        const labelText = element("label", "choice");
        const input = element("input");
        input.type = "checkbox";
        input.name = name;
        input.value = option;
        input.checked = selected.includes(option);
        labelText.append(input, option);
        row.append(labelText);
    }
    fieldError(group, name, group, `${form.id}-${name}`);
    return group;
}

function profileForm(form, profile, registering = false) {
    const fields = element("div", "account-fields");
    for (const [index, definition] of profileFields.entries()) {
        const [name, label, ...attributes] = definition;
        if (registering && name === "country") continue;
        const required = index < 4;
        const caption = registering && !required ? `${label} (optional)` : label;
        fields.append(field(form, [name, caption, ...attributes], profile?.[name], required));
    }
    if (registering) {
        const details = element("fieldset", "registration-details");
        details.append(element("legend", null, "Account Details"), fields);
        form.append(details);
        return;
    }
    form.append(fields);
    const picture = pictureField(form, profile.avatar);
    form.append(picture.wrapper);
    form.append(field(form, ["biography", "About Me (optional)", "textarea", null, 500], profile.biography),
        choices(form, "platforms", "Preferred Gaming Platforms", platformOptions, profile.platforms),
        choices(form, "genres", "Favorite Genres", genreOptions, profile.genres));
    const reauth = field(form, ["currentPassword", "Current Password (required to change email)", "password", "current-password", 64]);
    const email = form.elements.email;
    const password = reauth.querySelector("input");
    const update = () => {
        password.required = email.value.trim().toLowerCase() !== profile.email;
        reauth.hidden = !password.required;
        if (reauth.hidden) password.value = "";
    };
    email.addEventListener("input", update);
    update();
    form.append(reauth);
    return picture;
}

function profileBody(form, picture) {
    const data = new FormData(form);
    const details = {
        firstName: data.get("firstName").trim(),
        lastName: data.get("lastName").trim(),
        username: data.get("username").trim(),
        email: data.get("email").trim(),
        dateOfBirth: data.get("dateOfBirth") || null
    };
    if (!picture) return details;
    return {
        ...details,
        country: data.get("country"),
        avatar: picture.value(),
        biography: data.get("biography") ?? null,
        platforms: data.getAll("platforms"),
        genres: data.getAll("genres"),
        currentPassword: data.get("currentPassword")
    };
}

function profileErrors(profile, picture, form) {
    const errors = {};
    if (!profile.firstName) errors.firstName = "Enter your first name.";
    if (!profile.lastName) errors.lastName = "Enter your last name.";
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(profile.username)) errors.username = "Use 3–30 letters, numbers, or underscores.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email) || form.elements.email.validity.typeMismatch) {
        errors.email = "Enter a valid email address.";
    }
    if (form.elements.dateOfBirth.validity.badInput || (profile.dateOfBirth &&
        (profile.dateOfBirth < "1900-01-01" || profile.dateOfBirth > new Date().toISOString().slice(0, 10)))) {
        errors.dateOfBirth = "Enter a date from 1900 through today.";
    }
    const pictureError = picture?.error();
    if (pictureError) errors.avatar = pictureError;
    if (form.elements.currentPassword?.required && !profile.currentPassword) errors.currentPassword = "Enter your current password.";
    return errors;
}

function passwordFields(form, current = false) {
    if (current) form.append(field(form, ["currentPassword", "Current Password", "password", "current-password", 64], "", true));
    const fields = element("div", "account-fields");
    fields.append(
        field(form, ["password", current ? "New Password" : "Password", "password", "new-password", 64], "", true),
        field(form, ["confirmPassword", current ? "Confirm New Password" : "Confirm Password", "password", "new-password", 64], "", true));
    form.append(fields);
}

function passwordErrors(form, body) {
    const errors = {};
    if (form.elements.currentPassword && !body.currentPassword) errors.currentPassword = "Enter your current password.";
    if (body.password.length < 12 || body.password.length > 64 || !body.password.trim() ||
        new TextEncoder().encode(body.password).length > 72) {
        errors.password = "Use 12–64 characters (at most 72 UTF-8 bytes).";
    }
    if (!body.confirmPassword || body.confirmPassword !== body.password) errors.confirmPassword = "Enter the same password again.";
    return errors;
}

function displayErrors(form, errors) {
    for (const slot of form.querySelectorAll("[data-field]")) {
        const name = slot.dataset.field;
        slot.textContent = errors[name] || "";
        const control = form.querySelector(`[aria-describedby~="${slot.id}"]`);
        control?.setAttribute("aria-invalid", String(Boolean(errors[name])));
    }
    form.querySelector('[aria-invalid="true"]')?.focus();
}

function handleSubmit(form, submit, prepare, send, success, onUnauthorized) {
    const status = element("p", "form-status");
    status.setAttribute("role", "status");
    form.insertBefore(status, submit.closest(".actions") ?? submit);
    form.onsubmit = async event => {
        event.preventDefault();
        if (submit.disabled) return;
        status.textContent = "";
        const [body, errors] = prepare();
        displayErrors(form, errors);
        if (Object.keys(errors).length) {
            status.textContent = "Check the highlighted fields.";
            return;
        }
        submit.disabled = true;
        try {
            success(await send(body));
        } catch (error) {
            if (error.status === 401 && onUnauthorized) {
                onUnauthorized();
                return;
            }
            displayErrors(form, error.fields || {});
            status.textContent = error.status ? error.message : "The request could not be completed. Try again.";
        } finally {
            submit.disabled = false;
        }
    };
}

function terms(form, showInfo) {
    const row = element("div", "account-field");
    const line = element("div", "terms-line");
    const check = element("input");
    check.type = "checkbox";
    check.name = "acceptTerms";
    check.id = `${form.id}-terms`;
    check.required = true;
    const label = element("label", null, "I agree to the");
    label.htmlFor = check.id;
    const termsButton = button("Terms of Service", "text-button");
    const privacy = button("Privacy Policy", "text-button");
    termsButton.onclick = () => showInfo("terms");
    privacy.onclick = () => showInfo("privacy");
    line.append(check, label, termsButton, "and", privacy);
    row.append(line);
    fieldError(row, "acceptTerms", check, check.id);
    return row;
}

export function registrationPage(container, {signIn, showInfo}) {
    const layout = element("div", "join-panel");
    const intro = element("div", "join-art");
    intro.append(element("h1", null, "Join GameFlix"),
        element("p", null, "Create an account to explore the catalog and keep your favorite games in one place."));
    const content = element("div", "join-content");
    const form = element("form", "account-form");
    form.id = "registration-form";
    form.noValidate = true;
    profileForm(form, null, true);
    passwordFields(form);
    form.append(terms(form, showInfo));
    const submit = button("Create Account", "button primary", "submit");
    form.append(submit);
    const existing = element("p", "existing-account", "Already have an account? ");
    const login = link("Sign In", "/?view=register&signin=1", "text-button");
    login.onclick = event => { event.preventDefault(); signIn(); };
    existing.append(login);
    content.append(element("h2", null, "Create Account"), form, existing);
    layout.append(intro, content);
    container.replaceChildren(layout);

    handleSubmit(form, submit, () => {
        const profile = profileBody(form);
        const body = {profile, password: form.elements.password.value,
            confirmPassword: form.elements.confirmPassword.value, acceptTerms: form.elements.acceptTerms.checked};
        const errors = {...profileErrors(profile, null, form), ...passwordErrors(form, body)};
        if (!body.acceptTerms) errors.acceptTerms = "Accept the terms and privacy policy to continue.";
        return [body, errors];
    }, body => request("/api/auth/register", {method: "POST", body}), () => {
        const email = form.elements.email.value.trim();
        form.reset();
        signIn("Your account was created. Sign in to continue.", email);
    });
}

function infoList(title, rows) {
    const panel = element("section", "account-card");
    const list = element("dl", "account-info");
    for (const [label, value] of rows) {
        const row = element("div", "account-info-row");
        row.append(element("dt", null, label), element("dd", null, value || "Not provided"));
        list.append(row);
    }
    panel.append(element("h2", null, title), list);
    return panel;
}

export function accountSidebar(currentPage, {logout, supportStaff}) {
    const nav = element("nav", "account-sidebar");
    nav.setAttribute("aria-label", "Account navigation");
    const entries = [
        ["My Account", "user", "/?view=account", currentPage === "account"],
        ["Subscription", "plan", "/?view=subscription", currentPage === "subscription"],
        ["My Tickets", "ticket", "/?view=support", currentPage === "support"],
        ...(supportStaff ? [["Support Staff", "ticket", "/?view=support-staff", currentPage === "support-staff"]] : []),
        ["Settings", "settings", "/?view=account&section=settings", currentPage === "settings"],
        ["Logout", "logout", logout]
    ];
    for (const [label, symbol, target, current] of entries) {
        const control = typeof target === "string" ? link(label, target) : button(label, "quiet");
        control.prepend(icon(symbol));
        if (current) control.setAttribute("aria-current", "page");
        if (typeof target === "function") control.onclick = target;
        nav.append(control);
    }
    return nav;
}

function overview(profile, hooks) {
    const card = element("section", "account-card profile-overview");
    const data = element("div", "overview-text");
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
    data.append(element("h2", null, name || "Your Profile"));
    if (profile.username) data.append(element("p", "accent", `@${profile.username}`));
    data.append(element("p", null, profile.email),
        element("p", null, profile.createdAt ? `Member since ${formatDate(profile.createdAt)}` : "Member since: Not available"));
    const edit = button("Edit Profile");
    edit.onclick = () => openEdit(profile, hooks);
    card.append(avatar(profile.avatar), data, edit);
    return card;
}

function openEdit(profile, hooks) {
    const dialog = $("profile-dialog");
    const form = $("edit-form");
    editAccountId = profile.id;
    form.replaceChildren();
    const picture = profileForm(form, profile);
    const actions = element("div", "actions");
    const save = button("Save Changes", "button primary", "submit");
    const cancel = button("Cancel");
    cancel.onclick = () => dialog.close();
    actions.append(save, cancel);
    form.append(actions);
    handleSubmit(form, save, () => {
        const body = profileBody(form, picture);
        return [body, profileErrors(body, picture, form)];
    }, body => request("/api/users/me", {method: "PUT", token: hooks.token, body}), updated => {
        dialog.close();
        hooks.updated(updated);
    }, hooks.unauthorized);
    dialog.showModal();
}

function securitySettings(hooks) {
    const card = element("section", "account-card");
    const form = element("form", "account-form");
    form.id = "security-form";
    form.noValidate = true;
    passwordFields(form, true);
    const save = button("Change Password", "button primary", "submit");
    form.append(save);
    card.append(element("h2", null, "Change Password"), form);
    handleSubmit(form, save, () => {
        const body = Object.fromEntries(new FormData(form));
        return [body, passwordErrors(form, body)];
    }, body => request("/api/users/me/password", {method: "PUT", token: hooks.token, body}), () => {
        form.reset();
        hooks.announce("Password changed.");
    }, hooks.unauthorized);
    return card;
}

export function accountPage(container, profile, hooks, settings, loading) {
    const dialog = $("profile-dialog");
    if (dialog.open && profile?.id !== editAccountId) dialog.close();
    const page = element("div", "account-layout");
    const content = element("div", "account-main");
    content.append(element("h1", "account-title", settings ? "Settings" : "My Account"));
    if (!profile) {
        const prompt = element("div", "account-card");
        prompt.append(element("p", null, loading ? "Loading your account…" : "Sign in to manage your GameFlix account."));
        if (!loading) {
            const signIn = button("Sign In", "button primary");
            signIn.onclick = () => hooks.signIn();
            prompt.append(signIn);
        }
        content.append(prompt);
        container.replaceChildren(content);
        return;
    }
    content.append(element("p", "muted", settings ? "Manage your account security." : "Manage your profile and gaming preferences."));
    if (settings) content.append(securitySettings(hooks));
    else {
        const columns = element("div", "account-columns");
        const summary = infoList("Account Summary", [
            ["Subscription", "Loading…"], ["Favorites", String(profile.favoritesCount)],
            ["Open Support Tickets", String(profile.unresolvedTickets)], ["Email Verification", "Not available"]]);
        const subscriptionStatus = summary.querySelector("dd");
        currentSubscription(hooks.token).then(state => {
            const status = subscriptionLabel(state.status);
            subscriptionStatus.replaceChildren(link(state.subscription
                ? `${status} · ${state.subscription.plan.name}` : status, "/?view=subscription", "text-button"));
        }).catch(() => { subscriptionStatus.textContent = "Not available"; });
        columns.append(
            infoList("Personal Information", [
                ["First Name", profile.firstName], ["Last Name", profile.lastName], ["Username", profile.username],
                ["Email Address", profile.email], ["Date of Birth", profile.dateOfBirth ? formatDate(profile.dateOfBirth) : null],
                ["Country / Region", profile.country]]),
            summary);
        content.append(overview(profile, hooks), columns, infoList("Gaming Preferences", [
            ["Preferred Platforms", profile.platforms.join(", ")],
            ["Favorite Genres", profile.genres.join(", ")], ["About Me", profile.biography]]));
    }
    page.append(accountSidebar(settings ? "settings" : "account", {...hooks, supportStaff: profile.supportStaff}), content);
    container.replaceChildren(page);
}
