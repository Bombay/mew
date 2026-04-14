#!/usr/bin/env node
// Mew — visualize.mjs
// graph.json + index.md → 인터랙티브 HTML 그래프 (vis-network CDN)

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const wikiArg = process.argv[2];
if (!wikiArg) {
  console.error("Usage: node visualize.mjs <wiki-path>");
  process.exit(1);
}
const WIKI = resolve(wikiArg);
const graphPath = join(WIKI, "_state", "graph.json");
const indexPath = join(WIKI, "index.md");
const outPath = join(WIKI, "_state", "graph.html");

if (!existsSync(graphPath)) {
  console.error(`graph.json을 찾을 수 없습니다: ${graphPath}`);
  process.exit(2);
}

let graph;
try {
  graph = JSON.parse(readFileSync(graphPath, "utf-8"));
} catch (e) {
  console.error(`graph.json 파싱 실패: ${e.message}`);
  process.exit(3);
}

const edges = Array.isArray(graph.edges) ? graph.edges : [];
if (edges.length === 0) {
  console.error("graph.json에 엣지가 없습니다. 먼저 /mew:absorb 로 위키를 채워주세요.");
  process.exit(4);
}

// index.md에서 page → title 매핑 추출 ([title](wiki/path.md) — summary)
const indexMap = new Map();
if (existsSync(indexPath)) {
  const md = readFileSync(indexPath, "utf-8");
  const re = /\[([^\]]+)\]\(wiki\/([^)]+)\.md\)(?:\s*[—\-:]\s*(.+))?/g;
  let m;
  while ((m = re.exec(md)) !== null) {
    const id = m[2].trim();
    indexMap.set(id, { title: m[1].trim(), summary: (m[3] || "").trim() });
  }
}

// edges에서 노드 ID 수집
const nodeIds = new Set();
for (const e of edges) {
  if (e.s) nodeIds.add(e.s);
  if (e.t) nodeIds.add(e.t);
}

// 노드 메타 — type은 ID의 첫 segment (people/alice → person)
const TYPE_MAP = { people: "person", org: "org", projects: "project", services: "service", decisions: "decision", processes: "process", concepts: "concept", eras: "era", incidents: "incident" };
const TYPE_COLORS = { person: "#4FC3F7", org: "#BA68C8", project: "#81C784", service: "#FFB74D", decision: "#FFD54F", process: "#A1887F", concept: "#90A4AE", era: "#F06292", incident: "#E57373", unknown: "#9E9E9E" };
const RELATION_COLORS = { leads: "#FFD54F", belongs_to: "#BA68C8", implements: "#81C784", affects: "#FFB74D", depends_on: "#4FC3F7", originated_from: "#A1887F", supersedes: "#E57373", blocks: "#EF5350", related_to: "#90A4AE" };

const nodes = [];
for (const id of nodeIds) {
  const seg = id.split("/")[0] || "";
  const type = TYPE_MAP[seg] || "unknown";
  const meta = indexMap.get(id) || {};
  const label = meta.title || id.split("/").slice(1).join("/") || id;
  nodes.push({
    id,
    label,
    type,
    title: meta.summary || label,
    summary: meta.summary || "",
    file: `wiki/${id}.md`,
    color: TYPE_COLORS[type] || TYPE_COLORS.unknown,
  });
}

const visEdges = edges.map((e, i) => ({
  id: `e${i}`,
  from: e.s,
  to: e.t,
  label: e.r || "",
  relation: e.r || "",
  color: { color: RELATION_COLORS[e.r] || "#666", opacity: 0.6 },
}));

const types = Array.from(new Set(nodes.map((n) => n.type))).sort();

const dataJson = JSON.stringify({ nodes, edges: visEdges, types, wiki: WIKI });

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<title>Mew Wiki Graph</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/vis-network/9.1.9/standalone/umd/vis-network.min.js"></script>
<style>
  html, body { margin: 0; padding: 0; height: 100%; background: #0d1117; color: #c9d1d9; font-family: -apple-system, "SF Pro Text", "Helvetica Neue", sans-serif; }
  #graph { position: absolute; inset: 0; }
  .panel { position: absolute; background: rgba(22,27,34,0.92); border: 1px solid #30363d; border-radius: 8px; padding: 12px 14px; font-size: 13px; backdrop-filter: blur(6px); z-index: 10; }
  #search-panel { top: 16px; left: 16px; max-width: 280px; }
  #filter-panel { top: 16px; right: 16px; max-width: 240px; max-height: calc(100% - 32px); overflow: auto; }
  #info-panel { bottom: 16px; left: 16px; max-width: 360px; display: none; }
  #stats { bottom: 16px; right: 16px; font-size: 11px; opacity: 0.7; }
  input[type=text] { width: 100%; padding: 6px 8px; background: #0d1117; border: 1px solid #30363d; border-radius: 4px; color: #c9d1d9; font-size: 13px; box-sizing: border-box; }
  label { display: flex; align-items: center; gap: 6px; padding: 3px 0; cursor: pointer; user-select: none; }
  label .swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
  h3 { margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; color: #8b949e; }
  .info-title { font-size: 15px; font-weight: 600; margin-bottom: 4px; color: #f0f6fc; }
  .info-meta { font-size: 11px; color: #8b949e; margin-bottom: 6px; }
  .info-summary { font-size: 12px; line-height: 1.5; }
  .info-link { display: inline-block; margin-top: 8px; color: #58a6ff; font-size: 12px; text-decoration: none; }
  .info-link:hover { text-decoration: underline; }
</style>
</head>
<body>
<div id="graph"></div>

<div id="search-panel" class="panel">
  <h3>Search</h3>
  <input id="search" type="text" placeholder="노드 이름 검색…" />
</div>

<div id="filter-panel" class="panel">
  <h3>Type Filter</h3>
  <div id="filters"></div>
</div>

<div id="info-panel" class="panel">
  <div class="info-title" id="info-title"></div>
  <div class="info-meta" id="info-meta"></div>
  <div class="info-summary" id="info-summary"></div>
  <a class="info-link" id="info-link" href="#" target="_blank">Open page →</a>
</div>

<div id="stats" class="panel"></div>

<script>
const DATA = ${dataJson};

const TYPE_COLORS = ${JSON.stringify(TYPE_COLORS)};

const nodes = new vis.DataSet(DATA.nodes.map(n => ({
  id: n.id,
  label: n.label,
  title: n.summary || n.label,
  color: { background: n.color, border: '#1f242c', highlight: { background: n.color, border: '#f0f6fc' } },
  font: { color: '#f0f6fc', size: 13, face: '-apple-system, sans-serif' },
  shape: 'dot',
  size: 14,
  _type: n.type,
  _file: n.file,
  _summary: n.summary,
})));

const edges = new vis.DataSet(DATA.edges.map(e => ({
  id: e.id,
  from: e.from,
  to: e.to,
  label: e.label,
  arrows: 'to',
  color: e.color,
  font: { color: '#8b949e', size: 9, strokeWidth: 0, align: 'middle' },
  smooth: { type: 'continuous', roundness: 0.2 },
  _relation: e.relation,
})));

const container = document.getElementById('graph');
const network = new vis.Network(container, { nodes, edges }, {
  physics: {
    enabled: true,
    barnesHut: { gravitationalConstant: -8000, springLength: 140, springConstant: 0.04, damping: 0.5 },
    stabilization: { iterations: 200, fit: true },
  },
  interaction: { hover: true, tooltipDelay: 150, navigationButtons: false, keyboard: true },
  nodes: { borderWidth: 1 },
});

// Stats
document.getElementById('stats').textContent = DATA.nodes.length + ' nodes · ' + DATA.edges.length + ' edges';

// Type filter
const filtersEl = document.getElementById('filters');
const visibleTypes = new Set(DATA.types);
DATA.types.forEach(t => {
  const lbl = document.createElement('label');
  lbl.innerHTML = '<input type="checkbox" checked data-type="' + t + '" /><span class="swatch" style="background:' + (TYPE_COLORS[t] || '#9E9E9E') + '"></span>' + t;
  filtersEl.appendChild(lbl);
});
filtersEl.addEventListener('change', (e) => {
  const cb = e.target;
  if (cb.tagName !== 'INPUT') return;
  if (cb.checked) visibleTypes.add(cb.dataset.type);
  else visibleTypes.delete(cb.dataset.type);
  applyFilters();
});

function applyFilters() {
  const search = document.getElementById('search').value.toLowerCase().trim();
  const updates = DATA.nodes.map(n => {
    const matchType = visibleTypes.has(n.type);
    const matchSearch = !search || n.label.toLowerCase().includes(search) || n.id.toLowerCase().includes(search);
    return { id: n.id, hidden: !(matchType && matchSearch) };
  });
  nodes.update(updates);
}
document.getElementById('search').addEventListener('input', applyFilters);

// Click → show info panel + open page link
const infoPanel = document.getElementById('info-panel');
network.on('click', (params) => {
  if (params.nodes.length === 0) { infoPanel.style.display = 'none'; return; }
  const id = params.nodes[0];
  const n = nodes.get(id);
  document.getElementById('info-title').textContent = n.label;
  document.getElementById('info-meta').textContent = n._type + ' · ' + id;
  document.getElementById('info-summary').textContent = n._summary || '(요약 없음)';
  const link = document.getElementById('info-link');
  link.href = 'file://' + DATA.wiki + '/' + n._file;
  infoPanel.style.display = 'block';
});
network.on('doubleClick', (params) => {
  if (params.nodes.length === 0) return;
  const n = nodes.get(params.nodes[0]);
  window.open('file://' + DATA.wiki + '/' + n._file, '_blank');
});
</script>
</body>
</html>
`;

writeFileSync(outPath, html, "utf-8");
console.log(`graph.html 생성 완료: ${outPath}`);
console.log(`  nodes: ${nodes.length}`);
console.log(`  edges: ${visEdges.length}`);
console.log(`  types: ${types.join(", ")}`);
