const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let user;
$("#join").href = INVITE;
const login = () => db.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: location.origin } });
$("#auth").onclick = async () => { if (!user) return login(); await db.auth.signOut(); location.reload(); };
async function run(q, msg) { const { data, error } = await q; if (error) { alert(error.message); throw error; } if (msg) alert(msg); return data; }
const options = (list, kind) => list.filter(p => p.kind === kind).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");

async function render() {
  const page = location.hash.slice(1), el = $("#app");
  if (page === "apply") return apply(el);
  if (page === "dash") return dash(el);
  el.innerHTML = `<div class="hero"><p>Roblox Studio files for everybody who needs them.</p></div>`;
}
async function apply(el) {
  if (!user) return el.innerHTML = "<h1>Log in with Discord to apply</h1>";
  const forms = await run(db.from("forms").select("*").eq("open", true));
  const mine = await run(db.from("apps").select("*,forms(title)").eq("user_id", user.id));
  el.innerHTML = "<h1>Applications</h1>" + (forms.map(f => `<section><h2>${esc(f.title)}</h2>${f.questions.map(q => `<label>${esc(q)}<textarea data-f="${f.id}" maxlength="1000"></textarea></label>`).join("")}<button data-send="${f.id}">Send application</button></section>`).join("") || "<p>No positions are open.</p>")
    + "<h2>Your applications</h2>" + mine.map(a => `<p>${esc(a.forms?.title || "Closed position")}: ${a.status}</p>`).join("");
  el.querySelectorAll("[data-send]").forEach(b => b.onclick = async () => {
    const f = forms.find(x => x.id == b.dataset.send);
    const answers = [...el.querySelectorAll(`[data-f="${f.id}"]`)].map((t, i) => ({ q: f.questions[i], a: t.value.trim() }));
    if (answers.some(x => !x.a)) return alert("Answer every question.");
    const { error } = await db.from("apps").insert({ form_id: f.id, answers });
    if (error) return alert("Not sent. Make sure you're in the Discord server and don't already have one pending. If you just joined, try again in a minute.");
    alert("Application sent."); render();
  });
}
async function dash(el) {
  if (!user) return el.innerHTML = "<h1>Log in first</h1>";
  const staff = await run(db.from("staff").select("*"));
  if (!staff.length) return el.innerHTML = "<h1>Staff only</h1>";
  const me = user.identities.find(i => i.provider === "discord").identity_data.provider_id;
  const boss = staff.find(s => s.discord_id === me)?.manager;
  const pending = await run(db.from("apps").select("*,forms(title)").eq("status", "pending").order("id"));
  let html = "<h1>Applications to review</h1>" + (pending.map(a => `<section><b>${esc(a.forms?.title)}</b> from <code>${esc(a.discord_id)}</code>${a.answers.map(x => `<p><b>${esc(x.q)}</b>\n${esc(x.a)}</p>`).join("")}<button data-id="${a.id}" data-v="accepted">Accept</button><button data-id="${a.id}" data-v="denied">Deny</button></section>`).join("") || "<p>Nothing waiting.</p>")
    + "<h2>Staff activity</h2>" + staff.map(s => `<p>${esc(s.name)}: ${s.messages} messages, ${s.actions} actions, last active ${new Date(s.last_active).toLocaleDateString()}</p>`).join("");
  let places = [], forms = [], cfg = {};
  if (boss) {
    places = await run(db.from("places").select("*"));
    forms = await run(db.from("forms").select("*").order("id"));
    cfg = (await run(db.from("settings").select("*").eq("key", "config")))[0]?.data || {};
    const ch = options(places, "channel"), roles = options(places, "role");
    html += `<section><h2>New application</h2>Position name<input id="ft">Questions, one per line<textarea id="fq"></textarea>Role given when accepted<select id="fr">${roles}</select><button id="fa">Create</button>${forms.map(f => `<p>${esc(f.title)} <button data-form="${f.id}">${f.open ? "Close" : "Open"}</button></p>`).join("")}</section>
<section><h2>Send a message or ticket panel</h2>Type<select id="jt"><option value="embed">Message</option><option value="panel">Ticket panel</option></select>Channel<select id="jc">${ch}</select>Title<input id="jh">Text<textarea id="jx" maxlength="3000"></textarea>Banner image link (empty uses your banner for panels)<input id="ji">Dropdown options, one per line (panels)<textarea id="jo">General support\nReport a file\nPartnership\nStaff help</textarea><button id="js">Send</button></section>
<section><h2>Chat reviver and activity</h2>Channel<select id="cc">${ch}</select>Ping role<select id="cr">${roles}</select>Time<input id="ct" type="time" value="${esc(cfg.time || "17:00")}">Time zone<input id="cz" value="${esc(cfg.tz || "America/Toronto")}">Questions, one per line<textarea id="cq">${esc((cfg.questions || []).join("\n"))}</textarea>Days before an inactivity DM<input id="cd" type="number" min="1" value="${esc(cfg.days || 5)}"><button id="cs">Save</button></section>`;
  }
  el.innerHTML = html;
  const lines = id => $(id).value.split("\n").map(s => s.trim()).filter(Boolean);
  el.querySelectorAll("[data-v]").forEach(b => b.onclick = async () => {
    const d = await run(db.from("apps").update({ status: b.dataset.v, reviewed_by: me }).eq("id", b.dataset.id).select("id"));
    if (!d.length) alert("Already reviewed, or it's your own.");
    render();
  });
  if (!boss) return;
  if (cfg.channel) $("#cc").value = cfg.channel;
  if (cfg.role) $("#cr").value = cfg.role;
  el.querySelectorAll("[data-form]").forEach(b => b.onclick = async () => { const f = forms.find(x => x.id == b.dataset.form); await run(db.from("forms").update({ open: !f.open }).eq("id", f.id)); render(); });
  $("#fa").onclick = async () => {
    if (!$("#ft").value || !lines("#fq").length) return alert("Add a name and a question.");
    await run(db.from("forms").insert({ title: $("#ft").value, questions: lines("#fq"), role_id: $("#fr").value }), "Created."); render();
  };
  $("#js").onclick = () => run(db.from("jobs").insert({ type: $("#jt").value, channel_id: $("#jc").value, data: { title: $("#jh").value, text: $("#jx").value, image: $("#ji").value, options: lines("#jo").slice(0, 25) } }), "Queued. The bot posts it within 10 seconds.");
  $("#cs").onclick = () => run(db.from("settings").upsert({ key: "config", data: { channel: $("#cc").value, role: $("#cr").value, time: $("#ct").value, tz: $("#cz").value, questions: lines("#cq"), days: +$("#cd").value } }), "Saved.");
}
db.auth.getSession().then(({ data }) => { user = data.session?.user; if (user) $("#auth").textContent = "Log out"; render(); });
onhashchange = render;
