// SPDX-License-Identifier: Apache-2.0
// Changed in the community continuation, December 2026. See CHANGES.md.
// The cascade map. One persistent SVG stage: basemap, evidence-backed region shading, consequence links with
// directional flow, nodes encoded by order, status and scale, and pan, zoom and pinch on every device.
import { coast, states } from "./data/coast.js";
import { svg, el, icon } from "./ui.js";
import { geoLayout, ringLayout, arc, arcPoint, hash, WORLD, crowded } from "./layout.js";
import { pathTo, conditional, regulator } from "./core.js";
import { createMap } from "./map.js";
import { placeFor } from "./places.js";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const STATE_LABELS = { WA: [193, 322], NT: [411, 217], SA: [391, 398], QLD: [562, 251], NSW: [517, 446], VIC: [522, 509], TAS: [549, 644] };
const ease = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;

const STATE_NAMES = { WA: "Western Australia", NT: "the Northern Territory", SA: "South Australia", QLD: "Queensland", NSW: "New South Wales", VIC: "Victoria", TAS: "Tasmania", ACT: "the ACT" };
const SOMEWHERE = / Somewhere in [^.]+\. No point is drawn\./;
const NO_PLACE = " Location not known: drawn near the organisation that links it.";
export function createStage(host, { onSelect = () => {}, onHover = () => {}, onBackground = () => {}, insets = () => ({ top: 0, right: 0, bottom: 0, left: 0 }) } = {}) {
  const root = el("div", "stage");
  const canvas = svg("svg", { class: "stage-svg", viewBox: "0 0 860 740", role: "application", "aria-label": "Cascade map. Use Tab to move between organisations." });
  const defs = svg("defs", {});
  const marker = svg("marker", { id: "arrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "5", markerHeight: "5", orient: "auto-start-reverse" }, svg("path", { d: "M0,0 L10,5 L0,10 z", class: "arrowhead" }));
  defs.append(marker);
  const world = svg("g", { class: "world" });
  const map = createMap();
  const base = svg("g", { class: "basemap", "aria-hidden": "true" }, map.root);
  const regionLayer = svg("g", { class: "regions", "aria-hidden": "true" });
  for (const [code, d] of Object.entries(states)) regionLayer.append(svg("path", { d, class: "state", "data-code": code }));
  base.append(regionLayer, svg("path", { d: coast, class: "coast" }));
  for (const [code, [x, y]] of Object.entries(STATE_LABELS)) base.append(svg("text", { x, y, class: "state-name", "text-anchor": "middle" }, code));
  const ring = svg("g", { class: "ripples", "aria-hidden": "true" });
  const links = svg("g", { class: "links" });
  const leaders = svg("g", { class: "leaders", "aria-hidden": "true" });
  const nodes = svg("g", { class: "nodes" });
  world.append(base, ring, leaders, links, nodes);
  canvas.append(defs, world);
  const banner = el("div", "sim-banner", icon("bolt", 14), el("span", "", "Simulation"));
  banner.hidden = true;
  // Says who is out of view overseas, and shows them.
  const beyond = el("button", "beyond");
  beyond.type = "button";
  beyond.hidden = true;
  beyond.onclick = () => fit(null, { all: true });
  root.append(canvas, banner, beyond);
  host.append(root);

  let graph = null,
    layout = "geo",
    pos = new Map(),
    nodeEls = new Map(),
    linkEls = new Map(),
    selected = null,
    view = { x: 0, y: 0, k: 1 },
    layers = { infrastructure: false, labels: true, money: false, flow: true, names: false, exposure: null };

  // ---------- view transform ----------
  // Glyphs, labels and line widths are sized in screen pixels: divide out both the zoom and the viewBox scale.
  let unit = 1;
  function measure() {
    const r = canvas.getBoundingClientRect();
    unit = Math.min(r.width / 860, r.height / 740) || 1;
  }
  function apply() {
    world.setAttribute("transform", `translate(${view.x.toFixed(2)} ${view.y.toFixed(2)}) scale(${view.k.toFixed(4)})`);
    root.style.setProperty("--zk", (1 / (view.k * unit)).toFixed(4));
    root.dataset.zoom = view.k > 2.2 ? "close" : view.k > 1.3 ? "mid" : "far";
    const [x0, y0] = [-view.x / view.k, -view.y / view.k];
    const { r, s, ox, oy } = viewBoxSize();
    if (!graph?.mine) map.draw([x0 - ox / s / view.k, y0 - oy / s / view.k, x0 + (r.width - ox) / s / view.k, y0 + (r.height - oy) / s / view.k], view.k * unit);
    declutter();
  }
  let tween = null;
  function animateView(to, ms = 650) {
    cancelAnimationFrame(tween);
    if (reduced() || ms === 0) {
      view = { ...to };
      return apply();
    }
    const from = { ...view },
      t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms),
        e = ease(t);
      view = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), k: lerp(from.k, to.k, e) };
      apply();
      if (t < 1) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
  }
  function viewBoxSize() {
    const r = canvas.getBoundingClientRect();
    const vb = canvas.viewBox.baseVal;
    const s = Math.min(r.width / vb.width, r.height / vb.height) || 1;
    return { r, vb, s, ox: (r.width - vb.width * s) / 2, oy: (r.height - vb.height * s) / 2 };
  }
  function toWorld(clientX, clientY) {
    const { r, s, ox, oy } = viewBoxSize();
    const sx = (clientX - r.left - ox) / s,
      sy = (clientY - r.top - oy) / s;
    return [(sx - view.x) / view.k, (sy - view.y) / view.k, sx, sy];
  }
  // On a phone the map buttons and, under them, the "overseas" button lie across the top of the map, so nothing is
  // fitted or named there.
  function room() {
    const inset = insets();
    if (innerWidth < 900 && layout === "geo" && [...pos.values()].some((p) => p.overseas)) inset.top = Math.max(inset.top, 104 + (banner.hidden ? 0 : 42));
    return inset;
  }
  // The part of the screen that panels leave uncovered, in viewBox units.
  function clear() {
    const { s, r, ox, oy } = viewBoxSize();
    const inset = room();
    return { x: (inset.left - ox) / s, y: (inset.top - oy) / s, w: Math.max(120, (r.width - inset.left - inset.right) / s), h: Math.max(120, (r.height - inset.top - inset.bottom) / s) };
  }
  // The whole world in that space. Nothing zooms out further than this.
  function worldView() {
    const c = clear();
    const k = Math.min(0.3, c.w / WORLD.width, c.h / WORLD.height);
    return { k, x: c.x + c.w / 2 - (WORLD.x + WORLD.width / 2) * k, y: c.y + c.h / 2 - (WORLD.y + WORLD.height / 2) * k };
  }
  function zoomAt(clientX, clientY, factor, animate = false) {
    const [wx, wy, sx, sy] = toWorld(clientX, clientY);
    const far = worldView();
    const k = Math.max(far.k, Math.min(6, view.k * factor));
    const to = { k, x: sx - wx * k, y: sy - wy * k };
    // Zooming out past the cascade drifts to the middle of the world, so no continent ends up behind the panel.
    if (factor < 1 && k < 0.35) {
      const t = (0.35 - k) / (0.35 - far.k);
      to.x += (far.x - to.x) * t;
      to.y += (far.y - to.y) * t;
    }
    animate ? animateView(to, 280) : ((view = to), apply());
  }
  /** Fit the given node ids (or everything) into the part of the screen that panels leave uncovered. */
  function fit(ids, { pad = 36, ms = 650, maxK = 3, all = false, to = pos } = {}) {
    const pick = ids?.length ? ids : [...pos.keys()].filter((id) => all || !pos.get(id).overseas || layout !== "geo");
    // With anyone overseas in the picture, show the whole world rather than cut a continent.
    if (all && layout === "geo" && pick.some((id) => to.get(id)?.overseas)) return animateView(worldView(), ms);
    const pts = pick.map((id) => to.get(id)?.xy).filter(Boolean);
    if (!pts.length) pts.push([60, 60], [760, 680]);
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const minSpan = 220;
    if (x1 - x0 < minSpan) [x0, x1] = [(x0 + x1) / 2 - minSpan / 2, (x0 + x1) / 2 + minSpan / 2];
    if (y1 - y0 < minSpan * 0.8) [y0, y1] = [(y0 + y1) / 2 - minSpan * 0.4, (y0 + y1) / 2 + minSpan * 0.4];
    const { x: vx0, y: vy0, w: vw, h: vh } = clear();
    const k = Math.max(worldView().k, Math.min(maxK, (vw - pad * 2) / (x1 - x0 + 30), (vh - pad * 2) / (y1 - y0 + 40)));
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2 - 8;
    animateView({ k, x: vx0 + vw / 2 - cx * k, y: vy0 + vh / 2 - cy * k }, ms);
  }

  // ---------- gestures: wheel, drag, pinch, double tap, keyboard ----------
  const pointers = new Map();
  let drag = null,
    moved = false;
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)));
    },
    { passive: false },
  );
  // Pointer capture starts only once a drag begins, so a tap or click still reaches the node under it.
  canvas.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    moved = false;
    cancelAnimationFrame(tween);
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], vx: view.x, vy: view.y };
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !drag) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const { s } = viewBoxSize();
    if (pointers.size === 2 && drag.pinch) {
      for (const id of pointers.keys()) if (!canvas.hasPointerCapture(id)) canvas.setPointerCapture(id);
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const k = Math.max(worldView().k, Math.min(6, (drag.k * d) / drag.pinch));
      const [wx, wy, sx, sy] = (() => {
        view = { ...view, x: drag.vx, y: drag.vy, k: drag.k };
        return toWorld(drag.mid[0], drag.mid[1]);
      })();
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      view = { k, x: sx - wx * k + (mid[0] - drag.mid[0]) / s, y: sy - wy * k + (mid[1] - drag.mid[1]) / s };
      moved = true;
      return apply();
    }
    const dx = (e.clientX - drag.x) / s,
      dy = (e.clientY - drag.y) / s;
    if (!moved && Math.abs(dx) + Math.abs(dy) > 3) {
      moved = true;
      canvas.setPointerCapture(e.pointerId);
    }
    if (!moved) return;
    root.classList.add("dragging");
    view = { ...view, x: drag.vx + dx, y: drag.vy + dy };
    apply();
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      drag = null;
      root.classList.remove("dragging");
    } else if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      drag = { x: p[0], y: p[1], vx: view.x, vy: view.y };
    }
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("dblclick", (e) => zoomAt(e.clientX, e.clientY, 1.8, true));
  canvas.addEventListener("click", (e) => {
    if (moved) return;
    if (!e.target.closest(".node,.link")) onBackground();
  });
  root.addEventListener("keydown", (e) => {
    if (e.target.closest("input,textarea,select")) return;
    const r = canvas.getBoundingClientRect();
    const c = [r.left + r.width / 2, r.top + r.height / 2];
    if (e.key === "+" || e.key === "=") zoomAt(...c, 1.4, true);
    else if (e.key === "-") zoomAt(...c, 1 / 1.4, true);
    else if (e.key === "0") fit();
    else return;
    e.preventDefault();
  });

  // ---------- rendering ----------
  const order = (n) => (n.depth == null ? "x" : Math.min(4, n.depth));
  function radius(n) {
    if (n.depth === 0) return 11;
    if (n.kind === "market") return 6;
    if (n.kind === "provider") return 5.5;
    const cap = n.marketCap ? Math.log10(n.marketCap) : 0;
    return Math.max(6.5, Math.min(11, 6.5 + (cap - 8) * 1.6));
  }
  function moneyHalo(n) {
    const m = (n.money || []).filter((x) => x.low != null && !conditional(x));
    if (!m.length) return 0;
    const v = Math.max(...m.map((x) => Math.abs(x.high ?? x.low)));
    return Math.min(46, 9 + Math.sqrt(v) * 1.5);
  }
  const country = (n) => (pos.get(n.id)?.overseas && placeFor(n)?.country ? ` · ${placeFor(n).country}` : "");
  function label(n) {
    const t = svg("text", { class: "label", x: 0, y: 0, "text-anchor": "middle" });
    const name = n.name.length > 30 ? n.name.slice(0, 28) + "…" : n.name;
    t.textContent = name + country(n);
    return t;
  }
  function drawNode(n) {
    const g = svg("g", {
      class: `node k-${n.kind} s-${n.status} o-${order(n)}${n.depth === 0 ? " origin" : ""}${n.standing === "possible" ? " possible" : ""}`,
      tabindex: "0",
      role: "button",
      "data-id": n.id,
      "aria-label": `${n.name}${country(n)}. ${n.kind}. ${n.depth === 0 ? "Origin" : n.standing === "possible" ? "Possible exposure" : regulator(n) ? "A report may be due" : n.depth != null ? `${n.depth} ${n.depth === 1 ? "step" : "steps"} from the hack` : "Infrastructure"}. ${n.status}.`,
    });
    const glyph = svg("g", { class: "glyph" });
    const r = radius(n);
    const halo = moneyHalo(n);
    if (halo) {
      const sign = (n.money || []).some((m) => m.sign > 0) ? "gain" : "loss";
      glyph.append(svg("circle", { r: halo, class: `money-halo ${sign}` }));
    }
    if (n.depth === 0) glyph.append(svg("circle", { r: 26, class: "pulse" }), svg("circle", { r: 26, class: "pulse late" }));
    glyph.append(svg("circle", { r: r + 7, class: "hit" }));
    if (n.kind === "market") glyph.append(svg("rect", { x: -r, y: -r, width: r * 2, height: r * 2, rx: 2, class: "dot" }));
    else if (n.kind === "provider") glyph.append(svg("path", { d: `M0,${-r - 1} L${r + 1},0 L0,${r + 1} L${-r - 1},0 Z`, class: "dot" }));
    else if (n.kind === "sector") glyph.append(svg("rect", { x: -r, y: -r, width: r * 2, height: r * 2, rx: r * 0.9, class: "dot" }));
    else glyph.append(svg("circle", { r, class: "dot" }));
    if (n.depth === 0) glyph.append(svg("circle", { r: 3.4, class: "core" }));
    // No recorded place: a question mark, shown on the map view only (see .unplaced).
    if (n.kind !== "market" && n.kind !== "sector") glyph.append(svg("text", { class: "no-place", y: 4, "text-anchor": "middle", "aria-hidden": "true" }, "?"));
    if (n.status === "confirmed" || n.status === "stated") glyph.append(svg("circle", { r: r + 3.2, class: "ring" }));
    const text = label(n);
    text.setAttribute("y", -(r + 9));
    glyph.append(text);
    g.append(glyph);
    g.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!moved) onSelect(n.id);
    });
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(n.id);
      }
    });
    g.addEventListener("pointerenter", () => hover(n.id, true));
    g.addEventListener("pointerleave", () => hover(n.id, false));
    g.addEventListener("focus", () => hover(n.id, true));
    g.addEventListener("blur", () => hover(n.id, false));
    return g;
  }
  function linkPath(l) {
    const a = pos.get(l.from)?.xy,
      b = pos.get(l.to)?.xy;
    if (!a || !b) return null;
    return arc(a, b, hash(l.id), l.kind === "infrastructure" ? 0.08 : 0.2);
  }
  function drawLink(l, depthOf) {
    const d = linkPath(l);
    if (!d) return null;
    const ord = Math.min(4, Math.max(1, depthOf(l)));
    const g = svg("g", { class: `link k-${l.kind} s-${l.status} o-${l.kind === "infrastructure" || l.kind === "obligation" ? "x" : ord}${l.standing === "possible" ? " possible" : ""}`, "data-id": l.id });
    const width = l.money?.low ? Math.min(9, 1.6 + Math.sqrt(l.money.low) * 0.35) : null;
    g.append(
      svg("path", { d, class: "hit" }),
      svg("path", { d, class: "line", pathLength: 1, ...(width ? { "stroke-width": width } : {}) }),
      svg("path", { d, class: "flow", pathLength: 1 }),
    );
    // A modelled map reads by direction, so each link gets an arrowhead at the middle of its arc, clear of the nodes.
    if (graph?.mine) {
      const a = pos.get(l.from)?.xy,
        b = pos.get(l.to)?.xy;
      const { x, y, angle } = arcPoint(a, b, hash(l.id), l.kind === "infrastructure" ? 0.08 : 0.2);
      g.append(svg("path", { d: "M0,0 L-11,-4.2 L-11,4.2 Z", class: "arrowhead", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})` }));
    }
    g.addEventListener("click", (e) => {
      e.stopPropagation();
      onSelect(l.to, { link: l.id });
    });
    return g;
  }
  function hover(id, on) {
    root.classList.toggle("hovering", on);
    for (const e of nodes.querySelectorAll(".hot")) e.classList.remove("hot");
    for (const e of links.querySelectorAll(".hot")) e.classList.remove("hot");
    if (on && graph) {
      const chain = pathTo(graph, id) || [];
      nodeEls.get(id)?.classList.add("hot");
      for (const l of chain) {
        linkEls.get(l.id)?.classList.add("hot");
        nodeEls.get(l.from)?.classList.add("hot");
        nodeEls.get(l.to)?.classList.add("hot");
      }
    }
    onHover(on ? id : null);
    declutter();
  }

  /** Draw a cascade. Nodes appear in order of consequence, each order after the last. */
  // `redraw` rebuilds every node and link: after a live run their order, amounts and names may all have changed.
  function render(g, { reveal = true, fitView = true, simulation = false, redraw = false } = {}) {
    const firstDraw = !graph || graph.incidentId !== g.incidentId || graph.origin !== g.origin;
    graph = g;
    // A map you modelled yourself is drawn as a schematic: rings, arrows, no geography. The saved layout choice is
    // left alone, so leaving the model puts the real map back exactly as it was.
    const schematic = !!g.mine;
    banner.hidden = !simulation;
    banner.querySelector("span").textContent = schematic ? "Simulation · connections, not locations" : "Simulation";
    root.classList.toggle("simulation", simulation);
    base.classList.toggle("no-geo", schematic);
    // On a schematic every modelled node shows: a hidden-exposure choice from the real map must not empty it.
    pos = (schematic || layout !== "geo" ? ringLayout : geoLayout)(g, { showProviders: layers.infrastructure, exposure: schematic ? true : layers.exposure });
    const depthOf = (l) => Math.max(g.nodes.find((n) => n.id === l.from)?.depth ?? 0, g.nodes.find((n) => n.id === l.to)?.depth ?? 0);
    const keepNodes = new Set();
    const prevNodes = nodeEls;
    nodeEls = new Map();
    const incoming = [];
    for (const n of g.nodes) {
      if (!pos.has(n.id)) continue;
      keepNodes.add(n.id);
      let e = prevNodes.get(n.id);
      if (!e || redraw || e.dataset.status !== n.status || e.dataset.kind !== n.kind || e.dataset.standing !== (n.standing || "") || firstDraw) {
        const fresh = drawNode(n);
        fresh.dataset.status = n.status;
        fresh.dataset.kind = n.kind;
        fresh.dataset.standing = n.standing || "";
        if (e) e.replaceWith(fresh);
        else incoming.push([n, fresh]);
        if (e && !firstDraw && !redraw) fresh.classList.add("changed");
        e = fresh;
      }
      const [x, y] = pos.get(n.id).xy;
      e.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      const lost = !pos.get(n.id).placed;
      e.classList.toggle("unplaced", lost);
      // Only the state is known: it is shaded and named, with no dot.
      const area = pos.get(n.id).area;
      e.classList.toggle("area", !!area);
      const label = e.querySelector(".label");
      if (label && (area || n.id === "you")) label.textContent = area && n.id === "you" ? `You: somewhere in ${STATE_NAMES[area]}` : n.name;
      const said = e.getAttribute("aria-label").replace(NO_PLACE, "").replace(SOMEWHERE, "");
      e.setAttribute("aria-label", said + (area ? ` Somewhere in ${STATE_NAMES[area]}. No point is drawn.` : lost && n.kind !== "market" && n.kind !== "sector" ? NO_PLACE : ""));
      e.classList.toggle("overseas", !!pos.get(n.id).overseas);
      nodeEls.set(n.id, e);
    }
    for (const [id, e] of prevNodes) if (!keepNodes.has(id)) leave(e);
    drawLeaders();
    const prevLinks = linkEls;
    linkEls = new Map();
    for (const l of g.links) {
      if (!pos.has(l.from) || !pos.has(l.to) || pos.get(l.from).area || pos.get(l.to).area) continue;
      let e = prevLinks.get(l.id);
      if (!e || redraw || e.dataset.status !== l.status || e.dataset.standing !== (l.standing || "") || firstDraw) {
        const fresh = drawLink(l, depthOf);
        if (!fresh) continue;
        fresh.dataset.status = l.status;
        fresh.dataset.standing = l.standing || "";
        if (e) e.replaceWith(fresh);
        else links.append(fresh);
        e = fresh;
        if (!firstDraw && !redraw) e.classList.add("entering");
      } else for (const p of e.querySelectorAll("path:not(.arrowhead)")) p.setAttribute("d", linkPath(l));
      linkEls.set(l.id, e);
    }
    for (const [id, e] of prevLinks) if (!linkEls.has(id)) leave(e);
    // Reveal in order of consequence.
    const byDepth = (n) => (n.depth == null ? 6 : n.depth);
    incoming.sort((a, b) => byDepth(a[0]) - byDepth(b[0]));
    const stepMs = reduced() || !reveal ? 0 : firstDraw ? 340 : 0;
    for (const [i, [n, e]] of incoming.entries()) {
      const delay = stepMs * byDepth(n) + (stepMs ? (i % 9) * 26 : 0);
      e.style.setProperty("--delay", `${delay}ms`);
      e.classList.add("entering");
      nodes.append(e);
    }
    if (firstDraw && stepMs) for (const e of linkEls.values()) e.classList.add("entering");
    if (firstDraw && stepMs) {
      for (const [id, e] of linkEls) {
        const l = g.links.find((x) => x.id === id);
        const d = Math.max(g.nodes.find((n) => n.id === l.from)?.depth ?? 0, g.nodes.find((n) => n.id === l.to)?.depth ?? 0);
        e.style.setProperty("--delay", `${Math.max(0, stepMs * d - 160)}ms`);
      }
      ripple(g, stepMs);
    }
    nodes.append(...[...nodeEls.values()].filter((e) => e.classList.contains("origin")));
    if (selected) select(selected, { silent: true });
    if (fitView) fit(null, { ms: firstDraw ? 900 : 500 });
  }
  function drawLeaders() {
    leaders.replaceChildren(
      ...[...pos]
        .filter(([, v]) => v.home)
        .flatMap(([, v]) => [
          svg("line", { x1: v.home[0], y1: v.home[1], x2: v.xy[0], y2: v.xy[1], class: "leader" }),
          svg("circle", { cx: v.home[0], cy: v.home[1], r: 1.8, class: "leader-dot" }),
        ]),
    );
  }
  // Each name takes a free spot beside its node, or a little further out with a line to it. A name with no free
  // spot is hidden, lowest priority first. Hover or select shows any label.
  const REACH = 170;
  let declutterTimer = 0;
  let settleTimer = 0;
  // The map's own buttons and notices are taken space: no name runs under them.
  function underButtons() {
    const c = canvas.getBoundingClientRect();
    return [...document.querySelectorAll("#map-ui .tool-group, #map-ui .legend, .beyond, .sim-banner")]
      // Buttons inside a closed menu are not on the map, though the browser still gives them a box.
      .filter((e) => !e.closest("details:not([open]) > :not(summary)"))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width && r.height)
      .map((r) => [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]);
  }
  function declutter() {
    clearTimeout(declutterTimer);
    clearTimeout(settleTimer);
    declutterTimer = setTimeout(() => {
      if (!graph) return;
      pointBeyond();
      const { s, ox, oy } = viewBoxSize();
      const byId = new Map(graph.nodes.map((n) => [n.id, n]));
      const prio = (n, e) =>
        (e.classList.contains("selected") ? 1000 : 0) +
        (e.classList.contains("hot") ? 900 : 0) +
        (n.depth === 0 ? 800 : 0) +
        (e.classList.contains("dim") ? -600 : 0) +
        (e.classList.contains("on-path") ? 400 : 0) +
        ((n.money || []).some((m) => m.low != null) ? 120 : 0) +
        (["confirmed", "stated"].includes(n.status) ? 90 : n.status === "estimated" ? 50 : 0) +
        (n.kind === "organisation" ? 30 : n.kind === "sector" ? 25 : 0) -
        (n.depth ?? 5) * 8;
      const all = [...nodeEls].map(([id, e]) => ({ id, e, n: byId.get(id) })).filter((x) => x.n);
      for (const { id, e } of all.filter((x) => pos.get(x.id)?.area)) {
        const label = e.querySelector(".label");
        e.querySelector(".tether")?.remove();
        e.classList.remove("label-off");
        label?.setAttribute("x", "0");
        label?.setAttribute("y", "4");
      }
      const items = all.filter((x) => !pos.get(x.id)?.area);
      items.sort((a, b) => prio(b.n, b.e) - prio(a.n, a.e));
      if (layers.names) return nameAll(items.filter((x) => pos.get(x.id) && x.e.querySelector(".label")));
      const { r: frame } = viewBoxSize();
      const inset = room();
      const [left, top, right, bottom] = [inset.left, inset.top, frame.width - inset.right, frame.height - inset.bottom];
      const at = (id) => {
        const xy = pos.get(id)?.xy;
        return xy && [ox + s * (view.x + view.k * xy[0]), oy + s * (view.y + view.k * xy[1])];
      };
      // Every dot is taken before any name is placed, so no name ever covers a node.
      const boxes = items.filter((x) => at(x.id)).map(({ id, n }) => {
        const [x, y] = at(id);
        return [x - radius(n), y - radius(n), x + radius(n), y + radius(n)];
      });
      boxes.push(...underButtons());
      const clear = (c) => !boxes.some((b) => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]);
      const centre = at(graph.nodes.find((n) => n.depth === 0)?.id) || [(left + right) / 2, (top + bottom) / 2];
      for (const { id, e, n } of items) {
        const xy = at(id);
        const label = e.querySelector(".label");
        if (!xy || !label) continue;
        e.querySelector(".tether")?.remove();
        const [sx, sy] = xy;
        const rad = radius(n);
        const w = (label.getComputedTextLength() || label.textContent.length * 7) + 6,
          h = n.depth === 0 ? 20 : 16;
        const box = (dx, dy) => [sx + dx - w / 2, sy + dy - h / 2, sx + dx + w / 2, sy + dy + h / 2];
        // The name of a node in view must be in view too, not under a panel.
        const inView = sx >= left && sx <= right && sy >= top && sy <= bottom;
        const free = (c) => (!inView || (c[0] >= left && c[1] >= top && c[2] <= right && c[3] <= bottom)) && clear(c);
        let spot = null,
          line = [];
        // Above the node first, then below, right and left of it.
        spot = [[0, -(rad + 1 + h / 2)], [0, rad + 3 + h / 2], [rad + 4 + w / 2, 0], [-(rad + 4 + w / 2), 0]].find(([dx, dy]) => free(box(dx, dy)));
        // Then further out, pointing away from the origin first, joined to the node by a line.
        const out = Math.atan2(sy - centre[1], sx - centre[0]);
        for (let d = rad + 16; !spot && d <= rad + REACH; d += 9)
          for (let k = 0; !spot && k < 24; k++) {
            const a = out + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 12;
            // The label's near edge sits d from the node, whichever side it is on.
            const dx = Math.cos(a) * d + (Math.cos(a) * w) / 2,
              dy = Math.sin(a) * d + (Math.sin(a) * h) / 2;
            if (!free(box(dx, dy))) continue;
            const way = tether(dx, dy, w, h, rad);
            // A line may not run through another name or node.
            if (way.points.every(([px, py]) => free([sx + px - 1, sy + py - 1, sx + px + 1, sy + py + 1]))) [spot, line] = [[dx, dy], way.points];
          }
        const [dx, dy] = spot || [0, -(rad + 1 + h / 2)];
        label.setAttribute("x", dx.toFixed(1));
        label.setAttribute("y", (dy + 4).toFixed(1));
        e.classList.toggle("label-off", !spot);
        if (!spot) continue;
        boxes.push(box(dx, dy));
        for (const [px, py] of line) boxes.push([sx + px - 1, sy + py - 1, sx + px + 1, sy + py + 1]);
        if (line.length) label.before(svg("line", { class: "tether", ...tether(dx, dy, w, h, rad).ends }));
      }
      // Once the map has stopped moving: sizes are still easing when names are placed, and a font may arrive late.
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const shown = items.filter((x) => x.e.isConnected && !x.e.classList.contains("label-off") && x.e.querySelector(".label"));
        for (const i of crowded(shown.map((x) => x.e.querySelector(".label").getBoundingClientRect()))) {
          shown[i].e.classList.add("label-off");
          shown[i].e.querySelector(".tether")?.remove();
        }
      }, 700);
    }, 60);
  }
  document.fonts?.ready.then(() => declutter());
  function pointBeyond() {
    const { r, s, ox, oy } = viewBoxSize();
    const inset = insets();
    const out = graph.nodes.filter((n) => {
      const p = pos.get(n.id);
      if (!p?.overseas) return false;
      const [x, y] = [ox + s * (view.x + view.k * p.xy[0]), oy + s * (view.y + view.k * p.xy[1])];
      return x < inset.left || y < inset.top || x > r.width - inset.right || y > r.height - inset.bottom;
    });
    beyond.hidden = layout !== "geo" || !out.length;
    if (beyond.hidden) return;
    const origin = out.find((n) => n.depth === 0);
    beyond.replaceChildren(icon("pin", 14), el("span", "", origin ? `${origin.name} is in ${placeFor(origin).country.replace(/^(?=United|Netherlands|Philippines)/, "the ")}. Show it` : `${out.length} ${out.length === 1 ? "company is" : "companies are"} overseas. Show ${out.length === 1 ? "it" : "them"}`));
    beyond.style.left = `${(inset.left + r.width - inset.right) / 2}px`;
    beyond.style.maxWidth = `${r.width - inset.left - inset.right - 24}px`;
    // On phones it goes under the map buttons.
    beyond.style.top = `${(innerWidth < 900 ? 58 : inset.top + 14) + (banner.hidden ? 0 : 42)}px`;
  }
  // The line from a node's edge to the nearest point of its name, and points along it for keeping it clear.
  function tether(dx, dy, w, h, rad) {
    const ex = Math.max(dx - w / 2, Math.min(0, dx + w / 2)),
      ey = Math.max(dy - h / 2, Math.min(0, dy + h / 2)),
      far = Math.hypot(ex, ey) || 1;
    const points = [];
    for (let d = rad + 3; d < far - 3; d += 4) points.push([(ex / far) * d, (ey / far) * d]);
    return { points, ends: { x1: (ex / far) * rad, y1: (ey / far) * rad, x2: ex, y2: ey } };
  }
  // Every node gets its name: each label takes the nearest free space, joined to its node by a line when moved away.
  function nameAll(items) {
    const { r, s, ox, oy } = viewBoxSize();
    const inset = room();
    const [left, top, right, bottom] = [inset.left, inset.top, r.width - inset.right, r.height - inset.bottom];
    const at = (id) => [ox + s * (view.x + view.k * pos.get(id).xy[0]), oy + s * (view.y + view.k * pos.get(id).xy[1])];
    const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const taken = items.map(({ id, n }) => {
      const [x, y] = at(id);
      return [x - radius(n), y - radius(n), x + radius(n), y + radius(n)];
    });
    taken.push(...underButtons());
    for (const { id, e, n } of items) {
      const label = e.querySelector(".label");
      e.querySelector(".tether")?.remove();
      e.classList.remove("label-off");
      const [x, y] = at(id);
      const w = label.getComputedTextLength() + 4,
        h = n.depth === 0 ? 18 : 14,
        rad = radius(n);
      // Above, below, right and left of the node first, then wider and wider circles around it.
      const spots = [[0, -(rad + 3 + h / 2)], [0, rad + 3 + h / 2], [rad + 4 + w / 2, 0], [-(rad + 4 + w / 2), 0]];
      for (let d = rad + 16; d <= 460; d += 10)
        for (let a = 0; a < 20; a++) {
          const t = (a * Math.PI) / 10 - Math.PI / 2;
          spots.push([Math.cos(t) * (d + w / 2), Math.sin(t) * d]);
        }
      let best = spots[0],
        box = null,
        cost = Infinity;
      for (const [dx, dy] of spots) {
        const b = [x + dx - w / 2, y + dy - h / 2, x + dx + w / 2, y + dy + h / 2];
        let c = b[0] < left || b[1] < top || b[2] > right || b[3] > bottom ? 1e6 : 0;
        for (const t of taken) c += overlap(t, b);
        if (c < cost) [best, box, cost] = [[dx, dy], b, c];
        if (!c) break;
      }
      taken.push(box);
      const [dx, dy] = best;
      label.setAttribute("x", dx.toFixed(1));
      label.setAttribute("y", (dy + 4).toFixed(1));
      // The line ends at the nearest point of the label.
      const ex = Math.max(dx - w / 2, Math.min(0, dx + w / 2)),
        ey = Math.max(dy - h / 2, Math.min(0, dy + h / 2)),
        far = Math.hypot(ex, ey);
      if (far > rad + 8) label.before(svg("line", { class: "tether", x1: (ex / far) * rad, y1: (ey / far) * rad, x2: ex, y2: ey }));
    }
  }
  function leave(e) {
    if (reduced()) return e.remove();
    e.classList.add("leaving");
    setTimeout(() => e.remove(), 420);
  }
  function ripple(g, stepMs) {
    ring.replaceChildren();
    const o = pos.get(g.nodes.find((n) => n.depth === 0)?.id);
    if (!o) return;
    const max = Math.max(1, ...g.nodes.map((n) => n.depth ?? 0));
    for (let d = 1; d <= max; d++) {
      const c = svg("circle", { cx: o.xy[0], cy: o.xy[1], r: 12, class: `ripple o-${Math.min(4, d)}` });
      c.style.setProperty("--delay", `${stepMs * (d - 1)}ms`);
      ring.append(c);
    }
    setTimeout(() => ring.replaceChildren(), stepMs * max + 1800);
  }
  /** Morph between geographic and ring layouts. */
  function setLayout(next) {
    // A modelled map has no geography, so its schematic layout is not switchable.
    if (next === layout || !graph || graph.mine) return;
    const from = new Map([...pos].map(([k, v]) => [k, [...v.xy]]));
    layout = next;
    root.dataset.layout = next;
    const target = (next === "geo" ? geoLayout : ringLayout)(graph, { showProviders: layers.infrastructure, exposure: layers.exposure });
    const t0 = performance.now(),
      ms = reduced() ? 0 : 850;
    const frame = (now) => {
      const t = ms ? Math.min(1, (now - t0) / ms) : 1,
        e = ease(t);
      for (const [id, v] of target) {
        const a = from.get(id) || v.xy;
        pos.set(id, { ...v, xy: [lerp(a[0], v.xy[0], e), lerp(a[1], v.xy[1], e)] });
        const n = nodeEls.get(id);
        if (n) n.setAttribute("transform", `translate(${pos.get(id).xy[0].toFixed(1)} ${pos.get(id).xy[1].toFixed(1)})`);
      }
      for (const [id, g] of linkEls) {
        const l = graph.links.find((x) => x.id === id);
        const d = l && linkPath(l);
        if (d) for (const p of g.querySelectorAll("path:not(.arrowhead)")) p.setAttribute("d", d);
      }
      if (t < 1) requestAnimationFrame(frame);
      else render(graph, { reveal: false, fitView: false });
    };
    requestAnimationFrame(frame);
    base.classList.toggle("faded", next === "rings");
    fit([...target].filter(([, v]) => next === "rings" || !v.overseas).map(([id]) => id), { ms: 850, to: target });
  }
  function select(id, { silent = false, focus = true } = {}) {
    selected = id;
    for (const e of nodes.querySelectorAll(".selected,.on-path")) e.classList.remove("selected", "on-path");
    for (const e of links.querySelectorAll(".on-path")) e.classList.remove("on-path");
    root.classList.toggle("has-selection", !!id);
    if (!id || !graph) return;
    nodeEls.get(id)?.classList.add("selected");
    const chain = pathTo(graph, id) || [];
    const ids = new Set([id]);
    for (const l of chain) {
      linkEls.get(l.id)?.classList.add("on-path");
      ids.add(l.from);
      ids.add(l.to);
    }
    for (const n of ids) nodeEls.get(n)?.classList.add("on-path");
    if (focus && !silent) fit([...ids], { maxK: 2.4, pad: 90 });
    declutter();
  }
  function setRegions(codes = [], cls = "affected") {
    for (const p of regionLayer.children) {
      p.classList.toggle(cls, codes.includes(p.dataset.code) || (p.dataset.code === "QLD" && codes.includes("SEQ")));
    }
  }
  function setLayer(name, on) {
    layers[name] = on;
    root.classList.toggle(`layer-${name}`, on);
    if (name === "names") declutter();
    if ((name === "infrastructure" || name === "exposure") && graph) render(graph, { reveal: false, fitView: false });
  }
  function pulseNode(id) {
    const e = nodeEls.get(id);
    if (!e || reduced()) return;
    e.classList.remove("asking");
    void e.getBoundingClientRect();
    e.classList.add("asking");
  }
  /** Dim everything outside `keep` (a Set of node ids). Pass null to clear. */
  function dim(keep) {
    root.classList.toggle("dimming", !!keep);
    for (const [id, e] of nodeEls) e.classList.toggle("dim", !!keep && !keep.has(id));
    if (!graph) return;
    for (const [id, e] of linkEls) {
      const l = graph.links.find((x) => x.id === id);
      e.classList.toggle("dim", !!keep && !(l && keep.has(l.from) && keep.has(l.to)));
    }
    declutter();
  }
  function focusNode(id) {
    nodeEls.get(id)?.focus({ preventScroll: true });
  }
  new ResizeObserver(() => {
    measure();
    if (graph) fit(null, { ms: 0 });
    else apply();
  }).observe(canvas);
  measure();
  apply();
  return {
    root,
    render,
    select,
    fit,
    fitAll: () => fit(null, { all: true }),
    setLayout,
    setLayer,
    setRegions,
    pulseNode,
    focusNode,
    dim,
    zoom: (f) => {
      const r = canvas.getBoundingClientRect();
      zoomAt(r.left + r.width / 2, r.top + r.height / 2, f, true);
    },
    get layout() {
      return layout;
    },
    get layers() {
      return { ...layers };
    },
    get graph() {
      return graph;
    },
  };
}
