// RoboMimic2D site: renders data/results.json (written by scripts/export_site.py).

// ---- copy buttons
document.querySelectorAll(".code .copy").forEach(btn => {
  btn.addEventListener("click", () => {
    const pre = btn.nextElementSibling;
    const done = () => { btn.textContent = "Copied"; setTimeout(() => (btn.textContent = "Copy"), 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(pre.innerText).then(done, () => selectText(pre));
    else selectText(pre);
  });
});
function selectText(node) {
  const r = document.createRange(); r.selectNodeContents(node);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}

// ---- helpers
const ALGO_ORDER = ["diffusion_policy", "bc_rnn", "bc_transformer", "bc_gmm", "bc_vae", "bc"];   // color follows the algorithm
const SHORT = { diffusion_policy: "DP", bc_rnn: "BC-RNN", bc_transformer: "BC-T", bc_gmm: "BC-GMM", bc_vae: "BC-VAE", bc: "BC" };
const MODALITY = { image: "Image observations", low_dim: "Low-dim observations" };
const colorOf = algo => `var(--s${Math.max(0, ALGO_ORDER.indexOf(algo)) + 1})`;
const pct = v => Math.round(v * 100) + "%";
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// one curve per policy and modality: mean over training seeds, lo/hi span the worst and best seed
function bySeed(runs) {
  const groups = {};
  runs.forEach(r => (groups[r.modality + "/" + r.algo] = groups[r.modality + "/" + r.algo] || []).push(r));
  return Object.values(groups).map(rs => {
    const epochs = rs[0].epochs.filter(e => rs.every(r => r.epochs.includes(e)));
    const across = f => epochs.map(e => rs.map(r => r[f][r.epochs.indexOf(e)]));
    const success = across("success");
    return { ...rs[0], seeds: rs.map(r => r.train_seed), runs: rs, epochs,
             success: success.map(mean), lo: success.map(v => Math.min(...v)), hi: success.map(v => Math.max(...v)),
             mean_steps: across("mean_steps").map(mean) };
  });
}
const NS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

// ---- line chart (one per metric, all policies of one modality; band = seed range from bySeed)
function lineChart(container, runs, { field, yMax, yTicks, fmt, band, ref, xMax, label }) {
  container.innerHTML = "";
  const W = Math.max(280, container.clientWidth), H = 230;
  const m = { t: 12, r: 14, b: 30, l: 40 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const x = e => m.l + e / xMax * iw, y = v => m.t + (1 - v / yMax) * ih;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label }, container);

  yTicks.forEach(t => {
    el("line", { x1: m.l, x2: m.l + iw, y1: y(t), y2: y(t), stroke: "var(--grid)", "stroke-width": 1 }, svg);
    el("text", { x: m.l - 7, y: y(t) + 4, "text-anchor": "end" }, svg).textContent = fmt(t);
  });
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * xMax));
  xTicks.forEach(e => el("text", { x: x(e), y: m.t + ih + 18, "text-anchor": e === xMax ? "end" : "middle" }, svg).textContent = e);
  el("line", { x1: m.l, x2: m.l + iw, y1: m.t + ih, y2: m.t + ih, stroke: "var(--line)", "stroke-width": 1 }, svg);
  if (ref) el("line", { x1: m.l, x2: m.l + iw, y1: y(ref), y2: y(ref), stroke: "var(--ink-3)", "stroke-width": 1, "stroke-dasharray": "3 4" }, svg);

  if (band) runs.forEach(r => {
    const top = r.epochs.map((e, i) => `${i ? "L" : "M"}${x(e)},${y(r.hi[i])}`).join("");
    const bottom = r.epochs.map((e, i) => i).reverse().map(i => `L${x(r.epochs[i])},${y(r.lo[i])}`).join("");
    el("path", { d: top + bottom + "Z", fill: colorOf(r.algo), "fill-opacity": .14 }, svg);
  });
  runs.forEach(r => {
    const c = colorOf(r.algo);
    el("path", { d: r.epochs.map((e, i) => `${i ? "L" : "M"}${x(e)},${y(r[field][i])}`).join(""), fill: "none", stroke: c, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    r.epochs.forEach((e, i) => el("circle", { cx: x(e), cy: y(r[field][i]), r: 3, fill: c }, svg));
  });

  // hover: crosshair snaps to the nearest checkpoint
  const allEpochs = [...new Set(runs.flatMap(r => r.epochs))].sort((a, b) => a - b);
  const cross = el("line", { y1: m.t, y2: m.t + ih, stroke: "var(--ink-3)", "stroke-width": 1, visibility: "hidden" }, svg);
  const dots = runs.map(r => el("circle", { r: 5, fill: colorOf(r.algo), stroke: "var(--surface)", "stroke-width": 2, visibility: "hidden" }, svg));
  const tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true; container.appendChild(tip);
  const hit = el("rect", { x: m.l, y: m.t, width: iw, height: ih, fill: "transparent" }, svg);
  const show = clientX => {
    const box = svg.getBoundingClientRect(), sx = (clientX - box.left) * W / box.width;
    const ep = allEpochs.reduce((b, e) => Math.abs(x(e) - sx) < Math.abs(x(b) - sx) ? e : b, allEpochs[0]);
    const cx = x(ep);
    cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("visibility", "visible");
    const rows = [];
    runs.forEach((r, k) => {
      const i = r.epochs.indexOf(ep);
      if (i < 0) { dots[k].setAttribute("visibility", "hidden"); return; }
      dots[k].setAttribute("cx", cx); dots[k].setAttribute("cy", y(r[field][i])); dots[k].setAttribute("visibility", "visible");
      const v = band ? `${pct(r[field][i])} <span class="dim">${pct(r.lo[i])}–${pct(r.hi[i])}</span>` : Math.round(r[field][i]);
      rows.push(`<div><span class="k"><i style="background:${colorOf(r.algo)}"></i>${SHORT[r.algo] || esc(r.algo)}</span><span>${v}</span></div>`);
    });
    tip.innerHTML = `<b>epoch ${ep}</b>` + rows.join("");
    tip.hidden = false;
    const px = cx * box.width / W, cw = container.clientWidth, tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(px + 12 + tw > cw ? px - tw - 12 : px + 12, cw - tw)) + "px";
    tip.style.top = "4px";
  };
  const hide = () => { cross.setAttribute("visibility", "hidden"); dots.forEach(d => d.setAttribute("visibility", "hidden")); tip.hidden = true; };
  hit.addEventListener("pointermove", e => show(e.clientX));
  hit.addEventListener("pointerdown", e => show(e.clientX));
  hit.addEventListener("pointerleave", hide);
}

// ---- sections
function renderObs(ds) {
  document.getElementById("obs").innerHTML = ds.obs_frames.map(f =>
    `<figure><img src="${esc(f.src)}" width="96" height="96" alt="96×96 observation at the ${esc(f.label)} phase, step ${f.step}" loading="lazy">
     <figcaption><b>${esc(f.label)}</b> · step ${f.step}</figcaption></figure>`).join("");
}

function renderStats(ds) {
  const split = ds.splits && ds.splits.train ? `${ds.splits.train} / ${ds.splits.valid}` : "–";
  const tiles = [
    [ds.n_demos, "demonstrations"],
    [ds.n_steps.toLocaleString(), "control steps"],
    [Math.round(ds.mean_length), `mean length (${ds.min_length}–${ds.max_length})`],
    [split, "train / valid demos"],
  ];
  document.getElementById("stats").innerHTML = tiles.map(([v, k]) => `<div class="stat"><span class="v">${v}</span><span class="k">${k}</span></div>`).join("");
}

function renderResults(data) {
  const body = document.getElementById("results-body");
  const modalities = Object.keys(MODALITY);
  const runs = bySeed(data.runs).sort((a, b) =>
    modalities.indexOf(a.modality) - modalities.indexOf(b.modality) || ALGO_ORDER.indexOf(a.algo) - ALGO_ORDER.indexOf(b.algo));
  if (!runs.length) { body.innerHTML = `<p class="small">No evaluated runs yet.</p>`; return; }
  document.getElementById("neps").textContent = runs[0].n_episodes;
  document.getElementById("nseeds").textContent = runs[0].seeds.length;
  const groups = {};
  runs.forEach(r => (groups[r.modality] = groups[r.modality] || []).push(r));
  const charts = [];
  body.innerHTML = "";

  // per-seed statistic -> "mean ± sd" across seeds, sd in percentage points
  const acrossSeeds = (r, f) => { const v = r.runs.map(f); return `${pct(mean(v))} <span class="dim">± ${Math.round(sd(v) * 100)}</span>`; };
  Object.entries(groups).forEach(([modality, rs], gi) => {
    const xMax = Math.max(...rs.map(r => r.epochs.at(-1)));
    const k = Math.min(5, Math.max(1, Math.ceil(rs[0].epochs.length / 2)));
    const seeds = rs[0].seeds.slice().sort((a, b) => a - b);
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
      <h3>${MODALITY[modality] || esc(modality)}</h3>
      <p class="small">Checkpoints every ${rs[0].epochs[1] - rs[0].epochs[0]} epochs up to epoch ${xMax}; one epoch is ${rs[0].steps_per_epoch} gradient steps.
        Each number is the mean over training seeds ${seeds.join(", ")}; ± is the standard deviation across seeds, in percentage points.</p>
      <div class="tw"><table>
        <thead><tr><th>Policy</th><th>Best</th><th>Last</th><th>Mean, last ${k}</th><th>Steps, last ${k}</th></tr></thead>
        <tbody>${rs.map(r => `<tr><td><span class="pol"><span class="sw" style="background:${colorOf(r.algo)}"></span>${esc(r.name)}</span></td>
            <td class="num">${acrossSeeds(r, s => Math.max(...s.success))}</td>
            <td class="num">${acrossSeeds(r, s => s.success.at(-1))}</td>
            <td class="num">${acrossSeeds(r, s => mean(s.success.slice(-k)))}</td>
            <td class="num">${Math.round(mean(r.runs.map(s => mean(s.mean_steps.slice(-k)))))}</td></tr>`).join("")}</tbody>
      </table></div>
      <div class="legend">${rs.map(r => `<span><span class="sw" style="background:${colorOf(r.algo)}"></span>${esc(r.name)}</span>`).join("")}
        <span><span class="sw band" style="background:var(--ink-3)"></span>range over seeds</span>
        <span><span class="sw ref"></span>human demo average</span></div>
      <div class="charts">
        <div><h3>Success rate</h3><div class="chart" id="cs-${gi}"></div></div>
        <div><h3>Mean episode length</h3><div class="chart" id="cl-${gi}"></div></div>
      </div>
      <details><summary>All checkpoints, mean over seeds</summary><div class="tw" style="margin-top:10px"><table>
        <thead><tr><th>Epoch</th>${rs.map(r => `<th>${SHORT[r.algo] || esc(r.algo)} success</th><th>${SHORT[r.algo] || esc(r.algo)} steps</th>`).join("")}</tr></thead>
        <tbody>${[...new Set(rs.flatMap(r => r.epochs))].sort((a, b) => a - b).map(e =>
          `<tr><td class="num">${e}</td>${rs.map(r => { const i = r.epochs.indexOf(e);
            return i < 0 ? `<td class="num">–</td><td class="num">–</td>` : `<td class="num">${pct(r.success[i])}</td><td class="num">${Math.round(r.mean_steps[i])}</td>`; }).join("")}</tr>`).join("")}
        </tbody></table></div></details>`;
    body.appendChild(panel);
    charts.push(() => {
      lineChart(document.getElementById(`cs-${gi}`), rs, { field: "success", yMax: 1, yTicks: [0, .25, .5, .75, 1], fmt: pct, band: true, xMax, label: `Success rate per checkpoint, ${modality}` });
      lineChart(document.getElementById(`cl-${gi}`), rs, { field: "mean_steps", yMax: 400, yTicks: [0, 100, 200, 300, 400], fmt: v => v, band: false, ref: data.dataset.mean_length, xMax,
        label: `Mean episode length per checkpoint, ${modality}; dashed line marks the human demo average of ${Math.round(data.dataset.mean_length)} steps` });
    });
  });
  const draw = () => charts.forEach(f => f());
  draw();
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 120); });
}

function renderRollouts(data) {
  const grid = document.getElementById("rollout-grid");
  if (!data.rollouts || !data.rollouts.length) { document.getElementById("rollouts").hidden = true; return; }
  const byExp = {};
  data.rollouts.forEach(r => (byExp[r.experiment] = byExp[r.experiment] || []).push(r));
  const algoOf = exp => (data.runs.find(r => r.experiment === exp) || {}).algo;
  grid.innerHTML = Object.entries(byExp)
    .sort(([a], [b]) => ALGO_ORDER.indexOf(algoOf(a)) - ALGO_ORDER.indexOf(algoOf(b)))
    .map(([exp, rs]) => `
    <div class="rrow">
      <h3><span class="sw" style="background:${colorOf(algoOf(exp))}"></span>${esc(rs[0].name)} <span class="small">· ${esc(rs[0].modality)}${rs[0].train_seed != null ? ` · training seed ${rs[0].train_seed}` : ""} · epoch ${rs[0].epoch}</span></h3>
      <div class="rgrid">${rs.map(r => `
        <figure>
          <video src="${esc(r.src)}" muted loop playsinline preload="metadata" controls aria-label="${esc(r.name)} rollout on seed ${r.seed}: ${r.success ? "success" : "failure"} after ${r.steps} steps"></video>
          <figcaption><span>seed ${r.seed}</span>${r.success
            ? `<span class="badge ok">✓ success · ${r.steps} steps</span>`
            : `<span class="badge no">✕ failed · ${r.steps} steps</span>`}</figcaption>
        </figure>`).join("")}
      </div>
    </div>`).join("");
  // play videos while they are on screen
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: .4 });
    grid.querySelectorAll("video").forEach(v => io.observe(v));
  }
}

fetch("data/results.json")
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(data => { renderObs(data.dataset); renderStats(data.dataset); renderResults(data); renderRollouts(data); })
  .catch(() => {
    document.getElementById("results-body").innerHTML =
      `<p class="small err">Could not load data/results.json. Serve this folder over HTTP (for example <code>python -m http.server</code>) instead of opening the file directly.</p>`;
  });
