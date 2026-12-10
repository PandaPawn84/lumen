// Home: what to do today, at a glance.
import {
  html, useApi, go, Icon, Kbd, Spinner, ErrorBox, greeting, plural, minutes, useKeys, ask, api, bump, toastError, deckHue, deckInitial, Ring,
} from "./lib.js";
import { BarChart } from "./charts.js";

export async function createDeck(parent) {
  const name = await ask({
    title: parent ? `New sub-deck in ${parent}` : "New deck",
    message: parent ? "" : "Tip: use “::” for sub-decks, e.g. Spanish::Verbs.",
    input: "",
    placeholder: "Deck name",
    confirm: "Create deck",
  });
  if (!name) return null;
  try {
    const { id } = await api("/api/decks", { name: parent ? `${parent}::${name}` : name });
    bump();
    return id;
  } catch (e) {
    toastError(e);
    return null;
  }
}

export function Home({ onAdd, onImport }) {
  addRef = onAdd;
  const { data, error } = useApi("/api/home");
  useKeys({ enter: () => data?.total && go("study"), space: () => data?.total && go("study") }, [data]);
  if (error) return html`<div class="page"><${ErrorBox} error=${error} /></div>`;
  if (!data) return html`<${Spinner} />`;

  const date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const empty = data.card_count === 0;
  const newDeck = async () => {
    const id = await createDeck();
    id && go("deck/" + id);
  };

  return html`<div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">${date}</div>
        <h1>${greeting()}</h1>
      </div>
    </div>

    ${empty
      ? html`<div class="panel"><div class="empty">
          <div class="e-icon"><${Icon} name="sparkles" size="lg" /></div>
          <h3>Let's make your first cards</h3>
          <p>Add something you want to remember, or bring in a deck you already have.</p>
          <div class="row center">
            <button class="btn primary lg" onClick=${onAdd}><${Icon} name="plus" size="sm" /> New card</button>
            <button class="btn lg" onClick=${onImport}><${Icon} name="upload" size="sm" /> Import a deck</button>
          </div>
        </div></div>`
      : html`<${Hero} data=${data} />`}

    ${!empty &&
    html`<div class="tiles home-tiles">
      <div class="tile">
        <div class="t-label"><span class="t-icon flame"><${Icon} name="flame" size="sm" /></span> Streak</div>
        <div class="t-value num">${data.streak}<small>${data.streak === 1 ? "day" : "days"}</small></div>
        <div class="t-sub">${data.streak ? (data.studied_today ? "Today counts. Nice." : "Study today to keep it") : "Study today to start one"}</div>
      </div>
      <div class="tile">
        <div class="t-label"><span class="t-icon ok"><${Icon} name="check" size="sm" /></span> Studied today</div>
        <div class="t-value num">${data.studied_today}<small>${data.studied_today === 1 ? "card" : "cards"}</small></div>
        <div class="t-sub">${data.seconds_today ? minutes(data.seconds_today) + " so far" : "Nothing yet"}</div>
      </div>
      <div class="tile week">
        <div class="t-label"><span class="t-icon"><${Icon} name="calendar" size="sm" /></span> Coming up this week</div>
        <${BarChart}
          values=${data.forecast}
          height=${64}
          labels=${data.forecast.map((_, i) => dayName(i))}
          tip=${(v, i) => `${dayName(i, true)}: ${plural(v, "review")}`}
          axis=${false}
          compact
        />
      </div>
    </div>`}

    <div class="section">
      <div class="section-head">
        <h2>Your decks</h2>
        <div class="row tight">
          <button class="btn sm ghost" onClick=${onImport}><${Icon} name="upload" size="sm" /> Import</button>
          <button class="btn sm" onClick=${newDeck}><${Icon} name="folder-plus" size="sm" /> New deck</button>
        </div>
      </div>
      ${data.decks.length
        ? html`<div class="deck-grid">${data.decks.map((d) => html`<${DeckCard} d=${d} key=${d.id} />`)}</div>`
        : html`<div class="panel"><div class="empty">
            <div class="e-icon"><${Icon} name="layers" size="lg" /></div>
            <h3>No decks yet</h3><p>Decks keep related cards together, like “Spanish” or “Biology”.</p>
            <div class="row center"><button class="btn primary" onClick=${newDeck}><${Icon} name="folder-plus" size="sm" /> New deck</button></div>
          </div></div>`}
    </div>
  </div>`;
}

function dayName(i, long = false) {
  if (i === 0) return "Today";
  if (i === 1) return long ? "Tomorrow" : "Tmrw";
  const d = new Date();
  d.setDate(d.getDate() + i);
  return d.toLocaleDateString(undefined, { weekday: long ? "long" : "short" });
}

function Hero({ data }) {
  const done = data.studied_today;
  const goal = done + data.total;
  const pct = goal ? Math.round((100 * done) / goal) : 100;
  if (!data.total)
    return html`<div class="hero caught-up">
      <div class="hero-text">
        <div class="eyebrow accent"><${Icon} name="party-popper" size="sm" /> All done for today</div>
        <h2>You're all caught up</h2>
        <div class="meta">${data.forecast[1] ? `${plural(data.forecast[1], "review")} due tomorrow.` : "Nothing else is due soon."} Add new cards any time.</div>
      </div>
      <${Ring} value=${1} max=${1} size=${112} cls="good"><${Icon} name="check" size="lg" /><//>
    </div>`;
  const parts = [
    ["review", data.due, "to review"],
    ["new", data.new, "new"],
    ["learn", data.learn, "learning"],
  ].filter((p) => p[1]);
  return html`<div class="hero">
    <div class="hero-text">
      <div class="eyebrow">Today's session</div>
      <div class="hero-number"><span class="num">${data.total.toLocaleString()}</span> ${data.total === 1 ? "card" : "cards"} to study</div>
      <div class="meta">About ${plural(data.minutes || 1, "minute")} across ${plural(data.decks.filter((d) => d.due).length, "deck")}</div>
      <div class="mix" aria-hidden="true">
        ${parts.map((p) => html`<span class="mix-${p[0]}" style=${{ flex: p[1] }}></span>`)}
      </div>
      <div class="legend-inline">
        ${parts.map((p) => html`<span class="li-${p[0]}"><i></i><b class="num">${p[1].toLocaleString()}</b> ${p[2]}</span>`)}
      </div>
      <div class="hero-cta">
        <button class="btn primary xl glow" onClick=${() => go("study")}>
          <${Icon} name="play" size="sm" /> Study now <${Kbd}>↵<//>
        </button>
      </div>
    </div>
    <${Ring} value=${done} max=${goal} size=${136} stroke=${12}>
      <b class="num">${pct}%</b><span>done today</span>
    <//>
  </div>`;
}

let addRef = null;

function DeckCard({ d }) {
  const doneToday = d.due === 0;
  const empty = d.total === 0;
  const subs = countDescendants(d);
  return html`<div class="deck-card hue-${deckHue(d.full_name || d.name)}" onClick=${() => go("deck/" + d.id)} role="button" tabindex="0" onKeyDown=${(e) => e.key === "Enter" && go("deck/" + d.id)}>
    <div class="dc-top">
      <span class="deck-tile">${deckInitial(d.name)}</span>
      <div class="grow">
        <h3>${d.name}</h3>
        <div class="dc-sub">${plural(d.total, "card")}${subs ? ` · ${plural(subs, "sub-deck")}` : ""}</div>
      </div>
      ${d.filtered && html`<span class="badge">Filtered</span>`}
    </div>
    <div class="dc-foot">
      ${empty
        ? html`<span class="dc-state">No cards yet</span>`
        : doneToday
        ? html`<span class="dc-state ok"><${Icon} name="check" size="sm" /> Done for today</span>`
        : html`<span class="counts">
            ${d.review ? html`<span class="c-review">${d.review} due</span>` : ""}
            ${d.new ? html`<span class="c-new">${d.new} new</span>` : ""}
            ${d.learn ? html`<span class="c-learn">${d.learn} learning</span>` : ""}
          </span>`}
      ${empty
        ? html`<button class="btn sm" onClick=${(e) => { e.stopPropagation(); addRef?.(d.id); }}><${Icon} name="plus" size="sm" /> Add cards</button>`
        : !doneToday &&
          html`<button
            class="btn sm primary"
            onClick=${(e) => {
              e.stopPropagation();
              go("study/" + d.id);
            }}
          >
            <${Icon} name="play" size="sm" /> Study
          </button>`}
    </div>
  </div>`;
}

function countDescendants(d) {
  return d.children.reduce((n, c) => n + 1 + countDescendants(c), 0);
}
