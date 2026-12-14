import type { VerificationRow } from "@/lib/verification/types";

const BG = "#0f1419";
const AMBER = "#ffc174";
const MINT = "#4edea3";
const BLUE = "#6ec8ff";
const CREAM = "#d8c3ad";
const MUTED = "#a08e7a";
const CARD = "#12171d";
const GRID = "#534434";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function chartDecisionSpace(rows: VerificationRow[]): string {
  const W = 740;
  const H = 480;
  const pad = { l: 72, r: 36, t: 58, b: 78 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const innerPadX = 24;
  const innerPadY = 24;
  const usableW = plotW - innerPadX * 2;
  const usableH = plotH - innerPadY * 2;
  const maxJ = Math.max(20, Math.ceil(Math.max(...rows.map((r) => r.jitter_px)) / 5) * 5);
  const maxE = Math.max(3, ...rows.map((r) => r.edge_pressure));

  const xFor = (j: number) => pad.l + innerPadX + (j / maxJ) * usableW;
  const yFor = (e: number) => pad.t + innerPadY + usableH - (e / maxE) * usableH;

  const colors: Record<string, string> = {
    high_jitter: AMBER,
    restricted_rom: MINT,
    mixed_impairment: BLUE,
    baseline_sufficient: CREAM,
  };

  // Gridlines + numeric ticks
  const xTicks: string[] = [];
  const stepJ = maxJ <= 20 ? 5 : 5;
  for (let j = 0; j <= maxJ; j += stepJ) {
    const x = xFor(j);
    xTicks.push(
      `<line x1="${x.toFixed(1)}" y1="${pad.t}" x2="${x.toFixed(1)}" y2="${pad.t + plotH}" stroke="${GRID}" stroke-opacity="0.28" stroke-dasharray="3 3"/>` +
        `<text x="${x.toFixed(1)}" y="${pad.t + plotH + 16}" text-anchor="middle" fill="${MUTED}" font-size="10" font-family="ui-monospace,monospace">${j}</text>`,
    );
  }

  const yTicks: string[] = [];
  for (let e = 0; e <= maxE; e += 1) {
    const y = yFor(e);
    yTicks.push(
      `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${pad.l + plotW}" y2="${y.toFixed(1)}" stroke="${GRID}" stroke-opacity="0.28" stroke-dasharray="3 3"/>` +
        `<text x="${pad.l - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${MUTED}" font-size="10" font-family="ui-monospace,monospace">${e}</text>`,
    );
  }

  // Compute coordinates and group close neighbors to prevent label collisions
  const coords = rows.map((r) => ({
    r,
    x: xFor(r.jitter_px),
    y: yFor(r.edge_pressure),
  }));

  const clusterOffsets: Array<{ dx: number; dy: number; anchor: "start" | "middle" | "end" }> = [
    { dx: -12, dy: -16, anchor: "end" },
    { dx: 0, dy: 24, anchor: "middle" },
    { dx: 12, dy: -16, anchor: "start" },
    { dx: 14, dy: 4, anchor: "start" },
  ];

  // Assign deterministic non-overlapping label positions for close points
  const placed: Array<{ x: number; y: number; lx: number; ly: number; anchor: string; id: string; color: string; needsLeader: boolean }> = [];
  const visited = new Set<number>();

  for (let i = 0; i < coords.length; i++) {
    if (visited.has(i)) continue;
    const cluster = [i];
    visited.add(i);
    for (let j = i + 1; j < coords.length; j++) {
      if (visited.has(j)) continue;
      const closeToCluster = cluster.some(
        (ci) =>
          Math.abs(coords[ci]!.x - coords[j]!.x) < 42 &&
          Math.abs(coords[ci]!.y - coords[j]!.y) < 22,
      );
      if (closeToCluster) {
        cluster.push(j);
        visited.add(j);
      }
    }

    cluster.sort((a, b) => coords[a]!.x - coords[b]!.x);

    if (cluster.length === 1) {
      const c = coords[cluster[0]!]!;
      const nearBottom = c.y > pad.t + plotH - 36;
      placed.push({
        x: c.x,
        y: c.y,
        lx: c.x + 12,
        ly: nearBottom ? c.y - 10 : c.y + 4,
        anchor: "start",
        id: c.r.id,
        color: colors[c.r.routed_archetype] ?? CREAM,
        needsLeader: false,
      });
    } else if (cluster.length === 2) {
      const [i0, i1] = cluster;
      const c0 = coords[i0!]!;
      const c1 = coords[i1!]!;
      placed.push({
        x: c0.x,
        y: c0.y,
        lx: c0.x - 10,
        ly: c0.y - 16,
        anchor: "end",
        id: c0.r.id,
        color: colors[c0.r.routed_archetype] ?? CREAM,
        needsLeader: true,
      });
      placed.push({
        x: c1.x,
        y: c1.y,
        lx: c1.x + 14,
        ly: c1.y - 16,
        anchor: "start",
        id: c1.r.id,
        color: colors[c1.r.routed_archetype] ?? CREAM,
        needsLeader: true,
      });
    } else {
      cluster.forEach((idx, k) => {
        const c = coords[idx]!;
        const off = clusterOffsets[k % clusterOffsets.length]!;
        placed.push({
          x: c.x,
          y: c.y,
          lx: c.x + off.dx,
          ly: c.y + off.dy,
          anchor: off.anchor,
          id: c.r.id,
          color: colors[c.r.routed_archetype] ?? CREAM,
          needsLeader: true,
        });
      });
    }
  }

  const pts = placed
    .map((p) => {
      const leader = p.needsLeader
        ? `<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${p.lx.toFixed(1)}" y2="${(p.ly - 3).toFixed(1)}" stroke="${MUTED}" stroke-opacity="0.55" stroke-width="1"/>`
        : "";
      return `<g>
        ${leader}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7.5" fill="${p.color}" fill-opacity="0.9" stroke="${BG}" stroke-width="2"/>
        <text x="${p.lx.toFixed(1)}" y="${p.ly.toFixed(1)}" text-anchor="${p.anchor}" fill="${CREAM}" font-size="11" font-family="ui-monospace,monospace">${esc(p.id)}</text>
      </g>`;
    })
    .join("\n");

  const legend = Object.entries(colors)
    .map(([k, c], i) => {
      const x = pad.l + i * 160;
      return `<circle cx="${x}" cy="${H - 18}" r="5" fill="${c}"/><text x="${x + 10}" y="${H - 14}" fill="${MUTED}" font-size="10.5" font-family="system-ui,-apple-system,sans-serif">${esc(k)}</text>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <text x="${pad.l}" y="28" fill="${AMBER}" font-size="16" font-family="system-ui,-apple-system,sans-serif" font-weight="600">Decision space · synthetic profiles S01–S10</text>
  <text x="${pad.l}" y="46" fill="${MUTED}" font-size="11" font-family="system-ui,-apple-system,sans-serif">Measured jitter (px) vs. flagged edge zones (simulated trajectories, not human trials)</text>
  <rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" rx="4" fill="${CARD}" stroke="${GRID}" stroke-opacity="0.45"/>
  ${xTicks.join("\n  ")}
  ${yTicks.join("\n  ")}
  <text x="${pad.l + plotW / 2}" y="${H - 42}" fill="${MUTED}" font-size="11" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif">jitter_px (px) →</text>
  <text x="20" y="${pad.t + plotH / 2}" fill="${MUTED}" font-size="11" text-anchor="middle" transform="rotate(-90 20 ${pad.t + plotH / 2})" font-family="system-ui,-apple-system,sans-serif">edge zones flagged →</text>
  ${pts}
  ${legend}
</svg>`;
}

export function chartFittsCost(rows: VerificationRow[]): string {
  const W = 860;
  const rowH = 36;
  const topY = 66;
  const H = topY + rows.length * rowH + 60;
  const padL = 64;
  const barMax = 480;
  const maxId = Math.max(
    12,
    Math.ceil(
      Math.max(...rows.flatMap((r) => [r.baseline_id_bits, r.adapted_id_bits])) /
        3,
    ) * 3,
  );

  const gridLines: string[] = [];
  for (let v = 0; v <= maxId; v += 3) {
    const x = padL + (v / maxId) * barMax;
    gridLines.push(
      `<line x1="${x.toFixed(1)}" y1="${topY - 6}" x2="${x.toFixed(1)}" y2="${topY + rows.length * rowH - 6}" stroke="${GRID}" stroke-opacity="0.28" stroke-dasharray="3 3"/>` +
        `<text x="${x.toFixed(1)}" y="${topY + rows.length * rowH + 10}" text-anchor="middle" fill="${MUTED}" font-size="10" font-family="ui-monospace,monospace">${v} bits</text>`,
    );
  }

  const bars = rows
    .map((r, i) => {
      const y = topY + i * rowH;
      const bW = (r.baseline_id_bits / maxId) * barMax;
      const aW = (r.adapted_id_bits / maxId) * barMax;
      return `<g>
        <text x="16" y="${y + 16}" fill="${CREAM}" font-size="12" font-family="ui-monospace,monospace">${esc(r.id)}</text>
        <rect x="${padL}" y="${y}" width="${bW.toFixed(1)}" height="11" rx="3" fill="${AMBER}" fill-opacity="0.8"/>
        <rect x="${padL}" y="${y + 13}" width="${aW.toFixed(1)}" height="11" rx="3" fill="${MINT}" fill-opacity="0.88"/>
        <text x="${padL + barMax + 14}" y="${y + 15}" fill="${MUTED}" font-size="10.5" font-family="ui-monospace,monospace">${r.baseline_id_bits.toFixed(2)} → ${r.adapted_id_bits.toFixed(2)} bits · neck ${r.baseline_neck_pct.toFixed(0)}%→${r.adapted_neck_pct.toFixed(0)}%</text>
      </g>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <text x="16" y="28" fill="${AMBER}" font-size="16" font-family="system-ui,-apple-system,sans-serif" font-weight="600">Fitts's Law motor cost · Baseline vs. Adapted</text>
  <text x="16" y="46" fill="${MUTED}" font-size="11" font-family="system-ui,-apple-system,sans-serif">Σ log₂(D/W + 1) bits on a 1440×900 path (lower is easier; theoretical geometry)</text>
  ${gridLines.join("\n  ")}
  ${bars}
  <rect x="16" y="${H - 26}" width="12" height="10" rx="2" fill="${AMBER}" fill-opacity="0.8"/>
  <text x="34" y="${H - 17}" fill="${MUTED}" font-size="10.5" font-family="system-ui,-apple-system,sans-serif">Baseline</text>
  <rect x="104" y="${H - 26}" width="12" height="10" rx="2" fill="${MINT}" fill-opacity="0.88"/>
  <text x="122" y="${H - 17}" fill="${MUTED}" font-size="10.5" font-family="system-ui,-apple-system,sans-serif">Adapted</text>
</svg>`;
}

export function chartLlmReliability(rows: VerificationRow[]): string {
  const W = 740;
  const H = 330;
  const routed = rows.filter((r) => r.archetype_match).length;
  const zodOk = rows.filter((r) => r.zod_ok).length;
  const live = rows.filter((r) => r.adapt_mode === "Live LLM").length;
  const avgScale =
    rows.reduce((a, r) => a + r.adapted_w_min / Math.max(1, r.baseline_w_min), 0) /
    rows.length;

  const metrics = [
    {
      label: "Rule-composer archetype routing accuracy",
      value: routed / rows.length,
      color: MINT,
      display: `${Math.round((routed / rows.length) * 100)}% (${routed}/${rows.length})`,
    },
    {
      label: "Final AdaptedUISpec Zod schema pass",
      value: zodOk / rows.length,
      color: BLUE,
      display: `${Math.round((zodOk / rows.length) * 100)}% (${zodOk}/${rows.length})`,
    },
    {
      label: "Live LLM accepted directly (remainder safely fell back)",
      value: live / rows.length,
      color: AMBER,
      display: `${Math.round((live / rows.length) * 100)}% (${live}/${rows.length})`,
    },
    {
      label: "Mean minimum target width gain vs. 16px baseline (0×–4× scale)",
      value: Math.min(1, avgScale / 4),
      color: CREAM,
      display: `${avgScale.toFixed(2)}×`,
    },
  ];

  const blocks = metrics
    .map((m, i) => {
      const y = 78 + i * 58;
      const barW = 500;
      const w = barW * m.value;
      return `<g>
        <text x="24" y="${y}" fill="${CREAM}" font-size="12.5" font-family="system-ui,-apple-system,sans-serif">${esc(m.label)}</text>
        <rect x="24" y="${y + 8}" width="${barW}" height="16" rx="8" fill="${CARD}" stroke="${GRID}" stroke-opacity="0.35"/>
        <rect x="24" y="${y + 8}" width="${w.toFixed(1)}" height="16" rx="8" fill="${m.color}"/>
        <text x="${24 + barW + 14}" y="${y + 20}" fill="${AMBER}" font-size="12" font-family="ui-monospace,monospace">${esc(m.display)}</text>
      </g>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <text x="24" y="28" fill="${AMBER}" font-size="16" font-family="system-ui,-apple-system,sans-serif" font-weight="600">Routing &amp; schema reliability · S01–S10</text>
  <text x="24" y="48" fill="${MUTED}" font-size="11" font-family="system-ui,-apple-system,sans-serif">Synthetic algorithmic verification (not a human study)</text>
  ${blocks}
</svg>`;
}
