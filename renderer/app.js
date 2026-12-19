// واجهة سهيل على سطح المكتب: الشخصية، السحب، المحادثة، الموافقات، والتصرفات العشوائية
"use strict";
const S = window.suhayl;
const $ = id => document.getElementById(id);
const pet = $("pet"), fig = $("fig"), bub = $("bub"), panel = $("panel"), msgs = $("msgs"), inp = $("inp"), form = $("form"), status = $("status");

// ===== الماوس: الأجزاء الشفافة تعدّي الضغط للي تحتها =====
// نشيّك مكان الماوس نفسه (مو عدّاد دخول/خروج) عشان ما يعلق ويمسك الضغطات اللي تحت سهيل
let inside = false, mx = -1, my = -1;
const hitAt = (x, y) => { const el = x < 0 ? null : document.elementFromPoint(x, y); return !!(el && el.closest(".hit:not([hidden])")); };
const sync = () => { const v = dragging || hitAt(mx, my); if (v !== inside) { inside = v; S.mouse(v); } };
document.addEventListener("mousemove", e => { mx = e.clientX; my = e.clientY; sync(); });
document.documentElement.addEventListener("mouseleave", () => { mx = my = -1; if (!dragging) sync(); });
window.addEventListener("blur", () => setTimeout(sync, 50));
new MutationObserver(() => requestAnimationFrame(sync)).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden", "class"], childList: true });

// ===== حالات الشخصية =====
let pose = "", bt = 0, back = 0, lastAct = Date.now(), look = "full";
// وضع «الوجه بس»: نقص الرأس من نفس الشخصية المتحركة (يرمش ويميل ونجمته تلمع)
const FACE = { present: [.42, .40], wave: [.43, .58], think: [.40, .52], happy: [1, .5], sleep: [1, .5], back: [.45, .5] };
// الحجم: صغير / متوسط / كبير (يتحفظ)
let Z = .8; try { Z = parseFloat(localStorage.getItem("sh_size")) || .8; } catch (_) {}
const sizePet = () => { const f = look === "face"; pet.style.width = Math.round(150 * Z) + "px"; pet.style.height = Math.round((f ? 150 : 200) * Z) + "px"; };
const draw = p => {
  if (look !== "face") return rig(p, Math.round((p === "happy" || p === "sleep" ? 132 : 190) * Z));
  const [cr, cx] = FACE[p] || [.42, .5], fh = Math.round(140 * Z), fw = Math.round(150 * Z), box = document.createElement("div");
  box.className = "face-clip"; box.style.cssText = `width:${fw}px;height:${fh}px`;
  const r = rig(p, Math.round(fh / cr)); r.style.left = Math.round(fw / 2 - cx * parseFloat(r.style.width)) + "px";
  box.appendChild(r); return box;
};
const applyLook = v => { look = v === "face" ? "face" : "full"; pet.classList.toggle("face", look === "face"); sizePet(); const p = pose || "present"; pose = ""; set(p); markLooks(); };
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
// ===== حركات =====
const anim = (cls, ms) => { pet.classList.remove(cls); void pet.offsetWidth; pet.classList.add(cls); setTimeout(() => pet.classList.remove(cls), ms); };
// شرار/نجوم/نوتات تطلع من سهيل
const burst = (chars, n = 8) => {
  for (let i = 0; i < n; i++) {
    const e = document.createElement("i"); e.className = "fx"; e.textContent = chars[i % chars.length];
    const ang = (-90 + (Math.random() * 140 - 70)) * Math.PI / 180, d = 60 + Math.random() * 60;
    e.style.setProperty("--x", Math.cos(ang) * d + "px"); e.style.setProperty("--y", Math.sin(ang) * d + "px");
    e.style.left = 45 + Math.random() * 10 + "%"; e.style.top = 30 + Math.random() * 10 + "%"; e.style.animationDelay = i * 40 + "ms";
    pet.appendChild(e); setTimeout(() => e.remove(), 1600);
  }
};
const wake = () => { pet.classList.remove("sleep"); set("happy"); anim("stretch", 1200); say("هاااه… صحيت! 😄", 2200); later(() => { set("wave"); later(idle, 1800); }, 1300); };
const touch = () => { lastAct = Date.now(); if (pet.classList.contains("sleep")) wake(); };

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
  if (!moved) { pet.classList.add("held"); set("wave"); say("ويييي 😆", 0); }
  moved = true; lx = e.screenX; ly = e.screenY; if (dx || dy) S.move(dx, dy);
});
pet.addEventListener("pointerup", e => {
  if (!dragging) return; dragging = false;
  try { pet.releasePointerCapture(e.pointerId); } catch (_) {}
  sync();
  pet.classList.remove("held");
  if (moved) { S.moved(); set("happy"); anim("land", 600); say("هنا أحسن؟", 1600); later(idle, 1800); }
  else { touch(); togglePanel(); }
});

let tk = 0;
pet.addEventListener("mouseenter", () => {
  if (dragging || busy || pet.classList.contains("sleep") || Date.now() - tk < 6000) return; tk = Date.now();
  anim("tickle", 700); if (Math.random() < .4 && bub.hidden) say(["هِهِ 😄", "تدغدغني!", "هلا 👋"][Math.random() * 3 | 0], 1500);
});
pet.addEventListener("contextmenu", e => { e.preventDefault(); stopTalk(); S.menu({ voice }); });

// ===== الصوت: يتكلم بصوت ويندوز (يفضّل الأصوات العربية) =====
let voice = true; try { voice = localStorage.getItem("sh_voice") !== "0"; } catch (_) {}
const pickVoice = () => { const vs = speechSynthesis.getVoices(); return vs.find(v => /^ar[-_]SA/i.test(v.lang)) || vs.find(v => /^ar/i.test(v.lang)) || null; };
let warnedNoAr = false;
const clean = t => String(t || "").replace(/```[\s\S]*?```/g, " ").replace(/https?:\/\/\S+/g, " رابط ").replace(/[*_#>`|~\[\]()]/g, " ").replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim().slice(0, 600);
const stopTalk = () => { try { speechSynthesis.cancel(); } catch (_) {} };
const talk = t => {
  if (!voice || !("speechSynthesis" in window)) return;
  const txt = clean(t); if (!txt) return;
  const v = pickVoice();
  if (!v && /[\u0600-\u06FF]/.test(txt)) {
    if (!warnedNoAr) { warnedNoAr = true; add("s", "🔇 ما لقيت صوت عربي في ويندوز — ثبّته من: الإعدادات ← الوقت واللغة ← الكلام ← إضافة أصوات ← العربية"); }
    return;
  }
  stopTalk();
  const u = new SpeechSynthesisUtterance(txt); if (v) u.voice = v; u.lang = v ? v.lang : "ar-SA"; u.rate = 1.02;
  u.onstart = () => { set("present"); }; u.onend = () => { later(idle, 600); };
  speechSynthesis.speak(u);
};
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (_) {}
const setVoice = v => { voice = !!v; try { localStorage.setItem("sh_voice", voice ? "1" : "0"); } catch (_) {} if (!voice) stopTalk(); const b = $("voiceTg"); if (b) { b.classList.toggle("on", voice); b.setAttribute("aria-checked", voice); } };
S.onVoice(v => { setVoice(v); say(v ? "رجع صوتي 🔊" : "سكتّ 🤐", 1800); });

// ===== اللوحة =====
const showView = v => { $("vChat").hidden = v !== "chat"; $("vSet").hidden = v !== "set"; $("vTasks").hidden = v !== "tasks"; if (v === "tasks") S.tasksGet().then(drawTasks); };
const openPanel = async v => {
  panel.hidden = false; S.focus(); S.fit();
  showView(v || "chat"); say(""); if (v === "set") planTag();
  if (!v || v === "chat") setTimeout(() => inp.focus(), 60);
};
const closePanel = () => { panel.hidden = true; };
const togglePanel = () => { if (panel.hidden) { set("wave"); later(idle, 1600); openPanel("chat"); } else closePanel(); };
$("btnClose").onclick = closePanel;
$("btnSet").onclick = () => openPanel("set");
$("btnTasks").onclick = () => openPanel("tasks");
$("backChat").onclick = () => openPanel("chat");
$("btnClear").onclick = () => { S.clear(); msgs.querySelectorAll(".m").forEach(x => x.remove()); $("chips").hidden = false; inp.focus(); };
S.onOpenChat(() => openPanel("chat"));
S.onOpenSettings(() => openPanel("set"));
S.onWake(() => { set("wave"); say("هلا! 👋", 2000); later(idle, 2200); });

// ===== المهام =====
const fmtDue = t => { if (!t.due || t.done) return ""; const m = Math.round((t.due - Date.now()) / 60000); return m <= 0 ? "الحين" : m < 60 ? `بعد ${m} د` : m < 1440 ? `بعد ${Math.round(m / 60)} س` : "بكرة+"; };
const drawTasks = list => {
  const L = $("tList"), open = list.filter(t => !t.done).length; $("tCnt").hidden = !open; $("tCnt").textContent = open;
  if (!list.length) { L.innerHTML = '<div class="tempty">ما عندك مهام 🎉<br>أضف وحدة تحت، أو قل لي في المحادثة: «ذكّرني أتصل على أحمد بعد ساعة»</div>'; return; }
  L.replaceChildren(...[...list].sort((a, b) => a.done - b.done).map(t => {
    const d = document.createElement("label"); d.className = "tk" + (t.done ? " done" : "");
    d.innerHTML = `<input type="checkbox" ${t.done ? "checked" : ""}><span></span><small>${fmtDue(t)}</small><button type="button" aria-label="حذف">×</button>`;
    d.querySelector("span").textContent = t.text;
    d.querySelector("input").onchange = async () => { const l = await S.tasksToggle(t.id); drawTasks(l); if (!t.done) { set("happy"); burst(["✓", "✦", "★"], 8); say("خلصتها! 💪", 1800); later(idle, 2000); } };
    d.querySelector("button").onclick = async e => { e.preventDefault(); drawTasks(await S.tasksDel(t.id)); };
    return d;
  }));
};
$("tForm").addEventListener("submit", async e => { e.preventDefault(); const v = $("tInp").value.trim(); if (!v) return; drawTasks(await S.tasksAdd(v, +$("tWhen").value || 0)); $("tInp").value = ""; set("happy"); say("أضفتها ✓", 1500); later(idle, 1800); });
S.onTasks(drawTasks); S.tasksGet().then(drawTasks);
setInterval(() => { if (!$("vTasks").hidden) S.tasksGet().then(drawTasks); }, 60000);

// ===== ينتبه للبرنامج المفتوح =====
let ctxApp = "";
S.onCtx(c => { ctxApp = c.app; if (!busy && !panel.hidden) status.textContent = "شايفك في " + c.app; });
let aware = true;
const setAware = v => { aware = !!v; const b = $("awareTg"); b.classList.toggle("on", aware); b.setAttribute("aria-checked", aware); };
S.awareGet().then(setAware);
$("awareTg").onclick = () => { setAware(!aware); S.awareSet(aware); };

// ===== الإعدادات =====
$("voiceTg").onclick = () => setVoice(!voice);
setVoice(voice);
const planTag = async () => { const k = await S.hasKey(), t = $("planTag"); t.textContent = k ? "مشترك ⭐" : "مجاني"; t.classList.toggle("pro", k); };
const markSize = () => document.querySelectorAll(".sz").forEach(b => b.classList.toggle("on", +b.dataset.z === Z));
$("sizes").addEventListener("click", e => { const b = e.target.closest(".sz"); if (!b) return; Z = +b.dataset.z; try { localStorage.setItem("sh_size", Z); } catch (_) {} sizePet(); const p = pose; pose = ""; set(p || "present"); markSize(); });
markSize();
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
inp.addEventListener("input", () => { grow(); if (!busy && pose !== "present") set("present"); pet.classList.add("listen"); clearTimeout(inp._t); inp._t = setTimeout(() => pet.classList.remove("listen"), 1500); });
inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
$("chips").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { inp.value = b.textContent; form.requestSubmit(); } });

form.addEventListener("submit", async e => {
  e.preventDefault();
  const t = inp.value.trim(); if (!t || busy) return;
  busy = true; $("send").disabled = true; touch(); stopTalk();
  $("chips").hidden = true; add("u", t); inp.value = ""; grow();
  set("think"); status.textContent = "يفكّر…"; say("أفكّر…", 0);
  const r = await S.ask(t);
  busy = false; $("send").disabled = false; status.textContent = "جاهز";
  if (r.ok) {
    add("a", r.reply); set("happy"); anim("hop", 700); burst(["✦", "✧", "★", "✨"], 10); setTimeout(() => talk(r.reply), 500); say(panel.hidden ? r.reply.slice(0, 160) : "", panel.hidden ? 6000 : 0); later(idle, 2600);
  } else if (r.error === "free_daily") {
    const d = add("e", "خلصت رسائلك المجانية اليوم 😅 ترجع بكرة.");
    const b = document.createElement("button"); b.type = "button"; b.className = "go"; b.textContent = "مشترك؟ حط مفتاحك وكمّل بدون حد"; b.onclick = () => openPanel("set"); d.appendChild(b);
    set("back", "sad"); say("خلصت رسائل اليوم", 2600); later(idle, 3200);
  } else if (r.error) {
    add("e", r.error); set("back", "sad"); anim("shake", 600); say("صار خطأ 😔", 2600); later(idle, 3200);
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
  if (kind === "info") { say(text, 1800); return; }
  if (kind === "hint") {
    if (busy || !panel.hidden || pet.classList.contains("sleep") || !bub.hidden) return;
    set("wave"); anim("hop", 700); say(text, 6000); bub.classList.add("hint"); bub.onclick = () => { bub.classList.remove("hint"); bub.onclick = null; openPanel("chat"); }; later(idle, 6200);
    setTimeout(() => { bub.classList.remove("hint"); bub.onclick = null; }, 6200); return;
  }
  set(kind === "reminder" ? "wave" : "present"); pet.classList.add("hop");
  say((kind === "reminder" ? "⏰ " : "") + text, 12000); talk(text); setTimeout(() => pet.classList.remove("hop"), 700); later(idle, 12000);
});

// ===== تصرفات عشوائية وهو فاضي (كل ١٢–٢٢ ثانية) =====
const LINES = ["تبي شي؟ أنا هنا 😊", "اضغط عليّ وكلّمني", "Ctrl+Shift+Space وأجيك", "تذكّر تشرب ماء 💧", "أقدر أفتح لك أي برنامج", "اسحبني لأي مكان تبيه", "كلك يمين عليّ وتشوف خيارات"];
const ACTS = [
  () => { set("wave"); say(LINES[Math.random() * LINES.length | 0], 3500); later(idle, 3800); },
  () => { anim("hop", 700); burst(["✦", "✧"], 5); },
  () => { set("happy"); anim("dance", 2400); burst(["♪", "♫", "♪"], 6); say("♪ ♫", 2000); later(idle, 2600); },
  () => { anim("spin", 1000); },
  () => { set("think"); say(["أفكّر في شي… 🤔", "همم…", "وش نسوي اليوم؟"][Math.random() * 3 | 0], 3000); later(idle, 3600); },
  () => { anim("peek", 2600); },
  () => { walk(); },
  () => { burst(["✦", "★", "✧", "✨"], 12); anim("glow", 1500); },
  () => { set("sleep"); say("هااااا 🥱", 1800); later(idle, 2200); },
  () => { anim("lookaround", 2600); },
];
let walking = false;
const walk = () => {
  if (walking) return; walking = true; const dir = Math.random() < .5 ? -1 : 1; let n = 0;
  set("present"); fig.style.setProperty("--fx", dir < 0 ? "1" : "-1"); pet.classList.add("walk");
  const step = () => {
    n++; S.move(dir * 6, 0);
    if (n < 28) setTimeout(step, 70);
    else { pet.classList.remove("walk"); fig.style.removeProperty("--fx"); S.moved(); walking = false; set("happy"); later(idle, 1500); }
  };
  step();
};
const tick = () => {
  setTimeout(tick, 12000 + Math.random() * 10000);
  if (busy || !panel.hidden || !bub.hidden || dragging || walking) return;
  if (Date.now() - lastAct > 4 * 60000) { if (!pet.classList.contains("sleep")) { set("sleep", "sleep"); say("تصبح على خير… 😴", 2500); } return; }
  ACTS[Math.random() * ACTS.length | 0]();
};
setTimeout(tick, 9000);

// البداية: أول مرة يسألك تبيه كامل ولا وجه بس
S.getLook().then(v => {
  look = v === "face" ? "face" : "full"; pet.classList.toggle("face", look === "face"); sizePet(); markLooks();
  set("wave");
  if (v) { say("هلا! أنا سهيل 👋 اضغط عليّ", 4500); later(idle, 4800); return; }
  const w = document.createElement("div");
  w.innerHTML = `<div>هلا! أنا سهيل 👋 كيف تبيني أكون على شاشتك؟</div><div class="pick"><button type="button" class="pri" data-v="full">الشخصية كاملة</button><button type="button" class="sec" data-v="face">الوجه بس</button></div>`;
  w.querySelectorAll("button").forEach(b => b.onclick = () => { S.setLook(b.dataset.v); });
  clearTimeout(bt); bub.replaceChildren(w); bub.hidden = false;
});
