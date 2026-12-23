// Domain search on the web design page. No server and no keys:
// the visitor's browser asks each ending's public registry (RDAP) if the name is registered,
// and reads the seller's public price list. The list is asked for by ending only, never with the name.
(function(){
  "use strict";
  var REGISTRY = {
    com: "https://rdap.verisign.com/com/v1/domain/",
    net: "https://rdap.verisign.com/net/v1/domain/",
    org: "https://rdap.publicinterestregistry.org/rdap/domain/",
    us: "https://rdap.nic.us/domain/",
    biz: "https://rdap.nic.biz/domain/",
    info: "https://rdap.identitydigital.services/rdap/domain/"
  };
  var USUAL = ["com", "net", "org", "us"];
  var PRICES = "https://api.porkbun.com/api/json/v3/pricing/get?tlds=" + Object.keys(REGISTRY).join(",");
  // Shown as "about", with this date, only when the live list can't be read. [first year, each year after]
  var SAVED = {date: "Dec 22, 2026", com: ["11.81", "11.81"], net: ["12.52", "12.52"], org: ["7.98", "11.84"], us: ["4.43", "7.00"], biz: ["6.69", "19.05"], info: ["3.60", "22.14"]};

  var form = document.getElementById("ds-form"), box = document.getElementById("ds-name"), sum = document.getElementById("ds-sum"), out = document.getElementById("ds-out");
  if(!form) return;
  var button = form.querySelector("button"), seen = {}, prices = null;

  function get(url, ms, method){
    var stop = new AbortController(), timer = setTimeout(function(){ stop.abort(); }, ms);
    return fetch(url, {method: method || "GET", signal: stop.signal, credentials: "omit", referrerPolicy: "no-referrer"}).finally(function(){ clearTimeout(timer); });
  }
  function wait(ms){ return new Promise(function(done){ setTimeout(done, ms); }); }

  // HEAD, because the .com and .net registry drops the line after an empty "not found" and Safari then reports an error.
  // "taken" and "open" only on a clear answer from the registry. Anything else is "unknown", never a guess.
  function check(name, again){
    if(seen[name]) return Promise.resolve(seen[name]);
    var ending = name.slice(name.indexOf(".") + 1);
    return get(REGISTRY[ending] + name, 7000, "HEAD").then(function(r){
      if(r.status === 200) return (seen[name] = "taken");
      if(r.status === 404) return (seen[name] = "open");
      if(r.status >= 500 && !again) return wait(600).then(function(){ return check(name, true); });
      return "unknown";
    }).catch(function(error){
      if(error.name === "AbortError" || again) return "unknown";
      return wait(600).then(function(){ return check(name, true); });
    });
  }

  // 20 checks in 10 minutes for each browser, so nobody leans on the registries through this page.
  function tooMany(){
    var now = Date.now(), last = [];
    try{ last = JSON.parse(localStorage.getItem("ds-checks")) || []; }catch(e){ /* storage off or unreadable: start over */ }
    if(!Array.isArray(last)) last = [];
    last = last.filter(function(t){ return t > now - 600000 && t <= now; });
    if(last.length >= 20) return true;
    try{ localStorage.setItem("ds-checks", JSON.stringify(last.concat(now))); }catch(e){ /* storage off: the registries' own limits still apply */ }
    return false;
  }

  function readPrices(){
    if(prices) return Promise.resolve(prices);
    return get(PRICES, 6000).then(function(r){ return r.json(); }).then(function(data){
      var live = {live: true};
      Object.keys(REGISTRY).forEach(function(e){
        var p = data.pricing[e], pair = [String(p.registration), String(p.renewal)];
        if(!pair.every(function(x){ return /^\d{1,4}\.\d\d$/.test(x); })) throw new Error("price");
        live[e] = pair;
      });
      return (prices = live);
    }).catch(function(){ return SAVED; });
  }

  // "https://www.Smith-Co.com/x" gives {base:"smith-co", ending:"com"}; "Smith & Sons" gives {base:"smithandsons"}.
  function read(text){
    var t = text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^[a-z]+:\/\//, "").replace(/^.*@/, "").replace(/[\/?#:].*$/, "");
    var ending = "", parts = t.split(".");
    if(!/\s/.test(t) && parts.length > 1 && /^[a-z]{2,}$/.test(parts[parts.length - 1])){
      ending = parts.pop();
      if(ending.length === 2 && parts.length > 1 && /^(co|com|org|net)$/.test(parts[parts.length - 1])) ending = parts.pop() + "." + ending;
      t = parts.pop();
    }
    var base = t.replace(/&/g, "and").replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "");
    return {base: base, ending: ending};
  }
  function problem(text, base){
    if(!text.trim()) return "Type a name first.";
    if(!base) return "Use letters and numbers, like highdesertplumbing.";
    if(base.length < 3) return "Use at least 3 letters or numbers.";
    if(base.length > 63) return "That name is too long for a web address. Try a shorter one.";
    if(base.slice(2, 4) === "--") return "A web address can't have two dashes there. Try it without them.";
    return "";
  }

  function el(tag, cls, text){ var e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; return e; }
  function shop(name){ return "https://porkbun.com/checkout/search?q=" + encodeURIComponent(name); }
  function link(label, name, cls){ var a = el("a", cls, label); a.href = shop(name); a.target = "_blank"; a.rel = "noopener"; a.setAttribute("aria-label", label + ": " + name + ", opens Porkbun in a new tab"); return a; }
  function ask(label, name, cls, have, note){
    var b = el("button", cls, label); b.type = "button"; b.setAttribute("aria-label", label + ": " + name);
    b.onclick = function(){
      document.getElementById("web-domain").value = have;
      document.getElementById("web-domain-name").value = name;
      window.fillQuote("", "", "web-message", note, "domain");
      var who = document.getElementById("web-name"); if(!who.value) who.focus({preventScroll: true});
    };
    return b;
  }
  function cost(p){ var start = p.live ? "" : "About "; return p[0] === p[1] ? start + "$" + p[0] + " a year" : start + "$" + p[0] + " the first year, then $" + p[1] + " a year"; }

  function row(name, state, list, lead){
    var r = el("li", "ds-r " + state), ending = name.slice(name.indexOf(".") + 1), info = el("div", "ds-i"), acts = el("div", "ds-a"), pair = list[ending].slice();
    pair.live = list.live;
    r.appendChild(el("b", "ds-n", name));
    info.appendChild(el("span", "ds-s", state === "open" ? "Looks open" : state === "taken" ? "Taken" : "Couldn't check"));
    if(state === "open"){
      info.appendChild(el("span", "ds-p", cost(pair)));
      if(ending === "us") info.appendChild(el("span", "ds-x", "For people and businesses in the US"));
      acts.appendChild(link("Buy it yourself", name, "btn " + (lead ? "primary" : "secondary")));
      acts.appendChild(ask("Get our help", name, "btn secondary", "No, I need one", "Please help me get " + name + ". It looked open when I checked."));
    }else if(state === "taken"){
      acts.appendChild(ask("It's mine, connect it", name, "ds-l", "Yes, I have a domain", "I own " + name + " and want it connected to a site."));
    }else{
      info.appendChild(el("span", "ds-x", "The registry didn't answer. Try again in a minute."));
      acts.appendChild(link("Look it up at Porkbun", name, "ds-l"));
    }
    r.appendChild(info); r.appendChild(acts);
    return r;
  }
  function rows(names, states, list){
    var ul = el("ul", "ds-list"), first = states.indexOf("open");
    names.forEach(function(n, i){ ul.appendChild(row(n, states[i], list, i === first)); });
    return ul;
  }
  function para(cls, parts){ var p = el("p", cls); parts.forEach(function(x){ p.appendChild(typeof x === "string" ? document.createTextNode(x) : x); }); return p; }

  function notes(list){
    var f = document.createDocumentFragment();
    f.appendChild(para("", [el("b", "", "Buy it yourself"), " opens Porkbun, a US domain seller, with the name filled in. You make the account and pay them, so the domain is in your name. ", el("b", "", "Get our help"), " puts the name in the form below. We walk you through buying it in your own account, then connect it to your site."]));
    f.appendChild(para("ds-f", [(list.live ? "Prices are Porkbun's list prices, read just now, before any tax." : "Porkbun's price list didn't load, so these are its prices from " + SAVED.date + ", before any tax.") + " A few names cost more, and renewal prices can change. Porkbun confirms the name and the final price before you pay. We aren't paid for the link."]));
    return f;
  }

  form.addEventListener("submit", function(event){
    event.preventDefault();
    var want = read(box.value), bad = problem(box.value, want.base);
    out.textContent = "";
    box.setAttribute("aria-invalid", bad ? "true" : "false");
    if(bad){ sum.textContent = bad; box.focus(); return; }
    var other = want.ending && !REGISTRY[want.ending], ends = USUAL.slice();
    if(want.ending && !other) ends = [want.ending].concat(ends.filter(function(e){ return e !== want.ending; }));
    var names = ends.map(function(e){ return want.base + "." + e; });
    if(names.some(function(n){ return !seen[n]; }) && tooMany()){ sum.textContent = "That's 20 checks in 10 minutes. Try again in a few minutes, or send us the name below and we'll check it for you."; return; }
    button.disabled = true; sum.textContent = "Checking " + want.base + "...";

    Promise.all([Promise.all(names.map(function(n){ return check(n); })), readPrices()]).then(function(got){
      var states = got[0], list = got[1], open = states.filter(function(s){ return s === "open"; }).length, lost = states.filter(function(s){ return s === "unknown"; }).length;
      sum.textContent = (lost === names.length ? "The lookup isn't answering right now. Try again in a minute, or send us the name below." : open === names.length ? "Good news: all " + open + " look open." : open ? open + " of " + names.length + " look open." : lost ? "None look open so far." : "All " + names.length + " are taken.") + (other ? " We can't check ." + want.ending + " here, so these are the usual endings." : "");
      out.appendChild(rows(names, states, list));
      if(other) out.appendChild(para("", [link("Look up " + want.base + "." + want.ending + " at Porkbun", want.base + "." + want.ending, "")]));
      if(states[names.indexOf(want.base + ".com")] !== "taken") return void out.appendChild(notes(list));
      // The .com is what most people type, so offer close ones that are open.
      var near = [want.base + "co", "get" + want.base, want.base + "hq", "my" + want.base].filter(function(b){ return b.length < 64; }).map(function(b){ return b + ".com"; });
      return Promise.all(near.map(function(n){ return check(n); })).then(function(s){
        var free = near.filter(function(n, i){ return s[i] === "open"; }).slice(0, 2);
        out.appendChild(el("h3", "ds-h", free.length ? "The .com is taken. These are close:" : "The .com is taken."));
        if(free.length) out.appendChild(rows(free, free.map(function(){ return "open"; }), list));
        out.appendChild(el("p", "", "You can also add your town or what you do, then check again."));
        out.appendChild(notes(list));
      });
    }).catch(function(){ sum.textContent = "Something went wrong. Try again, or ask us below."; }).then(function(){ button.disabled = false; });
  });

  // The name typed for the sample site carries down until the visitor types here.
  var sample = document.getElementById("demo-name"), touched = false;
  box.addEventListener("input", function(){ touched = !!box.value; });
  if(sample) sample.addEventListener("input", function(){ if(!touched) box.value = sample.value; });
})();
