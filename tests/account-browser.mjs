import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const profile = await mkdtemp(join(tmpdir(), 'gameflix-firefox-'));
const firefoxBinary = process.env.FIREFOX_BIN || (process.platform === 'darwin'
    ? '/Applications/Firefox.app/Contents/MacOS/firefox' : 'firefox');
const firefox = spawn(firefoxBinary,
    ['-headless', '-no-remote', '-profile', profile, '--remote-debugging-port', '0', 'about:blank'],
    {stdio: ['ignore', 'pipe', 'pipe']});
let socket;
try {
    const address = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Firefox BiDi startup timed out')), 10000);
        let log = '';
        for (const stream of [firefox.stdout, firefox.stderr]) stream.on('data', data => {
            log += data;
            const match = /WebDriver BiDi listening on (ws:\/\/[^\s]+)/.exec(log);
            if (match) {
                clearTimeout(timer);
                resolve(match[1] + '/session');
            }
        });
        firefox.on('error', reject);
    });
    socket = new WebSocket(address);
    await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, {once: true});
        socket.addEventListener('error', reject, {once: true});
    });
    let nextId = 0;
    const pending = new Map();
    socket.onmessage = ({data}) => {
        const message = JSON.parse(data);
        if (pending.has(message.id)) {
            pending.get(message.id)(message);
            pending.delete(message.id);
        }
    };
    async function call(method, params = {}) {
        const id = ++nextId;
        const result = new Promise(resolve => pending.set(id, resolve));
        socket.send(JSON.stringify({id, method, params}));
        const reply = await Promise.race([result, wait(8000, null, {ref: false})]);
        assert(reply, method + ' timed out');
        assert.equal(reply.type, 'success', JSON.stringify(reply));
        return reply.result;
    }
    await call('session.new', {capabilities: {alwaysMatch: {}}});
    const {context} = await call('browsingContext.create', {type: 'tab'});
    async function navigate(path) {
        await call('browsingContext.navigate', {context, url: process.env.BASE + path, wait: 'complete'});
    }
    async function evaluate(expression) {
        const result = await call('script.evaluate', {target: {context}, expression, awaitPromise: true});
        assert.equal(result.type, 'success', JSON.stringify(result));
        return result.result.value;
    }
    async function until(expression, attempts = 45) {
        for (let i = 0; i < attempts; i++) {
            if (await evaluate(expression)) return;
            await wait(100);
        }
        throw new Error('Condition not reached: ' + expression);
    }
    async function capture(name, width, height) {
        await call('browsingContext.setViewport', {context, viewport: {width, height}});
        assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
        const directory = process.env.GAMEFLIX_TEST_SCREENSHOTS;
        if (directory) {
            const {data} = await call('browsingContext.captureScreenshot', {context});
            await mkdir(directory, {recursive: true});
            await writeFile(join(directory, name + '.png'), Buffer.from(data, 'base64'));
        }
    }
    await navigate('/?view=register');
    await until('!!document.querySelector("#registration-form")');
    assert(await evaluate('!document.querySelector("#registration-form [name=country], #registration-form input[type=file]")'));
    await capture('register-desktop', 1440, 900);
    await capture('register-mobile', 390, 844);
    await evaluate('document.querySelector("#registration-form").requestSubmit()');
    await until('document.querySelector("[data-field=firstName]").textContent.includes("first name")');
    await evaluate(`(() => {
        const form = document.querySelector("#registration-form");
        const data = {firstName:"Sam",lastName:"Browser",username:"browser_sam",email:"browser@example.com",dateOfBirth:"1999-04-11",password:"browser-password-2026",confirmPassword:"mismatch"};
        for (const [key,value] of Object.entries(data)) form.elements[key].value = value;
        form.elements.acceptTerms.checked = true;
        form.querySelector(".password-toggle").click();
        form.requestSubmit();
        return form.elements.password.type;
    })()`).then(type => assert.equal(type, 'text'));
    await until('document.querySelector("[data-field=confirmPassword]").textContent.includes("same password")');
    await evaluate(`(() => {
        const form = document.querySelector("#registration-form");
        form.elements.confirmPassword.value = form.elements.password.value;
        form.requestSubmit();
    })()`);
    await until('document.querySelector("#dialog-copy").textContent.includes("account was created")');
    await evaluate(`document.querySelector("#password").value = "browser-password-2026"; document.querySelector("#auth-form").requestSubmit()`);
    await until('location.search === "" && !document.querySelector("#profile-menu").hidden');
    await until('document.querySelector("#hero-title").textContent === "Orbit Test"');
    await until('document.querySelector("#hero-title").textContent === "Untitled Course"', 85);
    await evaluate('document.querySelector("#hero-rotation").click()');
    assert(await evaluate('document.querySelector("#hero-rotation").getAttribute("aria-label") === "Play banner rotation"'));
    await evaluate('document.querySelector("#hero-previous").click()');
    assert(await evaluate('document.querySelector("#hero-title").textContent === "Orbit Test" && document.querySelector("#hero-link").getAttribute("href") === "/?game=1"'));
    await evaluate('document.querySelector("#hero-next").click()');
    assert(await evaluate('document.querySelector("#hero-title").textContent === "Untitled Course"'));

    const firstPopular = 'document.querySelector("#shelves .shelf:first-child .card h3")?.textContent';
    await until(firstPopular + ' === "Updated audit game"');
    await evaluate(`document.querySelector('.shelf:first-child button[data-game-id="1"]').click()`);
    await until(firstPopular + ' === "Orbit Test"');
    await evaluate(`document.querySelector('.shelf:first-child button[data-game-id="1"]').click()`);
    await until(firstPopular + ' === "Updated audit game"');

    await navigate('/?view=account');
    await until('document.querySelector(".profile-overview")?.textContent.includes("Sam Browser")');
    assert(await evaluate('document.querySelector("#account-page").textContent.includes(new Intl.DateTimeFormat(undefined, {dateStyle:"medium",timeZone:"UTC"}).format(new Date("1999-04-11")))'));
    await capture('account-desktop', 1440, 900);
    await capture('account-mobile', 390, 844);
    await evaluate('document.querySelector(".profile-overview button").click()');
    await until('document.querySelector("#profile-dialog").open');
    assert(await evaluate('document.querySelector("#edit-form select[name=country]").options.length >= 250'));
    await evaluate(`(async () => {
        const file = new File([await (await fetch("/favicon.png")).blob()], "avatar.png", {type:"image/png"});
        const transfer = new DataTransfer();
        transfer.items.add(file);
        const input = document.querySelector("#edit-form-picture");
        input.files = transfer.files;
        input.dispatchEvent(new Event("change"));
        const form = document.querySelector("#edit-form");
        form.elements.firstName.value = "Samantha";
        form.elements.country.value = "United States";
        form.elements.email.value = "sam.new@example.com";
        form.elements.email.dispatchEvent(new Event("input"));
        return form.elements.currentPassword.required;
    })()`).then(required => assert(required));
    await until('!!document.querySelector("#edit-form .picture-preview img")');
    await capture('edit-mobile', 390, 844);
    await evaluate(`document.querySelector("#edit-form").elements.currentPassword.value = "browser-password-2026"; document.querySelector("#edit-form").requestSubmit()`);
    await until('document.querySelector(".profile-overview")?.textContent.includes("sam.new@example.com")');
    assert(await evaluate('!!document.querySelector(".profile-overview img")'));
    assert(await evaluate('document.querySelector(".account-main").textContent.includes("United States")'));
    await navigate('/?view=account&section=settings');
    await until('!!document.querySelector("#security-form")');
    await evaluate(`(() => {
        const form = document.querySelector("#security-form");
        form.elements.currentPassword.value = "browser-password-2026";
        form.elements.password.value = form.elements.confirmPassword.value = "browser-password-changed";
        form.requestSubmit();
    })()`);
    await until('document.querySelector("#notice").textContent.includes("Password changed")');
    await navigate('/?view=browse&genre=Action&q=orbit');
    await until('document.querySelector(".card")?.textContent.includes("Orbit Test")');
    assert.equal(await evaluate('document.querySelectorAll(".card").length'), 1);
    await navigate('/?game=1');
    await until('document.querySelector(".platform-tags")?.textContent.includes("PlayStation 5")');
    assert(await evaluate(`(() => {
        const poster = document.querySelector(".game-detail .cover");
        return document.querySelectorAll("#page-content img").length === 1 && poster.offsetHeight > poster.offsetWidth;
    })()`));
    await evaluate('document.querySelector(".game-detail button").click()');
    await until('document.querySelector(".game-detail button")?.getAttribute("aria-pressed") === "true"');
    await navigate('/?view=account');
    await until('Array.from(document.querySelectorAll(".account-info-row")).some(row => row.textContent === "Favorites1")');
    await navigate('/?view=subscription');
    await until('document.querySelectorAll(".plan-card").length === 3');
    await until('document.querySelector(".subscription-current .subscription-status")?.textContent === "No Subscription"');
    await capture('subscription-desktop', 1440, 900);
    await capture('subscription-tablet', 768, 1024);
    await capture('subscription-mobile', 390, 844);
    assert(await evaluate('document.querySelector(".plan-highlight").textContent.includes("Most Popular")'));
    assert(await evaluate('document.querySelector(".account-sidebar [aria-current=page]").textContent === "Subscription"'));
    await evaluate('document.querySelector(".plan-highlight button").click()');
    await until('document.querySelector(".subscription-dialog")?.open');
    assert(await evaluate('document.querySelector(".subscription-dialog").textContent.includes("$12.99")'));
    await evaluate('document.querySelector(".subscription-dialog .primary").click()');
    await until('document.querySelector(".subscription-current .subscription-status")?.textContent === "Active"');
    assert(await evaluate('document.querySelector(".plan-highlight button").disabled'));
    await navigate('/?view=account');
    await until('Array.from(document.querySelectorAll(".account-info-row")).some(row => row.textContent === "SubscriptionActive · Standard")');
    await navigate('/?view=subscription');
    await until('document.querySelector(".subscription-current .subscription-status")?.textContent === "Active"');
    await evaluate('document.querySelector(".plan-card:last-child button").click()');
    await until('document.querySelector(".subscription-dialog")?.textContent.includes("Confirm Plan Change")');
    await evaluate('document.querySelector(".subscription-dialog .primary").click()');
    await until('document.querySelector(".subscription-current h3")?.textContent === "Premium"');
    await evaluate('document.querySelector(".subscription-current .danger-outline").click()');
    await until('document.querySelector(".subscription-dialog")?.textContent.includes("Keep Subscription")');
    await evaluate('document.querySelector(".subscription-dialog .danger").click()');
    await until('document.querySelector(".subscription-current .subscription-status")?.textContent === "Canceled"');
    await evaluate('document.querySelector(".subscription-history summary").click()');
    await until('document.querySelectorAll(".history-entry").length === 2');
    await evaluate('document.querySelector(".account-sidebar button:last-child").click()');
    await until('!document.querySelector(".account-sidebar") && document.querySelectorAll(".plan-card").length === 3');
    await evaluate('document.querySelector(".plan-highlight button").click()');
    await until('location.search === "?view=signin&next=subscription" && document.querySelector("#dialog").open');
    await evaluate(`document.querySelector("#email").value = "sam.new@example.com";
        document.querySelector("#password").value = "browser-password-changed";
        document.querySelector("#auth-form").requestSubmit()`);
    await until('location.search === "?view=subscription" && document.querySelector(".subscription-current .subscription-status")?.textContent === "Canceled"');
    await navigate('/?view=support');
    await until('document.querySelector(".support-workspace")?.textContent.includes("haven’t submitted")');
    await evaluate('document.querySelector(".support-layout .account-main > button.primary").click()');
    await until('document.querySelector(".support-request-dialog")?.open');
    await evaluate('document.querySelector(".support-request-dialog .close").click()');
    await until('!document.querySelector(".support-request-dialog")');
    await evaluate('document.querySelector(".support-layout .account-main > button.primary").click()');
    await until('document.querySelector(".support-request-dialog")?.open');
    assert(await evaluate('document.querySelector(".support-identity").textContent.includes("sam.new@example.com")'));
    await evaluate('document.querySelector(".support-request-dialog form").requestSubmit()');
    await until('document.querySelector("#support-subject-error").textContent.includes("required")');
    async function createTicket(subject, category, description) {
        await evaluate(`(() => {
            document.querySelector("#support-subject").value = ${JSON.stringify(subject)};
            document.querySelector("#support-category").value = ${JSON.stringify(category)};
            document.querySelector("#support-description").value = ${JSON.stringify(description)};
            document.querySelector(".support-request-dialog form").requestSubmit();
        })()`);
        await until('!!document.querySelector(".ticket-detail-heading")');
        return new URLSearchParams(await evaluate('location.search')).get('ticket');
    }
    const ticketId = await createTicket('Browser controller issue', 'TECHNICAL', 'Controller does not respond.');
    await evaluate(`document.querySelector("#support-content").value = "More detail from the customer.";
        document.querySelector(".ticket-conversation + form").requestSubmit()`);
    await until('document.querySelector(".ticket-message")?.textContent.includes("More detail from the customer.")');
    await evaluate('document.querySelector(".support-layout .account-main > button.primary").click()');
    await until('!!document.querySelector("#support-subject")');
    await createTicket('Browser catalog question', 'CATALOG', 'A game is missing.');
    await navigate('/?view=support');
    await until('document.querySelectorAll(".support-table tbody tr").length === 2');
    await capture('support-customer-desktop', 1440, 900);
    await capture('support-customer-mobile', 390, 844);
    await evaluate(`document.querySelector("#support-search").value = "controller";
        document.querySelector("#support-search").dispatchEvent(new Event("input", {bubbles:true}))`);
    assert.equal(await evaluate('document.querySelectorAll(".support-table tbody tr").length'), 1);
    await evaluate(`document.querySelector("#support-categoryFilter").value = "CATALOG";
        document.querySelector("#support-categoryFilter").dispatchEvent(new Event("input", {bubbles:true}))`);
    await until('document.querySelector(".ticket-list").textContent.includes("No tickets match")');
    await navigate('/?view=account');
    await until('Array.from(document.querySelectorAll(".account-info-row")).some(row => row.textContent === "Open Support Tickets2")');
    await navigate('/?view=support-staff');
    await until('document.querySelector(".support-layout")?.textContent.includes("Support staff access is required")');
    assert(await evaluate('document.querySelector("#staff-link").hidden'));
    await evaluate('document.querySelector(".account-sidebar button:last-child").click()');
    await until('!document.querySelector(".account-sidebar")');
    await evaluate('document.querySelector(".support-layout .account-card button").click()');
    await until('document.querySelector("#dialog").open');
    await evaluate(`document.querySelector("#email").value = "legacy@example.com";
        document.querySelector("#password").value = "old-password";
        document.querySelector("#auth-form").requestSubmit()`);
    await until('location.search === "?view=support-staff" && document.querySelector(".support-counts")?.textContent.includes("Total Tickets4")');
    assert(await evaluate('!document.querySelector("#staff-link").hidden'));
    await capture('support-staff-desktop', 1440, 900);
    await capture('support-staff-tablet', 768, 1024);
    await navigate('/?view=support-staff&ticket=' + ticketId);
    await until('!!document.querySelector("#support-assignedId")');
    await evaluate(`document.querySelector("#support-assignedId").selectedIndex = 1;
        document.querySelector("#support-priority").value = "URGENT";
        document.querySelector("#support-assignedId").form.requestSubmit()`);
    await until('document.querySelector(".support-ticket-meta").textContent.includes("Urgent")');
    await evaluate(`document.querySelector("#support-content").value = "Hello from support.";
        document.querySelector("#support-content").form.requestSubmit()`);
    await until('document.querySelector(".staff-message")?.textContent.includes("Hello from support.")');
    await evaluate(`document.querySelector("#support-status").value = "RESOLVED";
        document.querySelector("#support-status").form.requestSubmit()`);
    await until('document.querySelector(".ticket-detail-heading .ticket-status")?.textContent === "Resolved"');
    await navigate('/?view=admin');
    await until('document.querySelector("#account-page")?.textContent.includes("Administrator access is required")');
    assert(await evaluate('!document.querySelector(".admin-sidebar")'));
    await evaluate('document.querySelector("#logout").click()');
    await until('document.querySelector("#account-page")?.textContent.includes("Sign in with an administrator account")');
    await navigate('/');
    await evaluate('document.querySelector("[data-auth=login]").click()');
    await until('document.querySelector("#dialog").open');
    await evaluate(`document.querySelector("#email").value = "admin-smoke@example.com";
        document.querySelector("#password").value = ${JSON.stringify(process.env.TEST_ADMIN_PASSWORD)};
        document.querySelector("#auth-form").requestSubmit()`);
    await until('location.search === "?view=admin" && document.querySelectorAll(".admin-totals .admin-card").length === 6');
    await capture('admin-desktop', 1440, 900);
    await capture('admin-mobile', 390, 844);
    await evaluate('document.querySelector(".admin-top summary").click()');
    await evaluate('document.querySelector(".admin-top .dropdown a").click()');
    await until('location.search === "?view=admin&section=account" && document.querySelector(".admin-main h1")?.textContent === "My Account" && document.querySelector(".admin-workspace")?.textContent.includes("admin-smoke@example.com")');
    assert(await evaluate('!document.querySelector(".admin-sidebar").textContent.includes("Return to GameFlix")'));
    await evaluate('Array.from(document.querySelectorAll(".admin-sidebar a")).find(link => link.textContent === "Support Tickets").click()');
    await until('location.search === "?view=admin&section=support-staff" && document.querySelectorAll(".support-table tbody tr").length === 4');
    assert(await evaluate('document.querySelector(".support-table").textContent.includes("Samantha Browser") && document.querySelector(".support-table").textContent.includes("Alexandria Tester")'));
    await evaluate('document.querySelector(".support-table tbody a").click()');
    await until('!!document.querySelector(".admin-main .ticket-detail-heading")');
    await evaluate('document.querySelector(".admin-support-content .back-link").click()');
    await until('document.querySelectorAll(".support-table tbody tr").length === 4');
    await evaluate('Array.from(document.querySelectorAll(".admin-sidebar a")).find(link => link.href.endsWith("section=games")).click()');
    await until('!!document.querySelector(".admin-page-actions .primary")');
    await evaluate('document.querySelector(".admin-page-actions .primary").click()');
    await until('document.querySelector(".admin-dialog")?.open');
    await evaluate(`(() => {
        const form = document.querySelector(".admin-dialog form");
        form.elements.title.value = "Browser-managed game";
        form.elements.description.value = "Created through the admin screen.";
        form.elements.genre.value = "Strategy";
        form.querySelector("input[name=platforms][value=PC]").checked = true;
        form.requestSubmit();
    })()`);
    await until('document.querySelector(".admin-table")?.textContent.includes("Browser-managed game")');
    await evaluate('document.querySelector(".admin-table tbody tr:first-child .danger-outline").click()');
    await until('document.querySelector(".admin-dialog")?.textContent.includes("Archive Browser-managed game")');
    await evaluate('document.querySelector(".admin-dialog .danger").click()');
    await until('document.querySelector(".admin-table tbody tr:first-child")?.textContent.includes("Archived")');
    await navigate('/?view=admin&section=users');
    await until('document.querySelector(".admin-table")?.textContent.includes("admin-smoke@example.com")');
    await navigate('/?view=admin&section=subscriptions');
    await until('document.querySelector(".admin-workspace")?.textContent.includes("Subscription Plans")');
    await navigate('/?view=admin&section=activity');
    await until('document.querySelector(".admin-table")?.textContent.includes("Game archived")');
    await navigate('/?view=admin&section=features');
    await until('!!document.querySelector("select[name=SUPPORT_CREATE]")');
    await evaluate(`document.querySelector("select[name=SUPPORT_CREATE]").value = "false";
        document.querySelector(".admin-feature-form").requestSubmit()`);
    await until('document.querySelector(".admin-dialog")?.open');
    await evaluate('document.querySelector(".admin-dialog .primary").click()');
    await until('document.querySelector("#notice")?.textContent.includes("Feature settings saved")');
    await navigate('/?view=support');
    await until('document.querySelector(".support-layout")?.textContent.includes("New support requests are currently unavailable")');
    assert(await evaluate('!document.querySelector(".support-layout .account-main > button.primary")'));
    console.log('Firefox passed admin access, dashboard, game creation and archive, user and subscription tables, activity, feature settings, and customer availability.');
    console.log('Firefox passed ticket creation, filtering, customer replies, role gating, staff assignment, staff response, and resolution.');
    console.log('Firefox passed the subscription layout, activation, account summary, plan change, cancellation, history, and sign-in redirect.');
    console.log('Firefox passed registration, field errors, photo preview, account edits, password changes, catalog search, game details and favorites count.');
} finally {
    socket?.close();
    if (firefox.pid && firefox.exitCode === null && firefox.signalCode === null) {
        firefox.kill();
        await new Promise(resolve => firefox.once('exit', resolve));
    }
    await rm(profile, {recursive: true, force: true});
}
