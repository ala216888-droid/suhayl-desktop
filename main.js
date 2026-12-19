// سهيل على سطح المكتب — النافذة الشفافة، الأيقونة جنب الساعة، الاتصال بسهيل، وتنفيذ الأوامر
const crypto = require("crypto");
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, safeStorage, globalShortcut, nativeImage, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const tools = require("./tools");
const aware = require("./aware");
const screenOk = { v: false };   // يستأذن قبل أول صورة للشاشة في كل تشغيل

const API = "https://api.suhaylai.com/functions/v1/suhayl-api/v1/chat/completions";
const W = 400, H = 560;

if (!app.requestSingleInstanceLock()) { app.quit(); }
// أي خطأ غير متوقع ينكتب في السجل بدل ما يطلع للمستخدم نافذة خطأ
process.on("uncaughtException", e => console.error("uncaught:", e && e.stack || e));
process.on("unhandledRejection", e => console.error("unhandled:", e && e.stack || e));
app.setAppUserModelId("com.suhaylai.desktop");

let win = null, tray = null, history = [], busy = false;
const pending = new Map(); let pid = 0;

// ===== الإعدادات (المفتاح مشفّر بتشفير ويندوز) =====
const CFG = () => path.join(app.getPath("userData"), "config.json");
const readCfg = () => { try { return JSON.parse(fs.readFileSync(CFG(), "utf8")); } catch (e) { return {}; } };
const writeCfg = c => { fs.mkdirSync(path.dirname(CFG()), { recursive: true }); fs.writeFileSync(CFG(), JSON.stringify(c)); };
const getKey = () => {
  const c = readCfg(); if (!c.key) return "";
  try { return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(c.key, "base64")) : ""; } catch (e) { return ""; }
};
const setKey = k => {
  const c = readCfg();
  if (!k) delete c.key;
  else if (safeStorage.isEncryptionAvailable()) c.key = safeStorage.encryptString(k).toString("base64");
  else return false;
  writeCfg(c); return true;
};

// رقم ثابت للجهاز (عشان الحد اليومي المجاني) — ما فيه أي معلومة شخصية
const installId = () => { const c = readCfg(); if (!c.install) { c.install = crypto.randomUUID(); writeCfg(c); } return c.install; };
const getLook = () => (readCfg().look === "face" ? "face" : readCfg().look === "full" ? "full" : "");
const setLook = v => { const c = readCfg(); c.look = v === "face" ? "face" : "full"; writeCfg(c); buildTray(); send("look", c.look); };

const SYSTEM = `أنت «سهيل»، مساعد ذكي عربي تعيش على سطح مكتب المستخدم في ويندوز. تكلّم بلهجة خليجية خفيفة، ردود قصيرة وودودة (سطر أو سطرين غالباً).
تقدر تتحكم بالجهاز بالأدوات المتاحة فقط: تفتح برامج ومواقع ومجلدات، تدوّر على الملفات، تسوي ملاحظات، تضبط الصوت والأغاني، تحط تذكيرات، وتعطي معلومات الجهاز.
- نفّذ الأمر مباشرة إذا كان واضح، وبعدها قل وش سويت بجملة قصيرة.
- لا تخترع نتائج: إذا الأداة رجعت خطأ قل للمستخدم بصراحة.
- إذا طلب شي ما تقدر عليه بالأدوات (مثل حذف ملفات أو تشغيل أوامر أو تثبيت برامج) اعتذر بلطف واقترح بديل.
- لفتح ملف: دوّر عليه بـ find_files أول، وبعدها افتحه بالمسار اللي رجع.
- لا تطلب ولا تحفظ كلمات مرور أو بيانات بنكية.
- تعرف البرنامج المفتوح قدام المستخدم (مكتوب تحت). إذا سأل عن شي في شاشته («وش هذا»، «شوف شاشتي»، «ساعدني في اللي قدامي»، «صحح الخطأ») استخدم look_at_screen.
- إذا طلب تكتب له رد أو نص يحطه في البرنامج المفتوح: اكتبه وبعدها paste_text.
- المهام: add_task / list_tasks / complete_task. إذا قال «ذكّرني» أو «عندي مهمة» أضفها.
الوقت الحين: ${"{{NOW}}"}.`;

// ===== النافذة =====
function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea, c = readCfg();
  const x = Number.isFinite(c.x) ? c.x : wa.x + wa.width - W - 16, y = Number.isFinite(c.y) ? c.y : wa.y + wa.height - H;
  win = new BrowserWindow({
    width: W, height: H, x, y, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, backgroundColor: "#00000000", show: false, title: "سهيل",
    icon: path.join(__dirname, "renderer", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.setAlwaysOnTop(true, "floating");
  win.setIgnoreMouseEvents(true, { forward: true });   // الأجزاء الشفافة ما تمسك الماوس
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.once("ready-to-show", () => win.showInactive());
  // ما نسمح بفتح نوافذ أو التنقل لمواقع داخل نافذة سهيل
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
}

function toggle() { if (!win) return; if (win.isVisible()) win.hide(); else { win.showInactive(); send("wake"); } }
// تحريك آمن: نحوّل -0 و NaN لأرقام صحيحة (Math.round(-0.4) يرجع -0 وإلكترون يرفضه)
const toInt = v => { v = Math.round(+v); return Number.isFinite(v) ? (v | 0) : 0; };
const setPos = (x, y) => { if (!win || win.isDestroyed()) return; try { win.setPosition(toInt(x), toInt(y)); } catch (e) { console.warn("setPos", e.message); } };
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };

function buildTray() {
  if (!tray) { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "renderer", "tray.png"))); tray.on("click", toggle); }
  const look = getLook() || "full";
  const login = app.getLoginItemSettings().openAtLogin;
  tray.setToolTip("سهيل");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "إظهار / إخفاء سهيل", click: toggle },
    { label: "كلّم سهيل  (Ctrl+Shift+Space)", click: () => { win.showInactive(); send("open-chat"); } },
    { label: "الإعدادات", click: () => { win.show(); send("open-settings"); } },
    { type: "separator" },
    { label: "الشكل: الشخصية كاملة", type: "radio", checked: look === "full", click: () => setLook("full") },
    { label: "الشكل: الوجه بس", type: "radio", checked: look === "face", click: () => setLook("face") },
    { type: "separator" },
    { label: "يشتغل مع تشغيل ويندوز", type: "checkbox", checked: login, click: m => app.setLoginItemSettings({ openAtLogin: m.checked }) },
    { label: "افتح منصة سهيل", click: () => shell.openExternal("https://suhaylai.com") },
    { type: "separator" },
    { label: "خروج", click: () => app.quit() },
  ]));
}

// ===== IPC =====
ipcMain.on("mouse", (_e, inside) => { if (win) win.setIgnoreMouseEvents(!inside, { forward: true }); });
ipcMain.on("focus", () => { if (win) win.focus(); });
ipcMain.on("move", (_e, d) => {
  if (!win || !d) return; const [x, y] = win.getPosition();
  let nx = Math.round(x + (+d.dx || 0)), ny = Math.round(y + (+d.dy || 0));
  // ما نخليه يطلع برا الشاشة (لو يمشي لحاله أو انسحب بعيد)
  const wa = screen.getDisplayNearestPoint({ x: nx + W / 2, y: ny + H / 2 }).workArea;
  nx = Math.max(wa.x - W + 160, Math.min(wa.x + wa.width - 160, nx)); ny = Math.max(wa.y - H + 220, Math.min(wa.y + wa.height - H + 20, ny));
  setPos(nx, ny);
});
// لما تنفتح المحادثة: نتأكد إن النافذة كلها داخل الشاشة (لو سهيل فوق، ينزل شوي عشان تبان اللوحة)
ipcMain.on("fit", () => {
  if (!win) return; const [x, y] = win.getPosition();
  const wa = screen.getDisplayNearestPoint({ x: x + W / 2, y: y + H - 100 }).workArea;
  const nx = Math.max(wa.x, Math.min(wa.x + wa.width - W, x)), ny = Math.max(wa.y, Math.min(wa.y + wa.height - H, y));
  if (nx === x && ny === y) return;
  const steps = 10; let i = 0;
  const t = setInterval(() => { i++; const k = 1 - Math.pow(1 - i / steps, 3); setPos(x + (nx - x) * k, y + (ny - y) * k); if (i >= steps) { clearInterval(t); const c = readCfg(); c.x = nx; c.y = ny; writeCfg(c); } }, 16);
});
ipcMain.on("moved", () => { if (!win) return; const [x, y] = win.getPosition(); const c = readCfg(); c.x = x; c.y = y; writeCfg(c); });
ipcMain.on("hide", () => win && win.hide());
ipcMain.on("menu", (_e, st) => {
  const look = getLook() || "full", voiceOn = !(st && st.voice === false);
  Menu.buildFromTemplate([
    { label: "كلّم سهيل", click: () => send("open-chat") },
    { label: "الإعدادات", click: () => send("open-settings") },
    { type: "separator" },
    { label: "الشخصية كاملة", type: "radio", checked: look === "full", click: () => setLook("full") },
    { label: "الوجه بس", type: "radio", checked: look === "face", click: () => setLook("face") },
    { label: "يتكلم بصوت", type: "checkbox", checked: voiceOn, click: m => send("voice", m.checked) },
    { type: "separator" },
    { label: "إخفاء سهيل  (يرجع من أيقونته جنب الساعة)", click: () => win && win.hide() },
    { label: "خروج من البرنامج", click: () => app.quit() },
  ]).popup({ window: win });
});
ipcMain.handle("has-key", () => !!getKey());
ipcMain.handle("get-look", () => getLook());
// المهام
ipcMain.handle("tasks-get", () => aware.tasks.list());
ipcMain.handle("tasks-add", (_e, t) => { aware.tasks.add(t && t.text, t && t.minutes); return aware.tasks.list(); });
ipcMain.handle("tasks-toggle", (_e, id) => { const t = aware.tasks.list().find(x => x.id === id); aware.tasks.done(id, !(t && t.done)); return aware.tasks.list(); });
ipcMain.handle("tasks-del", (_e, id) => { aware.tasks.del(id); return aware.tasks.list(); });
// الانتباه للبرنامج المفتوح (يقدر يطفيه)
ipcMain.on("aware-set", (_e, v) => { const c = readCfg(); c.aware = !!v; writeCfg(c); if (v) startAware(); else aware.stopWatch(); });
ipcMain.handle("aware-get", () => readCfg().aware !== false);
ipcMain.on("set-look", (_e, v) => setLook(v));
ipcMain.handle("set-key", (_e, k) => {
  k = String(k || "").trim();
  if (k && !/^shl_[A-Za-z0-9_-]{10,}$/.test(k)) return { ok: false, error: "المفتاح لازم يبدأ بـ shl_" };
  return setKey(k) ? { ok: true } : { ok: false, error: "التشفير مو متاح على هذا الجهاز" };
});
ipcMain.on("confirm-answer", (_e, { id, yes }) => { const r = pending.get(id); if (r) { pending.delete(id); r(!!yes); } });
ipcMain.on("clear", () => { history = []; });
ipcMain.on("open-keys", () => shell.openExternal("https://suhaylai.com"));

const confirm = text => new Promise(res => {
  const id = ++pid; pending.set(id, res); send("confirm", { id, text });
  setTimeout(() => { if (pending.has(id)) { pending.delete(id); res(false); send("confirm-timeout", { id }); } }, 60000);
});
const notify = (text, kind) => {
  if (kind === "tasks") { send("tasks", aware.tasks.list()); return; }
  if (kind === "info") { send("say", { text, kind }); return; }
  if (win && !win.isVisible()) win.showInactive(); send("say", { text, kind });
};

async function callAI(messages) {
  // بدون مفتاح = مجاني بحد يومي، ومع مفتاح المشترك = بدون حد يومي وردود أطول
  const key = getKey();
  const headers = { "Content-Type": "application/json", "x-suhayl-app": "desktop", "x-install-id": installId() };
  if (key) headers.Authorization = "Bearer " + key;
  const r = await fetch(API, {
    method: "POST", headers,
    body: JSON.stringify({ messages, tools: tools.DEFS, tool_choice: "auto", max_tokens: key ? 1200 : 600, temperature: 0.4 }),
    signal: AbortSignal.timeout(60000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.message) || "http " + r.status); e.code = (j.error && j.error.code) || r.status; throw e; }
  return j.choices && j.choices[0] && j.choices[0].message;
}

ipcMain.handle("ask", async (_e, text) => {
  text = String(text || "").trim().slice(0, 1500); if (!text) return { ok: false };
  if (busy) return { ok: false, error: "لحظة، أخلص اللي قبله" };
  busy = true;
  try {
    history.push({ role: "user", content: text }); history = history.slice(-16);
    const cw = aware.current(), open = aware.tasks.list().filter(t => !t.done).slice(-8);
    const ctx = (cw.app ? `\nالمستخدم الحين في: ${aware.nice(cw.app)} — «${cw.title}»` : "") + (open.length ? `\nمهامه المفتوحة: ${open.map(t => t.text).join(" · ")}` : "");
    const sys = { role: "system", content: SYSTEM.replace("{{NOW}}", new Date().toLocaleString("ar-SA", { dateStyle: "full", timeStyle: "short" })) + ctx };
    const convo = [...history];
    for (let step = 0; step < 6; step++) {
      const m = await callAI([sys, ...convo]);
      if (!m) throw new Error("empty");
      const calls = Array.isArray(m.tool_calls) ? m.tool_calls.slice(0, 4) : [];
      if (!calls.length) {
        const reply = String(m.content || "").trim() || "تم.";
        history.push({ role: "assistant", content: reply }); return { ok: true, reply };
      }
      convo.push({ role: "assistant", content: m.content || "", tool_calls: calls });
      for (const c of calls) {
        let a = {}; try { a = JSON.parse(c.function.arguments || "{}"); } catch (e) {}
        send("doing", { text: tools.LABEL(c.function.name, a), tool: c.function.name });
        let res; try { res = await tools.run(c.function.name, a, { confirm, notify, aware, win, screenOk }); } catch (e) { res = { ok: false, error: String(e.message || e).slice(0, 200) }; }
        const img = res && res.image; if (img) delete res.image;
        convo.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(res).slice(0, 6000) });
        if (img) convo.push({ role: "user", content: [{ type: "text", text: "هذي صورة شاشتي الحين:" }, { type: "image_url", image_url: { url: img } }] });
      }
    }
    return { ok: true, reply: "خلصت 👍" };
  } catch (e) {
    const code = e.code;
    const msg = code === "free_daily" ? "free_daily"
      : code === "plan_required" ? "مفتاحك يحتاج اشتراك فعّال — احذف المفتاح وكمّل مجاناً، أو جدّد اشتراكك"
      : code === 401 || code === "invalid_api_key" ? "المفتاح غلط أو ملغي — حط مفتاح جديد من الإعدادات أو احذفه وكمّل مجاناً"
      : code === "monthly_cap" ? "خلص حدّك الشهري من الرسائل"
      : code === 429 || code === "rate_limit_exceeded" ? "ضغط كثير، جرّب بعد شوي"
      : e.name === "TimeoutError" ? "سهيل تأخر بالرد، جرّب مرة ثانية"
      : "صار خطأ في الاتصال، تأكد من النت";
    if (history.length && history[history.length - 1].role === "user") history.pop();
    return { ok: false, error: msg };
  } finally { busy = false; }
});

// ===== التشغيل =====
app.on("second-instance", () => { if (win) { win.showInactive(); send("wake"); } });
let lastHint = 0;
function startAware() {
  aware.startWatch((c, changed) => {
    send("ctx", { app: aware.nice(c.app), title: c.title });
    if (changed && !busy && Date.now() - lastHint > 3 * 60000 && Math.random() < .35) { const h = aware.hint(c); if (h) { lastHint = Date.now(); send("say", { text: h, kind: "hint" }); } }
  });
}
app.whenReady().then(() => {
  createWindow(); buildTray();
  aware.initTasks(readCfg, writeCfg, t => { if (win && !win.isVisible()) win.showInactive(); send("say", { text: t.text, kind: "reminder" }); send("tasks", aware.tasks.list()); });
  if (readCfg().aware !== false) startAware();
  globalShortcut.register("CommandOrControl+Shift+Space", () => { if (!win.isVisible()) win.showInactive(); send("open-chat"); });
  // أول تشغيل: يشتغل مع ويندوز تلقائياً (يقدر يطفيه من القائمة)
  const c = readCfg(); if (!c.firstRun) { c.firstRun = Date.now(); writeCfg(c); app.setLoginItemSettings({ openAtLogin: true }); }
});
app.on("will-quit", () => { globalShortcut.unregisterAll(); aware.stopWatch(); });
app.on("window-all-closed", () => {});  // يبقى شغال في الخلفية جنب الساعة
