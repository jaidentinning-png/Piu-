const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let user;
$("#join").href = "https://discord.gg/yungbutstacking";
const login = () => { localStorage.setItem("after", location.hash); return db.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: location.origin, scopes: "identify email connections" } }); };
let discordToken;
$("#auth").onclick = async () => { if (!user) return login(); await db.auth.signOut(); location.reload(); };
async function run(q, msg) { const { data, error } = await q; if (error) { alert(error.message); throw error; } if (msg) alert(msg); return data; }
const options = (list, kind) => list.filter(p => p.kind === kind).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");


document.head.insertAdjacentHTML("beforeend", `<style>
.tabs{display:flex;gap:8px;overflow-x:auto;padding-bottom:12px;margin-bottom:20px;border-bottom:1px solid #2c1d42}
.tabs a{white-space:nowrap;padding:9px 16px;border-radius:30px;background:#160c24;color:#f4eeff;font-size:14px}
.tabs a.on{background:#b57bff;color:#02060c;font-weight:600}
.box{display:block;background:#160c24;border:1px solid #2c1d42;border-radius:16px;padding:18px;margin-bottom:14px;color:#f4eeff}
.box h3{margin:0 0 4px}.muted{color:#a995c4;font-size:14px}
.stats{display:flex;gap:28px;margin-top:12px}.stats b{display:block;font-size:24px}
.pill{float:right;font-size:12px;padding:3px 10px;border-radius:20px;background:#12402a;color:#8ff0b4}
.pill.away{background:#3d3313;color:#ffe08a}.pill.off{background:#451a1f;color:#ffabb2}
.bar{height:6px;background:#2c1d42;border-radius:6px;margin-top:12px}.bar i{display:block;height:100%;border-radius:6px;background:#b57bff}
</style>`);

const lines = id => $(id).value.split("\n").map(s => s.trim()).filter(Boolean);
const config = async () => (await run(db.from("settings").select("*").eq("key", "config")))[0]?.data || {};
const saveConfig = async changes => run(db.from("settings").upsert({ key: "config", data: { ...await config(), ...changes } }), "Saved.");
const send = (type, data) => run(db.from("jobs").insert({ type, channel_id: $("#ch").value, data }), "Queued. The bot posts it within 10 seconds.");

async function render() {
  const [page, sub] = (location.hash.slice(1) || "home").split("-"), el = $("#app");
  const inner = ["apply", "dash", "verify"].includes(page);
  $("#auth").hidden = !inner;
  drawMenu().catch(console.error);
  document.body.classList.remove("open");
  if (!inner) return home(el, sub);
  el.innerHTML = "<p>Loading...</p>";
  if (page === "verify") return verify(el);
  if (!user) return el.innerHTML = "<h2>Log in with Discord to continue</h2>";
  return page === "apply" ? apply(el, sub) : dash(el, sub || "review");
}

async function getSections() {
  const { data, error } = await db.from("sections").select("*,links(*)").order("id").order("id", { referencedTable: "links" });
  if (error) console.error(error.message);
  return data || [];
}
async function drawMenu() {
  const list = await getSections();
  const staff = user ? (await db.from("staff").select("*")).data || [] : [];
  const me = user?.identities.find(i => i.provider === "discord")?.identity_data.provider_id;
  const link = (hash, label) => `<a href="#${hash}" class="${(location.hash || "#home") === "#" + hash ? "on" : ""}">${esc(label)}</a>`;
  let html = link("home", "Home") + link("apply", "Apply");
  if (list.length) html += "<small>Games</small>" + list.map(s => link(`games-${s.id}`, s.title)).join("");
  if (staff.length) {
    const boss = staff.find(s => s.discord_id === me)?.manager;
    const items = { review: "Review", activity: "Activity", ...(boss && { tickets: "Tickets", embeds: "Embeds", applications: "Applications", reviver: "Chat reviver", setup: "Setup", site: "Website" }) };
    html += "<small>Staff</small>" + Object.entries(items).map(([k, v]) => link(`dash-${k}`, v)).join("");
  } else html += link("dash", "Staff login");
  $("#drawer").innerHTML = html + `<a href="https://discord.gg/yungbutstacking">Discord</a>`;
}
async function home(el, id) {
  const hash = location.hash;
  const list = await getSections();
  if (location.hash !== hash) return;
  const one = list.find(s => s.id == id);
  el.innerHTML = one
    ? `<a href="#home">Back</a><h1>${esc(one.title)}</h1><div class="grid">${one.links.map(l => `<a class="box" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer"><h3>${esc(l.name)}</h3><span class="muted">${esc(l.note)}</span></a>`).join("") || "<p>Coming soon.</p>"}</div>`
    : `<img class="hero" src="bg.png" alt="Cracked Studios"><h1>We make modded games</h1><p>Follow our projects and help test them.</p><div class="grid">${list.map(s => `<a class="box tile" href="#games-${s.id}"><h3>${esc(s.title)}</h3><span class="muted">${s.links.length} item(s)</span></a>`).join("") || "<p>Projects coming soon.</p>"}</div>`;
}
async function editSite(view) {
  const list = await getSections();
  view.innerHTML = `<h2>Website sections</h2>New section name<input id="st"><button id="sa">Add section</button>` +
    list.map(s => `<div class="box"><h3>${esc(s.title)}</h3>${s.links.map(l => `<p>${esc(l.name)} <button data-dl="${l.id}">Remove</button></p>`).join("")}<input data-n="${s.id}" placeholder="Game or mod name"><input data-u="${s.id}" placeholder="https://..."><input data-t="${s.id}" placeholder="Short description"><button data-add="${s.id}">Add link</button><button data-rn="${s.id}">Rename</button><button data-ds="${s.id}">Delete section</button></div>`).join("");
  const on = (attr, fn) => view.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = async () => { if (await fn(b.getAttribute(`data-${attr}`)) !== false) render(); });
  const val = (a, id) => view.querySelector(`[data-${a}="${id}"]`).value.trim();
  $("#sa").onclick = async () => { if (!$("#st").value.trim()) return; await run(db.from("sections").insert({ title: $("#st").value.trim() })); render(); };
  on("add", async id => {
    if (!val("n", id) || !val("u", id).startsWith("https://")) { alert("Add a name and a link starting with https://"); return false; }
    await run(db.from("links").insert({ section_id: id, name: val("n", id), url: val("u", id), note: val("t", id) }));
  });
  on("dl", async id => { await run(db.from("links").delete().eq("id", id)); });
  on("rn", async id => { const title = prompt("New section name"); if (!title) return false; await run(db.from("sections").update({ title }).eq("id", id)); });
  on("ds", async id => { if (!confirm("Delete this section and its links?")) return false; await run(db.from("sections").delete().eq("id", id)); });
}

// Hidden page: reached only from the Verify button in Discord
async function verify(el) {
  const row = user && (await run(db.from("verifications").select("*")))[0];
  if (location.hash !== "#verify") return;
  if (row?.status === "done") return el.innerHTML = `<div class="box"><h2>You're verified</h2><p>Linked to ${esc(row.roblox_name)}. You can go back to Discord.</p></div>`;
  if (row?.status === "check") {
    el.innerHTML = '<div class="box"><h2>Checking...</h2><p>This takes a few seconds.</p></div>';
    return setTimeout(() => location.hash === "#verify" && verify(el), 2500);
  }
  const help = '<p class="muted">First, link Roblox in the Discord app: Settings, then Connections, then Roblox. You only do this once.</p>';
  if (!user || !discordToken) {
    el.innerHTML = `<div class="box"><h2>Verify</h2>${help}<button id="dl">Continue with Discord</button></div>`;
    return $("#dl").onclick = login;
  }
  el.innerHTML = `<div class="box"><h2>One more step</h2>${help}${row?.message ? `<p>${esc(row.message)}</p>` : ""}<div id="cap"></div><button id="go">Verify me</button></div>`;
  let captcha = "";
  const draw = () => window.turnstile.render("#cap", { sitekey: TURNSTILE_KEY, theme: "dark", callback: t => captcha = t });
  if (window.turnstile) draw();
  else {
    const tag = document.createElement("script");
    tag.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    tag.onload = draw;
    document.body.append(tag);
  }
  $("#go").onclick = async () => {
    if (!captcha) return alert("Finish the captcha first.");
    await run(db.rpc("link_verify", { access_token: discordToken, captcha }));
    verify(el);
  };
}

async function apply(el, id) {
  const forms = await run(db.from("forms").select("*").eq("open", true).order("id"));
  const mine = await run(db.from("apps").select("*,forms(title)").eq("user_id", user.id).order("id", { ascending: false }));
  if (!id) {
    el.innerHTML = "<h2>Choose a position</h2>" + (forms.map(f => `<a class="box" href="#apply-${f.id}"><h3>${esc(f.title)}</h3><span class="muted">${f.questions.length} questions. Tap to apply.</span></a>`).join("") || "<p>No positions are open.</p>")
      + (mine.length ? "<h2>Your applications</h2>" + mine.map(a => `<div class="box">${esc(a.forms?.title || "Closed position")}<span class="pill ${a.status === "denied" ? "off" : a.status === "pending" ? "away" : ""}">${a.status}</span></div>`).join("") : "");
    return;
  }
  const f = forms.find(x => x.id == id);
  if (!f) return el.innerHTML = '<p>That position is closed.</p><a href="#apply">Back</a>';
  el.innerHTML = `<a href="#apply">Back to positions</a><h2>${esc(f.title)}</h2>${f.questions.map((q, n) => `<label>${n + 1}. ${esc(q)}<textarea maxlength="1000"></textarea></label>`).join("")}<button id="go">Send application</button>`;
  $("#go").onclick = async () => {
    const answers = [...el.querySelectorAll("textarea")].map((t, n) => ({ q: f.questions[n], a: t.value.trim() }));
    if (answers.some(x => !x.a)) return alert("Answer every question.");
    const { error } = await db.from("apps").insert({ form_id: f.id, answers });
    if (error) return alert("Not sent. Check that you're in the Discord server and don't already have one pending.");
    alert("Application sent.");
    location.hash = "apply";
  };
}

async function dash(el, tab) {
  const staff = await run(db.from("staff").select("*"));
  if (!staff.length) return el.innerHTML = "<h2>Staff only</h2>";
  const me = user.identities.find(i => i.provider === "discord").identity_data.provider_id;
  const boss = staff.find(s => s.discord_id === me)?.manager;
  const tabs = { review: "Review", activity: "Activity", ...(boss && { tickets: "Tickets", embeds: "Embeds", applications: "Applications", reviver: "Chat reviver", setup: "Setup", site: "Website" }) };
  if (!tabs[tab]) tab = "review";
  el.innerHTML = `<h1>${tabs[tab]}</h1><div id="view"></div>`;
  const view = $("#view");
  const places = boss ? await run(db.from("places").select("*")) : [];
  const ch = `Channel<select id="ch">${options(places, "channel")}</select>`;

  if (tab === "site") await editSite(view);
  if (tab === "setup") {
    const rows = await run(db.from("settings").select("*").in("key", ["security", "log", "welcome"]));
    const get = k => rows.find(r => r.key === k)?.data || {};
    const sec = get("security"), roles = '<option value="">None</option>' + options(places, "role"), chans = '<option value="">None</option>' + options(places, "channel");
    view.innerHTML = `<h2>Setup</h2>Verified role<select id="vr">${roles}</select>Unverified role (optional)<select id="ur">${roles}</select>Log channel<select id="lc">${chans}</select>Welcome channel<select id="wc">${chans}</select>Welcome message, use {user}<textarea id="wt">${esc(get("welcome").text)}</textarea>Raid protection<select id="ro"><option value="on">On</option><option value="off">Off</option></select>Joins within 10 seconds that count as a raid<input id="rj" type="number" min="3" value="${esc(sec.joins || 8)}"><button id="save">Save setup</button>
<h2>Verification</h2>Channel for the verify panel<select id="ch">${options(places, "channel")}</select><button id="old">1. Verify existing members</button><button id="panel">2. Send verify panel</button>`;
    $("#vr").value = sec.verified || "";
    $("#ur").value = sec.unverified || "";
    $("#lc").value = get("log").id || "";
    $("#wc").value = get("welcome").id || "";
    $("#ro").value = sec.raid === false ? "off" : "on";
    $("#save").onclick = () => {
      if ($("#vr").value && $("#vr").value === $("#ur").value) return alert("Pick two different roles.");
      const list = [{ key: "security", data: { verified: $("#vr").value, unverified: $("#ur").value, raid: $("#ro").value === "on", joins: +$("#rj").value } }];
      list.push({ key: "log", data: $("#lc").value ? { id: $("#lc").value } : {} });
      list.push({ key: "welcome", data: $("#wc").value && $("#wt").value ? { id: $("#wc").value, text: $("#wt").value } : {} });
      return run(db.from("settings").upsert(list), "Saved.");
    };
    $("#old").onclick = () => confirm("Give the saved Verified role to everyone in the server?") && send("grandfather", {});
    $("#panel").onclick = () => send("verifypanel", {});
  }
  if (tab === "review") {
    const list = await run(db.from("apps").select("*,forms(title)").eq("status", "pending").order("id"));
    view.innerHTML = list.map(a => `<details class="box"><summary><b>${esc(a.forms?.title)}</b> from ${esc(a.discord_id)}</summary>${a.answers.map(x => `<p><b>${esc(x.q)}</b>\n${esc(x.a)}</p>`).join("")}<button data-id="${a.id}" data-v="accepted">Accept</button><button data-id="${a.id}" data-v="denied">Deny</button></details>`).join("") || "<p>Nothing waiting.</p>";
    view.querySelectorAll("[data-v]").forEach(b => b.onclick = async () => {
      const d = await run(db.from("apps").update({ status: b.dataset.v, reviewed_by: me }).eq("id", b.dataset.id).select("id"));
      if (!d.length) alert("Already reviewed, or it's your own.");
      render();
    });
  }
  if (tab === "activity") {
    const days = boss ? (await config()).days || 5 : 5;
    const top = Math.max(1, ...staff.map(s => s.messages + s.actions));
    const today = new Date().toISOString().slice(0, 10);
    view.innerHTML = staff.sort((a, b) => b.messages + b.actions - a.messages - a.actions).map(s => {
      const idle = Math.floor((Date.now() - new Date(s.last_active)) / 864e5);
      const [cls, label] = s.leave_until >= today ? ["away", "Away"] : idle >= days ? ["off", "Inactive"] : ["", "Active"];
      return `<div class="box"><span class="pill ${cls}">${label}</span><h3>${esc(s.name)}</h3><span class="muted">${idle ? `Last active ${idle} day(s) ago` : "Active today"}</span><div class="stats"><div><b>${s.messages}</b>messages</div><div><b>${s.actions}</b>actions</div></div><div class="bar"><i style="width:${(s.messages + s.actions) / top * 100}%"></i></div></div>`;
    }).join("") + (boss ? `<div class="box">Days before an inactivity DM<input id="cd" type="number" min="1" value="${esc(days)}"><button id="save">Save</button></div>` : "");
    if (boss) $("#save").onclick = () => saveConfig({ days: +$("#cd").value });
  }
  if (tab === "tickets") {
    view.innerHTML = `<h2>Ticket panel</h2>${ch}Title<input id="h" value="Help Desk">Description<textarea id="x" maxlength="3000"></textarea>Banner image link<input id="img" value="${location.origin}/helpdesk.png">Dropdown options, one per line<textarea id="o">General support\nReport a bug\nPartnership\nStaff help</textarea><button id="go">Send panel</button>`;
    $("#go").onclick = () => lines("#o").length ? send("panel", { title: $("#h").value, text: $("#x").value, image: $("#img").value, options: lines("#o").slice(0, 25) }) : alert("Add an option.");
  }
  if (tab === "embeds") {
    view.innerHTML = `<h2>Send an embed</h2>${ch}Title<input id="h">Text<textarea id="x" maxlength="3000"></textarea>Image link (optional)<input id="img"><button id="go">Send</button>`;
    $("#go").onclick = () => send("embed", { title: $("#h").value, text: $("#x").value, image: $("#img").value });
  }
  if (tab === "applications") {
    const forms = await run(db.from("forms").select("*").order("id"));
    view.innerHTML = `<h2>New application</h2>Position name<input id="h">Questions, one per line<textarea id="o"></textarea>Role given when accepted<select id="r">${options(places, "role")}</select><button id="go">Create</button><h2>Your applications</h2>${forms.map(f => `<div class="box">${esc(f.title)} <button data-form="${f.id}">${f.open ? "Close" : "Open"}</button></div>`).join("")}`;
    $("#go").onclick = async () => {
      if (!$("#h").value || !lines("#o").length) return alert("Add a name and a question.");
      await run(db.from("forms").insert({ title: $("#h").value, questions: lines("#o"), role_id: $("#r").value }), "Created.");
      render();
    };
    view.querySelectorAll("[data-form]").forEach(b => b.onclick = async () => { const f = forms.find(x => x.id == b.dataset.form); await run(db.from("forms").update({ open: !f.open }).eq("id", f.id)); render(); });
  }
  if (tab === "reviver") {
    const c = await config();
    view.innerHTML = `<h2>Chat reviver</h2>${ch}Ping role<select id="r">${options(places, "role")}</select>Time<input id="t" type="time" value="${esc(c.time || "17:00")}">Time zone<input id="z" value="${esc(c.tz || "America/Toronto")}">Questions, one per line<textarea id="o">${esc((c.questions || []).join("\n"))}</textarea><button id="go">Save</button>`;
    if (c.channel) $("#ch").value = c.channel;
    if (c.role) $("#r").value = c.role;
    $("#go").onclick = () => saveConfig({ channel: $("#ch").value, role: $("#r").value, time: $("#t").value, tz: $("#z").value, questions: lines("#o") });
  }
}
db.auth.getSession().then(({ data }) => {
  user = data.session?.user;
  discordToken = data.session?.provider_token;
  if (user) {
    $("#auth").textContent = "Log out";
    const after = localStorage.getItem("after");
    localStorage.removeItem("after");
    if (after) history.replaceState(null, "", after);
  }
  render();
});
onhashchange = render;
