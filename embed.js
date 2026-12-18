/*
 * StoreCracker 2026: Script-Embed für Artikel (ohne iframe).
 *
 *   <div id="storecracker-2026"></div>
 *   <script src="https://lz-digital.github.io/storetracker-feuerwerk-2026/embed.js"></script>
 *
 * Baut die Grafik in einem Shadow Root auf: Stile der Website wirken nicht hinein und
 * umgekehrt. Breite: die der Textspalte (max. 940 px). Höhe: Browserfenster abzüglich
 * der festen Kopfleiste der LZ-Website (nur Desktop; mobil blendet sie sich aus).
 * Alle Dateien werden relativ zu diesem Script geladen.
 */
(function () {
  "use strict";

  // document.currentScript gibt es nur während der synchronen Ausführung
  var script = document.currentScript;
  var base = script ? script.src.replace(/[^/]*$/, "") : "https://lz-digital.github.io/storetracker-feuerwerk-2026/";
  var HOST_ID = "storecracker-2026";
  var HEADER_SELECTOR = ".SiteHeaderSticky";

  function findHost() {
    var host = document.getElementById(HOST_ID);
    if (!host) {
      // Kein Container im HTML-Block: direkt hinter dem Script anlegen
      host = document.createElement("div");
      host.id = HOST_ID;
      if (script && script.parentNode) script.parentNode.insertBefore(host, script.nextSibling);
      else document.body.appendChild(host);
    }
    return host;
  }

  // Schriften im Dokument anmelden: @font-face greift im Shadow Root nicht in allen Browsern
  function registerFonts() {
    if (document.getElementById(HOST_ID + "-fonts")) return;
    var style = document.createElement("style");
    style.id = HOST_ID + "-fonts";
    style.textContent = [400, 700].map(function (w) {
      return '@font-face{font-family:"Noto Sans JP";font-weight:' + w + ';font-display:block;' +
        'src:url("' + base + "fonts/noto-sans-jp-latin-" + w + '-normal.woff2") format("woff2");}';
    }).join("\n");
    document.head.appendChild(style);
  }

  // Höhe der festen Kopfleiste (größter gemessener Wert, sie wird erst beim Scrollen fixiert)
  function trackHeader(host, headerOffset) {
    var seen = 0;
    function update() {
      var el = document.querySelector(HEADER_SELECTOR);
      if (el) seen = Math.max(seen, el.getBoundingClientRect().height);
      host.style.setProperty("--sc-offset", headerOffset(seen, window.innerWidth) + "px");
    }
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", function onScroll() {
      update();
      if (seen > 0) window.removeEventListener("scroll", onScroll);
    }, { passive: true });
  }

  function start() {
    var host = findHost();
    if (host.shadowRoot) return; // schon eingebaut
    registerFonts();
    var root = host.attachShadow({ mode: "open" });
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = base + "style.css";
    var app = document.createElement("div");
    app.className = "app";
    root.appendChild(link);
    root.appendChild(app);
    var cssLoaded = new Promise(function (resolve) { link.onload = link.onerror = resolve; });
    Promise.all([import(base + "src/app.js"), import(base + "src/layout.js"), cssLoaded]).then(function (mods) {
      trackHeader(host, mods[1].headerOffset);
      mods[0].mount(app, { base: base, format: "embed" });
    }).catch(function (err) {
      console.error("StoreCracker 2026:", err);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
