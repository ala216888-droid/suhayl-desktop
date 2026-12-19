// سهيل ينتبه لشغلك: يعرف البرنامج المفتوح قدامك، يشوف الشاشة لما تطلب، ويحفظ مهامك ويذكّرك فيها
const { desktopCapturer, screen, clipboard, Notification } = require("electron");
const { spawn, execFile } = require("child_process");
const crypto = require("crypto");

const IS_WIN = process.platform === "win32";

// ===== البرنامج اللي قدامك (عملية PowerShell وحدة تشتغل بالخلفية وتبلّغ لما يتغير) =====
let cur = { app: "", title: "" }, ps = null;
const PS = `
$ErrorActionPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type @"
using System;using System.Runtime.InteropServices;using System.Text;
public class SuhaylW{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}
"@
$last=''
while($true){
  $h=[SuhaylW]::GetForegroundWindow();$s=New-Object System.Text.StringBuilder 512;[void][SuhaylW]::GetWindowText($h,$s,512)
  $p=0;[void][SuhaylW]::GetWindowThreadProcessId($h,[ref]$p);$n=(Get-Process -Id $p).ProcessName
  $o=$n+'|'+$s.ToString()
  if($o -ne $last){$last=$o;[Console]::WriteLine($o)}
  Start-Sleep -Milliseconds 1500
}`;
function startWatch(onChange) {
  if (!IS_WIN || ps) return;
  ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS], { windowsHide: true });
  let buf = "";
  ps.stdout.setEncoding("utf8");
  ps.stdout.on("data", d => {
    buf += d; let i;
    while ((i = buf.indexOf("\n")) > -1) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      const k = line.indexOf("|"); if (k < 0) continue;
      const app = line.slice(0, k).trim(), title = line.slice(k + 1).trim();
      if (!app || /^(suhayl|electron)$/i.test(app)) continue;   // نتجاهل نافذة سهيل نفسه
      const prev = cur.app; cur = { app, title: title.slice(0, 160) };
      if (onChange) onChange(cur, prev !== app);
    }
  });
  ps.on("exit", () => { ps = null; });
}
const stopWatch = () => { try { ps && ps.kill(); } catch (e) {} ps = null; };
const current = () => cur;

// اسم البرنامج بالعربي (للكلام)
const NAMES = { chrome: "Chrome", msedge: "Edge", firefox: "Firefox", winword: "Word", excel: "Excel", powerpnt: "PowerPoint", code: "VS Code",
  whatsapp: "واتساب", explorer: "مستكشف الملفات", notepad: "المفكرة", photoshop: "فوتوشوب", figma: "Figma", outlook: "Outlook", spotify: "Spotify", teams: "Teams", discord: "Discord", telegram: "تيليقرام", capcut: "CapCut" };
const nice = app => NAMES[String(app).toLowerCase()] || app;

// جملة خفيفة حسب البرنامج (يقولها أحياناً لما تنتقل لبرنامج جديد)
function hint({ app, title }) {
  const a = String(app).toLowerCase(), t = String(title).toLowerCase();
  if (/chrome|msedge|firefox|opera|brave/.test(a) && /youtube/.test(t)) return "تتفرج يوتيوب؟ 🍿 أقدر أدوّر لك مقطع";
  if (/chrome|msedge|firefox|opera|brave/.test(a) && /(gmail|outlook|mail)/.test(t)) return "تقرأ إيميلاتك؟ أقدر أكتب لك رد ✉️";
  if (/chrome|msedge|firefox|opera|brave/.test(a) && /(github)/.test(t)) return "GitHub! إذا علّقت قل لي 👨‍💻";
  if (a === "winword") return "تكتب في Word؟ أقدر أصيغ لك أو أدقق ✍️";
  if (a === "excel") return "Excel! تبي معادلة؟ قل لي 📊";
  if (a === "powerpnt") return "تجهّز عرض؟ أكتب لك نقاط الشرائح 🎯";
  if (a === "code") return "تبرمج؟ إذا طلع لك خطأ قل «شوف شاشتي» 👀";
  if (a === "whatsapp") return "واتساب… تبي أكتب لك رد؟ 💬";
  if (/photoshop|figma|illustrator|capcut/.test(a)) return "تصمّم؟ 🎨 أقدر أعطيك أفكار";
  return "";
}

// ===== صورة الشاشة (بس لما المستخدم يطلب) =====
async function screenshot() {
  const d = screen.getPrimaryDisplay(), sc = Math.min(1, 1280 / d.size.width);
  const srcs = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: Math.round(d.size.width * sc), height: Math.round(d.size.height * sc) } });
  const s = srcs.find(x => String(x.display_id) === String(d.id)) || srcs[0];
  if (!s || s.thumbnail.isEmpty()) throw new Error("ما قدرت آخذ صورة للشاشة");
  return "data:image/jpeg;base64," + s.thumbnail.toJPEG(68).toString("base64");
}

// ===== لصق نص في البرنامج اللي قدامك =====
function paste(win, text) {
  return new Promise(res => {
    clipboard.writeText(String(text || "").slice(0, 20000));
    if (!IS_WIN) return res(false);
    try { win && win.blur(); } catch (e) {}
    setTimeout(() => {
      execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys('^v')"], { windowsHide: true, timeout: 6000 }, e => res(!e));
    }, 350);
  });
}

// ===== المهام =====
let store = null, save = null, onDue = null; const timers = new Map();
function initTasks(read, write, due) {
  store = () => (read().tasks || []); save = t => { const c = read(); c.tasks = t; write(c); }; onDue = due;
  for (const t of store()) arm(t);
}
function arm(t) {
  clearTimeout(timers.get(t.id)); timers.delete(t.id);
  if (!t.due || t.done) return;
  const ms = t.due - Date.now();
  if (ms <= 0) { if (!t.fired) fire(t); return; }
  timers.set(t.id, setTimeout(() => fire(t), Math.min(ms, 2147483000)));
}
function fire(t) {
  const all = store(), x = all.find(y => y.id === t.id); if (!x || x.done) return;
  x.fired = true; save(all);
  if (Notification.isSupported()) new Notification({ title: "سهيل: وقت المهمة ⏰", body: x.text }).show();
  onDue && onDue(x);
}
const tasks = {
  list: () => store(),
  add(text, minutes) {
    const all = store(), t = { id: crypto.randomUUID().slice(0, 8), text: String(text || "").slice(0, 200), done: false, at: Date.now() };
    const m = Number(minutes); if (m > 0) t.due = Date.now() + Math.min(m, 60 * 24 * 30) * 60000;
    all.push(t); save(all.slice(-60)); arm(t); return t;
  },
  done(id, v = true) { const all = store(), t = all.find(x => x.id === id || x.text === id); if (!t) return null; t.done = !!v; save(all); arm(t); return t; },
  del(id) { const all = store().filter(x => x.id !== id); save(all); clearTimeout(timers.get(id)); return true; },
  clearDone() { save(store().filter(x => !x.done)); },
};

module.exports = { startWatch, stopWatch, current, nice, hint, screenshot, paste, initTasks, tasks };
