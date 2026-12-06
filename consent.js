/* GetSnipers analytics + consent.
   Cloudflare Web Analytics: cookieless, always on (no consent needed).
   Microsoft Clarity: loads ONLY after the visitor clicks "Accept". */
(function () {
  var CLARITY_ID = "zos2mqddr4";          // Clarity project ID
  var CF_TOKEN = "c007825d90dc4c7a91e2f9b2f5615f01";            // Cloudflare Web Analytics token
  var KEY = "gs_consent";       // "yes" | "no"

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  // Cloudflare (cookieless)
  if (CF_TOKEN) {
    var cf = document.createElement("script");
    cf.defer = true;
    cf.src = "https://static.cloudflareinsights.com/beacon.min.js";
    cf.setAttribute("data-cf-beacon", JSON.stringify({ token: CF_TOKEN }));
    document.head.appendChild(cf);
  }

  // Clarity (after consent)
  var clarityOn = false;
  function loadClarity() {
    if (clarityOn || !CLARITY_ID) return;
    clarityOn = true;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = "https://www.clarity.ms/tag/" + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, "clarity", "script", CLARITY_ID);
    window.clarity("consent");
  }
  function ev(name) { if (clarityOn && window.clarity) window.clarity("event", name); }

  // Funnel events
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a");
    if (!a) return;
    var h = a.getAttribute("href") || "";
    if (h.indexOf("tel:") === 0) ev("call_click");
    else if (h === "#start" || h === "#contact") ev("cta_click");
  });
  document.addEventListener("submit", function (e) {
    var n = e.target && e.target.getAttribute("name");
    if (n) ev("form_submit_" + n.replace(/-/g, "_"));
  }, true);
  var offer = document.getElementById("offer");
  if (offer && "IntersectionObserver" in window) {
    var seen = false;
    new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting && !seen) { seen = true; ev("pricing_view"); } });
    }, { threshold: 0.4 }).observe(offer);
  }

  // Banner
  var css = ".gs-cb{position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:560px;margin:0 auto;" +
    "background:var(--panel,#fff);color:var(--ink,#17191c);border:1px solid var(--line,#ddd);border-radius:12px;" +
    "padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.35);font:15px/1.5 inherit;font-family:inherit}" +
    ".gs-cb p{margin:0 0 12px;font-size:.9rem;color:var(--ink,#17191c)}.gs-cb a{color:inherit;text-decoration:underline}" +
    ".gs-cb .r{display:flex;gap:10px;flex-wrap:wrap}.gs-cb button{flex:1 1 140px;min-height:44px;border-radius:8px;" +
    "font:600 .95rem/1 inherit;font-family:inherit;cursor:pointer;padding:0 16px}" +
    ".gs-cb .y{background:var(--accent,#d4561a);color:var(--accent-ink,#fff);border:0}" +
    ".gs-cb .n{background:transparent;color:var(--ink,#17191c);border:1px solid var(--line,#ccc)}";

  function banner() {
    if (!CLARITY_ID || document.querySelector(".gs-cb")) return;
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    var d = document.createElement("div");
    d.className = "gs-cb"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Cookie choice");
    d.innerHTML = '<p>Can we use Microsoft Clarity cookies to see how people use this page, so we can make it better? ' +
      'No ads, no selling data. <a href="privacy.html#cookies">Details</a></p>' +
      '<div class="r"><button class="n" type="button">No thanks</button><button class="y" type="button">Accept</button></div>';
    d.querySelector(".y").onclick = function () { set("yes"); d.remove(); loadClarity(); };
    d.querySelector(".n").onclick = function () { set("no"); d.remove(); };
    document.body.appendChild(d);
  }

  window.gsCookieSettings = function () {
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (clarityOn) { location.reload(); return; }
    banner();
  };

  var c = get();
  if (c === "yes") loadClarity();
  else if (c !== "no") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", banner); else banner();
  }
})();
