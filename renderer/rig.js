// رسم شخصية سهيل المتحركة من الطبقات
"use strict";
const SH_CFG = {"present":{"w":460,"h":895,"head":{"pv":[43.48,41.56],"a":"tilt"},"hand":{"pv":[64.35,53.41],"a":"lift"},"eyes":[[24.78,25.25,14.78,8.94],[45.65,24.69,14.35,8.94]],"stars":[[37.61,17.65,11.3,5.81],[39.13,44.69,13.04,6.7]],"bounce":false},"wave":{"w":245,"h":485,"head":{"pv":[48.16,42.27],"a":"tilt"},"hand":{"pv":[29.39,51.96],"a":"wave"},"eyes":[[30.61,25.57,11.43,7.84],[46.53,25.36,16.33,8.66]],"stars":[[35.1,17.11,13.06,6.6],[41.63,44.95,14.69,7.42]],"bounce":false},"think":{"w":210,"h":585,"head":{"pv":[60.0,38.63],"a":"nod"},"eyes":[[43.81,24.79,20.0,7.86],[75.71,24.44,10.48,7.18]],"stars":[[59.05,16.92,17.14,6.15],[55.71,43.08,19.05,6.84]],"bounce":false},"happy":{"w":200,"h":262,"eyes":[],"stars":[[48.0,32.82,18.0,13.74],[57.5,86.26,14.0,10.69]],"bounce":true},"back":{"w":225,"h":556,"eyes":[],"stars":[[62.67,21.76,16.0,6.47],[44.89,45.5,14.22,5.76]],"bounce":false},"sleep":{"w":200,"h":262,"eyes":[],"stars":[[48.0,32.82,18.0,13.74]],"bounce":false}}, BASE = "mascot/";
const pct = v => v + "%";
  const rig = (pose, h, delay = 0) => {
  const c = SH_CFG[pose], w = Math.round(h * c.w / c.h), d = `animation-delay:${delay}s;`;
  const box = document.createElement("div"); box.className = "rg" + (c.bounce ? " rg-bounce" : ""); box.setAttribute("aria-hidden", "true");
  box.style.cssText = `position:relative;width:${w}px;height:${h}px;flex:none;${d}`;
  const im = (part, cls, pv) => `<img class="${cls}" src="${BASE}${pose}-${part}.webp" alt="" draggable="false" style="position:absolute;inset:0;width:100%;height:100%;transform-origin:${pv ? pct(pv[0]) + " " + pct(pv[1]) : "50% 100%"};${d}">`;
  const lids = c.eyes.map(e => `<i class="rg-lid" style="left:${e[0]}%;top:${e[1]}%;width:${e[2]}%;height:${e[3]}%;${d}"></i>`).join("");
  const stars = c.stars.map((e, i) => `<i class="rg-star" style="left:${e[0]}%;top:${e[1]}%;width:${e[2]}%;height:${e[3]}%;animation-delay:${delay + i * .9}s"></i>`);
  let html = im("body", "rg-breathe");
  if (c.head) { html += `<div class="rg-${c.head.a}" style="position:absolute;inset:0;transform-origin:${pct(c.head.pv[0])} ${pct(c.head.pv[1])};${d}"><img src="${BASE}${pose}-head.webp" alt="" draggable="false" style="position:absolute;inset:0;width:100%;height:100%">${lids}${stars.shift()}</div>`; }
  else html += lids;
  if (c.hand) html += im("hand", "rg-" + c.hand.a, c.hand.pv);
  html += stars.join("") + [[25, 10], [62, 4], [80, 16], [40, 2]].map((p, i) => `<i class="rg-spark" style="left:${p[0]}%;top:${p[1]}%;animation-delay:${delay + i * .7}s"></i>`).join("");
  box.innerHTML = html; return box;
};
