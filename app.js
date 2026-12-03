(() => {
"use strict";

/* ====================== helpers ====================== */
const PAGE = 50;
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const $ = (s, r = document) => r.querySelector(s);

// Safe DOM builder: text is always set via textContent / text nodes (no HTML injection).
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
  return e;
};
const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); }));
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const isVisible = () => document.visibilityState === "visible";
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const fmtTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function dayLabel(iso) {
  const d = new Date(iso), n = new Date();
  if (sameDay(d, n)) return "Today";
  const y = new Date(n); y.setDate(n.getDate() - 1);
  if (sameDay(d, y)) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}
function listTime(iso) {
  const d = new Date(iso);
  if (sameDay(d, new Date())) return fmtTime(iso);
  const l = dayLabel(iso);
  return l === "Yesterday" ? l : d.toLocaleDateString([], { day: "numeric", month: "short" });
}
function lastSeenText(iso) {
  if (!iso) return "";
  const l = dayLabel(iso);
  return "last seen " + (l === "Today" ? "today" : l === "Yesterday" ? "yesterday" : "on " + l) + " at " + fmtTime(iso);
}
const COLORS = ["#e57373", "#ba68c8", "#7986cb", "#4fc3f7", "#4db6ac", "#81c784", "#ffb74d", "#a1887f", "#f06292", "#64b5f6"];
const avatarUrl = (path) => path ? sb.storage.from("avatars").getPublicUrl(path).data.publicUrl : null;
function avatar(name, size = 48, online = false, path = null) {
  let hsh = 0; for (const ch of name) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
  const a = h("div", { class: "avatar", text: (name[0] || "?").toUpperCase(),
    style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;background:${COLORS[Math.abs(hsh) % COLORS.length]}` });
  const url = avatarUrl(path);
  if (url) { const img = h("img", { class: "av-img", src: url, alt: "", loading: "lazy" }); img.addEventListener("error", () => img.remove()); a.append(img); }
  if (online) a.append(h("span", { class: "dot", title: "online" }));
  return a;
}
let toastT;
function toast(msg, kind = "info") {
  const t = $("#toast"); t.textContent = msg; t.className = "toast show " + kind;
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = "toast"; }, 4200);
}
function errText(err) {
  const m = (err && (err.message || err.error_description)) || "Something went wrong.";
  if (/media_(path|type|name|size)/i.test(m)) return "Database is not updated for media yet. Re-run the latest schema.sql in the Supabase SQL Editor.";
  if (/public\.stories|story_views|get_story_feed|avatar_path/i.test(m)) return "Stories / profile photo need the latest schema.sql. Re-run it in the Supabase SQL Editor.";
  if (/Bucket not found/i.test(m)) return "Storage bucket 'chat-media' is missing. Re-run the latest schema.sql in the Supabase SQL Editor.";
  if (/row-level security|violates row/i.test(m)) return "Blocked by database rules. Re-run the latest schema.sql in the Supabase SQL Editor, then try again.";
  if (/exceeded the maximum|too large|payload/i.test(m)) return "That file is too large (limit 10 MB).";
  if (/Invalid login credentials/i.test(m)) return "Wrong email or password.";
  if (/Email not confirmed/i.test(m)) return "Please confirm your email first (check your inbox), then log in.";
  if (/already registered|already been registered/i.test(m)) return "That email is already registered. Try logging in.";
  if (/rate limit|once every/i.test(m)) return "Email limit reached. Supabase's built-in email sender allows only a few emails per hour, and a resend can be requested once a minute. Please wait and try again.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Network problem. Check your internet connection.";
  return m;
}
function setBusy(btn, on) { btn.disabled = on; btn.classList.toggle("loading", on); }
const dn = (c) => c.name || c.username;
const MAX_MEDIA = 10 * 1024 * 1024;
const MIC_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';
const SEND_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';
const EMOJIS = "😀 😂 🤣 😊 😍 😘 😉 😎 🤔 😅 😢 😭 😡 🥳 😴 🤗 👍 👎 👏 🙏 💪 🙌 👋 🤝 ❤️ 💔 🔥 ✨ 🎉 💯 ✅ ❌ 😇 🤩 😜 🤪 😏 🙄 😬 🤯 😱 🥺 😋 🤤 👀 💬 🎂 🎁 🌹 ☀️ 🌙 ⭐ 🍕 ☕ 🚀 📚 💻 📱 🎵 ⚽ 🏏 🇮🇳 ✌️".split(" ");
const ALLOWED = new Set(["image/jpeg", "image/png", "image/gif", "image/webp",
  "video/mp4", "video/webm", "video/quicktime",
  "audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm", "audio/wav", "audio/x-wav", "audio/x-m4a",
  "application/pdf", "text/plain", "text/csv", "application/zip", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
const kindOf = (t) => t.startsWith("image/") ? "image" : t.startsWith("video/") ? "video" : t.startsWith("audio/") ? "audio" : "file";
const KIND_LABEL = { image: "📷 Photo", video: "🎥 Video", audio: "🎵 Audio", file: "📎 File" };
const fmtSize = (n) => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
const EXT_TYPES = { pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", txt: "text/plain", csv: "text/csv",
  zip: "application/zip", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };
function fixType(f) {
  const t = (f.type || "").split(";")[0];
  if (t && t !== "application/octet-stream") return f;
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  return EXT_TYPES[ext] ? new File([f], f.name, { type: EXT_TYPES[ext] }) : f;
}
const safeName = (n) => n.normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._]+/, "").slice(-80) || "file";

/* ====================== boot / config ====================== */
const cfg = window.CONNECTCHAT_CONFIG || {};
const configured = cfg.SUPABASE_URL && cfg.SUPABASE_KEY &&
  !/YOUR-PROJECT-REF/.test(cfg.SUPABASE_URL) && !/YOUR-PUBLISHABLE/.test(cfg.SUPABASE_KEY);

function showOnly(id) {
  for (const x of ["#splash", "#setup-error", "#auth", "#app"]) $(x).classList.toggle("hidden", x !== id);
}
if (!window.supabase) {
  $("#setup-msg").textContent = "The Supabase library failed to load. Check your internet connection and reload.";
  showOnly("#setup-error"); return;
}
if (!configured) {
  $("#setup-msg").textContent = "Open config.js and set SUPABASE_URL and SUPABASE_KEY to your Supabase project's values (see README step 4).";
  showOnly("#setup-error"); return;
}
let recovery = /(^|[#&])type=recovery/.test(location.hash);   // opened from a password-reset email link (read before supabase-js clears the hash)
const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
  realtime: { params: { eventsPerSecond: 10 } },
});

const S = {
  user: null, profile: null, booted: false,
  convs: [], pinned: null, filter: "", loadingConvs: true,
  active: null, msgs: [], hasMore: false, loading: false, pending: null, pendingUrl: null,
  online: new Set(), typing: false, typingTimer: null, lastTypingSent: 0,
  tChan: null, tReady: false, dbChan: null, presChan: null, hb: null, rtDown: false,
};
const activeConv = () => S.convs.find((c) => c.id === S.active);

/* ====================== theme ====================== */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("cc-theme", t); } catch (e) { /* storage may be blocked */ }
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === "dark" ? "#202c33" : "#008069";
}
const toggleTheme = () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
applyTheme(document.documentElement.dataset.theme || "light");

/* ====================== auth ====================== */
function selectTab(which) {
  for (const f of ["#form-otp", "#form-forgot", "#form-reset"]) $(f).classList.add("hidden");
  $("#auth-tabs").classList.remove("hidden");
  $("#tab-login").classList.toggle("active", which === "login");
  $("#tab-signup").classList.toggle("active", which === "signup");
  $("#form-login").classList.toggle("hidden", which !== "login");
  $("#form-signup").classList.toggle("hidden", which !== "signup");
}
$("#tab-login").onclick = () => selectTab("login");
$("#tab-signup").onclick = () => selectTab("signup");

$("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#login-email").value.trim(), password = $("#login-password").value, err = $("#login-error");
  err.textContent = "";
  if (!EMAIL_RE.test(email)) { err.textContent = "Enter a valid email address."; return; }
  if (!password) { err.textContent = "Enter your password."; return; }
  const btn = $("#login-btn"); setBusy(btn, true);
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  setBusy(btn, false);
  if (error) {
    if (/Email not confirmed/i.test(error.message)) { showOtp(email, "This email isn't verified yet. Open the verification email we sent, or tap Resend."); return; }
    err.textContent = errText(error); return;
  }
  $("#login-password").value = "";
  await boot(data.session);
});

$("#form-signup").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#su-email").value.trim(), username = $("#su-username").value.trim().toLowerCase();
  const password = $("#su-password").value, err = $("#su-error"), info = $("#su-info");
  err.textContent = ""; info.textContent = "";
  if (!EMAIL_RE.test(email)) { err.textContent = "Enter a valid email address."; return; }
  if (!USERNAME_RE.test(username)) { err.textContent = "Username must be 3–20 characters: a–z, 0–9 and underscore."; return; }
  if (password.length < 8) { err.textContent = "Password must be at least 8 characters."; return; }
  const btn = $("#su-btn"); setBusy(btn, true);
  try {
    const { data: free, error: e1 } = await sb.rpc("username_available", { uname: username });
    if (e1) throw e1;
    if (!free) { err.textContent = "That username is taken. Please choose another."; return; }
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: REDIRECT } });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      err.textContent = "That email is already registered. Try logging in."; return;
    }
    if (!data.session) { showOtp(email, "Account created. Please verify your email to continue."); return; }
    await boot(data.session);
  } catch (ex) { err.textContent = errText(ex); }
  finally { setBusy(btn, false); }
});

/* ---- email verification (link) + resend ---- */
const REDIRECT = location.origin + location.pathname;   // where the email link sends the user back to
let otpEmail = "", otpTimer = null;
function showOtp(email, msg) {
  otpEmail = email;
  for (const f of ["#form-login", "#form-signup"]) $(f).classList.add("hidden");
  $("#auth-tabs").classList.add("hidden"); $("#form-otp").classList.remove("hidden");
  $("#otp-email").textContent = email; $("#otp-error").textContent = ""; $("#otp-msg").textContent = msg || "";
}
$("#otp-back").onclick = () => { selectTab("login"); if (otpEmail) $("#login-email").value = otpEmail; };
$("#otp-resend").onclick = async () => {
  const b = $("#otp-resend"), err = $("#otp-error"), msg = $("#otp-msg");
  err.textContent = ""; msg.textContent = ""; b.disabled = true;
  const { error } = await sb.auth.resend({ type: "signup", email: otpEmail, options: { emailRedirectTo: REDIRECT } });
  if (error) { err.textContent = errText(error); b.disabled = false; return; }
  msg.textContent = "A new verification email has been sent.";
  let n = 60; b.textContent = `Resend in ${n}s`;
  clearInterval(otpTimer);
  otpTimer = setInterval(() => {
    n--;
    if (n <= 0) { clearInterval(otpTimer); b.disabled = false; b.textContent = "Resend verification email"; }
    else b.textContent = `Resend in ${n}s`;
  }, 1000);
};

/* ---- forgot password / set new password ---- */
function hideAuthForms() {
  for (const f of ["#form-login", "#form-signup", "#form-otp", "#form-forgot", "#form-reset"]) $(f).classList.add("hidden");
  $("#auth-tabs").classList.add("hidden");
}
function showForgot() {
  hideAuthForms(); $("#form-forgot").classList.remove("hidden");
  $("#fg-error").textContent = ""; $("#fg-msg").textContent = ""; $("#fg-email").value = $("#login-email").value.trim();
  $("#fg-email").focus();
}
function showReset() {
  hideAuthForms(); $("#form-reset").classList.remove("hidden");
  $("#rs-error").textContent = ""; $("#rs-password").value = ""; $("#rs-password2").value = "";
}
$("#forgot-btn").onclick = showForgot;
$("#fg-back").onclick = () => selectTab("login");
let fgTimer = null;
$("#form-forgot").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#fg-email").value.trim(), err = $("#fg-error"), msg = $("#fg-msg"), btn = $("#fg-btn");
  err.textContent = ""; msg.textContent = "";
  if (!EMAIL_RE.test(email)) { err.textContent = "Enter a valid email address."; return; }
  setBusy(btn, true);
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: REDIRECT });
  setBusy(btn, false);
  if (error) { err.textContent = errText(error); return; }
  msg.textContent = "If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.";
  btn.disabled = true; let n = 60; btn.textContent = `Send again in ${n}s`;
  clearInterval(fgTimer);
  fgTimer = setInterval(() => {
    n--;
    if (n <= 0) { clearInterval(fgTimer); btn.disabled = false; btn.textContent = "Send reset link"; }
    else btn.textContent = `Send again in ${n}s`;
  }, 1000);
});
$("#form-reset").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("#rs-password").value, pw2 = $("#rs-password2").value, err = $("#rs-error"), btn = $("#rs-btn");
  err.textContent = "";
  if (pw.length < 8) { err.textContent = "Password must be at least 8 characters."; return; }
  if (pw !== pw2) { err.textContent = "The two passwords don't match."; return; }
  setBusy(btn, true);
  const { error } = await sb.auth.updateUser({ password: pw });
  setBusy(btn, false);
  if (error) { err.textContent = errText(error); return; }
  recovery = false; history.replaceState(null, "", location.pathname + location.search);
  $("#rs-password").value = ""; $("#rs-password2").value = "";
  const { data } = await sb.auth.getSession();
  selectTab("login");
  if (data && data.session) { toast("Password updated. You're logged in."); await boot(data.session); }
  else { showOnly("#auth"); toast("Password updated. Please log in."); }
});

$("#btn-logout").onclick = logout;
async function logout() {
  const { error } = await sb.auth.signOut();
  if (error) { toast(errText(error), "error"); return; }
  teardown();
}
sb.auth.onAuthStateChange((evt) => {
  if (evt === "SIGNED_OUT" && S.booted) teardown();
  if (evt === "PASSWORD_RECOVERY") { recovery = true; if (S.booted) teardown(); showOnly("#auth"); showReset(); }
});

function teardown() {
  for (const c of [S.dbChan, S.presChan, S.tChan]) if (c) sb.removeChannel(c);
  clearInterval(S.hb); clearTimeout(S.typingTimer);
  Object.assign(S, { user: null, profile: null, booted: false, convs: [], pinned: null, filter: "", loadingConvs: true,
    active: null, msgs: [], hasMore: false, pending: null, pendingUrl: null, online: new Set(), typing: false, tChan: null,
    tReady: false, dbChan: null, presChan: null, hb: null, rtDown: false });
  mediaNodes.clear(); urlCache.clear(); cancelRecording(); renderAttach();
  ST.items = []; $("#story-strip").replaceChildren(); clearStoryTimer();
  $("#app").classList.remove("chat-open"); $("#chat-view").classList.add("hidden"); $("#chat-empty").classList.remove("hidden");
  $("#conv-list").replaceChildren(); $("#messages").replaceChildren(); $("#list-filter").value = "";
  document.title = "ConnectChat";
  showOnly("#auth");
}

async function boot(session) {
  if (S.booted || !session) return;
  S.booted = true; S.user = session.user;
  const { data, error } = await sb.from("profiles").select("*").eq("id", S.user.id).single();
  if (error || !data) {
    S.booted = false; showOnly("#auth");
    toast("Could not load your profile. Did you run schema.sql? " + (error ? errText(error) : ""), "error");
    await sb.auth.signOut(); return;
  }
  S.profile = data;
  showOnly("#app"); renderMe(); updateBanner(); renderList();
  renderStories(); startRealtime(); startHeartbeat();
  await loadConvs();
  loadStories(); purgeMyExpired();
}

(async () => {
  const hp = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hp.get("error_description")) setTimeout(() => toast(hp.get("error_description").replace(/\+/g, " ") + " Please request a new link from the login screen.", "error"), 700);
  const { data } = await sb.auth.getSession();
  if (recovery && data && data.session) { showOnly("#auth"); showReset(); }
  else if (data && data.session) await boot(data.session);
  else showOnly("#auth");
})();

/* ====================== conversations ====================== */
async function loadConvs() {
  if (!S.user) return;
  const { data, error } = await sb.rpc("get_my_conversations");
  S.loadingConvs = false;
  if (error) { toast("Could not load chats: " + errText(error), "error"); renderList(); return; }
  S.convs = data.map((r) => ({
    id: r.conv_id, otherId: r.other_id, username: r.other_username, name: r.other_name,
    lastSeen: r.other_last_seen, lastBody: r.last_body, lastSender: r.last_sender,
    lastAt: r.last_at, lastRead: r.last_read_at, unread: r.unread_count, lastMedia: r.last_media_type, avatar: r.other_avatar,
  }));
  if (S.pinned) {
    if (S.convs.some((c) => c.id === S.pinned.id)) S.pinned = null;
    else if (S.active === S.pinned.id) S.convs.unshift(S.pinned);
    else S.pinned = null;
  }
  renderList(); updateChatHeader();
  const a = activeConv();
  if (a && a.unread > 0 && isVisible()) markRead();
}
const refreshConvs = debounce(loadConvs, 250);

function emptyState(title, text) { return h("li", { class: "state" }, h("b", { text: title }), h("span", { text })); }

function renderList() {
  const ul = $("#conv-list"); if (!S.user) return;
  const f = S.filter.trim().toLowerCase();
  const items = S.convs.filter((c) => !f || c.username.includes(f) || (c.name || "").toLowerCase().includes(f));
  ul.replaceChildren();
  if (S.loadingConvs) ul.append(h("li", { class: "state" }, h("div", { class: "spinner" }), "Loading chats…"));
  else if (!S.convs.length) ul.append(emptyState("No conversations yet", "Tap ✚ at the top and search for a username to start chatting."));
  else if (!items.length) ul.append(emptyState("No chats match", "Nothing matches “" + S.filter + "”."));
  for (const c of items) ul.append(convItem(c));
  const total = S.convs.reduce((n, c) => n + c.unread, 0);
  document.title = (total ? `(${total}) ` : "") + "ConnectChat";
}

function convItem(c) {
  const mine = c.lastSender === S.user.id, has = c.lastBody != null;
  const open = () => openConversation(c.id);
  return h("li", { class: "conv" + (c.id === S.active ? " active" : ""), tabindex: "0", role: "button", onclick: open,
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } } },
    avatar(dn(c), 49, S.online.has(c.otherId), c.avatar),
    h("div", { class: "conv-main" },
      h("div", { class: "conv-top" },
        h("span", { class: "conv-name", text: dn(c) }),
        h("time", { class: "conv-time" + (c.unread ? " unread" : ""), text: has ? listTime(c.lastAt) : "" })),
      h("div", { class: "conv-bot" },
        h("span", { class: "conv-prev" },
          mine && has ? h("span", { class: "tick" + (c.lastRead ? " read" : ""), text: c.lastRead ? "✓✓ " : "✓ " }) : null,
          !has ? "Say hi 👋" : c.lastMedia ? KIND_LABEL[c.lastMedia] + (c.lastBody ? " " + c.lastBody : "") : c.lastBody),
        c.unread ? h("span", { class: "badge", text: c.unread > 99 ? "99+" : String(c.unread) }) : null)));
}

$("#list-filter").addEventListener("input", (e) => { S.filter = e.target.value; renderList(); });

function renderMe() { $("#me-btn").replaceChildren(avatar(S.profile.display_name || S.profile.username, 40, false, S.profile.avatar_path)); }

/* ====================== open / close chat ====================== */
async function openConversation(id) {
  const c = S.convs.find((x) => x.id === id); if (!c) return;
  closeTyping(); clearPending(); cancelRecording(); $("#emoji-panel").classList.add("hidden"); mediaNodes.clear();
  S.active = id; S.msgs = []; S.hasMore = false; S.loading = true;
  $("#app").classList.add("chat-open");
  $("#chat-empty").classList.add("hidden"); $("#chat-view").classList.remove("hidden");
  if (!(history.state && history.state.chat)) history.pushState({ chat: true }, "");
  updateChatHeader(); renderList(); renderMessages("bottom"); updateComposer();
  try {
    const rows = await fetchMsgs(id);
    if (S.active !== id) return;
    S.msgs = rows; S.hasMore = rows.length === PAGE;
  } catch (err) { if (S.active === id) toast("Could not load messages: " + errText(err), "error"); }
  if (S.active !== id) return;
  S.loading = false; renderMessages("bottom");
  openTyping(id); markRead();
  if (matchMedia("(pointer:fine)").matches) $("#msg-input").focus();
}

function closeChat() {
  S.active = null; S.msgs = []; S.loading = false;
  closeTyping(); clearPending(); cancelRecording(); mediaNodes.clear();
  $("#app").classList.remove("chat-open");
  $("#chat-view").classList.add("hidden"); $("#chat-empty").classList.remove("hidden");
  renderList();
}
$("#btn-back").onclick = () => { if (history.state && history.state.chat) history.back(); else closeChat(); };
window.addEventListener("popstate", () => { if (S.active) closeChat(); });

function updateChatHeader() {
  const c = activeConv(); if (!c) return;
  $("#ch-avatar").replaceChildren(avatar(dn(c), 40, S.online.has(c.otherId), c.avatar));
  $("#ch-name").textContent = dn(c);
  $("#ch-status").textContent = S.typing ? "typing…" : S.online.has(c.otherId) ? "online" : lastSeenText(c.lastSeen) || "@" + c.username;
}

/* ====================== messages ====================== */
async function fetchMsgs(id, before) {
  let q = sb.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: false }).limit(PAGE);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q;
  if (error) throw error;
  return data.reverse();
}
async function loadOlder() {
  const id = S.active, first = S.msgs.find((m) => !m.sending && !m.failed); if (!id || !first) return;
  try {
    const rows = await fetchMsgs(id, first.created_at);
    if (S.active !== id) return;
    const known = new Set(S.msgs.map((m) => m.id));
    S.msgs = rows.filter((r) => !known.has(r.id)).concat(S.msgs);
    S.hasMore = rows.length === PAGE; renderMessages("keep");
  } catch (err) { toast("Could not load older messages: " + errText(err), "error"); }
}
const sortMsgs = () => S.msgs.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

function renderMessages(mode) {
  const box = $("#messages");
  const prevH = box.scrollHeight, prevTop = box.scrollTop;
  const stick = mode === "bottom" || box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  box.replaceChildren();
  if (S.loading) { box.append(h("div", { class: "state" }, h("div", { class: "spinner" }), "Loading messages…")); return; }
  if (S.hasMore) box.append(h("button", { class: "older", type: "button", onclick: loadOlder, text: "Load older messages" }));
  if (!S.msgs.length) box.append(h("div", { class: "state", text: "No messages yet. Say hello 👋" }));
  let lastDay = "";
  for (const m of S.msgs) {
    const day = new Date(m.created_at).toDateString();
    if (day !== lastDay) { lastDay = day; box.append(h("div", { class: "day" }, h("span", { text: dayLabel(m.created_at) }))); }
    box.append(bubble(m));
  }
  if (S.typing) box.append(h("div", { class: "row theirs" }, h("div", { class: "bubble typing" }, h("i"), h("i"), h("i"))));
  if (mode === "keep") box.scrollTop = box.scrollHeight - prevH + prevTop;
  else if (stick) box.scrollTop = box.scrollHeight;
  else box.scrollTop = prevTop;
}

const mediaNodes = new Map();   // message id -> <img>/<video>/<audio>, reused so playback isn't interrupted by re-renders
const urlCache = new Map();     // storage path -> signed URL (private bucket, links expire after 1 hour)
async function signedUrl(path, download, bucket) {
  const key = (bucket || "chat-media") + "|" + path + "|" + (download || "");
  const hit = urlCache.get(key);
  if (hit && hit.exp > Date.now() + 60000) return hit.url;
  const { data, error } = await sb.storage.from(bucket || "chat-media").createSignedUrl(path, 3600, download ? { download } : undefined);
  if (error) throw error;
  urlCache.set(key, { url: data.signedUrl, exp: Date.now() + 3600 * 1000 });
  return data.signedUrl;
}

function mediaEl(m) {
  const kind = m.media_type;
  if (kind === "file") {
    return h("button", { type: "button", class: "filecard", onclick: (e) => { e.stopPropagation(); openFile(m); } },
      h("span", { class: "fi", text: "📎" }),
      h("span", { class: "fmeta" }, h("span", { class: "fname", text: m.media_name || "File" }), h("span", { class: "fsize", text: fmtSize(m.media_size || 0) })));
  }
  if (mediaNodes.has(m.id)) return mediaNodes.get(m.id);
  const props = { class: "media " + kind };
  if (kind === "image") { props.alt = m.media_name || "photo"; props.loading = "lazy"; }
  else { props.controls = true; props.preload = kind === "video" ? "metadata" : "none"; if (kind === "video") props.playsinline = true; }
  const node = h(kind === "image" ? "img" : kind === "video" ? "video" : "audio", props);
  node.addEventListener("click", (e) => { e.stopPropagation(); if (kind === "image") openViewer(m, node.src); });
  if (m.localUrl) node.src = m.localUrl;
  else if (m.media_path) {
    signedUrl(m.media_path).then((u) => { node.src = u; })
      .catch(() => { mediaNodes.delete(m.id); node.replaceWith(h("span", { class: "muted", text: "Media unavailable" })); });
  }
  mediaNodes.set(m.id, node);
  return node;
}

function bubble(m) {
  const mine = m.sender_id === S.user.id;
  const tick = mine ? h("span", { class: "tick" + (m.read_at ? " read" : ""),
    title: m.failed ? "Not sent" : m.sending ? "Sending" : m.read_at ? "Read" : "Sent",
    text: m.failed ? "!" : m.sending ? "🕓" : m.read_at ? "✓✓" : "✓" }) : null;
  const b = h("div", { class: "bubble" + (m.failed ? " failed" : "") + (m.media_type ? " has-media" : "") },
    h("button", { class: "mbtn", type: "button", "aria-label": "Message options", text: "⌄", onclick: (e) => { e.stopPropagation(); openMsgMenu(m); } }),
    m.media_type ? mediaEl(m) : null,
    m.body ? h("span", { class: "txt", text: m.body }) : null,
    h("span", { class: "meta" }, h("time", { text: fmtTime(m.created_at) }), tick));
  b.addEventListener("click", () => openMsgMenu(m));
  const row = h("div", { class: "row " + (mine ? "mine" : "theirs") }, b);
  if (m.failed) {
    row.append(h("div", { class: "actions" },
      h("button", { type: "button", onclick: () => transmit(m), text: "Not sent — retry" }),
      h("button", { type: "button", class: "danger", onclick: () => discardLocal(m), text: "Remove" })));
  }
  return row;
}

function discardLocal(m) {
  S.msgs = S.msgs.filter((x) => x.id !== m.id);
  if (m.localUrl) URL.revokeObjectURL(m.localUrl);
  if (m.media_path) sb.storage.from("chat-media").remove([m.media_path]).then(() => {}, () => {});
  mediaNodes.delete(m.id); renderMessages();
}

/* ---- per-message menu: copy / open / delete for me / delete for everyone ---- */
function menuBtn(label, fn, danger) {
  return h("button", { type: "button", class: "menu-item" + (danger ? " danger" : ""), text: label,
    onclick: () => { $("#dlg-msg").close(); fn(); } });
}
function openMsgMenu(m) {
  if (m.sending || m.failed) return;
  const mine = m.sender_id === S.user.id, items = [];
  if (m.body) items.push(menuBtn("Copy text", () => copyMsg(m)));
  if (m.media_type === "image") items.push(menuBtn("Open photo", () => openViewer(m)));
  if (m.media_type) items.push(menuBtn("Download", () => openFile(m)));
  items.push(menuBtn("Delete for me", () => deleteForMe(m), true));
  if (mine) items.push(menuBtn("Delete for everyone", () => deleteMsg(m), true));
  $("#msg-menu").replaceChildren(...items);
  $("#dlg-msg").showModal();
}

async function copyMsg(m) {
  try { await navigator.clipboard.writeText(m.body); toast("Copied"); }
  catch (e) { toast("Could not copy on this browser.", "error"); }
}

async function deleteForMe(m) {
  const ok = await confirmBox("Delete for you?", "This message will be removed from your chat only. The other person will still see it.", "Delete");
  if (!ok) return;
  const { error } = await sb.from("message_hides").insert({ message_id: m.id });
  if (error && error.code !== "23505") { toast("Could not delete: " + errText(error), "error"); return; }
  S.msgs = S.msgs.filter((x) => x.id !== m.id); mediaNodes.delete(m.id); renderMessages(); refreshConvs();
  toast("Deleted for you");
}

async function deleteMsg(m) {
  const ok = await confirmBox("Delete for everyone?", "This removes the message (and any attached file) for everyone in this chat. It cannot be undone.", "Delete");
  if (!ok) return;
  const { data, error } = await sb.from("messages").delete().eq("id", m.id).select("id");
  if (error) { toast("Could not delete: " + errText(error), "error"); return; }
  if (!data || !data.length) { toast("You can only delete your own messages for everyone.", "error"); return; }
  if (m.media_path) sb.storage.from("chat-media").remove([m.media_path]).then(() => {}, () => {});
  S.msgs = S.msgs.filter((x) => x.id !== m.id); mediaNodes.delete(m.id); renderMessages(); refreshConvs();
}

async function openViewer(m, src) {
  const body = $("#view-body");
  body.replaceChildren(h("div", { class: "spinner" }));
  $("#view-dl").onclick = () => openFile(m);
  $("#dlg-view").showModal();
  try {
    const url = src || m.localUrl || await signedUrl(m.media_path);
    body.replaceChildren(h("img", { src: url, alt: m.media_name || "photo" }));
  } catch (e) { body.replaceChildren(h("p", { class: "muted", text: "Could not load the image." })); }
}
async function openFile(m) {
  if (!m.media_path) return;
  try {
    const url = await signedUrl(m.media_path, m.media_name || true);
    const a = h("a", { href: url, target: "_blank", rel: "noopener" });
    document.body.append(a); a.click(); a.remove();
  } catch (e) { toast("Could not open the file: " + errText(e), "error"); }
}

/* ---- sending ---- */
const input = $("#msg-input");
function autosize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 120) + "px"; }
const rec = { mr: null, chunks: [], stream: null, t0: 0, timer: null, active: false };
function updateComposer() {
  const off = !navigator.onLine, has = input.value.trim() || S.pending;
  for (const id of ["#btn-attach", "#btn-camera", "#btn-emoji"]) $(id).disabled = off || rec.active;
  input.disabled = off; $("#btn-send").disabled = off;
  input.classList.toggle("hidden", rec.active); $("#rec-ui").classList.toggle("hidden", !rec.active);
  const mode = rec.active || has ? "send" : "mic";
  const btn = $("#btn-send");
  if (btn.dataset.mode !== mode) { btn.dataset.mode = mode; btn.innerHTML = mode === "send" ? SEND_SVG : MIC_SVG; } // static icon markup, no user data
  input.placeholder = off ? "Offline — connect to the internet to send" : S.pending ? "Add a caption" : "Message";
}
$("#msg-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (rec.active) sendVoice();
  else if ($("#btn-send").dataset.mode === "mic") startRecording();
  else send();
});
$("#btn-send").addEventListener("mousedown", (e) => e.preventDefault()); // keep keyboard open

/* ---- emoji picker ---- */
const emojiPanel = $("#emoji-panel");
emojiPanel.replaceChildren(...EMOJIS.map((em) => h("button", { type: "button", text: em, onclick: () => insertEmoji(em) })));
$("#btn-emoji").onclick = () => emojiPanel.classList.toggle("hidden");
function insertEmoji(em) {
  const a = input.selectionStart == null ? input.value.length : input.selectionStart;
  const b = input.selectionEnd == null ? a : input.selectionEnd;
  input.value = input.value.slice(0, a) + em + input.value.slice(b);
  input.setSelectionRange(a + em.length, a + em.length);
  autosize(); updateComposer();
}

/* ---- voice notes (tap mic to record, tap green button to send) ---- */
function tickRec() {
  const sec = Math.floor((Date.now() - rec.t0) / 1000);
  $("#rec-time").textContent = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
async function startRecording() {
  if (!S.active) return;
  if (!navigator.onLine) { toast("You're offline. Voice notes can only be sent while connected.", "error"); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast("Voice notes aren't supported on this browser.", "error"); return; }
  try { rec.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { toast("Microphone permission is needed to record a voice note.", "error"); return; }
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
  rec.mr = new MediaRecorder(rec.stream, mime ? { mimeType: mime } : undefined);
  rec.chunks = []; rec.mr.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
  rec.mr.start(); rec.active = true; rec.t0 = Date.now();
  clearInterval(rec.timer); rec.timer = setInterval(tickRec, 500); tickRec(); updateComposer();
}
function stopRec() {
  clearInterval(rec.timer);
  if (rec.stream) rec.stream.getTracks().forEach((t) => t.stop());
  rec.stream = null; rec.active = false;
}
function cancelRecording() {
  if (!rec.active) return;
  if (rec.mr) { rec.mr.onstop = null; try { rec.mr.stop(); } catch (e) { /* already stopped */ } }
  stopRec(); updateComposer();
}
$("#rec-cancel").onclick = cancelRecording;
function finishRecording() {
  return new Promise((resolve) => {
    rec.mr.onstop = () => {
      const type = (rec.mr.mimeType || "audio/webm").split(";")[0];
      const blob = new Blob(rec.chunks, { type });
      stopRec(); updateComposer();
      resolve(new File([blob], "voice-note-" + Date.now() + (type === "audio/mp4" ? ".m4a" : ".webm"), { type }));
    };
    rec.mr.stop();
  });
}
async function sendVoice() {
  const f = await finishRecording();
  if (f.size < 1500) { toast("Recording was too short."); return; }
  if (f.size > MAX_MEDIA) { toast("Voice note is too long (limit 10 MB).", "error"); return; }
  clearPending(); S.pending = f; S.pendingUrl = URL.createObjectURL(f);
  await send();
}

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); send(); }
});
input.addEventListener("input", () => {
  autosize(); updateComposer();
  if (input.value && S.tReady && Date.now() - S.lastTypingSent > 2000) {
    S.lastTypingSent = Date.now();
    S.tChan.send({ type: "broadcast", event: "typing", payload: { from: S.user.id } });
  }
});

/* ---- attachments ---- */
$("#btn-attach").onclick = () => $("#dlg-attach").showModal();
for (const [btn, inp] of [["#at-doc", "#doc-input"], ["#at-gallery", "#gallery-input"], ["#at-audio", "#audio-input"]]) {
  $(btn).onclick = () => { $("#dlg-attach").close(); $(inp).click(); };
}
$("#btn-camera").onclick = () => $("#camera-input").click();
for (const id of ["#doc-input", "#gallery-input", "#audio-input", "#camera-input"]) {
  $(id).addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (f) await attachFile(f);
  });
}

async function shrinkImage(file) {     // phone photos are huge; resize to max 1600px JPEG before upload
  try {
    if (file.size < 600 * 1024) return file;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), hh = Math.round(bmp.height * scale);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = hh;
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, hh); ctx.drawImage(bmp, 0, 0, w, hh);
    const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (e) { return file; }
}

async function attachFile(file) {
  file = fixType(file);
  if (!S.active) return;
  if (!navigator.onLine) { toast("You're offline. Attachments can only be sent while connected.", "error"); return; }
  if (!ALLOWED.has((file.type || "").split(";")[0])) { toast("This file type isn't supported. Allowed: photos, videos, audio, PDF, Office files, text, zip.", "error"); return; }
  let f = file;
  if (f.type.startsWith("image/") && f.type !== "image/gif") f = await shrinkImage(f);
  if (f.size > MAX_MEDIA) { toast(`File is too large (${fmtSize(f.size)}). The limit is 10 MB.`, "error"); return; }
  clearPending(); S.pending = f; S.pendingUrl = URL.createObjectURL(f); renderAttach();
}
function clearPending() {
  if (S.pendingUrl) URL.revokeObjectURL(S.pendingUrl);
  S.pending = null; S.pendingUrl = null; renderAttach();
}
function renderAttach() {
  const bar = $("#attach-bar"), f = S.pending;
  bar.classList.toggle("hidden", !f); bar.replaceChildren();
  if (f) {
    const k = kindOf(f.type);
    bar.append(
      k === "image" ? h("img", { src: S.pendingUrl, alt: "" }) : h("span", { class: "fi", text: k === "video" ? "🎥" : k === "audio" ? "🎵" : "📎" }),
      h("span", { class: "fmeta" }, h("span", { class: "fname", text: f.name }), h("span", { class: "fsize", text: fmtSize(f.size) + " · tap the green button to send" })),
      h("button", { type: "button", class: "icon-btn", "aria-label": "Remove attachment", text: "✕", onclick: clearPending }));
  }
  updateComposer();
}

async function send() {
  const body = input.value.trim(), file = S.pending;
  if ((!body && !file) || !S.active) return;
  if (!navigator.onLine) { toast("You're offline. Messages can only be sent while connected.", "error"); return; }
  input.value = ""; autosize(); emojiPanel.classList.add("hidden");
  const m = { id: uuid(), conversation_id: S.active, sender_id: S.user.id, body,
    created_at: new Date().toISOString(), read_at: null, sending: true };
  if (file) {
    Object.assign(m, { media_type: kindOf(file.type), media_name: file.name, media_size: file.size, file, localUrl: S.pendingUrl });
    S.pending = null; S.pendingUrl = null; renderAttach();   // ownership of the preview URL moves to the message
  }
  S.msgs.push(m); renderMessages("bottom"); updateComposer();
  await transmit(m);
}

async function transmit(m) {
  m.sending = true; m.failed = false;
  if (S.active === m.conversation_id) renderMessages();
  let err = null;
  if (m.file && !m.media_path) {          // 1) upload the file to private storage
    const path = `${m.conversation_id}/${S.user.id}/${uuid()}-${safeName(m.media_name)}`;
    const up = await sb.storage.from("chat-media").upload(path, m.file, { contentType: m.file.type.split(";")[0], upsert: false });
    if (up.error) err = up.error; else m.media_path = path;
  }
  if (!err) {                             // 2) insert the message row
    const row = { id: m.id, conversation_id: m.conversation_id, body: m.body };
    if (m.media_path) Object.assign(row, { media_path: m.media_path, media_type: m.media_type, media_name: m.media_name, media_size: m.media_size });
    const r = await sb.from("messages").insert(row).select().single();
    if (r.error && r.error.code !== "23505") err = r.error; else if (r.data) Object.assign(m, r.data);
  }
  if (err) { m.sending = false; m.failed = true; toast("Message not sent: " + errText(err), "error"); }
  else { m.sending = false; m.failed = false; delete m.file; }
  if (S.active === m.conversation_id) { sortMsgs(); renderMessages(); }
  refreshConvs();
}

/* ---- read receipts ---- */
async function markRead() {
  const c = activeConv(); if (!c || !isVisible()) return;
  const pending = c.unread > 0 || S.msgs.some((m) => m.sender_id !== S.user.id && !m.read_at);
  if (!pending) return;
  c.unread = 0; renderList();
  const { error } = await sb.rpc("mark_read", { p_conv: c.id });
  if (error) console.warn("mark_read failed", error.message);
}

/* ====================== delete conversation ====================== */
$("#btn-delchat").onclick = async () => {
  const c = activeConv(); if (!c) return;
  const ok = await confirmBox("Delete chat?",
    `This removes the chat and its history from your account only. ${dn(c)} keeps their copy. If they message you again, the chat reappears with only the new messages.`, "Delete chat");
  if (!ok) return;
  const { error } = await sb.rpc("delete_conversation_for_me", { p_conv: c.id });
  if (error) { toast("Could not delete chat: " + errText(error), "error"); return; }
  S.convs = S.convs.filter((x) => x.id !== c.id);
  if (S.pinned && S.pinned.id === c.id) S.pinned = null;
  closeChat();
  if (history.state && history.state.chat) history.back();
  toast("Chat deleted");
};

/* ====================== realtime ====================== */
function startRealtime() {
  S.dbChan = sb.channel("db-messages")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => onInsert(p.new))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (p) => onUpdate(p.new))
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (p) => onDelete(p.old))
    .on("postgres_changes", { event: "*", schema: "public", table: "stories" }, () => refreshStories())
    .subscribe((status) => {
      if (status === "SUBSCRIBED") { const was = S.rtDown; S.rtDown = false; updateBanner(); if (was) resync(); }
      else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) { S.rtDown = true; updateBanner(); }
    });

  const pc = sb.channel("presence-online", { config: { presence: { key: S.user.id } } });
  S.presChan = pc;
  pc.on("presence", { event: "sync" }, () => {
    S.online = new Set(Object.keys(pc.presenceState()));
    renderList(); updateChatHeader();
  }).subscribe(async (status) => {
    if (status === "SUBSCRIBED") await pc.track({ at: new Date().toISOString() });
  });
}

function onInsert(m) {
  if (!S.user || !m) return;
  if (m.conversation_id === S.active) {
    const ex = S.msgs.find((x) => x.id === m.id);
    if (ex) Object.assign(ex, m, { sending: false, failed: false }); else S.msgs.push(m);
    sortMsgs(); renderMessages();
    if (m.sender_id !== S.user.id) { hideTyping(); markRead(); }
  }
  refreshConvs();
}
function onUpdate(m) {
  if (!S.user || !m) return;
  const ex = S.msgs.find((x) => x.id === m.id);
  if (ex) { ex.read_at = m.read_at; renderMessages(); }
  refreshConvs();
}
function onDelete(old) {
  if (!S.user || !old || !old.id) return;
  mediaNodes.delete(old.id); const n = S.msgs.length; S.msgs = S.msgs.filter((x) => x.id !== old.id);
  if (S.msgs.length !== n) renderMessages();
  refreshConvs();
}

async function resync() {
  if (!S.user) return;
  refreshStories();
  await loadConvs();
  const id = S.active; if (!id) return;
  try {
    const rows = await fetchMsgs(id); if (S.active !== id) return;
    const ids = new Set(rows.map((r) => r.id));
    S.msgs = rows.concat(S.msgs.filter((m) => (m.sending || m.failed) && !ids.has(m.id)));
    S.hasMore = rows.length === PAGE; sortMsgs(); renderMessages(); markRead();
  } catch (e) { /* will retry on next resync */ }
}

/* ---- typing indicator (broadcast on a per-conversation channel) ---- */
function openTyping(id) {
  closeTyping();
  const ch = sb.channel("typing:" + id, { config: { broadcast: { self: false } } });
  ch.on("broadcast", { event: "typing" }, ({ payload }) => {
    if (payload && payload.from && payload.from !== S.user.id && S.active === id) showTyping();
  }).subscribe((st) => { if (st === "SUBSCRIBED" && S.tChan === ch) S.tReady = true; });
  S.tChan = ch;
}
function closeTyping() {
  if (S.tChan) sb.removeChannel(S.tChan);
  S.tChan = null; S.tReady = false; hideTyping();
}
function showTyping() {
  S.typing = true; clearTimeout(S.typingTimer);
  S.typingTimer = setTimeout(hideTyping, 3500);
  updateChatHeader(); renderMessages();
}
function hideTyping() {
  clearTimeout(S.typingTimer);
  if (!S.typing) return;
  S.typing = false; updateChatHeader(); if (S.active) renderMessages();
}

/* ---- last seen heartbeat ---- */
function touch() { if (S.user && isVisible() && navigator.onLine) sb.rpc("touch_last_seen").then(() => {}, () => {}); }
function startHeartbeat() { touch(); clearInterval(S.hb); S.hb = setInterval(touch, 60000); }

/* ====================== connectivity ====================== */
function updateBanner() {
  const b = $("#banner");
  let msg = "";
  if (!navigator.onLine) msg = "You're offline. Sending and receiving messages requires an internet connection.";
  else if (S.rtDown) msg = "Reconnecting to live updates…";
  b.textContent = msg; b.classList.toggle("hidden", !msg);
  updateComposer();
}
window.addEventListener("offline", updateBanner);
window.addEventListener("online", () => { updateBanner(); resync(); touch(); });
document.addEventListener("visibilitychange", () => { if (isVisible() && S.user) { touch(); resync(); } });

/* ====================== dialogs ====================== */
for (const d of document.querySelectorAll("dialog")) {
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  for (const x of d.querySelectorAll("[data-close]")) x.addEventListener("click", () => d.close());
}
function confirmBox(title, text, okLabel) {
  return new Promise((resolve) => {
    const d = $("#dlg-confirm");
    $("#cf-title").textContent = title; $("#cf-text").textContent = text; $("#cf-ok").textContent = okLabel;
    d.returnValue = "";
    d.addEventListener("close", () => resolve(d.returnValue === "ok"), { once: true });
    d.showModal();
  });
}

/* ---- new chat: search users ---- */
const searchBox = $("#user-search"), results = $("#search-results");
let searchSeq = 0;
$("#btn-new").onclick = () => {
  searchBox.value = ""; results.replaceChildren(emptyState("Find someone", "Type at least 2 characters of their username."));
  $("#dlg-new").showModal(); searchBox.focus();
};
searchBox.addEventListener("input", debounce(async () => {
  const q = searchBox.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const seq = ++searchSeq;
  if (q.length < 2) { results.replaceChildren(emptyState("Find someone", "Type at least 2 characters of their username.")); return; }
  results.replaceChildren(h("li", { class: "state" }, h("div", { class: "spinner" }), "Searching…"));
  const { data, error } = await sb.from("profiles").select("id,username,display_name,about,last_seen,avatar_path")
    .like("username", q.replace(/_/g, "\\_") + "%").neq("id", S.user.id).order("username").limit(20);
  if (seq !== searchSeq) return;
  if (error) { results.replaceChildren(emptyState("Search failed", errText(error))); return; }
  if (!data.length) { results.replaceChildren(emptyState("No users found", `Nobody has a username starting with “${q}”.`)); return; }
  results.replaceChildren(...data.map((u) => h("li", { class: "conv", tabindex: "0", role: "button", onclick: () => startChat(u),
      onkeydown: (e) => { if (e.key === "Enter") startChat(u); } },
    avatar(u.display_name || u.username, 44, false, u.avatar_path),
    h("div", { class: "conv-main" }, h("div", { class: "conv-name", text: u.display_name || u.username }),
      h("div", { class: "about", text: "@" + u.username + " · " + u.about })))));
}, 300));

async function startChat(u) {
  const { data, error } = await sb.rpc("start_conversation", { p_other: u.id });
  if (error) { toast("Could not start chat: " + errText(error), "error"); return; }
  $("#dlg-new").close();
  let c = S.convs.find((x) => x.id === data);
  if (!c) {
    c = { id: data, otherId: u.id, username: u.username, name: u.display_name, lastSeen: u.last_seen, avatar: u.avatar_path,
      lastBody: null, lastSender: null, lastAt: new Date().toISOString(), lastRead: null, unread: 0 };
    S.pinned = c; S.convs.unshift(c); renderList();
  }
  openConversation(c.id);
}

/* ---- profile ---- */
$("#me-btn").onclick = () => {
  $("#pf-email").value = S.user.email || "";
  $("#pf-username").value = S.profile.username; $("#pf-name").value = S.profile.display_name; $("#pf-about").value = S.profile.about;
  $("#pf-error").textContent = ""; renderPfAvatar(); $("#dlg-profile").showModal();
};
$("#btn-theme").onclick = toggleTheme;
$("#form-profile").addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = $("#pf-username").value.trim().toLowerCase(), display_name = $("#pf-name").value.trim(),
    about = $("#pf-about").value.trim(), err = $("#pf-error");
  err.textContent = "";
  if (!USERNAME_RE.test(username)) { err.textContent = "Username must be 3–20 characters: a–z, 0–9 and underscore."; return; }
  if (!about) { err.textContent = "About cannot be empty."; return; }
  const btn = $("#pf-save"); setBusy(btn, true);
  const { data, error } = await sb.from("profiles").update({ username, display_name, about }).eq("id", S.user.id).select().single();
  setBusy(btn, false);
  if (error) { err.textContent = error.code === "23505" ? "That username is taken." : errText(error); return; }
  S.profile = data; renderMe(); $("#dlg-profile").close(); toast("Profile saved");
});


/* ====================== profile photo (DP) ====================== */
async function loadBitmap(file) {
  try { return await createImageBitmap(file); }
  catch (e) {
    return await new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(u); res(img); }; img.onerror = rej; img.src = u;
    });
  }
}
async function squareJpeg(file, size) {      // centre-crop to a square and shrink
  const bmp = await loadBitmap(file);
  const w = bmp.width || bmp.naturalWidth, hh = bmp.height || bmp.naturalHeight, side = Math.min(w, hh);
  const cv = document.createElement("canvas"); cv.width = size; cv.height = size;
  const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bmp, (w - side) / 2, (hh - side) / 2, side, side, 0, 0, size, size);
  return await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.85));
}
function renderPfAvatar() {
  $("#pf-av").replaceChildren(avatar(S.profile.display_name || S.profile.username, 84, false, S.profile.avatar_path));
  $("#pf-photo-rm").classList.toggle("hidden", !S.profile.avatar_path);
}
$("#pf-photo").onclick = () => $("#pf-file").click();
$("#pf-file").addEventListener("change", async (e) => {
  const f = fixType(e.target.files[0] || { type: "", name: "" }); e.target.value = "";
  if (!f.size) return;
  if (!f.type.startsWith("image/")) { toast("Please choose an image.", "error"); return; }
  if (!navigator.onLine) { toast("You're offline.", "error"); return; }
  const btn = $("#pf-photo"); setBusy(btn, true);
  try {
    const blob = await squareJpeg(f, 512); if (!blob) throw new Error("Could not process that image.");
    const path = `${S.user.id}/${uuid()}.jpg`;
    const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
    if (up.error) throw up.error;
    const old = S.profile.avatar_path;
    const { data, error } = await sb.from("profiles").update({ avatar_path: path }).eq("id", S.user.id).select().single();
    if (error) { sb.storage.from("avatars").remove([path]).then(() => {}, () => {}); throw error; }
    S.profile = data;
    if (old) sb.storage.from("avatars").remove([old]).then(() => {}, () => {});
    renderMe(); renderPfAvatar(); toast("Profile photo updated");
  } catch (ex) { toast("Could not update photo: " + errText(ex), "error"); }
  finally { setBusy(btn, false); }
});
$("#pf-photo-rm").onclick = async () => {
  const old = S.profile.avatar_path; if (!old) return;
  const { data, error } = await sb.from("profiles").update({ avatar_path: null }).eq("id", S.user.id).select().single();
  if (error) { toast("Could not remove photo: " + errText(error), "error"); return; }
  S.profile = data; sb.storage.from("avatars").remove([old]).then(() => {}, () => {});
  renderMe(); renderPfAvatar(); toast("Profile photo removed");
};

/* ====================== stories (24-hour status) ====================== */
const STORY_COLORS = ["#128c7e", "#7b1fa2", "#c2185b", "#1565c0", "#ef6c00", "#37474f"];
const STORY_SEC = 5;
const ST = { items: [], warned: false };
const SV = { groups: [], g: 0, i: 0, timer: null, elapsed: 0, dur: STORY_SEC * 1000, paused: false, token: 0 };
const storySigned = (path) => signedUrl(path, null, "story-media");
function timeAgo(iso) {
  const m = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "Just now"; if (m < 60) return m + " min ago";
  const hr = Math.floor(m / 60); return hr < 24 ? hr + " h ago" : "Yesterday";
}

async function loadStories() {
  if (!S.user) return;
  const { data, error } = await sb.rpc("get_story_feed");
  if (error) {
    if (!ST.warned) { ST.warned = true; console.warn("stories:", error.message); if (/get_story_feed|schema cache/i.test(error.message)) toast("Stories need the latest schema.sql — re-run it in Supabase.", "error"); }
    return;
  }
  ST.items = (data || []).map((r) => ({ id: r.story_id, owner: r.owner_id, username: r.owner_username, name: r.owner_name,
    avatar: r.owner_avatar, kind: r.kind, path: r.media_path, body: r.body, bg: r.bg, caption: r.caption,
    at: r.created_at, exp: r.expires_at, seen: r.seen }));
  renderStories();
}
const refreshStories = debounce(loadStories, 400);

async function purgeMyExpired() {              // delete my own expired stories + their files
  const { data } = await sb.from("stories").select("id,media_path").eq("user_id", S.user.id).lt("expires_at", new Date().toISOString());
  if (!data || !data.length) return;
  const paths = data.map((x) => x.media_path).filter(Boolean);
  if (paths.length) await sb.storage.from("story-media").remove(paths);
  await sb.from("stories").delete().in("id", data.map((x) => x.id));
}

function storyGroups() {
  const now = Date.now(), map = new Map();
  for (const st of ST.items) {
    if (new Date(st.exp).getTime() <= now) continue;
    if (!map.has(st.owner)) map.set(st.owner, []);
    map.get(st.owner).push(st);
  }
  const groups = [...map.entries()].map(([owner, items]) => ({ owner, items, unseen: items.some((x) => !x.seen),
    name: items[0].name || items[0].username, avatar: items[0].avatar, last: items[items.length - 1].at }));
  const mine = groups.find((g) => g.owner === S.user.id) || null;
  const others = groups.filter((g) => g.owner !== S.user.id)
    .sort((a, b) => (b.unseen - a.unseen) || (new Date(b.last) - new Date(a.last)));
  return { mine, others };
}

function renderStories() {
  if (!S.user) return;
  const strip = $("#story-strip"), { mine, others } = storyGroups();
  const open = (owner) => () => openStories(owner);
  strip.replaceChildren(
    h("div", { class: "story-item", role: "button", tabindex: "0", onclick: () => (mine ? openStories(mine.owner) : openStoryNew()) },
      h("div", { class: "ring " + (mine ? "mine" : "none") }, avatar(S.profile.display_name || S.profile.username, 54, false, S.profile.avatar_path)),
      h("button", { class: "story-plus", type: "button", "aria-label": "Add story", text: "+", onclick: (e) => { e.stopPropagation(); openStoryNew(); } }),
      h("span", { class: "story-name", text: "My story" })),
    ...others.map((g) => h("div", { class: "story-item", role: "button", tabindex: "0", onclick: open(g.owner) },
      h("div", { class: "ring " + (g.unseen ? "unseen" : "seen") }, avatar(g.name, 54, false, g.avatar)),
      h("span", { class: "story-name", text: g.name }))));
}

/* ---- create a story ---- */
const SN = { kind: null, file: null, url: null, bg: STORY_COLORS[0] };
const colorsBox = $("#sn-colors");
function snShow(compose) { $("#sn-choose").classList.toggle("hidden", compose); $("#sn-compose").classList.toggle("hidden", !compose); }
function resetSN() {
  if (SN.url) URL.revokeObjectURL(SN.url);
  Object.assign(SN, { kind: null, file: null, url: null, bg: STORY_COLORS[0] });
  $("#sn-stage").replaceChildren(); $("#sn-caption").value = ""; $("#sn-error").textContent = ""; snShow(false);
}
function openStoryNew() { resetSN(); $("#dlg-story-new").showModal(); }
$("#dlg-story-new").addEventListener("close", resetSN);
$("#sn-back").onclick = resetSN;
function paintSwatches() {
  colorsBox.replaceChildren(...STORY_COLORS.map((c) => h("button", { type: "button", class: SN.bg === c ? "sel" : "", style: `background:${c}`,
    "aria-label": "Background colour", onclick: () => { SN.bg = c; $("#sn-stage").style.background = c; paintSwatches(); } })));
}
$("#sn-text").onclick = () => {
  SN.kind = "text"; snShow(true);
  const ta = h("textarea", { id: "sn-text-input", maxlength: "500", placeholder: "Type a status", "aria-label": "Story text" });
  const stage = $("#sn-stage"); stage.style.background = SN.bg; stage.replaceChildren(ta);
  $("#sn-caption").classList.add("hidden"); colorsBox.classList.remove("hidden"); paintSwatches(); ta.focus();
};
$("#sn-media").onclick = () => $("#sn-file").click();
$("#sn-camera-btn").onclick = () => $("#sn-camera").click();
for (const id of ["#sn-file", "#sn-camera"]) {
  $(id).addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await pickStoryFile(f); });
}
async function pickStoryFile(file0) {
  let f = fixType(file0); const t = f.type;
  const isVid = ["video/mp4", "video/webm", "video/quicktime"].includes(t);
  const isImg = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(t);
  if (!isVid && !isImg) { toast("Stories support photos (JPG, PNG, WebP, GIF) and videos (MP4, WebM, MOV).", "error"); return; }
  if (isImg && t !== "image/gif") f = await shrinkImage(f);
  if (f.size > MAX_MEDIA) { toast(`That file is too large (${fmtSize(f.size)}). The limit is 10 MB.`, "error"); return; }
  resetSN(); SN.kind = isVid ? "video" : "image"; SN.file = f; SN.url = URL.createObjectURL(f);
  const stage = $("#sn-stage"); stage.style.background = "#000";
  stage.replaceChildren(isVid ? h("video", { src: SN.url, controls: true, playsinline: true, class: "sn-prev" }) : h("img", { src: SN.url, alt: "", class: "sn-prev" }));
  colorsBox.classList.add("hidden"); $("#sn-caption").classList.remove("hidden"); snShow(true);
}
$("#sn-post").onclick = async () => {
  const btn = $("#sn-post"), err = $("#sn-error"); err.textContent = "";
  if (!navigator.onLine) { err.textContent = "You're offline. Stories can only be posted while connected."; return; }
  setBusy(btn, true);
  try {
    let row;
    if (SN.kind === "text") {
      const ta = $("#sn-text-input"), body = ta ? ta.value.trim() : "";
      if (!body) { err.textContent = "Write something first."; return; }
      row = { kind: "text", body, bg: SN.bg };
    } else if (SN.file) {
      const path = `${S.user.id}/${uuid()}-${safeName(SN.file.name)}`;
      const up = await sb.storage.from("story-media").upload(path, SN.file, { contentType: SN.file.type.split(";")[0], upsert: false });
      if (up.error) throw up.error;
      row = { kind: SN.kind, media_path: path, caption: $("#sn-caption").value.trim() || null };
    } else { err.textContent = "Choose a photo or video first."; return; }
    const { error } = await sb.from("stories").insert(row);
    if (error) { if (row.media_path) sb.storage.from("story-media").remove([row.media_path]).then(() => {}, () => {}); throw error; }
    $("#dlg-story-new").close(); toast("Story posted — visible for 24 hours"); loadStories();
  } catch (ex) { err.textContent = errText(ex); }
  finally { setBusy(btn, false); }
};

/* ---- watch stories ---- */
function clearStoryTimer() { clearInterval(SV.timer); SV.timer = null; }
function startStoryTimer(dur) {
  clearStoryTimer(); SV.dur = dur; SV.elapsed = 0;
  SV.timer = setInterval(() => {
    if (SV.paused) return;
    SV.elapsed += 100;
    const bar = $("#sv-bars").children[SV.i];
    if (bar && bar.firstChild) bar.firstChild.style.width = Math.min(100, (SV.elapsed / SV.dur) * 100) + "%";
    if (SV.elapsed >= SV.dur) nextStory();
  }, 100);
}
function openStories(owner) {
  const { mine, others } = storyGroups();
  const all = [...(mine ? [mine] : []), ...others];
  const start = all.findIndex((g) => g.owner === owner); if (start < 0) return;
  SV.groups = all.slice(start);
  const first = SV.groups[0].items.findIndex((x) => !x.seen);
  $("#dlg-story").showModal(); showStory(0, first < 0 ? 0 : first);
}
async function showStory(gi, i) {
  clearStoryTimer(); const token = ++SV.token;
  SV.g = gi; SV.i = i; SV.paused = false;
  const g = SV.groups[gi], st = g && g.items[i];
  if (!st) { closeStory(); return; }
  const own = st.owner === S.user.id;
  $("#sv-bars").replaceChildren(...g.items.map((_, k) => h("div", { class: "sv-bar" }, h("i", { style: "width:" + (k < i ? "100%" : "0") }))));
  $("#sv-head-av").replaceChildren(avatar(g.name, 38, false, g.avatar));
  $("#sv-name").textContent = own ? "My story" : g.name; $("#sv-time").textContent = timeAgo(st.at);
  $("#sv-del").classList.toggle("hidden", !own);
  $("#sv-views").classList.toggle("hidden", !own); $("#sv-panel").classList.add("hidden");
  $("#sv-caption").textContent = st.caption || ""; $("#sv-caption").classList.toggle("hidden", !st.caption);
  const stage = $("#sv-stage"); stage.style.background = st.kind === "text" ? (st.bg || "#128c7e") : "#000";
  stage.replaceChildren();
  if (own) {
    $("#sv-views").textContent = "👁 …";
    sb.from("story_views").select("*", { count: "exact", head: true }).eq("story_id", st.id)
      .then((r) => { if (token === SV.token) $("#sv-views").textContent = "👁 " + (r.count || 0); }, () => {});
  } else if (!st.seen) { st.seen = true; sb.from("story_views").insert({ story_id: st.id }).then(() => {}, () => {}); }
  if (st.kind === "text") { stage.append(h("div", { class: "sv-text", text: st.body })); startStoryTimer(STORY_SEC * 1000); return; }
  stage.append(h("div", { class: "spinner" }));
  let url;
  try { url = await storySigned(st.path); }
  catch (e) { if (token === SV.token) { stage.replaceChildren(h("p", { class: "muted", text: "Could not load this story." })); startStoryTimer(3000); } return; }
  if (token !== SV.token) return;
  if (st.kind === "image") {
    const img = h("img", { class: "sv-media", alt: "" });
    img.addEventListener("load", () => { if (token === SV.token) startStoryTimer(STORY_SEC * 1000); });
    img.addEventListener("error", () => { if (token === SV.token) { stage.replaceChildren(h("p", { class: "muted", text: "Could not load this story." })); startStoryTimer(3000); } });
    img.src = url; stage.replaceChildren(img);
  } else {
    const v = h("video", { class: "sv-media", playsinline: true });
    v.addEventListener("loadedmetadata", () => { if (token === SV.token) startStoryTimer(Math.min((v.duration || STORY_SEC) * 1000 + 300, 60000)); });
    v.addEventListener("error", () => { if (token === SV.token) startStoryTimer(3000); });
    v.src = url; stage.replaceChildren(v);
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  }
}
function nextStory() {
  const g = SV.groups[SV.g];
  if (SV.i + 1 < g.items.length) showStory(SV.g, SV.i + 1);
  else if (SV.g + 1 < SV.groups.length) {
    const ng = SV.groups[SV.g + 1], idx = ng.items.findIndex((x) => !x.seen);
    showStory(SV.g + 1, idx < 0 ? 0 : idx);
  } else closeStory();
}
function prevStory() {
  if (SV.i > 0) showStory(SV.g, SV.i - 1);
  else if (SV.g > 0) showStory(SV.g - 1, SV.groups[SV.g - 1].items.length - 1);
  else showStory(SV.g, 0);
}
function closeStory() { const d = $("#dlg-story"); if (d.open) d.close(); }
$("#dlg-story").addEventListener("close", () => {
  clearStoryTimer(); SV.token++; $("#sv-stage").replaceChildren(); $("#sv-panel").classList.add("hidden"); renderStories();
});
$("#sv-next").onclick = nextStory; $("#sv-prev").onclick = prevStory;
$("#sv-views").onclick = async () => {
  const g = SV.groups[SV.g], st = g && g.items[SV.i]; if (!st) return;
  SV.paused = true; $("#sv-panel").classList.remove("hidden");
  const list = $("#sv-panel-list"); list.replaceChildren(h("li", { class: "muted", text: "Loading…" }));
  const { data: views, error } = await sb.from("story_views").select("viewer_id,viewed_at").eq("story_id", st.id).order("viewed_at", { ascending: false });
  if (error) { list.replaceChildren(h("li", { class: "muted", text: errText(error) })); return; }
  if (!views.length) { list.replaceChildren(h("li", { class: "muted", text: "No views yet." })); return; }
  const { data: profs } = await sb.from("profiles").select("id,username,display_name,avatar_path").in("id", views.map((v) => v.viewer_id));
  const byId = new Map((profs || []).map((x) => [x.id, x]));
  list.replaceChildren(...views.map((v) => {
    const pr = byId.get(v.viewer_id) || { username: "unknown", display_name: "" };
    return h("li", {}, avatar(pr.display_name || pr.username, 36, false, pr.avatar_path),
      h("span", { text: pr.display_name || pr.username }), h("span", { class: "t", text: timeAgo(v.viewed_at) }));
  }));
};
$("#sv-panel-close").onclick = () => { $("#sv-panel").classList.add("hidden"); SV.paused = false; };
$("#sv-del").onclick = async () => {
  const g = SV.groups[SV.g], st = g && g.items[SV.i]; if (!st) return;
  SV.paused = true;
  const ok = await confirmBox("Delete story?", "This story will be removed for everyone.", "Delete");
  if (!ok) { SV.paused = false; return; }
  const { data, error } = await sb.from("stories").delete().eq("id", st.id).select("id");
  if (error || !data || !data.length) { toast("Could not delete: " + (error ? errText(error) : "not allowed"), "error"); SV.paused = false; return; }
  if (st.path) sb.storage.from("story-media").remove([st.path]).then(() => {}, () => {});
  ST.items = ST.items.filter((x) => x.id !== st.id); g.items = g.items.filter((x) => x.id !== st.id);
  toast("Story deleted");
  if (g.items.length) showStory(SV.g, Math.min(SV.i, g.items.length - 1));
  else if (SV.g + 1 < SV.groups.length) { SV.groups.splice(SV.g, 1); showStory(SV.g, 0); }
  else closeStory();
};

/* ====================== service worker ====================== */
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
})();
