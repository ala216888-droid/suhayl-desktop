"use strict";
const A = window.Android || { // نسخة تجريبية للمتصفح
  history: () => "[]", clearHistory() {}, tasks: () => "[]", toggleTask() {}, delTask() {},
  ask: t => setTimeout(() => window.onAnswer("(تجربة) وصلني: " + t), 700), listen: () => setTimeout(() => window.onHeard("افتح يوتيوب"), 600),
  state: () => '{"hands":false,"bubble":false,"overlay":false,"mic":false,"usage":false,"voice":true,"hasKey":false}',
  setBubble() {}, openUsage() {}, askMicPerm() {}, setVoice() {}, setKey() {}, open() {}, exit() {}, version: () => "dev"
};
const $ = s => document.querySelector(s);
const chat = $("#chat"), msgs = $("#msgs"), inp = $("#inp"), hero = $("#hero");
let busy = false, doingEl = null, shown = 0;

const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
const down = () => requestAnimationFrame(() => chat.scrollTop = chat.scrollHeight);

function bubble(role, text, from) {
  const d = document.createElement("div");
  d.className = "m " + (role === "user" ? "u" : "a");
  if (role === "user") d.innerHTML = fmt(text) + (from === "bubble" ? '<span class="from">🎙️ من الكبسولة</span>' : "");
  else d.innerHTML = '<i class="av"></i><div>' + fmt(text) + "</div>";
  msgs.appendChild(d); return d;
}
function load() {
  let h = []; try { h = JSON.parse(A.history()); } catch (e) {}
  if (h.length === shown && msgs.childElementCount) return;
  msgs.innerHTML = ""; h.forEach(m => bubble(m.role, m.content, m.from)); shown = h.length;
  hero.style.display = h.length ? "none" : ""; down();
}
function doing(t) {
  if (!doingEl) { doingEl = document.createElement("div"); doingEl.className = "m a doing"; msgs.appendChild(doingEl); }
  doingEl.innerHTML = '<i class="av"></i><div>' + esc(t) + ' <span class="dots"><i></i><i></i><i></i></span></div>'; down();
}
function send(text) {
  text = (text || "").trim(); if (!text || busy) return;
  busy = true; hero.style.display = "none"; bubble("user", text); shown++;
  inp.value = ""; grow(); doing("يفكّر"); A.ask(text);
}
window.onDoing = t => doing(t);
window.onAnswer = t => {
  busy = false; if (doingEl) { doingEl.remove(); doingEl = null; }
  bubble("assistant", t); shown++; down(); if (!$("#sheet").hidden) renderTasks();
};
window.onHeard = t => { $("#mic").classList.remove("on"); inp.placeholder = "اكتب لسهيل…"; if (t) send(t); else if (!busy) inp.value = ""; };
window.onListen = t => { inp.value = ""; inp.placeholder = "🎙️ " + t; };
window.onListenErr = m => { $("#mic").classList.remove("on"); inp.placeholder = "اكتب لسهيل…"; toast(m); };
function toast(m) { let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); } t.textContent = m; t.className = "show"; clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 3500); }
window.onResumeApp = () => { if (!busy) load(); refresh(); };
window.onPerms = () => refresh();
window.onBack = () => { if (!$("#sheet").hidden) { $("#sheet").hidden = true; return; } A.exit(); };

function grow() { inp.style.height = "auto"; inp.style.height = Math.min(inp.scrollHeight, 120) + "px"; }
inp.addEventListener("input", grow);
inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(inp.value); } });
$("#send").onclick = () => send(inp.value);
$("#mic").onclick = () => {
  if (busy) return;
  if ($("#mic").classList.contains("on")) { A.stopListen && A.stopListen(); return; }
  $("#mic").classList.add("on"); inp.placeholder = "🎙️ لحظة…"; A.listen();
};
document.querySelectorAll("[data-q]").forEach(b => b.onclick = () => send(b.dataset.q));
$("#tipOn").onclick = () => A.setBubble(true);

// ===== الإعدادات =====
function st() { try { return JSON.parse(A.state()); } catch (e) { return {}; } }
function refresh() {
  const s = st();
  $("#swBubble").checked = !!s.bubble; $("#swVoice").checked = s.voice !== false;
  $("#bubbleTip").style.display = s.bubble ? "none" : "";
  $("#micSt").textContent = s.mic ? "مسموح ✓" : "يحتاج إذن عشان تتكلم معه";
  $("#micBtn").style.display = s.mic ? "none" : "";
  $("#usageBtn").textContent = s.usage ? "مفعّل ✓" : "فعّل"; $("#usageBtn").className = "mini" + (s.usage ? " ok" : "");
  $("#handsBtn").textContent = s.hands ? "مفعّل ✓" : "فعّل"; $("#handsBtn").className = "mini" + (s.hands ? " ok" : "");
  $("#handsHow").hidden = !!s.hands;
  $("#keySt").textContent = s.hasKey ? "✓ مفتاحك محفوظ — تقدر تمسحه بحفظ خانة فاضية" : "";
}
function renderTasks() {
  let t = []; try { t = JSON.parse(A.tasks()); } catch (e) {}
  const ul = $("#taskList");
  if (!t.length) { ul.innerHTML = '<li class="empty">ما عندك مهام. قل لسهيل: «ذكّرني بكذا بعد ساعة»</li>'; return; }
  ul.innerHTML = t.slice().reverse().map(x => {
    const due = x.due ? new Date(x.due).toLocaleString("ar", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "";
    return `<li class="${x.done ? "done" : ""}" data-id="${esc(String(x.id))}"><button class="ck">${x.done ? "✓" : ""}</button><span>${esc(x.text || "")}${due ? `<br><small>⏰ ${esc(due)}</small>` : ""}</span><button class="x">✕</button></li>`;
  }).join("");
  ul.querySelectorAll("li[data-id]").forEach(li => {
    li.querySelector(".ck").onclick = () => { A.toggleTask(li.dataset.id); renderTasks(); };
    li.querySelector(".x").onclick = () => { A.delTask(li.dataset.id); renderTasks(); };
  });
}
$("#setBtn").onclick = () => { refresh(); renderTasks(); $("#sheet").hidden = false; };
$("#closeSet").onclick = () => $("#sheet").hidden = true;
$("#sheet").onclick = e => { if (e.target.id === "sheet") $("#sheet").hidden = true; };
$("#swBubble").onchange = e => A.setBubble(e.target.checked);
$("#swVoice").onchange = e => A.setVoice(e.target.checked);
$("#micBtn").onclick = () => A.askMicPerm();
$("#handsBtn").onclick = () => A.openHands && A.openHands();
$("#appInfo").onclick = () => A.openAppInfo && A.openAppInfo();
$("#usageBtn").onclick = () => A.openUsage();
$("#saveKey").onclick = () => {
  const k = $("#key").value.trim();
  if (k && !/^shl_[A-Za-z0-9_-]{10,}$/.test(k)) { $("#keySt").textContent = "المفتاح لازم يبدأ بـ shl_"; return; }
  A.setKey(k); $("#key").value = ""; refresh(); if (!k) $("#keySt").textContent = "انمسح المفتاح — تستخدم المجاني";
};
$("#openSite").onclick = () => A.open("https://suhaylai.com");
$("#clear").onclick = () => { if (confirm("تمسح المحادثة؟")) { A.clearHistory(); shown = 0; msgs.innerHTML = ""; hero.style.display = ""; } };
$("#ver").textContent = "سهيل للأندرويد " + A.version();

// الشخصية في الواجهة
try { $("#heroPet").appendChild(rig("wave", 200)); } catch (e) {}
load(); refresh();
