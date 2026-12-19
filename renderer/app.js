// واجهة سهيل على سطح المكتب: الشخصية، السحب، المحادثة، الموافقات، والتصرفات العشوائية
"use strict";
const S = window.suhayl;
const $ = id => document.getElementById(id);
const pet = $("pet"), fig = $("fig"), bub = $("bub"), panel = $("panel"), msgs = $("msgs"), inp = $("inp"), form = $("form"), status = $("status");

// ===== الماوس: الأجزاء الشفافة تعدّي الضغط للي تحتها =====
let over = 0;
document.querySelectorAll(".hit").forEach(el => {
  el.addEventListener("mouseenter", () => { over++; S.mouse(true); });
  el.addEventListener("mouseleave", () => { over = Math.max(0, over - 1); if (!over && !dragging) S.mouse(false); });
});

// ===== حالات الشخصية =====
let pose = "", bt = 0, back = 0, lastAct = Date.now(), look = "full";
// وضع «الوجه بس»: نقص الرأس من نفس الشخصية المتحركة (يرمش ويميل ونجمته تلمع)
const FACE = { present: [.42, .40], wave: [.43, .58], think: [.40, .52], happy: [1, .5], back: [.45, .5] };
const draw = p => {
  if (look !== "face") return rig(p, p === "happy" ? 132 : 190);
  const [cr, cx] = FACE[p] || [.42, .5], fh = 140, box = document.createElement("div");
  box.className = "face-clip"; box.style.cssText = `width:150px;height:${fh}px`;
  const r = rig(p, Math.round(fh / cr)); r.style.left = Math.round(75 - cx * parseFloat(r.style.width)) + "px";
  box.appendChild(r); return box;
};
const applyLook = v => { look = v === "face" ? "face" : "full"; pet.classList.toggle("face", look === "face"); const p = pose || "present"; pose = ""; set(p); markLooks(); };
const markLooks = () => document.querySelectorAll(".lk").forEach(b => { const on = b.dataset.look === look; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
const set = (p, cls) => {
  pet.classList.remove("sad", "sleep");
  if (cls) pet.classList.add(cls);
  if (p !== pose) { fig.replaceChildren(draw(p)); pose = p; fig.classList.remove("pop"); void fig.offsetWidth; fig.classList.add("pop"); }
};
const say = (html, ms = 3200, isHtml = false) => {
  clearTimeout(bt);
  if (!html) { bub.hidden = true; return; }
  if (isHtml) bub.innerHTML = html; else bub.textContent = html;
  bub.hidden = false; bub.style.animation = "none"; void bub.offsetWidth; bub.style.animation = "";
  if (ms) bt = setTimeout(() => { bub.hidden = true; }, ms);
};
const later = (fn, ms) => { clearTimeout(back); back = setTimeout(fn, ms); };
const idle = () => set("present");
const touch = () => { lastAct = Date.now(); if (pet.classList.contains("sleep")) { set("wave"); say("صحيت! 😄", 2000); later(idle, 2500); } };

// ===== السحب والضغط =====
let dragging = false, sx = 0, sy = 0, lx = 0, ly = 0, moved = false;
pet.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  dragging = true; moved = false; sx = lx = e.screenX; sy = ly = e.screenY; pet.setPointerCapture(e.pointerId);
});
pet.addEventListener("pointermove", e => {
  if (!dragging) return;
  const dx = e.screenX - lx, dy = e.screenY - ly;
  if (!moved && Math.hypot(e.screenX - sx, e.screenY - sy) < 5) return;
  moved = true; lx = e.screenX; ly = e.screenY; if (dx || dy) S.move(dx, dy);
});
pet.addEventListener("pointerup", e => {
  if (!dragging) return; dragging = false;
  try { pet.releasePointerCapture(e.pointerId); } catch (_) {}
  if (moved) { S.moved(); set("happy"); say("هنا أحسن؟", 1600); later(idle, 1800); }
  else { touch(); togglePanel(); }
});

// ===== اللوحة =====
const showView = v => { $("vChat").hidden = v !== "chat"; $("vSet").hidden = v !== "set"; };
const openPanel = async v => {
  panel.hidden = false; S.focus();
  showView(v || "chat"); say(""); if (v === "set") planTag();
  setTimeout(() => (v === "set" ? $("key") : inp).focus(), 60);
};
const closePanel = () => { panel.hidden = true; };
const togglePanel = () => { if (panel.hidden) { set("wave"); later(idle, 1600); openPanel("chat"); } else closePanel(); };
$("btnClose").onclick = closePanel;
$("btnSet").onclick = () => openPanel("set");
$("backChat").onclick = () => openPanel("chat");
$("btnClear").onclick = () => { S.clear(); msgs.querySelectorAll(".m").forEach(x => x.remove()); $("chips").hidden = false; inp.focus(); };
S.onOpenChat(() => openPanel("chat"));
S.onOpenSettings(() => openPanel("set"));
S.onWake(() => { set("wave"); say("هلا! 👋", 2000); later(idle, 2200); });

// ===== الإعدادات =====
const planTag = async () => { const k = await S.hasKey(), t = $("planTag"); t.textContent = k ? "مشترك ⭐" : "مجاني"; t.classList.toggle("pro", k); };
$("looks").addEventListener("click", e => { const b = e.target.closest(".lk"); if (b) S.setLook(b.dataset.look); });
S.onLook(v => { applyLook(v); set("happy"); say(v === "face" ? "كذا أخف؟ 😄" : "رجعت كامل! 💪", 2200); later(idle, 2400); });
$("saveKey").onclick = async () => {
  const r = await S.setKey($("key").value); const m = $("keyMsg");
  m.className = "msg" + (r.ok ? "" : " err"); m.textContent = r.ok ? "تم حفظ المفتاح ✓ — صرت بدون حد يومي" : r.error; planTag();
  if (r.ok) { $("key").value = ""; set("happy"); say("جاهز! كلّمني 😄", 2600); later(idle, 2800); setTimeout(() => openPanel("chat"), 900); }
};
$("delKey").onclick = async () => { await S.setKey(""); $("keyMsg").className = "msg"; $("keyMsg").textContent = "انحذف المفتاح — رجعت للمجاني"; planTag(); };
$("getKey").onclick = () => S.openKeys();

// ===== المحادثة =====
const add = (cls, text) => {
  const d = document.createElement("div"); d.className = "m " + cls; d.textContent = text; msgs.appendChild(d);
  while (msgs.querySelectorAll(".m").length > 40) msgs.querySelector(".m").remove();
  msgs.scrollTop = msgs.scrollHeight; return d;
};
let busy = false;
const grow = () => { inp.style.height = "auto"; inp.style.height = Math.min(90, inp.scrollHeight) + "px"; };
inp.addEventListener("input", grow);
inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
$("chips").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { inp.value = b.textContent; form.requestSubmit(); } });

form.addEventListener("submit", async e => {
  e.preventDefault();
  const t = inp.value.trim(); if (!t || busy) return;
  busy = true; $("send").disabled = true; touch();
  $("chips").hidden = true; add("u", t); inp.value = ""; grow();
  set("think"); status.textContent = "يفكّر…"; say("أفكّر…", 0);
  const r = await S.ask(t);
  busy = false; $("send").disabled = false; status.textContent = "جاهز";
  if (r.ok) {
    add("a", r.reply); set("happy"); say(panel.hidden ? r.reply.slice(0, 160) : "", panel.hidden ? 6000 : 0); later(idle, 2600);
  } else if (r.error === "free_daily") {
    const d = add("e", "خلصت رسائلك المجانية اليوم 😅 ترجع بكرة.");
    const b = document.createElement("button"); b.type = "button"; b.className = "go"; b.textContent = "مشترك؟ حط مفتاحك وكمّل بدون حد"; b.onclick = () => openPanel("set"); d.appendChild(b);
    set("back", "sad"); say("خلصت رسائل اليوم", 2600); later(idle, 3200);
  } else if (r.error) {
    add("e", r.error); set("back", "sad"); say("صار خطأ 😔", 2600); later(idle, 3200);
  }
  inp.focus();
});

// وهو ينفّذ أمر
S.onDoing(d => { set("present"); status.textContent = d.text; add("s", d.text); });

// يطلب موافقة قبل الأوامر المهمة
S.onConfirm(({ id, text }) => {
  set("think");
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div></div><div class="yn"><button type="button" class="pri">إيه، سوّها</button><button type="button" class="sec">لا</button></div>`;
  wrap.firstChild.textContent = text;
  const [yes, no] = wrap.querySelectorAll("button");
  const done = ok => { S.answer(id, ok); say(ok ? "تمام!" : "ولا يهمك", 1400); set(ok ? "present" : "think"); };
  yes.onclick = () => done(true); no.onclick = () => done(false);
  clearTimeout(bt); bub.replaceChildren(wrap); bub.hidden = false;
  if (!panel.hidden) add("s", "🔐 " + text + " — جاوب في الفقاعة");
});
S.onConfirmTimeout(() => say("ما رديت، فما سويتها", 2200));

// تذكير أو كلام من البرنامج
S.onSay(({ text, kind }) => {
  set(kind === "reminder" ? "wave" : "present"); pet.classList.add("hop");
  say((kind === "reminder" ? "⏰ " : "") + text, 12000); setTimeout(() => pet.classList.remove("hop"), 700); later(idle, 12000);
});

// ===== تصرفات عشوائية وهو فاضي =====
const LINES = ["تبي شي؟ أنا هنا 😊", "اضغط عليّ وكلّمني", "Ctrl+Shift+Space وأجيك", "تذكّر تشرب ماء 💧", "أقدر أفتح لك أي برنامج", "اسحبني لأي مكان تبيه"];
setInterval(() => {
  if (busy || !panel.hidden || !bub.hidden || dragging) return;
  const quiet = Date.now() - lastAct;
  if (quiet > 4 * 60000) { if (!pet.classList.contains("sleep")) { set("happy", "sleep"); } return; }
  const r = Math.random();
  if (r < 0.25) { set("wave"); say(LINES[Math.random() * LINES.length | 0], 3500); later(idle, 3800); }
  else if (r < 0.45) { pet.classList.add("hop"); setTimeout(() => pet.classList.remove("hop"), 700); }
  else if (r < 0.55) { set("think"); later(idle, 4000); }
}, 28000);

// البداية: أول مرة يسألك تبيه كامل ولا وجه بس
S.getLook().then(v => {
  look = v === "face" ? "face" : "full"; pet.classList.toggle("face", look === "face"); markLooks();
  set("wave");
  if (v) { say("هلا! أنا سهيل 👋 اضغط عليّ", 4500); later(idle, 4800); return; }
  const w = document.createElement("div");
  w.innerHTML = `<div>هلا! أنا سهيل 👋 كيف تبيني أكون على شاشتك؟</div><div class="pick"><button type="button" class="pri" data-v="full">الشخصية كاملة</button><button type="button" class="sec" data-v="face">الوجه بس</button></div>`;
  w.querySelectorAll("button").forEach(b => b.onclick = () => { S.setLook(b.dataset.v); });
  clearTimeout(bt); bub.replaceChildren(w); bub.hidden = false;
});
