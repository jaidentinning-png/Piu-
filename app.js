
/* ==========================================
   YUNGBUTSTACKING | UNCOPYLOCKED
   Main Application
========================================== */

// ---------- SUPABASE ----------

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = selector => document.querySelector(selector);

let user = null;
let staffMember = null;
let discordId = null;

// ---------- HELPERS ----------

const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char =>
        `&#${char.charCodeAt(0)};`
    );

const lines = selector =>
    $(selector).value
        .split("\n")
        .map(value => value.trim())
        .filter(Boolean);

async function run(query, successMessage) {
    const { data, error } = await query;

    if (error) {
        console.error(error);
        alert(error.message);
        throw error;
    }

    if (successMessage) alert(successMessage);

    return data;
}

function getDiscordId(account) {
    const identity = account?.identities?.find(
        item => item.provider === "discord"
    );

    return (
        identity?.identity_data?.provider_id ||
        identity?.identity_data?.sub ||
        account?.user_metadata?.provider_id ||
        account?.user_metadata?.sub ||
        null
    );
}

function setPage(content) {
    $("#app").innerHTML = content;
}

function options(list, kind) {
    return list
        .filter(item => item.kind === kind)
        .map(item =>
            `<option value="${esc(item.id)}">${esc(item.name)}</option>`
        )
        .join("");
}

// ---------- STYLING ----------

document.head.insertAdjacentHTML("beforeend", `
<style>
.tabs {
    display:flex;
    gap:8px;
    overflow-x:auto;
    padding-bottom:12px;
    margin-bottom:20px;
    border-bottom:1px solid #2c1d42;
}

.tabs a {
    white-space:nowrap;
    padding:9px 16px;
    border-radius:30px;
    background:#160c24;
    color:#f4eeff;
    font-size:14px;
}

.tabs a.on {
    background:#b57bff;
    color:#12041f;
    font-weight:600;
}

.box {
    display:block;
    background:#160c24;
    border:1px solid #2c1d42;
    border-radius:16px;
    padding:18px;
    margin-bottom:14px;
    color:#f4eeff;
}

.box h3 {
    margin:0 0 4px;
}

.muted {
    color:#a995c4;
    font-size:14px;
}

.stats {
    display:flex;
    gap:28px;
    margin-top:12px;
}

.stats b {
    display:block;
    font-size:24px;
}

.pill {
    float:right;
    font-size:12px;
    padding:3px 10px;
    border-radius:20px;
    background:#12402a;
    color:#8ff0b4;
}

.pill.away {
    background:#3d3313;
    color:#ffe08a;
}

.pill.off {
    background:#451a1f;
    color:#ffabb2;
}

.bar {
    height:6px;
    background:#2c1d42;
    border-radius:6px;
    margin-top:12px;
}

.bar i {
    display:block;
    height:100%;
    border-radius:6px;
    background:#b57bff;
}

.box button {
    margin-top:10px;
}

.box summary {
    cursor:pointer;
}

#app a:hover {
    opacity:.85;
}

.status-message {
    padding:14px;
    background:#160c24;
    border-radius:10px;
    margin:12px 0;
}
</style>
`);

// ---------- DISCORD LOGIN ----------

async function login() {
    localStorage.setItem("after", location.hash || "#home");

    const { error } = await db.auth.signInWithOAuth({
        provider:"discord",
        options:{
            redirectTo:location.origin
        }
    });

    if (error) {
        alert("Discord login failed: " + error.message);
    }
}

async function logout() {
    const { error } = await db.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    user = null;
    staffMember = null;
    discordId = null;

    location.hash = "home";
    location.reload();
}

$("#auth").onclick = () => {
    if (user) {
        logout();
    } else {
        login();
    }
};

// ---------- DATABASE CONFIG ----------

async function config() {
    const rows = await run(
        db.from("settings")
            .select("*")
            .eq("key", "config")
    );

    return rows[0]?.data || {};
}

async function saveConfig(changes) {
    return run(
        db.from("settings").upsert({
            key:"config",
            data:{
                ...await config(),
                ...changes
            }
        }),
        "Settings saved."
    );
}

async function send(type, data) {
    const channel = $("#ch")?.value;

    if (!channel) {
        alert("Please select a channel.");
        return;
    }

    return run(
        db.from("jobs").insert({
            type,
            channel_id:channel,
            data
        }),
        "Queued successfully. The bot should process it shortly."
    );
}

// ---------- NAVIGATION ----------

function getRoute() {
    const hash = location.hash.slice(1) || "home";

    if (hash.startsWith("apply-")) {
        return {
            page:"apply",
            sub:hash.slice(6)
        };
    }

    if (hash.startsWith("dash-")) {
        return {
            page:"dash",
            sub:hash.slice(5)
        };
    }

    return {
        page:hash,
        sub:""
    };
}

async function render() {
    const { page, sub } = getRoute();

    const inner = ["apply", "dash", "verify"].includes(page);

    $("#auth").hidden = !inner;

    if (user) {
        $("#auth").textContent = "Log out";
    } else {
        $("#auth").textContent = "Log in with Discord";
    }

    try {
        if (page === "home") {
            return await home($("#app"));
        }

        if (page === "verify") {
            return await verify($("#app"));
        }

        if (!user) {
            return setPage(`
                <h2>Login required</h2>
                <p>Please log in with Discord to continue.</p>
                <button onclick="document.querySelector('#auth').click()">
                    Log in with Discord
                </button>
            `);
        }

        if (page === "apply") {
            return await apply($("#app"), sub);
        }

        if (page === "dash") {
            return await dash($("#app"), sub || "review");
        }

        setPage(`
            <h2>Page not found</h2>
            <a href="#home">Return home</a>
        `);

    } catch (error) {
        console.error("Page error:", error);

        setPage(`
            <h2>Something went wrong</h2>
            <p>There was a problem loading this page.</p>
            <p class="muted">${esc(error.message)}</p>
            <button onclick="location.reload()">Try again</button>
        `);
    }
}

// ---------- WEBSITE HOMEPAGE ----------

async function getSections() {
    return await run(
        db.from("sections")
            .select("*,links(*)")
            .order("id")
            .order("id", {
                referencedTable:"links"
            })
    ) || [];
}

async function home(el) {
    const list = await getSections();

    if (location.hash && location.hash !== "#home") {
        return;
    }

    el.innerHTML = `
        <img
            src="bg.png"
            alt="YungButStacking"
            style="width:100%;border-radius:12px"
        >

        <h1>YungButStacking</h1>

        <p>
            Welcome to the YungButStacking Uncopylocked community.
            Explore shared resources, discover projects and join
            our growing community.
        </p>

        <p>
            <a href="#apply">Apply for staff</a>
            &nbsp;·&nbsp;
            <a href="#dash">Staff dashboard</a>
        </p>

        <h2>Community Resources</h2>

        ${
            list.map(section => `
                <section>
                    <h2>${esc(section.title)}</h2>

                    ${
                        (section.links || []).map(link => `
                            <a
                                class="box"
                                href="${esc(link.url)}"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <h3>${esc(link.name)}</h3>
                                <span class="muted">
                                    ${esc(link.note)}
                                </span>
                            </a>
                        `).join("")
                    }
                </section>
            `).join("") || `
                <p>No resources have been added yet.</p>
            `
        }
    `;
}

// ---------- WEBSITE MANAGEMENT ----------

async function editSite(view) {
    const list = await getSections();

    view.innerHTML = `
        <h2>Website Management</h2>

        <h3>Create section</h3>

        <input id="st" placeholder="Section name">

        <button id="sa">Add section</button>

        <h3>Existing sections</h3>

        ${
            list.map(section => `
                <div class="box">
                    <h3>${esc(section.title)}</h3>

                    ${
                        (section.links || []).map(link => `
                            <p>
                                ${esc(link.name)}
                                <button data-dl="${esc(link.id)}">
                                    Remove
                                </button>
                            </p>
                        `).join("")
                    }

                    <input
                        data-n="${esc(section.id)}"
                        placeholder="Resource name"
                    >

                    <input
                        data-u="${esc(section.id)}"
                        placeholder="https://example.com"
                    >

                    <input
                        data-t="${esc(section.id)}"
                        placeholder="Description"
                    >

                    <button data-add="${esc(section.id)}">
                        Add resource
                    </button>

                    <button data-rn="${esc(section.id)}">
                        Rename section
                    </button>

                    <button data-ds="${esc(section.id)}">
                        Delete section
                    </button>
                </div>
            `).join("")
        }
    `;

    const val = (attribute, id) =>
        view.querySelector(
            `[data-${attribute}="${CSS.escape(id)}"]`
        )?.value.trim() || "";

    const on = (attribute, callback) => {
        view.querySelectorAll(`[data-${attribute}]`)
            .forEach(button => {
                button.onclick = async () => {
                    await callback(button.dataset[attribute]);
                    render();
                };
            });
    };

    $("#sa").onclick = async () => {
        const title = $("#st").value.trim();

        if (!title) return alert("Enter a section name.");

        await run(
            db.from("sections").insert({ title }),
            "Section created."
        );

        render();
    };

    on("add", async id => {
        const name = val("n", id);
        const url = val("u", id);
        const note = val("t", id);

        if (!name || !url.startsWith("https://")) {
            alert("Enter a name and a valid HTTPS link.");
            return;
        }

        await run(
            db.from("links").insert({
                section_id:id,
                name,
                url,
                note
            }),
            "Resource added."
        );
    });

    on("dl", async id => {
        if (!confirm("Remove this resource?")) return;

        await run(
            db.from("links").delete().eq("id", id)
        );
    });

    on("rn", async id => {
        const title = prompt("Enter the new section name:");

        if (!title?.trim()) return;

        await run(
            db.from("sections")
                .update({ title:title.trim() })
                .eq("id", id)
        );
    });

    on("ds", async id => {
        if (!confirm("Delete this section?")) return;

        await run(
            db.from("sections").delete().eq("id", id)
        );
    });
}

// ---------- ROBLOX VERIFICATION ----------

async function verify(el) {
    if (!user) {
        el.innerHTML = `
            <h2>Discord verification</h2>
            <p>Log in with Discord to continue.</p>
            <button id="dl">Log in with Discord</button>
        `;

        $("#dl").onclick = login;
        return;
    }

    const rows = await run(
        db.from("verifications").select("*")
    );

    const row = rows[0];

    if (location.hash !== "#verify") return;

    if (row?.status === "done") {
        return el.innerHTML = `
            <h2>You're verified!</h2>
            <p>
                Linked to ${esc(row.roblox_name)}.
                You can return to Discord.
            </p>
        `;
    }

    if (row?.status === "check") {
        el.innerHTML = `
            <h2>Verifying...</h2>
            <p>Please wait while your account is checked.</p>
        `;

        return setTimeout(() => {
            if (location.hash === "#verify") verify(el);
        }, 2500);
    }

    if (!row || el.dataset.change) {
        delete el.dataset.change;

        el.innerHTML = `
            <h2>Connect your Roblox account</h2>

            <p>Enter your Roblox username.</p>

            <input
                id="rn"
                maxlength="20"
                placeholder="Roblox username"
            >

            <button id="next">Continue</button>
        `;

        $("#next").onclick = async () => {
            const name = $("#rn").value.trim();

            if (!name) return alert("Enter your username.");

            await run(
                db.rpc("start_verify", { name })
            );

            verify(el);
        };

        return;
    }

    el.innerHTML = `
        <h2>Prove ownership</h2>

        <p>
            Add these words to the About section of
            <b>${esc(row.roblox_name)}</b> on Roblox.
        </p>

        <div class="box">
            <b>${esc(row.code)}</b>
        </div>

        <p>Complete the security check below.</p>

        <div id="cap"></div>

        <button id="go">Verify account</button>

        <button id="change">Change username</button>

        ${row.message ? `<p>${esc(row.message)}</p>` : ""}
    `;

    let token = "";

    const draw = () => {
        if (!window.turnstile || !window.TURNSTILE_KEY) {
            return alert("Verification security check is unavailable.");
        }

        window.turnstile.render("#cap", {
            sitekey:window.TURNSTILE_KEY,
            theme:"dark",
            callback:value => token = value
        });
    };

    if (window.turnstile) {
        draw();
    } else {
        const script = document.createElement("script");

        script.src =
            "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

        script.onload = draw;

        document.body.appendChild(script);
    }

    $("#go").onclick = async () => {
        if (!token) return alert("Complete the security check first.");

        await run(
            db.rpc("check_verify", { captcha:token })
        );

        verify(el);
    };

    $("#change").onclick = () => {
        el.dataset.change = "1";
        verify(el);
    };
}

// ---------- STAFF APPLICATIONS ----------

async function apply(el, id) {
    const forms = await run(
        db.from("forms")
            .select("*")
            .eq("open", true)
            .order("id")
    );

    const mine = await run(
        db.from("apps")
            .select("*,forms(title)")
            .eq("user_id", user.id)
            .order("id", { ascending:false })
    );

    if (!id) {
        el.innerHTML = `
            <h2>Staff Applications</h2>

            <p>
                Interested in joining the YungButStacking staff team?
                Choose an available position below.
            </p>

            ${
                forms.map(form => `
                    <a class="box" href="#apply-${esc(form.id)}">
                        <h3>${esc(form.title)}</h3>
                        <span class="muted">
                            ${form.questions.length} questions.
                            Apply here.
                        </span>
                    </a>
                `).join("") || "<p>No positions are currently open.</p>"
            }

            ${
                mine.length ? `
                    <h2>Your Applications</h2>

                    ${
                        mine.map(application => `
                            <div class="box">
                                ${esc(application.forms?.title || "Closed position")}

                                <span class="pill ${
                                    application.status === "denied"
                                        ? "off"
                                        : application.status === "pending"
                                        ? "away"
                                        : ""
                                }">
                                    ${esc(application.status)}
                                </span>
                            </div>
                        `).join("")
                    }
                ` : ""
            }
        `;

        return;
    }

    const form = forms.find(item => String(item.id) === id);

    if (!form) {
        return el.innerHTML = `
            <h2>Position unavailable</h2>
            <a href="#apply">Back to applications</a>
        `;
    }

    el.innerHTML = `
        <a href="#apply">Back to positions</a>

        <h2>${esc(form.title)}</h2>

        ${
            form.questions.map((question, index) => `
                <label>
                    ${index + 1}. ${esc(question)}

                    <textarea
                        maxlength="1000"
                        placeholder="Your answer..."
                    ></textarea>
                </label>
            `).join("")
        }

        <button id="go">Submit application</button>
    `;

    $("#go").onclick = async () => {
        const answers = [
            ...el.querySelectorAll("textarea")
        ].map((textarea, index) => ({
            q:form.questions[index],
            a:textarea.value.trim()
        }));

        if (answers.some(answer => !answer.a)) {
            return alert("Please answer every question.");
        }

        // Include the logged-in user so applications
        // can be associated with their account.
        const { error } = await db.from("apps").insert({
            form_id:form.id,
            user_id:user.id,
            discord_id:discordId,
            answers
        });

        if (error) {
            console.error(error);
            return alert(
                "Application could not be submitted: " + error.message
            );
        }

        alert("Application submitted successfully!");

        location.hash = "apply";
    };
}

// ---------- STAFF DASHBOARD ----------

async function dash(el, tab) {

    // Identify the logged-in Discord account.

    if (!discordId) {
        discordId = getDiscordId(user);
    }

    if (!discordId) {
        return el.innerHTML = `
            <h2>Account identification failed</h2>
            <p>We couldn't retrieve your Discord account ID.</p>
        `;
    }

    // Check this specific account against the staff table.

    const { data:member, error } = await db
        .from("staff")
        .select("discord_id, manager")
        .eq("discord_id", String(discordId))
        .maybeSingle();

    if (error) {
        console.error("Staff lookup:", error);

        return el.innerHTML = `
            <h2>Staff permission check failed</h2>
            <p>${esc(error.message)}</p>
            <p class="muted">
                Check your Supabase staff table and RLS policies.
            </p>
        `;
    }

    if (!member) {
        return el.innerHTML = `
            <h2>Staff only</h2>

            <p>
                Your Discord account is not registered
                in the staff database.
            </p>

            <p class="muted">
                Discord ID: ${esc(discordId)}
            </p>
        `;
    }

    staffMember = member;

    const boss = member.manager === true;

    // Load staff information.

    const staff = await run(
        db.from("staff").select("*")
    );

    // Dashboard navigation.

    const tabs = {
        review:"Review",
        activity:"Activity",

        ...(boss && {
            tickets:"Tickets",
            embeds:"Embeds",
            applications:"Applications",
            reviver:"Chat reviver",
            setup:"Setup",
            site:"Website"
        })
    };

    if (!tabs[tab]) tab = "review";

    el.innerHTML = `
        <h2>Staff Dashboard</h2>

        <p class="muted">
            Logged in as ${esc(user.email || "Discord user")}
        </p>

        <div class="tabs">
            ${
                Object.entries(tabs).map(([key, title]) => `
                    <a
                        href="#dash-${key}"
                        class="${key === tab ? "on" : ""}"
                    >
                        ${title}
                    </a>
                `).join("")
            }
        </div>

        <div id="view">
            <p>Loading dashboard...</p>
        </div>
    `;

    const view = $("#view");

    const places = boss
        ? await run(db.from("places").select("*"))
        : [];

    const ch = `
        Channel
        <select id="ch">
            ${options(places, "channel")}
        </select>
    `;

    // ---------- WEBSITE ----------

    if (tab === "site") {
        await editSite(view);
    }

    // ---------- SERVER SETUP ----------

    if (tab === "setup") {
        const rows = await run(
            db.from("settings")
                .select("*")
                .in("key", ["security", "log", "welcome"])
        );

        const get = key =>
            rows.find(row => row.key === key)?.data || {};

        const sec = get("security");

        const roles =
            '<option value="">None</option>' +
            options(places, "role");

        const chans =
            '<option value="">None</option>' +
            options(places, "channel");

        view.innerHTML = `
            <h2>Server Setup</h2>

            Verified role
            <select id="vr">${roles}</select>

            Unverified role
            <select id="ur">${roles}</select>

            Log channel
            <select id="lc">${chans}</select>

            Welcome channel
            <select id="wc">${chans}</select>

            Welcome message
            <textarea id="wt">${esc(get("welcome").text)}</textarea>

            Raid protection
            <select id="ro">
                <option value="on">On</option>
                <option value="off">Off</option>
            </select>

            Joins within 10 seconds that count as a raid
            <input
                id="rj"
                type="number"
                min="3"
                value="${esc(sec.joins || 8)}"
            >

            <button id="save">Save setup</button>

            <h2>Verification</h2>

            Channel for verification panel
            <select id="ch">${options(places, "channel")}</select>

            <button id="old">Verify existing members</button>

            <button id="panel">Send verification panel</button>
        `;

        $("#vr").value = sec.verified || "";
        $("#ur").value = sec.unverified || "";
        $("#lc").value = get("log").id || "";
        $("#wc").value = get("welcome").id || "";
        $("#ro").value = sec.raid === false ? "off" : "on";

        $("#save").onclick = async () => {
            if (
                $("#vr").value &&
                $("#vr").value === $("#ur").value
            ) {
                return alert("Choose two different roles.");
            }

            const list = [
                {
                    key:"security",
                    data:{
                        verified:$("#vr").value,
                        unverified:$("#ur").value,
                        raid:$("#ro").value === "on",
                        joins:+$("#rj").value
                    }
                },
                {
                    key:"log",
                    data:$("#lc").value
                        ? { id:$("#lc").value }
                        : {}
                },
                {
                    key:"welcome",
                    data:$("#wc").value && $("#wt").value
                        ? {
                            id:$("#wc").value,
                            text:$("#wt").value
                        }
                        : {}
                }
            ];

            await run(
                db.from("settings").upsert(list),
                "Server setup saved."
            );
        };

        $("#old").onclick = () => {
            if (confirm(
                "Give the saved Verified role to existing members?"
            )) {
                send("grandfather", {});
            }
        };

        $("#panel").onclick = () => send("verifypanel", {});
    }

    // ---------- APPLICATION REVIEW ----------

    if (tab === "review") {
        const list = await run(
            db.from("apps")
                .select("*,forms(title)")
                .eq("status", "pending")
                .order("id")
        );

        view.innerHTML = `
            <h2>Pending Applications</h2>

            ${
                list.map(application => `
                    <details class="box">
                        <summary>
                            <b>${esc(application.forms?.title)}</b>
                            from ${esc(application.discord_id)}
                        </summary>

                        ${
                            (application.answers || []).map(answer => `
                                <p>
                                    <b>${esc(answer.q)}</b>
                                    <br>
                                    ${esc(answer.a)}
                                </p>
                            `).join("")
                        }

                        <button
                            data-id="${esc(application.id)}"
                            data-v="accepted"
                        >
                            Accept
                        </button>

                        <button
                            data-id="${esc(application.id)}"
                            data-v="denied"
                        >
                            Deny
                        </button>
                    </details>
                `).join("") || "<p>Nothing waiting for review.</p>"
            }
        `;

        view.querySelectorAll("[data-v]").forEach(button => {
            button.onclick = async () => {
                if (!confirm(
                    `Are you sure you want to ${button.dataset.v} this application?`
                )) return;

                const result = await run(
                    db.from("apps")
                        .update({
                            status:button.dataset.v,
                            reviewed_by:discordId
                        })
                        .eq("id", button.dataset.id)
                        .select("id")
                );

                if (!result.length) {
                    alert("Application was not updated.");
                }

                render();
            };
        });
    }

    // ---------- STAFF ACTIVITY ----------

    if (tab === "activity") {
        const days = boss
            ? (await config()).days || 5
            : 5;

        const top = Math.max(
            1,
            ...staff.map(member =>
                (member.messages || 0) + (member.actions || 0)
            )
        );

        const today = new Date().toISOString().slice(0, 10);

        view.innerHTML = `
            <h2>Staff Activity</h2>

            ${
                [...staff]
                    .sort((a, b) =>
                        (b.messages + b.actions) -
                        (a.messages + a.actions)
                    )
                    .map(member => {
                        const idle = member.last_active
                            ? Math.floor(
                                (Date.now() -
                                new Date(member.last_active)) / 864e5
                            )
                            : 999;

                        const [cls, label] =
                            member.leave_until >= today
                                ? ["away", "Away"]
                                : idle >= days
                                ? ["off", "Inactive"]
                                : ["", "Active"];

                        const total =
                            (member.messages || 0) +
                            (member.actions || 0);

                        return `
                            <div class="box">
                                <span class="pill ${cls}">
                                    ${label}
                                </span>

                                <h3>${esc(member.name)}</h3>

                                <span class="muted">
                                    ${
                                        idle
                                            ? `Last active ${idle} day(s) ago`
                                            : "Active today"
                                    }
                                </span>

                                <div class="stats">
                                    <div>
                                        <b>${member.messages || 0}</b>
                                        messages
                                    </div>

                                    <div>
                                        <b>${member.actions || 0}</b>
                                        actions
                                    </div>
                                </div>

                                <div class="bar">
                                    <i style="width:${total / top * 100}%"></i>
                                </div>
                            </div>
                        `;
                    }).join("")
            }

            ${
                boss ? `
                    <div class="box">
                        <h3>Activity Settings</h3>

                        Days before inactivity notification

                        <input
                            id="cd"
                            type="number"
                            min="1"
                            value="${esc(days)}"
                        >

                        <button id="save">Save</button>
                    </div>
                ` : ""
            }
        `;

        if (boss) {
            $("#save").onclick = () =>
                saveConfig({ days:+$("#cd").value });
        }
    }

    // ---------- TICKETS ----------

    if (tab === "tickets") {
        view.innerHTML = `
            <h2>Ticket Panel</h2>

            ${ch}

            Title
            <input id="h" value="Help Desk">

            Description
            <textarea id="x" maxlength="3000"></textarea>

            Banner image URL
            <input
                id="img"
                value="${esc(location.origin + "/helpdesk.png")}"
            >

            Dropdown options, one per line
            <textarea id="o">General support
Report a file
Partnership
Staff help</textarea>

            <button id="go">Send ticket panel</button>
        `;

        $("#go").onclick = () => {
            const list = lines("#o");

            if (!list.length) {
                return alert("Add at least one option.");
            }

            send("panel", {
                title:$("#h").value,
                text:$("#x").value,
                image:$("#img").value,
                options:list.slice(0, 25)
            });
        };
    }

    // ---------- EMBEDS ----------

    if (tab === "embeds") {
        view.innerHTML = `
            <h2>Send an Embed</h2>

            ${ch}

            Title
            <input id="h">

            Text
            <textarea id="x" maxlength="3000"></textarea>

            Image URL (optional)
            <input id="img">

            <button id="go">Send Embed</button>
        `;

        $("#go").onclick = () => {
            send("embed", {
                title:$("#h").value,
                text:$("#x").value,
                image:$("#img").value
            });
        };
    }

    // ---------- APPLICATION MANAGEMENT ----------

    if (tab === "applications") {
        const forms = await run(
            db.from("forms").select("*").order("id")
        );

        view.innerHTML = `
            <h2>Create Application</h2>

            Position name
            <input id="h">

            Questions, one per line
            <textarea id="o"></textarea>

            Role given when accepted
            <select id="r">
                ${options(places, "role")}
            </select>

            <button id="go">Create Application</button>

            <h2>Existing Applications</h2>

            ${
                forms.map(form => `
                    <div class="box">
                        ${esc(form.title)}

                        <span class="pill">
                            ${form.open ? "Open" : "Closed"}
                        </span>

                        <button data-form="${esc(form.id)}">
                            ${form.open ? "Close" : "Open"}
                        </button>
                    </div>
                `).join("")
            }
        `;

        $("#go").onclick = async () => {
            const title = $("#h").value.trim();
            const questions = lines("#o");

            if (!title || !questions.length) {
                return alert("Enter a position name and questions.");
            }

            await run(
                db.from("forms").insert({
                    title,
                    questions,
                    role_id:$("#r").value || null
                }),
                "Application created."
            );

            render();
        };

        view.querySelectorAll("[data-form]").forEach(button => {
            button.onclick = async () => {
                const form = forms.find(
                    item => String(item.id) === button.dataset.form
                );

                if (!form) return;

                await run(
                    db.from("forms")
                        .update({ open:!form.open })
                        .eq("id", form.id),
                    "Application updated."
                );

                render();
            };
        });
    }

    // ---------- CHAT REVIVER ----------

    if (tab === "reviver") {
        const c = await config();

        view.innerHTML = `
            <h2>Chat Reviver</h2>

            ${ch}

            Ping role
            <select id="r">
                ${options(places, "role")}
            </select>

            Time
            <input
                id="t"
                type="time"
                value="${esc(c.time || "17:00")}"
            >

            Time zone
            <input
                id="z"
                value="${esc(c.tz || "America/Toronto")}"
            >

            Questions, one per line
            <textarea id="o">${esc(
                (c.questions || []).join("\n")
            )}</textarea>

            <button id="go">Save Settings</button>
        `;

        if (c.channel) $("#ch").value = c.channel;
        if (c.role) $("#r").value = c.role;

        $("#go").onclick = () => {
            saveConfig({
                channel:$("#ch").value,
                role:$("#r").value,
                time:$("#t").value,
                tz:$("#z").value,
                questions:lines("#o")
            });
        };
    }
}

// ---------- AUTHENTICATION INITIALIZATION ----------

async function initialize() {
    try {
        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        user = data.session?.user || null;

        discordId = user ? getDiscordId(user) : null;

        const after = localStorage.getItem("after");

        if (after) {
            localStorage.removeItem("after");

            if (after.startsWith("#")) {
                history.replaceState(null, "", after);
            }
        }

        $("#auth").textContent = user
            ? "Log out"
            : "Log in with Discord";

        await render();

    } catch (error) {
        console.error("Initialization error:", error);

        setPage(`
            <h2>Unable to load website</h2>
            <p>${esc(error.message)}</p>
            <button onclick="location.reload()">Reload</button>
        `);
    }
}

// Listen for login/logout changes.

db.auth.onAuthStateChange((event, session) => {
    user = session?.user || null;
    discordId = user ? getDiscordId(user) : null;

    $("#auth").textContent = user
        ? "Log out"
        : "Log in with Discord";

    if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        setTimeout(() => render(), 0);
    }
});

// ---------- START WEBSITE ----------

window.addEventListener("hashchange", render);

initialize();
