// App shell: sidebar, routing, global shortcuts, import.
import {
  html, render, useState, useEffect, useRef, useApi, api, bump, go, useRoute, useKeys, Icon, Toasts, Dialogs, Spinner,
  toast, toastError, MOD, plural,
} from "./lib.js";
import { Home, createDeck } from "./home.js";
import { Study } from "./study.js";
import { AddSheet } from "./add.js";
import { Library } from "./library.js";
import { DeckPage } from "./deck.js";
import { Stats } from "./stats.js";
import { Settings, applyTheme } from "./settings.js";
import { Welcome } from "./onboarding.js";

function App() {
  const [boot, setBoot] = useState(null);
  const [adding, setAdding] = useState(null); // null | {deckId}
  const route = useRoute();
  const fileRef = useRef();
  const afterImport = useRef(null);

  const loadBoot = () =>
    api("/api/boot")
      .then((b) => {
        applyTheme();
        setBoot(b);
      })
      .catch((e) => setBoot({ ok: false, error: e.message }));
  useEffect(() => {
    loadBoot();
  }, []);

  // Cards handed over by other apps (the inbox): refresh and say so.
  useEffect(() => {
    let seq = null;
    const check = async () => {
      try {
        const n = await api("/api/inbox/news?since=" + (seq ?? 0));
        if (seq !== null && n.changed) {
          bump();
          for (const [source, count] of Object.entries(n.added)) {
            toast(`${plural(count, "new card")} from ${source[0].toUpperCase() + source.slice(1)}`, { duration: 4000 });
          }
        }
        seq = n.seq;
      } catch {}
    };
    check();
    const timer = setInterval(check, 4000);
    return () => clearInterval(timer);
  }, []);

  // Scroll edge: the top bar shows its hairline only once content scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = (e) => {
      const el = e.target;
      if (el && el.nodeType === 1 && el.closest(".main")) setScrolled(el.scrollTop > 0);
    };
    addEventListener("scroll", on, true);
    return () => removeEventListener("scroll", on, true);
  }, []);
  useEffect(() => setScrolled(false), [route.name, route.id]);

  const openAdd = (deckId) => setAdding({ deckId });
  const startImport = (then) => {
    afterImport.current = then || null;
    fileRef.current.value = "";
    fileRef.current.click();
  };
  const onFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    toast(`Importing ${file.name}…`, { duration: 2000 });
    try {
      const r = await api("/api/import", undefined, {
        raw: await file.arrayBuffer(),
        headers: { "X-Filename": encodeURIComponent(file.name) },
      });
      bump();
      const parts = [plural(r.new, "new note")];
      if (r.updated) parts.push(`${r.updated} updated`);
      if (r.duplicates) parts.push(`${r.duplicates} already there`);
      if (r.skipped) parts.push(`${r.skipped} skipped`);
      toast(`Imported ${file.name}: ${parts.join(", ")}`, { duration: 5000 });
      afterImport.current?.();
      afterImport.current = null;
    } catch (err) {
      toastError(err);
    }
  };

  const studying = route.name === "study";
  useKeys(
    studying || adding
      ? {}
      : {
          "mod+n": () => openAdd(route.name === "deck" ? route.id : null),
          "mod+1": () => go("home"),
          "mod+2": () => go("library"),
          "mod+3": () => go("stats"),
          "mod+,": () => go("settings"),
          "mod+f": () => (route.name !== "library" ? go("library") : false),
        },
    [studying, adding, route.name, route.id]
  );

  const fileInput = html`<input ref=${fileRef} type="file" accept=".apkg,.txt,.csv,.tsv" style="display:none" onChange=${onFile} />`;

  if (!boot) return html`<${Spinner} />`;
  if (!boot.ok)
    return html`<div class="welcome"><div class="welcome-inner">
      <h1>Lumen couldn't open your cards</h1>
      <p class="lead">${boot.error}</p>
      <div class="row" style="margin-top:22px"><button class="btn primary" onClick=${loadBoot}>Try again</button></div>
    </div></div>`;

  if (boot.empty && !boot.onboarded)
    return html`<${Welcome} boot=${boot} onDone=${loadBoot} onImport=${startImport} />${fileInput}<${Toasts} /><${Dialogs} />`;

  let page;
  switch (route.name) {
    case "study":
      page = html`<${Study} deckId=${route.id} key=${route.id || "all"} />`;
      break;
    case "library":
      page = html`<${Library} params=${route.params} />`;
      break;
    case "deck":
      page = html`<${DeckPage} id=${route.id} onAdd=${openAdd} key=${route.id} />`;
      break;
    case "stats":
      page = html`<${Stats} params=${route.params} />`;
      break;
    case "settings":
      page = html`<${Settings} boot=${boot} onBoot=${(b) => setBoot(b)} onImport=${() => startImport()} />`;
      break;
    default:
      page = html`<${Home} onAdd=${(id) => openAdd(id)} onImport=${() => startImport()} />`;
  }

  return html`
    <div class="shell ${scrolled ? "scrolled" : ""}">
      <${TopBar} route=${route} onAdd=${() => openAdd(route.name === "deck" ? route.id : null)} />
      <main class="main" key=${route.name}>${page}</main>
    </div>
    ${adding && html`<${AddSheet} deckId=${adding.deckId} onClose=${() => setAdding(null)} />`}
    ${fileInput}
    <${Toasts} />
    <${Dialogs} />
  `;
}

function TopBar({ route, onAdd }) {
  const { data } = useApi("/api/home");
  const tab = (name, icon, label, key, badge) => html`<button
    class="tab ${route.name === name ? "on" : ""}"
    onClick=${() => go(name)}
    title="${label} (${key})"
    aria-current=${route.name === name ? "page" : null}
  >
    <${Icon} name=${icon} size="sm" /> ${label}
    ${badge ? html`<span class="tab-badge num" aria-label="${badge} due">${badge}</span>` : ""}
  </button>`;

  return html`<header class="topbar">
    <div class="topbar-side">
      <button class="brand" onClick=${() => go("home")} aria-label="Lumen, go to Today">
        <span class="brand-mark"><${Icon} name="lumen-card" /></span> Lumen
      </button>
    </div>
    <nav class="tabs" aria-label="Main">
      ${tab("home", "house", "Today", MOD + "1", data?.total)}
      ${tab("library", "library-big", "Library", MOD + "2")}
      ${tab("stats", "chart-column", "Progress", MOD + "3")}
    </nav>
    <div class="topbar-side right">
      <button class="btn ghost icon-only" title="Search cards (${MOD}F)" aria-label="Search cards" onClick=${() => go("library?focus=1")}><${Icon} name="search" /></button>
      <button class="btn ghost icon-only ${route.name === "settings" ? "on" : ""}" title="Settings (${MOD},)" aria-label="Settings" onClick=${() => go("settings")}><${Icon} name="settings" /></button>
      <button class="btn" onClick=${onAdd}><${Icon} name="plus" size="sm" /> New card</button>
    </div>
  </header>`;
}

render(html`<${App} />`, document.getElementById("app"));
