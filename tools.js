// أدوات سهيل للتحكم بالجهاز — كل أداة محصورة بقائمة مسموحة، وما فيه تشغيل أوامر حرة.
// الأدوات اللي تغيّر شي (فتح ملف، إنشاء ملاحظة، قفل الجهاز) تطلب موافقة المستخدم أول.
const { shell, app, clipboard, Notification } = require("electron");
const { spawn, execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const IS_WIN = process.platform === "win32";

// البرامج المسموحة: اسم → أمر تشغيل (exe عبر start) أو رابط بروتوكول
const APPS = {
  notepad: { n: "المفكرة", exe: "notepad.exe" },
  calculator: { n: "الآلة الحاسبة", exe: "calc.exe" },
  paint: { n: "الرسام", exe: "mspaint.exe" },
  explorer: { n: "مستكشف الملفات", exe: "explorer.exe" },
  task_manager: { n: "مدير المهام", exe: "taskmgr.exe" },
  settings: { n: "الإعدادات", uri: "ms-settings:" },
  wifi_settings: { n: "إعدادات الواي فاي", uri: "ms-settings:network-wifi" },
  bluetooth_settings: { n: "إعدادات البلوتوث", uri: "ms-settings:bluetooth" },
  display_settings: { n: "إعدادات الشاشة", uri: "ms-settings:display" },
  sound_settings: { n: "إعدادات الصوت", uri: "ms-settings:sound" },
  chrome: { n: "Chrome", exe: "chrome" },
  edge: { n: "Edge", exe: "msedge" },
  word: { n: "Word", exe: "winword" },
  excel: { n: "Excel", exe: "excel" },
  powerpoint: { n: "PowerPoint", exe: "powerpnt" },
  outlook: { n: "Outlook", exe: "outlook" },
  vscode: { n: "VS Code", exe: "code" },
  whatsapp: { n: "واتساب", uri: "whatsapp:" },
  spotify: { n: "Spotify", uri: "spotify:" },
  camera: { n: "الكاميرا", uri: "microsoft.windows.camera:" },
  snipping: { n: "قص الشاشة", uri: "ms-screenclip:" },
  store: { n: "متجر مايكروسوفت", uri: "ms-windows-store:" },
  photos: { n: "الصور", uri: "ms-photos:" },
  clock: { n: "الساعة والمنبّه", uri: "ms-clock:" },
};

const FOLDERS = { desktop: "desktop", documents: "documents", downloads: "downloads", pictures: "pictures", music: "music", videos: "videos", home: "home" };
const folderPath = k => app.getPath(FOLDERS[k] || "home");
const ROOTS = () => ["desktop", "documents", "downloads", "pictures", "music", "videos"].map(k => { try { return app.getPath(k); } catch (e) { return null; } }).filter(Boolean);
const inRoots = p => { const r = path.resolve(p).toLowerCase(); return ROOTS().some(x => r === x.toLowerCase() || r.startsWith(x.toLowerCase() + path.sep)); };

// مفاتيح الوسائط والصوت (أكواد ثابتة — ما ندخل فيها نص من الذكاء)
const VK = { vol_up: 175, vol_down: 174, mute: 173, play_pause: 179, next: 176, previous: 177 };
const sendKey = (code, times = 1) => new Promise(res => {
  if (!IS_WIN) return res(false);
  const ps = `$w=New-Object -ComObject WScript.Shell; 1..${Math.max(1, Math.min(10, times | 0))} | % { $w.SendKeys([char]${code | 0}) }`;
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { windowsHide: true, timeout: 8000 }, e => res(!e));
});

const launchExe = exe => new Promise(res => {
  // exe من القائمة المسموحة فقط
  const p = spawn("cmd.exe", ["/d", "/c", "start", "", exe], { detached: true, windowsHide: true, stdio: "ignore" });
  p.on("error", () => res(false)); p.unref(); setTimeout(() => res(true), 300);
});

const safeName = s => String(s || "ملاحظة").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "ملاحظة";

const walk = (dir, q, out, depth) => {
  if (depth < 0 || out.length >= 25) return;
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const d of ents) {
    if (out.length >= 25) return;
    if (d.name.startsWith(".") || /^(node_modules|AppData|\$Recycle\.Bin)$/i.test(d.name)) continue;
    const p = path.join(dir, d.name);
    if (d.name.toLowerCase().includes(q)) out.push({ name: d.name, path: p, dir: d.isDirectory() });
    if (d.isDirectory() && !d.isSymbolicLink()) walk(p, q, out, depth - 1);
  }
};

// تعريف الأدوات للنموذج (OpenAI tools)
const fn = (name, description, properties = {}, required = []) => ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });
const DEFS = [
  fn("open_app", "يفتح برنامج من البرامج المسموحة على الجهاز", { name: { type: "string", enum: Object.keys(APPS), description: "اسم البرنامج" } }, ["name"]),
  fn("open_url", "يفتح موقع في المتصفح (http/https فقط)", { url: { type: "string" } }, ["url"]),
  fn("web_search", "يبحث في قوقل ويفتح النتائج في المتصفح", { query: { type: "string" } }, ["query"]),
  fn("youtube_search", "يفتح بحث يوتيوب في المتصفح", { query: { type: "string" } }, ["query"]),
  fn("open_folder", "يفتح مجلد معروف", { folder: { type: "string", enum: Object.keys(FOLDERS) } }, ["folder"]),
  fn("find_files", "يدوّر على ملفات بالاسم داخل سطح المكتب والمستندات والتنزيلات والصور والموسيقى والفيديو", { query: { type: "string", description: "جزء من اسم الملف" } }, ["query"]),
  fn("open_file", "يفتح ملف (المسار لازم يكون من نتائج find_files) — يطلب موافقة", { path: { type: "string" } }, ["path"]),
  fn("create_note", "ينشئ ملف ملاحظة نصي في مستندات/Suhayl ويفتحه — يطلب موافقة", { title: { type: "string" }, content: { type: "string" } }, ["title", "content"]),
  fn("system_info", "معلومات الجهاز: النظام، الذاكرة، المعالج، المساحة، مدة التشغيل"),
  fn("volume", "يتحكم بالصوت", { action: { type: "string", enum: ["up", "down", "mute"] } }, ["action"]),
  fn("media", "يتحكم بتشغيل الأغاني والمقاطع", { action: { type: "string", enum: ["play_pause", "next", "previous"] } }, ["action"]),
  fn("reminder", "يذكّر المستخدم بعد عدد دقائق (حتى 24 ساعة)", { minutes: { type: "number" }, text: { type: "string" } }, ["minutes", "text"]),
  fn("copy_text", "ينسخ نص للحافظة", { text: { type: "string" } }, ["text"]),
  fn("lock_pc", "يقفل الجهاز — يطلب موافقة"),
  fn("what_am_i_doing", "يعرف البرنامج والنافذة المفتوحة قدام المستخدم الحين"),
  fn("look_at_screen", "يشوف صورة شاشة المستخدم الحين (لما يقول شوف شاشتي / وش هذا / ساعدني في اللي قدامي) — يستأذن أول مرة"),
  fn("paste_text", "يلصق نص في البرنامج المفتوح قدام المستخدم (رد، إيميل، كود…) — يستأذن أول", { text: { type: "string" } }, ["text"]),
  fn("add_task", "يضيف مهمة لقائمة مهام المستخدم، ويذكّره فيها بعد دقائق إذا حدد وقت", { text: { type: "string" }, minutes: { type: "number", description: "بعد كم دقيقة يذكّره (اختياري)" } }, ["text"]),
  fn("list_tasks", "يعرض مهام المستخدم"),
  fn("complete_task", "يعلّم مهمة إنها خلصت (بالرقم أو النص)", { id: { type: "string" } }, ["id"]),
];

// ينفّذ أداة. confirm(text) ترجع Promise<boolean> من واجهة سهيل. notify(text) يخلي سهيل يقول شي.
async function run(name, a, { confirm, notify, aware, win, screenOk }) {
  a = a || {};
  switch (name) {
    case "open_app": {
      const x = APPS[a.name]; if (!x) return { ok: false, error: "البرنامج مو في القائمة المسموحة" };
      if (!IS_WIN) return { ok: false, error: "يشتغل على ويندوز فقط" };
      const ok = x.uri ? await shell.openExternal(x.uri).then(() => true, () => false) : await launchExe(x.exe);
      return ok ? { ok: true, opened: x.n } : { ok: false, error: `ما قدرت أفتح ${x.n} — يمكن مو مثبّت` };
    }
    case "open_url": {
      let u; try { u = new URL(String(a.url)); } catch (e) { return { ok: false, error: "رابط غلط" }; }
      if (!/^https?:$/.test(u.protocol)) return { ok: false, error: "أفتح روابط http/https فقط" };
      await shell.openExternal(u.href); return { ok: true, opened: u.host };
    }
    case "web_search":
      await shell.openExternal("https://www.google.com/search?q=" + encodeURIComponent(String(a.query || "").slice(0, 300))); return { ok: true };
    case "youtube_search":
      await shell.openExternal("https://www.youtube.com/results?search_query=" + encodeURIComponent(String(a.query || "").slice(0, 300))); return { ok: true };
    case "open_folder": {
      const p = folderPath(a.folder); const e = await shell.openPath(p); return e ? { ok: false, error: e } : { ok: true, opened: p };
    }
    case "find_files": {
      const q = String(a.query || "").trim().toLowerCase(); if (q.length < 2) return { ok: false, error: "اكتب جزء أطول من اسم الملف" };
      const out = []; for (const r of ROOTS()) walk(r, q, out, 4);
      return { ok: true, count: out.length, results: out };
    }
    case "open_file": {
      const p = String(a.path || "");
      if (!p || !inRoots(p) || !fs.existsSync(p)) return { ok: false, error: "أفتح ملفات من مجلداتك المعروفة فقط (سطح المكتب، المستندات، التنزيلات…)" };
      if (/\.(exe|msi|bat|cmd|ps1|vbs|js|jse|wsf|scr|com|lnk|reg|hta)$/i.test(p)) return { ok: false, error: "ما أشغّل ملفات برامج أو سكربتات — افتحه بنفسك إذا تثق فيه" };
      if (!(await confirm(`أفتح الملف «${path.basename(p)}»؟`))) return { ok: false, error: "المستخدم رفض" };
      const e = await shell.openPath(p); return e ? { ok: false, error: e } : { ok: true };
    }
    case "create_note": {
      const dir = path.join(app.getPath("documents"), "Suhayl"), name = safeName(a.title) + ".txt", p = path.join(dir, name);
      if (!(await confirm(`أسوي ملاحظة «${name}» في مستندات/Suhayl؟`))) return { ok: false, error: "المستخدم رفض" };
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(p, String(a.content || "").slice(0, 20000), "utf8");
      await shell.openPath(p); return { ok: true, path: p };
    }
    case "system_info": {
      const gb = b => (b / 1073741824).toFixed(1) + " GB"; let disk = null;
      try { const st = fs.statfsSync(app.getPath("home")); disk = { free: gb(st.bavail * st.bsize), total: gb(st.blocks * st.bsize) }; } catch (e) {}
      return { ok: true, os: `${os.type()} ${os.release()}`, cpu: (os.cpus()[0] || {}).model, cores: os.cpus().length, ram_total: gb(os.totalmem()), ram_free: gb(os.freemem()), disk, uptime_hours: +(os.uptime() / 3600).toFixed(1), user: os.userInfo().username };
    }
    case "volume": {
      const ok = await sendKey(a.action === "up" ? VK.vol_up : a.action === "down" ? VK.vol_down : VK.mute, a.action === "mute" ? 1 : 5);
      return { ok };
    }
    case "media": {
      const ok = await sendKey(VK[a.action] || VK.play_pause); return { ok };
    }
    case "reminder": {
      const m = Math.max(0.1, Math.min(1440, Number(a.minutes) || 0)), t = String(a.text || "تذكير").slice(0, 200);
      setTimeout(() => {
        notify(t, "reminder");
        if (Notification.isSupported()) new Notification({ title: "سهيل يذكّرك", body: t }).show();
      }, m * 60000);
      return { ok: true, in_minutes: m };
    }
    case "copy_text": clipboard.writeText(String(a.text || "").slice(0, 20000)); return { ok: true };
    case "lock_pc": {
      if (!IS_WIN) return { ok: false, error: "ويندوز فقط" };
      if (!(await confirm("أقفل الجهاز الحين؟"))) return { ok: false, error: "المستخدم رفض" };
      execFile("rundll32.exe", ["user32.dll,LockWorkStation"], { windowsHide: true }); return { ok: true };
    }
    case "what_am_i_doing": {
      const c = aware.current(); if (!c.app) return { ok: false, error: "ما أقدر أعرف البرنامج المفتوح الحين" };
      return { ok: true, app: aware.nice(c.app), window_title: c.title };
    }
    case "look_at_screen": {
      if (!screenOk.v) { if (!(await confirm("أشوف شاشتك عشان أساعدك؟ (الصورة تروح لسهيل بس)"))) return { ok: false, error: "المستخدم رفض" }; screenOk.v = true; }
      const img = await aware.screenshot(); notify("📸 شفت شاشتك", "info");
      return { ok: true, image: img, note: "صورة الشاشة مرفقة في الرسالة اللي بعدها" };
    }
    case "paste_text": {
      const t = String(a.text || ""); if (!t.trim()) return { ok: false, error: "النص فاضي" };
      const c = aware.current();
      if (!(await confirm(`ألصق النص في ${c.app ? aware.nice(c.app) : "البرنامج المفتوح"}؟\n«${t.slice(0, 80)}${t.length > 80 ? "…" : ""}»`))) return { ok: false, error: "المستخدم رفض" };
      const ok = await aware.paste(win, t); return ok ? { ok: true } : { ok: false, error: "ما قدرت ألصق — النص منسوخ، الصقه بنفسك بـ Ctrl+V" };
    }
    case "add_task": { const t = aware.tasks.add(a.text, a.minutes); notify("", "tasks"); return { ok: true, task: t }; }
    case "list_tasks": { const l = aware.tasks.list(); return { ok: true, tasks: l.map(t => ({ id: t.id, text: t.text, done: t.done, due: t.due ? new Date(t.due).toLocaleString("ar-SA") : null })) }; }
    case "complete_task": { const t = aware.tasks.done(String(a.id || "")); notify("", "tasks"); return t ? { ok: true, task: t.text } : { ok: false, error: "ما لقيت المهمة" }; }
  }
  return { ok: false, error: "أداة غير معروفة" };
}

// وصف قصير لكل أداة — سهيل يقوله وهو ينفّذ
const LABEL = (name, a = {}) => ({
  open_app: `أفتح ${(APPS[a.name] || {}).n || "البرنامج"}…`, open_url: "أفتح الموقع…", web_search: "أدوّر في قوقل…", youtube_search: "أفتح يوتيوب…",
  open_folder: "أفتح المجلد…", find_files: "أدوّر على الملف…", open_file: "أفتح الملف…", create_note: "أكتب الملاحظة…",
  system_info: "أشيّك على جهازك…", what_am_i_doing: "أشوف وش تسوي…", look_at_screen: "أشوف شاشتك… 👀", paste_text: "ألصق النص…", add_task: "أضيف المهمة…", list_tasks: "أشوف مهامك…", complete_task: "أعلّمها خلصت ✓", volume: "أضبط الصوت…", media: "أتحكم بالتشغيل…", reminder: "أحط لك تذكير…", copy_text: "نسخت!", lock_pc: "أقفل الجهاز…",
}[name] || "أشتغل…");

module.exports = { DEFS, run, LABEL, APPS };
