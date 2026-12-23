/* "See your site before you call": a sample website the visitor builds, clicks and edits.
   Everything stays in this page. Nothing is stored or sent until they send the quote form themselves. */
(function () {
"use strict";
var D = window.SITE_DEMO, $ = function (id) { return document.getElementById(id); }, box = $("demo");

/* The sample and the domain search can both add a line to the same quote message. */
var P = {};
function fill(sel, opt, area, text, key) {
  var s = $(sel), m = $(area); if (s && opt) s.value = opt;
  var v = m.value, last = m.dataset.auto || "";
  if (!v.trim()) P = {}; else if (last && v.indexOf(last.trim()) > -1) P.own = v.replace(last.trim(), "").trim(); else P = { own: v.trim() };
  if (key === "domain" && P.own && !P.sample) { $("contact").scrollIntoView(); m.focus({ preventScroll: true }); return; } /* their own message is left alone; the address goes in its own box */
  P[key || "sample"] = text.trim();
  m.dataset.auto = [P.sample, P.domain].filter(Boolean).join("\n\n") + " ";
  m.value = (P.own ? P.own + "\n\n" : "") + m.dataset.auto;
  $("contact").scrollIntoView(); m.focus({ preventScroll: true });
}
window.fillQuote = fill;
if (!box || !box.attachShadow || !D) return;

var calm = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 900px)");
var S = { name: "", what: "Plumber", town: "", look: "clean", color: "blue", own: "", act: "call", x: { photos: true, hours: true, faq: false, offer: false }, view: narrow.matches ? "phone" : "computer", page: "home", edit: false, old: false, move: !calm.matches, pick: 0, picked: {} };
var words = {}, T, cart = {}, slot = { d: 0, t: -1 }, raf = 0;

function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
function cap(s) { return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\b(it|hvac|ac|bbq|ev|rv|tv|dj|cpa|3d|cnc|cctv)\b/gi, function (x, y, i) { return y.toLowerCase() === "it" && i ? x : x.toUpperCase(); }); }
function svg(n, c) { return '<svg class="' + (c || "ic") + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + D.icons[n] + '"/></svg>'; }

/* ---- what they typed -> the closest sample ---- */
function hits(list, text) {
  return list.split(",").reduce(function (best, k) {
    if (!k) return best;
    var i = (" " + text).search(new RegExp("[^a-z0-9]" + k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + (k.length < 4 ? "(s|ing|er)?(?![a-z0-9])" : ""), "i"));
    var v = /^(shop|store|contractor|service|mobile|custom|school|class|classes|office|art|design|rental|kitchen|care|make|sign|well|farm|install|builder|construction|maintenance|repair|fix|restor|installer)$/.test(k) ? 1 : k.length; return i > -1 && v > best ? v : best;
  }, 0);
}
function match(text) {
  var t = text.toLowerCase().replace(/[^a-z0-9 &/'’é-]/g, " ").replace(/\s+/g, " ").trim(), best = null, score = 0, id;
  for (id in D.trades) {
    if (D.trades[id][0].toLowerCase() === t) { best = id; score = 99; break; }
    var h = hits(D.trades[id][2], t); if (h > score) { score = h; best = id; }
  }
  var g = D.general[D.general.length - 1], more = 0;
  D.general.forEach(function (r) { var h = r[0] ? hits(r[0], t) : 0; if (h > more) { more = h; g = r; } });
  if (best && score >= more) { var d = D.trades[best]; return { id: best, label: score === 99 ? d[0] : cap(t), sample: d[1], h: d[3], s: d[4], sv: d[5], act: d[6], btn: d[7], color: d[8], look: d[9], pic: d[10] || best, exact: true, base: d[0] }; }
  var p = cap(t.replace(/^(i am an?|i'm an?|i|we|an?|the|my|our) /, "") || "your business");
  return { id: "x:" + p, label: p, sample: "Your Business", h: g[5].replace("{what}", p), s: "Tell people what you do, why they’ll be glad they called, and how to reach you.", sv: g[4], act: g[2], btn: g[3], color: "blue", look: "clean", pic: g[1], exact: false };
}

/* ---- words: ours until they change them ---- */
function vars(s) { return s.replace(/\{town\}/g, town()); }
function name() { return S.name.trim() || T.sample; }
function town() { return S.town.trim() || "Apple Valley"; }
function w(key, text) { var o = words[T.id]; return o && o[key] !== undefined ? o[key] : vars(text); }
function t(key, text, tag, cls) { tag = tag || "span"; return "<" + tag + (cls ? ' class="' + cls + '"' : "") + ' data-k="' + key + '">' + esc(w(key, text)) + "</" + tag + ">"; }
function btn() { return S.act === T.act ? T.btn : D.acts[S.act][1]; }
function pic(n, alt) { return '<img src="demo/' + T.pic + "-" + n + '.webp" alt="' + (alt || "") + '" decoding="async">'; }
function cta(c) { return '<a href="#" class="cta ' + (c || "") + '" data-act>' + t("btn", btn()) + "</a>"; }
function slug() { return name().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]/g, "").slice(0, 40) || "yourbusiness"; }

/* ---- the sample site ---- */
var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function food() { return /^(taco|bak|coffee|dining)/.test(T.id); }
function shop() { return S.act === "order"; }
function listed() { return !shop() ? "What we do" : food() ? "What’s good" : "Popular right now"; }
function hoursOf(d) { return d === 0 ? null : d === 6 ? [9, 14] : [8, 17]; }
function hr(h) { return (h > 12 ? h - 12 : h) + (h < 12 ? " AM" : " PM"); }
function head(kick, h) { return '<div class="ph">' + (kick ? '<p class="kick">' + kick + "</p>" : "") + h + "</div>"; }

function card(v, i) {
  return '<a href="#" class="card" data-sv="' + i + '" style="--i:' + i + '"><i class="ico">' + svg(v[2]) + '</i><span class="ct">' + t("v" + i, v[0], "strong") + t("d" + i, v[1], "span", "cd") + "</span>" + (v[3] ? t("p" + i, v[3], "span", "price") : "") + '<span class="more" aria-hidden="true">' + (S.act === "order" ? "Add" : "More") + "</span></a>";
}
function steps() {
  return '<section class="how rv">' + t("hh", "How it works", "h2") + "<ol>" + D.steps[S.act].map(function (r, i) { return '<li style="--i:' + i + '"><b class="n">' + (i + 1) + "</b><div>" + t("q" + S.act + i, r[0], "strong") + t("r" + S.act + i, r[1], "span") + "</div></li>"; }).join("") + "</ol></section>";
}
function photos() {
  return '<section class="gal rv">' + t("gh", food() ? "Fresh today" : "Recent work", "h2") + '<div class="shots">' + [2, 3, 1].map(function (n) { return '<a href="#" data-pic="' + n + '" aria-label="Open photo ' + n + '">' + pic(n) + "</a>"; }).join("") + "</div></section>";
}
function hours() {
  var now = new Date(), o = hoursOf(now.getDay()), open = o && now.getHours() >= o[0] && now.getHours() < o[1];
  return '<section class="hrs rv"><div>' + t("oh", "Hours", "h2") + '<p class="now ' + (open ? "yes" : "") + '"><i></i>' + (open ? "Open now" : "Closed right now") + '</p><p class="ad">' + t("ad", "123 Main Street") + "<br><span data-n=town>" + esc(town()) + '</span></p></div><dl>' +
    [1, 2, 3, 4, 5, 6, 0].map(function (d) { var h = hoursOf(d); return '<div class="' + (d === now.getDay() ? "today" : "") + '"><dt>' + DAYS[d] + "</dt><dd>" + (h ? hr(h[0]) + " to " + hr(h[1]) : "Closed") + "</dd></div>"; }).join("") + "</dl></section>";
}
function faq() {
  return '<section class="faq rv">' + t("fh", "Good questions", "h2") + "<div>" + D.faq[S.act].map(function (r, i) {
    var q = t("fq" + S.act + i, r[0]), a = t("fa" + S.act + i, r[1], "p");
    return S.edit ? '<div class="qa open"><b>' + q + "</b>" + a + "</div>" : '<details class="qa"><summary>' + q + "<i></i></summary>" + a + "</details>";
  }).join("") + "</div></section>";
}
function band() { return '<section class="band rv"><div>' + t("bh", S.act !== "order" ? "Ready when you are." : food() ? "Hungry yet?" : "See something you like?", "h2") + "<p>" + '<span data-n=name>' + esc(name()) + "</span>, <span data-n=town>" + esc(town()) + "</span></p></div>" + cta() + "</section>"; }

var pages = {
  home: function () {
    return '<section class="hero"><div class="txt"><p class="kick"><span data-n=label>' + esc(T.label) + '</span> in <span data-n=town>' + esc(town()) + "</span></p>" + t("h", T.h, "h1") + t("s", T.s, "p", "sub") + '<p class="btns">' + cta() + '<a href="#" class="ghost" data-go="services">' + (!shop() ? "What we do" : food() ? "See the menu" : "Look around") + '</a></p></div><div class="pic">' + pic(1) + "</div></section>" +
      '<section class="serv rv">' + t("sh", listed(), "h2") + '<div class="cards">' + T.sv.map(card).join("") + "</div></section>" +
      (S.x.photos ? photos() : "") + steps() + (S.x.hours ? hours() : "") + (S.x.faq ? faq() : "") + band();
  },
  services: function () {
    return head("", t("sh", listed(), "h1")) + '<section class="list">' + T.sv.map(function (v, i) {
      return '<div class="row' + (i === S.pick ? " on" : "") + '" style="--i:' + i + '" data-row="' + i + '"><div class="pic">' + pic(i % 3 + 1) + "</div><div>" + t("v" + i, v[0], "h2") + t("d" + i, v[1], "p") + (v[3] ? t("p" + i, v[3], "p", "price") : "") + '<a href="#" class="cta" data-ask="' + i + '">' + (S.act === "order" ? "Add to order" : S.act === "book" ? "Book this" : "Ask about this") + "</a></div></div>";
    }).join("") + "</section>" + band();
  },
  about: function () {
    return head("", '<h1>About <span data-n=name>' + esc(name()) + "</span></h1>") + '<section class="ab"><div class="pic">' + pic(2) + "</div><div>" + t("a1", "We’re right here in {town}, and most of our customers are neighbors.", "p", "lead") + t("a2", "This is the spot for your story: how you got started, who does the work and what you won’t cut corners on. People read it before they call.", "p") + cta() + "</div></section>" + steps() + band();
  },
  contact: function () {
    return head("", t("c" + S.act, { call: "Call, or leave a message.", book: "Pick a time.", quote: "Tell us what you need.", order: "Your order." }[S.act], "h1")) + '<section class="con"><form novalidate>' + forms[S.act]() + "</form>" + '<aside><p class="big"><a href="#" data-call>' + svg("phone") + "(760) 555-0123</a></p><p><span data-n=name>" + esc(name()) + '</span><br>123 Main Street<br><span data-n=town>' + esc(town()) + "</span></p></aside></section>" + (S.x.hours ? hours() : "");
  }
};
function sel(label) { return "<fieldset><legend>" + label + '</legend><div class="chips">' + T.sv.map(function (v, i) { return '<label><input type="radio" name="sv" value="' + i + '"' + (i === S.pick ? " checked" : "") + "><span>" + esc(w("v" + i, v[0])) + "</span></label>"; }).join("") + "</div></fieldset>"; }
function who(k) { return '<label class="fld">Name<input name="n" autocomplete="off" maxlength="40" placeholder="Try it with any name"></label>' + (k ? '<label class="fld">' + k + '<textarea name="m" rows="3" maxlength="300"></textarea></label>' : "") + '<button class="cta" type="submit">' + { call: "Send message", book: "Book it", quote: "Send it", order: "Place order" }[S.act] + "</button>"; }
function openDays() { var a = [], d = new Date(); while (a.length < 5) { d.setDate(d.getDate() + 1); if (hoursOf(d.getDay())) a.push(new Date(d)); } return a; }
var TIMES = ["9:00 AM", "10:30 AM", "1:00 PM", "3:30 PM"];
function dayName(d) { return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
var forms = {
  call: function () { return who("What’s going on?"); },
  quote: function () { return sel("What do you need?") + who("Anything we should know?"); },
  book: function () {
    return sel("What for?") + '<fieldset><legend>Day</legend><div class="chips days">' + openDays().map(function (d, i) { return '<label><input type="radio" name="d" value="' + i + '"' + (i === slot.d ? " checked" : "") + "><span>" + dayName(d).replace(", ", "<br>") + "</span></label>"; }).join("") + '</div></fieldset><fieldset><legend>Time</legend><div class="chips times">' + TIMES.map(function (x, i) { return '<label><input type="radio" name="t" value="' + i + '"' + (i === slot.t ? " checked" : "") + "><span>" + x + "</span></label>"; }).join("") + "</div></fieldset>" + who();
  },
  order: function () {
    return '<ul class="cart">' + T.sv.map(function (v, i) { return "<li><span>" + esc(w("v" + i, v[0])) + (v[3] ? " <em>" + esc(w("p" + i, v[3])) + "</em>" : "") + '</span><button type="button" data-less="' + i + '" aria-label="One less ' + esc(v[0]) + '">&minus;</button><output data-q="' + i + '">' + (cart[i] || 0) + '</output><button type="button" data-plus="' + i + '" aria-label="One more ' + esc(v[0]) + '">+</button></li>'; }).join("") + '</ul><p class="tot" data-tot></p>' + who();
  }
};
function total() {
  var n = 0, sum = 0, priced = true; T.sv.forEach(function (v, i) { var q = cart[i] || 0, p = parseFloat(String(w("p" + i, v[3] || "")).replace(/[^0-9.]/g, "")); n += q; if (q && !(p > 0)) priced = false; sum += q * (p || 0); });
  return { n: n, text: n ? n + (n === 1 ? " item" : " items") + (priced ? ", $" + (sum % 1 ? sum.toFixed(2) : sum) : "") : "Tap + to add something." };
}

/* ---- the frame around it ---- */
var CSS = '*{box-sizing:border-box;min-width:0}:host{display:block;overflow:hidden;position:relative;background:#fff}.vp{position:relative;isolation:isolate;overflow:hidden;transform-origin:0 0;container:v/inline-size;font:16px/1.55 "Aptos","Segoe UI",system-ui,-apple-system,sans-serif;color:#1a2230;--bg:#fff;--tx:#1a2230;--mu:#4d5868;--ln:#e2e6ec;--cd:#fff;--r:12px;--hf:inherit;--hw:750;background:var(--bg)}.scroll{position:absolute;inset:0;overflow:auto;outline:0;scrollbar-width:thin}.site{min-height:100%;display:flex;flex-direction:column;background:var(--bg);color:var(--tx);transition:background-color .45s,color .45s}.main{flex:1}h1,h2,p,ol,ul,dl,dd,fieldset{margin:0;padding:0;border:0}ol,ul{list-style:none}a{color:inherit;text-decoration:none}button,input,textarea{font:inherit;color:inherit}h1,h2{font-family:var(--hf);font-weight:var(--hw);line-height:1.08;letter-spacing:-.02em;text-wrap:balance}h1{font-size:clamp(34px,5.6cqi,60px)}h2{font-size:clamp(25px,3.2cqi,36px)}:is(a,button,input,textarea,summary,[contenteditable]):focus-visible{outline:3px solid var(--ink);outline-offset:3px;border-radius:4px}.ic{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}img{display:block;width:100%;height:100%;object-fit:cover}.offer{background:var(--a);color:var(--ona);text-align:center;padding:9px 16px;font-weight:650;font-size:15px;transition:background-color .45s}header{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:26px;padding:13px clamp(18px,4cqi,48px);background:color-mix(in srgb,var(--bg) 94%,transparent);border-bottom:1px solid var(--ln);transition:background-color .45s}.logo{display:flex;align-items:center;gap:11px;margin-right:auto;font-family:var(--hf);font-weight:var(--hw);font-size:20px;line-height:1.15}.logo i{display:grid;place-items:center;width:38px;height:38px;border-radius:calc(var(--r)*.8);background:var(--c);color:#fff;flex:none;transition:background-color .45s}.logo b{font-weight:inherit;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}nav{display:flex;gap:24px}nav a{position:relative;padding:8px 0;font-weight:600;font-size:15.5px;white-space:nowrap}nav a::after{content:"";position:absolute;left:0;right:0;bottom:3px;height:2px;background:var(--ink);transform:scaleX(0);transform-origin:0 0;transition:transform .25s}nav a:is(:hover,[aria-current])::after{transform:none}.cta{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 24px;border:0;border-radius:var(--r);background:var(--c);color:#fff;font-weight:700;cursor:pointer;white-space:nowrap;transition:background-color .3s,transform .2s,box-shadow .2s}.cta:hover{background:var(--deep);box-shadow:0 10px 24px color-mix(in srgb,var(--c) 40%,transparent)}.cta.sm{min-height:44px;padding:0 18px;font-size:15.5px}.ghost{display:inline-flex;align-items:center;min-height:50px;padding:0 20px;border-radius:var(--r);border:1.5px solid currentColor;font-weight:650;transition:background-color .25s,color .25s}.ghost:hover{background:var(--soft)}.burger{display:none;width:46px;height:46px;border:0;background:none;border-radius:10px;cursor:pointer;position:relative}.burger i{position:absolute;left:12px;right:12px;height:2.5px;background:currentColor;border-radius:2px;transition:transform .25s,top .25s}.burger i:first-child{top:18px}.burger i:last-child{top:26px}.menu .burger i:first-child{top:22px;transform:rotate(45deg)}.menu .burger i:last-child{top:22px;transform:rotate(-45deg)}section{padding:clamp(34px,5.4cqi,64px) clamp(18px,4cqi,48px)}.kick{font-weight:700;color:var(--ink);font-size:16px}.hero{display:grid;grid-template-columns:1fr 1.08fr;gap:clamp(22px,4cqi,52px);align-items:center;position:relative}.hero .txt{display:grid;gap:18px;justify-items:start;position:relative;z-index:1}.sub{font-size:clamp(17px,1.9cqi,20px);color:var(--mu);max-width:34em}.btns{display:flex;flex-wrap:wrap;gap:12px;padding-top:4px}.hero .pic{height:clamp(230px,38cqi,430px);border-radius:calc(var(--r)*1.4);overflow:hidden;background:var(--soft)}.serv>h2,.gal>h2,.how>h2{margin-bottom:22px}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.card{display:flex;flex-direction:column;gap:12px;padding:20px;border-radius:var(--r);background:var(--cd);border:1px solid var(--ln);position:relative;overflow:hidden;transition:transform .25s,box-shadow .25s,border-color .25s,background-color .45s}.card .ct{display:grid;gap:5px;align-content:start;flex:1}.card strong{font-size:18px;line-height:1.25}.cd{color:var(--mu);font-size:15.5px;line-height:1.45}.ico{display:grid;place-items:center;width:46px;height:46px;border-radius:calc(var(--r)*.9);background:var(--soft);color:var(--ink);transition:background-color .3s,color .3s,transform .3s}.card:hover .ico{background:var(--c);color:#fff}.card:hover{border-color:var(--c);box-shadow:0 14px 34px rgba(20,30,50,.13)}.more{font-weight:700;color:var(--ink);font-size:15px}.price{font-weight:750;color:var(--ink);font-size:17px}.shots{display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:12px}.shots a{height:clamp(170px,23cqi,250px);border-radius:var(--r);overflow:hidden;background:var(--soft)}.shots img,.row img{transition:transform .5s}.shots a:hover img,.row:hover img{transform:scale(1.05)}.how{background:var(--soft);transition:background-color .45s}.how ol{display:grid;grid-template-columns:repeat(3,1fr);gap:26px}.how li{display:flex;gap:14px}.how .n{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;background:var(--c);color:#fff;transition:background-color .45s}.how strong{display:block;font-size:18px;line-height:1.3;padding-top:5px}.how span{color:var(--mu)}.hrs{display:grid;grid-template-columns:1fr 1.3fr;gap:36px}.hrs dl{display:grid}.hrs dl div{display:flex;justify-content:space-between;padding:8px 12px;border-bottom:1px solid var(--ln)}.hrs .today{background:var(--soft);font-weight:750;border-radius:8px;border-color:transparent}.now{display:flex;align-items:center;gap:9px;font-weight:700;margin:14px 0 10px}.now i{width:11px;height:11px;border-radius:50%;background:#a33}.now.yes i{background:#1d9a55}.ad{color:var(--mu)}.faq{display:grid;grid-template-columns:1fr 1.7fr;gap:30px}.qa{border-bottom:1px solid var(--ln);padding:4px 0}.qa summary,.qa>b{display:flex;justify-content:space-between;gap:16px;padding:13px 0;font-weight:700;font-size:17px;cursor:pointer;list-style:none}.qa summary::-webkit-details-marker{display:none}.qa summary i{position:relative;width:14px;height:14px;flex:none;margin-top:7px}.qa summary i::before,.qa summary i::after{content:"";position:absolute;inset:6px 0;background:var(--ink);transition:transform .25s}.qa summary i::after{transform:rotate(90deg)}.qa[open] summary i::after{transform:none}.qa p{color:var(--mu);padding:0 0 14px}.band{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px;background:var(--c);color:#fff;transition:background-color .45s}.band p{opacity:.92;margin-top:6px}.band .cta{background:var(--a);color:var(--ona)}.band .cta:hover{background:#fff;color:#14181f}footer{display:flex;flex-wrap:wrap;gap:6px 26px;padding:20px clamp(18px,4cqi,48px);font-size:15px;color:var(--mu)}footer b{color:var(--tx);margin-right:auto}.ph{padding:clamp(30px,5cqi,56px) clamp(18px,4cqi,48px) 0}.list{display:grid;gap:18px}.row{display:grid;grid-template-columns:260px 1fr;gap:26px;align-items:center;padding:14px;border-radius:calc(var(--r)*1.2);border:1px solid var(--ln);background:var(--cd)}.row.on{border-color:var(--c);box-shadow:0 0 0 2px var(--c)}.row .pic{height:170px;border-radius:var(--r);overflow:hidden;background:var(--soft)}.row>div:last-child{display:grid;gap:9px;justify-items:start}.row h2{font-size:25px}.row p:not(.price){color:var(--mu)}.ab{display:grid;grid-template-columns:1fr 1.1fr;gap:40px;align-items:center}.ab .pic{height:330px;border-radius:calc(var(--r)*1.4);overflow:hidden}.ab>div:last-child{display:grid;gap:16px;justify-items:start}.lead{font-size:20px;font-weight:600}.con{display:grid;grid-template-columns:1.7fr 1fr;gap:36px}.con form{display:grid;gap:20px;justify-items:start;align-content:start}.con form>*{width:100%}.con form>.cta{width:auto}legend,.fld{font-weight:700}legend{margin-bottom:9px}.fld{display:grid;gap:7px}.fld :is(input,textarea){width:100%;padding:12px 14px;border:1.5px solid #8b95a5;border-radius:calc(var(--r)*.7);background:var(--cd);font-weight:400;resize:vertical}.chips{display:flex;flex-wrap:wrap;gap:9px}.chips label{position:relative;cursor:pointer}.chips input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}.chips span{display:grid;place-items:center;text-align:center;min-height:46px;padding:7px 15px;border:1.5px solid #8b95a5;border-radius:calc(var(--r)*.8);line-height:1.25;font-weight:600;transition:background-color .2s,color .2s,transform .2s}.chips label:hover span{border-color:var(--c)}.chips input:checked+span{background:var(--c);border-color:var(--c);color:#fff}.chips input:focus-visible+span{outline:3px solid var(--ink);outline-offset:3px}.con aside{padding:22px;border-radius:var(--r);background:var(--soft);align-self:start;display:grid;gap:10px}.big{font-size:20px;font-weight:750}.big a{display:flex;gap:10px;align-items:center}.err{color:#b3261e;font-weight:700}.cart li{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--ln)}.cart span{flex:1;font-weight:650}.cart em{font-style:normal;color:var(--mu);font-weight:500;margin-left:6px}.cart button{width:44px;height:44px;border:1.5px solid #8b95a5;border-radius:50%;background:none;font-size:21px;line-height:1;cursor:pointer}.cart button:hover{background:var(--c);border-color:var(--c);color:#fff}.cart output{width:26px;text-align:center;font-weight:750}.tot{font-weight:750;font-size:18px}.ok{display:grid;gap:14px;justify-items:start;padding:26px;border-radius:var(--r);background:var(--soft)}.ok>i{display:grid;place-items:center;width:58px;height:58px;border-radius:50%;background:var(--c);color:#fff}.stick{display:none;position:absolute;left:0;right:0;bottom:0;z-index:6;gap:8px;padding:9px 12px;background:var(--bg);border-top:1px solid var(--ln);color:var(--tx)}.stick a{flex:1;min-height:46px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700;border-radius:var(--r)}.stick a:first-child{border:1.5px solid currentColor}.stick .cta{flex:1.5;padding:0 10px}.veil{position:absolute;inset:0;z-index:20;background:rgba(10,14,22,.66);display:grid;place-items:center;padding:20px}.veil[hidden],.old[hidden]{display:none}.pop{background:var(--bg);color:var(--tx);border-radius:18px;padding:24px;max-width:560px;display:grid;gap:12px;justify-items:center;text-align:center}.pop>b{font-size:25px}.pop .big{width:min(480px,70cqi);height:min(320px,46cqi);border-radius:10px;overflow:hidden}.ring{display:grid;place-items:center;width:62px;height:62px;border-radius:50%;background:#1d9a55;color:#fff}.ed [data-k]{outline:2px dashed color-mix(in srgb,var(--ink) 60%,transparent);outline-offset:3px;border-radius:3px;cursor:text;min-width:1em}.ed [data-k]:hover{background:color-mix(in srgb,var(--a) 35%,transparent)}.ed [data-k]:focus{outline:3px solid var(--a);background:var(--bg);color:var(--tx)}.ed .cta [data-k]{outline-color:#fff}.ed .cards{gap:18px}.look-bold{--r:0px;--hf:"Barlow Condensed","Arial Narrow",Impact,sans-serif;--hw:700;--tx:#14171c}.look-bold :is(h1,h2){text-transform:uppercase;letter-spacing:-.005em;line-height:.98}.look-bold h1{font-size:clamp(46px,8.6cqi,92px)}.look-bold h2{font-size:clamp(32px,4.4cqi,48px)}.look-bold .logo{font-size:24px;text-transform:uppercase}.look-bold .hero{grid-template-columns:1fr;min-height:clamp(380px,48cqi,520px);color:#fff;align-items:end;isolation:isolate}.look-bold .hero .pic{position:absolute;inset:0;height:auto;border-radius:0;z-index:-1}.look-bold .hero .pic::after{content:"";position:absolute;inset:0;background:linear-gradient(75deg,var(--deep) 8%,color-mix(in srgb,var(--c) 72%,transparent) 48%,color-mix(in srgb,var(--c) 12%,transparent));transition:background .45s}.look-bold .hero .txt{max-width:min(720px,76cqi)}.look-bold .hero :is(.kick,.sub){color:#fff}.look-bold .hero .cta{background:var(--a);color:var(--ona)}.look-bold .hero .cta:hover{background:#fff;color:#14171c}.look-bold .hero .ghost:hover{background:#fff;color:#14171c}.look-bold .cards{gap:0}.look-bold .card{background:var(--c);color:#fff;border:0;min-height:215px}.look-bold .card:nth-child(even){background:var(--deep)}.look-bold .card :is(.cd,.more,.price){color:#fff}.look-bold .card strong{font-family:var(--hf);text-transform:uppercase;font-size:26px;line-height:1.02}.look-bold .ico{background:none;color:var(--a);width:34px;height:34px}.look-bold .card:hover .ico{background:none;color:var(--a)}.look-bold .shots{gap:4px}.look-bold .how .n{border-radius:0;font-family:var(--hf);font-size:22px}.look-classic{--r:3px;--hf:"Fraunces",Georgia,"Times New Roman",serif;--hw:560;--ln:#d9dcd8;--tx:#20242a}.look-classic h1{font-size:clamp(35px,6cqi,64px)}.look-classic .hero{grid-template-columns:1fr;padding-top:clamp(28px,4.4cqi,52px);gap:30px}.look-classic .hero .txt{justify-items:center;text-align:center;justify-self:center;max-width:760px}.look-classic .btns{justify-content:center}.look-classic .hero .pic{height:clamp(210px,38cqi,430px)}.look-classic .serv{text-align:center}.look-classic .cards{grid-template-columns:1fr 1fr;gap:0 44px;text-align:left}.look-classic .card{flex-direction:row;align-items:center;border:0;border-bottom:1px solid var(--ln);border-radius:0;padding:18px 6px;background:none}.look-classic .card:hover{box-shadow:none;background:var(--soft)}.look-classic .card .more{display:none}.look-classic .card strong{font-family:var(--hf);font-weight:560;font-size:21px}.look-classic .ico{border-radius:50%}.look-classic .band{justify-content:center;text-align:center;flex-direction:column}.look-friendly{--r:20px;--hf:"Nunito","Trebuchet MS",sans-serif;--hw:850;--cd:#fff}.look-friendly .site,.look-friendly.site{background:var(--soft)}.look-friendly header{background:var(--soft);border:0}.look-friendly .cta,.look-friendly .ghost{border-radius:99px}.look-friendly h1{font-size:clamp(35px,5.6cqi,62px)}.look-friendly .hero .pic{border-radius:46% 54% 58% 42%/52% 46% 54% 48%;height:clamp(250px,40cqi,450px);border:10px solid #fff;box-shadow:0 20px 50px color-mix(in srgb,var(--c) 26%,transparent)}.look-friendly .card{border:0;align-items:center;text-align:center;box-shadow:0 6px 20px color-mix(in srgb,var(--c) 11%,transparent)}.look-friendly .ico{border-radius:50%;width:62px;height:62px;background:var(--a);color:var(--ona)}.look-friendly .how{background:#fff}.look-friendly .band{margin:0 clamp(12px,3cqi,36px) 26px;border-radius:28px}.look-friendly :is(.row,.con aside){border:0;background:#fff}.look-friendly .hrs .today,.look-friendly .ok{background:#fff}.look-night{--bg:#10141b;--tx:#f3f6fa;--mu:#b4bfce;--ln:#2b3442;--cd:#181e28;--r:14px;--hf:"Sora","Segoe UI",sans-serif;--hw:650;color:#f3f6fa}.look-night h1{font-size:clamp(33px,5.2cqi,57px)}.look-night .hero{grid-template-columns:1fr;min-height:clamp(420px,46cqi,520px);isolation:isolate;overflow:hidden}.look-night .hero .txt{max-width:min(500px,84cqi)}.look-night .sub{max-width:23em}.look-night .hero .pic{position:absolute;inset:0 0 0 34%;height:auto;border-radius:0;z-index:-1;background:none;-webkit-mask:linear-gradient(90deg,transparent,#000 55%);mask:linear-gradient(90deg,transparent,#000 55%)}.look-night .cta{background:var(--a);color:var(--ona)}.look-night .cta:hover{background:#fff;color:#14181f;box-shadow:0 0 0 5px color-mix(in srgb,var(--a) 30%,transparent)}.look-night .card:hover{border-color:var(--a);box-shadow:0 0 34px color-mix(in srgb,var(--c) 55%,transparent)}.look-night .how{background:#151b25}.look-night .band{background:linear-gradient(100deg,var(--c),var(--deep))}.look-night .err{color:#ffb4ab}.look-night .card:hover .ico{background:var(--a);color:var(--ona)}@container v (max-width:700px){.vp *{scroll-margin-top:70px}h1{font-size:36px}nav{display:none;position:absolute;left:0;right:0;top:100%;flex-direction:column;gap:0;background:var(--bg);border-bottom:1px solid var(--ln);padding:6px 18px 14px;box-shadow:0 20px 30px rgba(10,20,40,.16)}.menu nav{display:flex}nav a{padding:13px 0;font-size:17px}nav a::after{display:none}.burger{display:block}header{gap:8px;padding:9px 8px 9px 16px}header .cta{display:none}.logo{font-size:18px}.hero,.hrs,.faq,.ab,.con{grid-template-columns:1fr;gap:22px}.cards,.how ol,.look-classic .cards{grid-template-columns:1fr;gap:12px}.look-bold .cards{gap:0}.card{flex-direction:row;align-items:center;padding:15px}.look-friendly .card{text-align:left}.card .more{display:none}.look-bold .card{min-height:0}.look-friendly .ico{width:50px;height:50px;flex:none}.ico{flex:none}.shots{grid-template-columns:1fr 1fr}.shots a:first-child{grid-column:1/-1;height:200px}.shots a{height:130px}.row{grid-template-columns:1fr;gap:14px}.ab .pic{height:220px}.look-bold .hero{min-height:430px}.look-bold .hero .txt{max-width:none}.look-bold .hero .pic::after{background:linear-gradient(0deg,var(--deep) 12%,color-mix(in srgb,var(--c) 70%,transparent) 60%,color-mix(in srgb,var(--c) 18%,transparent))}.look-night .hero{min-height:470px;align-items:end}.look-night .hero .pic{inset:0 0 38%;-webkit-mask:linear-gradient(0deg,transparent,#000 60%);mask:linear-gradient(0deg,transparent,#000 60%)}.look-friendly .hero .pic{width:min(300px,86%);height:250px;justify-self:center}.look-clean .hero .pic,.look-friendly .hero .pic{order:-1}.look-clean .hero .pic{height:210px}.stick{display:flex}footer{padding-bottom:86px}.look-friendly .stick a{border-radius:99px}}.old{position:absolute;inset:0;z-index:10;background:#c9d2c0;color:#000;overflow:hidden;clip-path:inset(0 calc(100% - var(--cut,50%)) 0 0);font:13px/1.35 "Times New Roman",Times,serif}.o{width:760px;padding:14px}.o p{margin:0 0 10px}.o u{color:#00c}.o1{font-size:23px;font-weight:700;color:#900;text-align:center}.o2{text-align:center;background:#ff9;border:2px outset #cc8;padding:4px}.o table{border-collapse:separate;border-spacing:8px;margin-top:12px}.o td{vertical-align:top}.o3{width:130px;background:#9fb3c8;border:3px ridge #789;padding:8px}.o4{color:#c00;font-weight:700;font-size:19px;background:repeating-linear-gradient(135deg,#fc0 0 12px,#222 12px 24px);padding:8px;width:max-content;-webkit-text-stroke:3px #fff;paint-order:stroke fill}.o5{font-size:10px}.vp:not(.mo) *{animation:none!important}.vp:not(.mo) :is(.cta,.card,.ico,img,nav a::after,.burger i,.qa summary i::after,.chips span){transition-property:background-color,color,border-color!important}.mo .cta:hover,.mo .chips label:hover span{transform:translateY(-2px)}.mo .card:hover{transform:translateY(-6px)}.mo .card:hover .ico{transform:rotate(-8deg) scale(1.1)}@keyframes up{from{opacity:0;transform:translateY(26px)}}@keyframes zoom{from{transform:scale(1.12)}}@keyframes pulse{0%,100%{box-shadow:0 0 0 0 rgba(29,154,85,.6)}50%{box-shadow:0 0 0 16px rgba(29,154,85,0)}}@keyframes nw{from{box-shadow:inset 0 0 0 5px var(--a)}}.mo .hero .txt>*{animation:up .6s cubic-bezier(.2,.8,.2,1) backwards}.mo .hero .txt>:nth-child(2){animation-delay:.07s}.mo .hero .txt>:nth-child(3){animation-delay:.14s}.mo .hero .txt>:nth-child(4){animation-delay:.21s}.mo .hero img{animation:zoom 1.4s cubic-bezier(.2,.8,.2,1)}.mo .in :is(.card,.shots a,.how li,.qa,dl div){animation:up .55s cubic-bezier(.2,.8,.2,1) backwards;animation-delay:calc(var(--i,0)*70ms)}.mo .row,.mo .pop,.mo .ok{animation:up .45s cubic-bezier(.2,.8,.2,1) backwards;animation-delay:calc(var(--i,0)*70ms)}.mo .ring{animation:pulse 1.3s 4}.new{animation:nw 1.2s}';
var root = box.attachShadow({ mode: "open" });
root.innerHTML = "<style>" + CSS + '</style><div class="vp" id="vp"><div class="scroll" id="sc" tabindex="-1"><div class="site" id="site"></div></div><div class="stick"></div><div class="veil" id="veil" hidden></div><div class="old" id="old" hidden aria-hidden="true"></div></div>';
var vp = root.getElementById("vp"), sc = root.getElementById("sc"), site = root.getElementById("site"), veil = root.getElementById("veil"), old = root.getElementById("old"), stick = root.querySelector(".stick"), frame = $("demo-frame"), stage = $("demo-stage"), note = $("demo-note");

function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
function lum(h) { var a = rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }
function ratio(a, b) { a = lum(a); b = lum(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }
function mix(a, b, p) { a = rgb(a); b = rgb(b); return "#" + a.map(function (v, i) { return ("0" + Math.round(v * (1 - p) + b[i] * p).toString(16)).slice(-2); }).join(""); }
function toward(c, bg, need, end) { var i = 0; while (ratio(c, bg) < need && i++ < 24) c = mix(c, end, .08); return c; }
function paint() {
  var own = S.own && S.color === "own", c = own ? S.own : D.colors[S.color][1], a = own ? mix(S.own, "#ffffff", .55) : D.colors[S.color][2], night = S.look === "night";
  var solid = toward(c, "#ffffff", 4.6, "#000000"), v = {
    c: solid, on: "#ffffff", a: a, ona: ratio(a, "#14181f") > 4.5 ? "#14181f" : "#ffffff",
    ink: night ? toward(a, "#10141b", 4.6, "#ffffff") : toward(c, mix(c, "#ffffff", .9), 4.6, "#000000"),
    soft: night ? mix("#10141b", c, .22) : mix(c, "#ffffff", .9), deep: mix(solid, "#000000", .45)
  };
  for (var k in v) vp.style.setProperty("--" + k, v[k]);
  stage.style.setProperty("--glow", c);
}
function size() {
  var W = stage.clientWidth, phone = S.view === "phone", big = innerWidth > 900, fit = big ? 640 : Math.max(430, Math.min(560, innerHeight * .64));
  var w = phone ? Math.min(W - 16, 376) : W - 2, v = phone ? w : Math.max(980, w), s = w / v, h = phone ? fit : big ? 640 : Math.max(300, 620 * s);
  frame.className = "demo-frame " + S.view; frame.style.width = w + (phone ? 16 : 2) + "px";
  box.style.height = h + "px"; vp.style.width = v + "px"; vp.style.height = h / s + "px"; vp.style.transform = s === 1 ? "none" : "scale(" + s + ")";
}

/* ---- drawing ---- */
function draw(how) {
  site.className = "site look-" + S.look + (S.edit ? " ed" : "") + (S.move ? " mo" : ""); vp.className = "vp look-" + S.look + (S.move ? " mo" : "");
  var nav = [["home", "Home"], ["services", !shop() ? "Services" : food() ? "Menu" : "Shop"], ["about", "About"], ["contact", S.act === "order" ? "Order" : "Contact"]].map(function (r) { return '<a href="#" data-go="' + r[0] + '"' + (S.page === r[0] ? ' aria-current="page"' : "") + ">" + r[1] + "</a>"; }).join("");
  site.innerHTML = (S.x.offer ? '<p class="offer">' + t("of", S.act === "order" ? "This week only: buy two, get the third free." : "New here? $20 off your first visit this month.") + "</p>" : "") +
    '<header><a href="#" class="logo" data-go="home"><i>' + svg(T.sv[0][2]) + '</i><b data-n="name">' + esc(name()) + '</b></a><nav aria-label="Sample site">' + nav + "</nav>" + cta("sm") + '<button class="burger" type="button" aria-expanded="false" aria-label="Sample site menu"><i></i><i></i></button></header><div class="main">' + pages[S.page]() + '</div><footer><b data-n="name">' + esc(name()) + "</b><span>(760) 555-0123</span><span><span data-n=town>" + esc(town()) + "</span>, California</span></footer>";
  stick.innerHTML = (S.act === "call" ? '<a href="#" data-go="contact">Message</a>' : '<a href="#" data-call>' + svg("phone") + "Call</a>") + cta();
  if (S.edit) [].forEach.call(root.querySelectorAll("#site [data-k]"), function (e) { e.setAttribute("contenteditable", "plaintext-only"); if (e.contentEditable !== "plaintext-only") e.setAttribute("contenteditable", "true"); e.setAttribute("role", "textbox"); e.setAttribute("aria-label", "Edit: " + e.textContent.slice(0, 40)); e.spellcheck = true; });
  if (how === "page") sc.scrollTop = 0;
  if (how) enter();
  watch(); if (S.page === "contact" && S.act === "order") tally();
  $("demo-url").textContent = slug() + ".com"; $("demo-tag").hidden = !!S.name.trim();
  if (S.old) drawOld();
}
function enter() { if (S.move && site.animate) site.animate([{ opacity: .15, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" }); }
var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { root: sc, threshold: .12 }) : null;
function watch() { if (io) io.disconnect(); [].forEach.call(site.querySelectorAll(".rv"), function (e) { if (io && S.move) io.observe(e); else e.classList.add("in"); }); }
function sync() { [["name", name()], ["town", town()], ["label", T.label]].forEach(function (r) { [].forEach.call(root.querySelectorAll('[data-n="' + r[0] + '"]'), function (e) { e.textContent = r[1]; }); }); $("demo-url").textContent = slug() + ".com"; $("demo-tag").hidden = !!S.name.trim(); box.setAttribute("aria-label", "Sample website for " + name()); }
function tally() { var x = total(), e = site.querySelector("[data-tot]"); if (e) e.textContent = x.text; T.sv.forEach(function (v, i) { var o = site.querySelector('[data-q="' + i + '"]'); if (o) o.textContent = cart[i] || 0; }); }
function go(p) { S.page = p; shut(); draw("page"); }
function row(i) { S.pick = i; go("services"); var r = site.querySelector('[data-row="' + i + '"]'); if (r) sc.scrollTop = Math.max(0, r.offsetTop - 90); }

/* ---- pop-ups inside the sample ---- */
var back = null;
function pop(html) { back = root.activeElement; veil.innerHTML = '<div class="pop" role="dialog" aria-label="Sample site message">' + html + "</div>"; veil.hidden = false; var b = veil.querySelector("button"); if (b) b.focus({ preventScroll: true }); }
function shut() { if (veil.hidden) return; veil.hidden = true; veil.innerHTML = ""; if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; }
function call() { pop("<i class=ring>" + svg("phone") + "</i><b>(760) 555-0123</b><p>On your real site, one tap here calls you.</p><button type=button class=cta data-x>Got it</button>"); }
function photo(n) { pop('<div class="big">' + pic(n, "Sample photo") + "</div><p>Yours will show your own photos.</p><button type=button class=cta data-x>Close</button>"); }
var timer;
function ping(title, body) {
  $("demo-ping-t").textContent = title; $("demo-ping-b").textContent = body; var p = $("demo-ping"); p.hidden = false; p.classList.remove("go"); void p.offsetWidth; p.classList.add("go");
  clearTimeout(timer); timer = setTimeout(function () { p.hidden = true; }, 12000);
}
function act() { if (S.act === "call") call(); else go("contact"); }
function send(f) {
  var n = (f.elements.n.value.trim() || "Sample customer"), sv = w("v" + S.pick, T.sv[S.pick][0]), msg = f.elements.m ? f.elements.m.value.trim() : "", done, body, title;
  if (S.act === "book") {
    if (slot.t < 0) { say(f, "Pick a time first."); return; }
    var when = dayName(openDays()[slot.d]) + " at " + TIMES[slot.t]; done = "You’re booked for " + when + "."; title = "New booking"; body = n + ", " + sv + ", " + when;
  } else if (S.act === "order") {
    var x = total(); if (!x.n) { say(f, "Add something first."); return; }
    done = "Order in. We’ll have it ready."; title = "New order"; body = n + ": " + T.sv.map(function (v, i) { return cart[i] ? cart[i] + " " + w("v" + i, v[0]) : ""; }).filter(Boolean).join(", "); cart = {};
  } else if (S.act === "quote") { done = "Got it. We’ll get back to you with a price."; title = "New request"; body = n + " wants a price for " + sv + (msg ? ": “" + msg + "”" : ""); }
  else { done = "Thanks. We’ll call you back."; title = "New message"; body = n + (msg ? ": “" + msg + "”" : " wants a call back"); }
  f.innerHTML = '<div class="ok" role="status"><i>' + svg("spark") + "</i><h2>" + esc(done) + "</h2><p>That’s what your customer sees. This is a sample, so nothing was sent.</p><button type=button class=cta data-go=home>Back to the home page</button></div>";
  sc.scrollTop = 0; f.querySelector("button").focus({ preventScroll: true }); ping(title, body);
}
function say(f, m) { var e = f.querySelector(".err"); if (!e) { e = document.createElement("p"); e.className = "err"; e.setAttribute("role", "alert"); f.appendChild(e); } e.textContent = ""; e.textContent = m; }

root.addEventListener("click", function (ev) {
  var e = ev.target.closest("a,button"); if (!e) { if (ev.target === veil) shut(); return; }
  if (e.tagName === "A") ev.preventDefault();
  if (e.hasAttribute("data-x")) return shut();
  if (S.edit && ev.target.closest("[data-k]")) return;
  var d = e.dataset;
  if (e.classList.contains("burger")) { var o = site.classList.toggle("menu"); e.setAttribute("aria-expanded", o); return; }
  if (d.go) return go(d.go);
  if ("act" in d) return act();
  if ("call" in d) return call();
  if (d.pic) return photo(d.pic);
  if (d.sv) { if (S.act === "order") { cart[d.sv] = (cart[d.sv] || 0) + 1; return go("contact"); } return row(+d.sv); }
  if (d.ask) { S.pick = +d.ask; if (S.act === "order") cart[d.ask] = (cart[d.ask] || 0) + 1; return go("contact"); }
  if (d.plus || d.less) { var i = d.plus || d.less; cart[i] = Math.max(0, Math.min(20, (cart[i] || 0) + (d.plus ? 1 : -1))); tally(); }
});
root.addEventListener("submit", function (ev) { ev.preventDefault(); send(ev.target); });
root.addEventListener("change", function (ev) { var n = ev.target.name, v = +ev.target.value; if (n === "sv") S.pick = v; if (n === "d") slot.d = v; if (n === "t") slot.t = v; });
root.addEventListener("keydown", function (ev) {
  if (ev.key === "Escape" && !veil.hidden) { ev.stopPropagation(); return shut(); }
  if (ev.key === "Tab" && !veil.hidden) { ev.preventDefault(); return; }
  if (S.edit && ev.target.dataset && ev.target.dataset.k && ev.key === "Enter") { ev.preventDefault(); ev.target.blur(); }
});
root.addEventListener("input", function (ev) {
  var e = ev.target, k = e.dataset && e.dataset.k; if (!k) return;
  var v = e.textContent.replace(/\s+/g, " ").slice(0, 240); (words[T.id] = words[T.id] || {})[k] = v;
  [].forEach.call(root.querySelectorAll('[data-k="' + k + '"]'), function (o) { if (o !== e) o.textContent = v; });
});
root.addEventListener("focusout", function (ev) { var e = ev.target, k = e.dataset && e.dataset.k; if (k && S.edit && !e.textContent.trim()) { delete words[T.id][k]; draw(); } });
root.addEventListener("paste", function (ev) { if (!ev.target.closest || !ev.target.closest("[data-k]")) return; ev.preventDefault(); document.execCommand("insertText", false, ev.clipboardData.getData("text/plain").replace(/\s+/g, " ")); });

/* ---- before and after ---- */
function drawOld() {
  old.innerHTML = '<div class="o"><p class=o1>*** Welcome to ' + esc(name()) + '\'s Homepage!!! ***</p><p class=o2><u>Home</u> | <u>Links</u> | <u>Guestbook</u> | <u>Page 2</u> | <u>Page 2 (new)</u></p><table><tr><td class=o3><u>About</u><br><u>Services</u><br><u>Pics</u><br><u>More pics</u><br><u>Directions</u><br><br>Visitors:<br><b>000417</b></td><td><p><b>' + esc(name()) + "</b> is a " + esc(T.label.toLowerCase()) + " business located in " + esc(town()) + ", California and we would like to take this time to thank you for visiting our web page. We offer many services including but not limited to " + esc(T.sv.map(function (v) { return v[0].toLowerCase(); }).join(", ")) + " and more. Please call for more information.</p><p>This page is best viewed on a desktop computer. Some links may not work, we are working on it!</p><p class=o4>UNDER CONSTRUCTION</p><p>Please excuse our mess while we update our site. Check back soon for updates.</p><p>Last updated: March 2009</p><p class=o5>Our phone number is on the Directions page.</p></td></tr></table></div>";
  old.firstChild.style.zoom = S.view === "phone" ? .5 : 1;
}
function cut(p) { p = Math.max(0, Math.min(100, p)); $("demo-cut").value = p; vp.style.setProperty("--cut", p + "%"); $("demo-bar").style.left = p + "%"; }
function compare(on) {
  S.old = on; $("demo-compare").hidden = !on; old.hidden = !on; $("demo-grab").hidden = !on; $("demo-old").setAttribute("aria-pressed", on); sc.inert = on; stick.inert = on;
  if (on) { if (S.edit) editing(false); shut(); if (S.page !== "home") go("home"); sc.scrollTop = 0; drawOld(); var a = 100, goal = 50; cut(S.move ? a : goal); if (S.move) { cancelAnimationFrame(raf); var t0 = 0; raf = requestAnimationFrame(function f(ts) { t0 = t0 || ts; var k = Math.min(1, (ts - t0) / 900); cut(a + (goal - a) * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(f); }); } }
}
$("demo-cut").addEventListener("input", function () { cancelAnimationFrame(raf); cut(+this.value); });
(function (g) {
  function mv(e) { cancelAnimationFrame(raf); var r = g.getBoundingClientRect(); cut((e.clientX - r.left) / r.width * 100); }
  g.addEventListener("pointerdown", function (e) { g.setPointerCapture(e.pointerId); mv(e); });
  g.addEventListener("pointermove", function (e) { if (g.hasPointerCapture(e.pointerId)) mv(e); });
})($("demo-grab"));

/* ---- the controls ---- */
function editing(on) { S.edit = on; $("demo-edit").setAttribute("aria-pressed", on); $("demo-edit").querySelector("span").textContent = on ? "Done" : "Edit words"; if (on && S.old) compare(false); draw(); tell(on ? "Tap any words in the sample and type your own." : ""); }
function tell(m) { note.textContent = m; }
function radios(host, name, map, html, on, val) {
  host.insertAdjacentHTML("beforeend", Object.keys(map).map(function (k) { return html(k, map[k]); }).join(""));
  host.addEventListener("change", function (e) { if (e.target.name === name) on(e.target.value); });
}
function check(n, v) { var e = document.querySelector('input[name="' + n + '"][value="' + v + '"]'); if (e) e.checked = true; }
var LAY = { clean: "M6 12h16M6 17h12M6 24h9M30 8h20v22H30zM6 38h12M22 38h12M38 38h12", bold: "M2 6h52v26H2zM8 14h30M8 22h22M2 37h15v9H2zM20 37h15v9H20zM38 37h16v9H38z", classic: "M16 9h24M20 15h16M10 21h36v14H10zM8 41h40M8 46h40", friendly: "M6 12h16M6 18h12M42 6a12 12 0 1 1 0 24 12 12 0 0 1 0-24zM6 36h13v10H6zM22 36h13v10H22zM38 36h12v10H38z", night: "M6 10h20M6 16h14M6 23h9M32 4h22v28H32zM6 38h20v8H6zM30 38h20v8H30z" };
radios($("demo-looks"), "dm-look", D.looks, function (k, v) { return '<label class="lk ' + k + '"><input type="radio" name="dm-look" value="' + k + '"><span><svg viewBox="0 0 56 50" aria-hidden="true"><path d="' + LAY[k] + '"/></svg>' + v + "</span></label>"; }, function (v) { S.look = v; S.picked.look = 1; draw("look"); paint(); });
radios($("demo-colors"), "dm-color", D.colors, function (k, v) { return '<label title="' + v[0] + '"><input type="radio" name="dm-color" value="' + k + '" aria-label="' + v[0] + '"><span style="--x:' + v[1] + ";--y:" + v[2] + '"></span></label>'; }, function (v) { S.color = v; S.picked.color = 1; paint(); });
$("demo-own").addEventListener("input", function () { S.own = this.value; S.color = "own"; S.picked.color = 1; this.parentNode.classList.add("on"); this.parentNode.style.setProperty("--x", S.own); [].forEach.call(document.querySelectorAll("[name=dm-color]"), function (r) { r.checked = false; }); paint(); });
radios($("demo-acts"), "dm-act", D.acts, function (k, v) { return '<label class="pl"><input type="radio" name="dm-act" value="' + k + '"><span>' + v[0] + "</span></label>"; }, function (v) { S.act = v; S.picked.act = 1; if (words[T.id]) delete words[T.id].btn; if (S.page === "contact") S.page = "home"; draw("act"); });
$("demo-extras").insertAdjacentHTML("beforeend", Object.keys(D.extras).map(function (k) { return '<label class="pl ck"><input type="checkbox" value="' + k + '"' + (S.x[k] ? " checked" : "") + "><span>" + D.extras[k] + "</span></label>"; }).join(""));
$("demo-extras").addEventListener("change", function (e) {
  var k = e.target.value; S.x[k] = e.target.checked; if (S.page !== "home") S.page = "home"; draw(); if (!S.x[k]) return;
  var n = site.querySelector({ photos: ".gal", hours: ".hrs", faq: ".faq", offer: ".offer" }[k]); if (n) { sc.scrollTo({ top: k === "offer" ? 0 : n.offsetTop - 70, behavior: S.move ? "smooth" : "auto" }); n.classList.add("new"); }
});
var CH = { plumber: "Plumber", landscape: "Landscaper", clean: "Cleaning", dining: "Restaurant", auto: "Auto shop", salon: "Salon", tacos: "Taco truck", dog: "Dog groomer", tech: "IT help", handyman: "Handyman" };
$("demo-chips").innerHTML = Object.keys(CH).map(function (k) { return '<button type="button" data-t="' + k + '">' + CH[k] + "</button>"; }).join("");
$("demo-list").innerHTML = Object.keys(D.trades).map(function (k) { return '<option value="' + D.trades[k][0] + '">'; }).join("");
$("demo-chips").addEventListener("click", function (e) { var k = e.target.dataset.t; if (!k) return; $("demo-what").value = D.trades[k][0]; setWhat(D.trades[k][0]); });
function setWhat(v, quiet) {
  var prev = T && T.id, n = match(v || "Plumber"); S.what = v; T = n;
  [].forEach.call($("demo-chips").children, function (b) { b.setAttribute("aria-pressed", b.dataset.t === T.id); });
  if (T.id === prev) { sync(); return; }
  if (!S.picked.look) S.look = T.look; if (!S.picked.color) S.color = T.color; if (!S.picked.act) S.act = T.act;
  S.pick = 0; cart = {}; slot = { d: 0, t: -1 }; S.page = "home"; shut();
  check("dm-look", S.look); if (S.color !== "own") check("dm-color", S.color); check("dm-act", S.act); $("demo-name").placeholder = T.sample;
  paint(); draw(quiet ? "" : "page"); sync();
  if (!quiet) tell(T.exact ? "" : "That’s a new one for us, so we started you with a general sample. Use Edit words to make it yours.");
}
var typing; $("demo-what").addEventListener("input", function () { var v = this.value.trim(); clearTimeout(typing); typing = setTimeout(function () { if (v.length > 2 || !v) setWhat(v); }, 420); });
$("demo-what").addEventListener("change", function () { clearTimeout(typing); setWhat(this.value.trim()); });
$("demo-name").addEventListener("input", function () { S.name = this.value; sync(); if (S.old) drawOld(); });
$("demo-town").addEventListener("input", function () { S.town = this.value; sync(); if (S.old) drawOld(); });
$("demo-town").addEventListener("change", function () { draw(); });
function view(v) { S.view = v; ["computer", "phone"].forEach(function (k) { $("demo-" + k).setAttribute("aria-pressed", k === v); }); sc.scrollTop = 0; size(); if (S.old) drawOld(); if (S.move && frame.animate) frame.animate([{ opacity: .2, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: "cubic-bezier(.2,.8,.2,1)" }); }
$("demo-computer").onclick = function () { view("computer"); }; $("demo-phone").onclick = function () { view("phone"); };
$("demo-edit").onclick = function () { editing(!S.edit); }; $("demo-old").onclick = function () { compare(!S.old); };
$("demo-mix").onclick = function () {
  function other(o, now) { var k = Object.keys(o).filter(function (x) { return x !== now; }); return k[Math.floor(Math.random() * k.length)]; }
  S.look = other(D.looks, S.look); S.color = other(D.colors, S.color); S.picked.look = S.picked.color = 1; check("dm-look", S.look); check("dm-color", S.color); paint(); draw("look"); tell(D.looks[S.look] + " in " + D.colors[S.color][0].toLowerCase() + ".");
};
var mv = $("demo-move"); mv.hidden = !calm.matches; mv.onclick = function () { S.move = !S.move; mv.textContent = S.move ? "Turn movement off" : "Turn movement on"; draw(S.move ? "look" : ""); };
[].forEach.call(document.querySelectorAll(".dm-tabs button"), function (b, i, all) { b.onclick = function () { all.forEach(function (o) { var on = o === b; o.setAttribute("aria-expanded", on); $(o.getAttribute("aria-controls")).classList.toggle("on", on); }); }; });
$("demo-ping-x").onclick = function () { $("demo-ping").hidden = true; };
$("demo-free").onclick = function () { var f = $("ds-form"), n = $("ds-name"); if (!f || !n) return; n.value = name(); $("domain").scrollIntoView(); f.requestSubmit ? f.requestSubmit() : f.querySelector("button").click(); };

/* ---- hand it to the quote form ---- */
function brief() {
  var o = words[T.id] || {}, mine = Object.keys(o).filter(function (k) { return o[k].trim(); }).map(function (k) { return "- " + o[k].trim(); }), x = Object.keys(D.extras).filter(function (k) { return S.x[k]; }).map(function (k) { return D.extras[k].toLowerCase(); });
  return "I built a sample on your site.\nWhat we do: " + T.label + (S.town.trim() ? " in " + S.town.trim() : "") + "\nLook: " + D.looks[S.look] + ", " + (S.color === "own" ? "my own color " + S.own : D.colors[S.color][0].toLowerCase()) + "\nMain button: " + D.acts[S.act][0] + (x.length ? "\nAlso on it: " + x.join(", ") : "") + (mine.length ? "\nMy words:\n" + mine.join("\n").slice(0, 1500) : "");
}
$("demo-send").onclick = function () { if (S.name.trim()) $("web-business").value = S.name.trim(); fill("web-scope", "New website", "web-message", brief()); };

/* The chat button would sit on top of the sample, so it steps aside while the sample is under it. */
var chat = $("chatBtn"); if (chat && "IntersectionObserver" in window) new IntersectionObserver(function (e) { chat.classList.toggle("aside", e[e.length - 1].isIntersecting); }, { rootMargin: "-80% 0px 0px 0px" }).observe($("builder"));

S.name = $("demo-name").value; S.town = $("demo-town").value; /* a browser may bring back what was typed */
setWhat($("demo-what").value.trim(), true); view(S.view); $("demo-what").value = $("demo-what").value || "";
if ("ResizeObserver" in window) (function (last) { new ResizeObserver(function () { if (stage.clientWidth !== last) { last = stage.clientWidth; size(); } }).observe(stage); })(stage.clientWidth); else addEventListener("resize", size);
$("builder").classList.add("ready");
})();
