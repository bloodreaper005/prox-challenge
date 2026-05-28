import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const dataDir = join(root, "src", "data");
const force = process.argv.includes("--force");

const documents = [
  {
    id: "owner-manual",
    title: "Owner's Manual",
    sourcePdf: "files/owner-manual.pdf",
    pageCount: 48,
    imageDpi: 125
  },
  {
    id: "quick-start-guide",
    title: "Quick Start Guide",
    sourcePdf: "files/quick-start-guide.pdf",
    pageCount: 2,
    imageDpi: 150
  },
  {
    id: "selection-chart",
    title: "Welder Settings Selection Chart",
    sourcePdf: "files/selection-chart.pdf",
    pageCount: 1,
    imageDpi: 170
  }
];

const visualAssets = [
  {
    id: "product-front",
    title: "Vulcan OmniPro 220 exterior",
    type: "product_image",
    imagePath: "/assets/product.webp",
    description: "Front product photo of the Vulcan OmniPro 220.",
    keywords: ["product", "machine", "welder", "front", "exterior"]
  },
  {
    id: "product-inside",
    title: "Inside panel and wire feed area",
    type: "product_image",
    imagePath: "/assets/product-inside.webp",
    description: "Product photo with the side door open, showing the wire feed compartment.",
    keywords: ["inside", "wire feed", "spool", "door", "panel", "tensioner"]
  },
  {
    id: "front-panel-controls",
    title: "Front panel controls and cable sockets",
    type: "manual_page",
    docId: "owner-manual",
    page: 8,
    imagePath: "/manual-pages/owner-manual/page-08.png",
    description: "Labels the LCD, knobs, power switch, MIG/spool gun socket, positive socket, negative socket, and wire feed power cable.",
    keywords: ["front panel", "controls", "socket", "positive", "negative", "lcd", "knob"]
  },
  {
    id: "flux-cored-polarity",
    title: "Flux-cored gasless polarity setup",
    type: "manual_page",
    docId: "owner-manual",
    page: 13,
    imagePath: "/manual-pages/owner-manual/page-13.png",
    description: "DCEN setup: wire feed power cable in negative socket, ground clamp cable in positive socket.",
    keywords: ["flux", "flux-cored", "gasless", "dcen", "polarity", "negative", "positive", "ground clamp"]
  },
  {
    id: "mig-polarity-gas",
    title: "MIG solid-core gas-shielded polarity setup",
    type: "manual_page",
    docId: "owner-manual",
    page: 14,
    imagePath: "/manual-pages/owner-manual/page-14.png",
    description: "DCEP setup: wire feed power cable in positive socket, ground clamp cable in negative socket, plus gas connection.",
    keywords: ["mig", "solid core", "gas", "dcep", "polarity", "negative", "positive", "ground clamp"]
  },
  {
    id: "wire-feed-tension",
    title: "Wire feed tensioner and drive tension check",
    type: "manual_page",
    docId: "owner-manual",
    page: 17,
    imagePath: "/manual-pages/owner-manual/page-17.png",
    description: "Shows how to test wire drive tension by feeding wire against wood from 2 to 3 inches away until it bends.",
    keywords: ["wire feed", "feed tensioner", "drive tension", "wood", "bird nest", "spool"]
  },
  {
    id: "mig-duty-cycle",
    title: "MIG duty cycle chart",
    type: "manual_page",
    docId: "owner-manual",
    page: 19,
    imagePath: "/manual-pages/owner-manual/page-19.png",
    description: "Explains duty cycle and gives MIG examples for 120 VAC and 240 VAC operation.",
    keywords: ["mig", "duty cycle", "120v", "240v", "200a", "100a", "rest"]
  },
  {
    id: "tig-polarity",
    title: "TIG torch polarity setup",
    type: "manual_page",
    docId: "owner-manual",
    page: 24,
    imagePath: "/manual-pages/owner-manual/page-24.png",
    description: "TIG setup: TIG torch cable in negative socket, ground clamp cable in positive socket, foot pedal socket inside the welder.",
    keywords: ["tig", "polarity", "torch", "negative", "positive", "ground clamp", "foot pedal", "argon"]
  },
  {
    id: "stick-polarity",
    title: "Stick electrode polarity setup",
    type: "manual_page",
    docId: "owner-manual",
    page: 27,
    imagePath: "/manual-pages/owner-manual/page-27.png",
    description: "Stick setup: electrode holder cable in positive socket and ground clamp cable in negative socket.",
    keywords: ["stick", "smaw", "electrode", "polarity", "positive", "negative", "ground clamp"]
  },
  {
    id: "tig-stick-duty-cycle",
    title: "TIG and Stick duty cycle chart",
    type: "manual_page",
    docId: "owner-manual",
    page: 29,
    imagePath: "/manual-pages/owner-manual/page-29.png",
    description: "Gives TIG and Stick duty cycles at 120 VAC and 240 VAC.",
    keywords: ["tig", "stick", "duty cycle", "120v", "240v", "175a", "125a", "80a"]
  },
  {
    id: "wire-weld-diagnosis",
    title: "Wire weld diagnosis examples",
    type: "manual_page",
    docId: "owner-manual",
    page: 35,
    imagePath: "/manual-pages/owner-manual/page-35.png",
    description: "Visual examples of good wire welds and defects caused by voltage, wire feed, travel speed, CTWD, and polarity.",
    keywords: ["weld diagnosis", "wire weld", "porosity", "ctwd", "travel speed", "voltage", "wire feed", "polarity"]
  },
  {
    id: "porosity-wire-weld",
    title: "Wire weld porosity diagnosis",
    type: "manual_page",
    docId: "owner-manual",
    page: 37,
    imagePath: "/manual-pages/owner-manual/page-37.png",
    description: "Lists possible causes of wire weld porosity and excessive spatter.",
    keywords: ["porosity", "holes", "cavities", "spatter", "gas", "ctwd", "polarity", "dirty"]
  },
  {
    id: "mig-troubleshooting",
    title: "MIG and flux-cored troubleshooting matrix",
    type: "manual_page",
    docId: "owner-manual",
    page: 43,
    imagePath: "/manual-pages/owner-manual/page-43.png",
    description: "Troubleshooting table for welder not functioning, display issues, no arc, and porosity in weld metal.",
    keywords: ["troubleshooting", "porosity", "arc", "display", "overheated", "thermal", "ground clamp"]
  },
  {
    id: "quick-start-wire-feed",
    title: "Quick-start wire feed mechanism",
    type: "manual_page",
    docId: "quick-start-guide",
    page: 1,
    imagePath: "/manual-pages/quick-start-guide/page-01.png",
    description: "Quick-start illustration of spool loading, feed mechanism, contact tip, nozzle, and cold wire feed safety.",
    keywords: ["quick start", "wire feed", "spool", "contact tip", "nozzle", "cold wire feed"]
  },
  {
    id: "settings-selection-chart",
    title: "Door settings selection chart",
    type: "manual_page",
    docId: "selection-chart",
    page: 1,
    imagePath: "/manual-pages/selection-chart/page-01.png",
    description: "The visual settings chart from the welder door, used for process, material, thickness, gas, wire, and tungsten setup references.",
    keywords: ["settings chart", "selection chart", "wire speed", "voltage", "material thickness", "gas", "tungsten", "wire diameter"]
  }
];

function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

function readCommand(command, args) {
  return execFileSync(command, args, { cwd: root, encoding: "utf8" });
}

function checkTool(command) {
  try {
    execFileSync("which", [command], { encoding: "utf8" });
  } catch {
    throw new Error(`Missing required PDF utility: ${command}. Install poppler so ${command} is available.`);
  }
}

function generatedAssetsReady() {
  const required = [
    join(dataDir, "manualIndex.json"),
    join(publicDir, "assets", "product.webp"),
    join(publicDir, "assets", "product-inside.webp"),
    join(publicDir, "manual-pages", "owner-manual", "page-19.png"),
    join(publicDir, "manual-pages", "owner-manual", "page-24.png"),
    join(publicDir, "manual-pages", "selection-chart", "page-01.png")
  ];
  return required.every((file) => existsSync(file));
}

function normalizeText(text) {
  return text
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function pageImagePath(doc, page) {
  return `/manual-pages/${doc.id}/page-${String(page).padStart(2, "0")}.png`;
}

function renderPage(doc, page) {
  const pdfPath = join(root, doc.sourcePdf);
  const outDir = join(publicDir, "manual-pages", doc.id);
  const outBase = join(outDir, `page-${String(page).padStart(2, "0")}`);
  const outFile = `${outBase}.png`;
  if (existsSync(outFile)) return;
  ensureDir(outDir);
  execFileSync("pdftoppm", [
    "-png",
    "-singlefile",
    "-r",
    String(doc.imageDpi),
    "-f",
    String(page),
    "-l",
    String(page),
    pdfPath,
    outBase
  ]);
}

function extractPage(doc, page) {
  const pdfPath = join(root, doc.sourcePdf);
  const text = readCommand("pdftotext", ["-layout", "-f", String(page), "-l", String(page), pdfPath, "-"]);
  return normalizeText(text);
}

function copyStaticAssets() {
  ensureDir(join(publicDir, "assets"));
  copyFileSync(join(root, "product.webp"), join(publicDir, "assets", "product.webp"));
  copyFileSync(join(root, "product-inside.webp"), join(publicDir, "assets", "product-inside.webp"));
}

if (!force && generatedAssetsReady()) {
  console.log("OmniPro knowledge index already exists. Run npm run rebuild:knowledge to regenerate from PDFs.");
  process.exit(0);
}

checkTool("pdftotext");
checkTool("pdftoppm");
ensureDir(publicDir);
ensureDir(dataDir);
copyStaticAssets();

const pages = [];
for (const doc of documents) {
  for (let page = 1; page <= doc.pageCount; page += 1) {
    renderPage(doc, page);
    const text = extractPage(doc, page);
    pages.push({
      id: `${doc.id}:p${page}`,
      docId: doc.id,
      docTitle: doc.title,
      sourcePdf: doc.sourcePdf,
      page,
      imagePath: pageImagePath(doc, page),
      text
    });
  }
}

const index = {
  generatedAt: new Date().toISOString(),
  documents: documents.map(({ imageDpi, ...doc }) => doc),
  pages,
  visualAssets
};

writeFileSync(
  join(dataDir, "manualIndex.json"),
  `${JSON.stringify(index, null, 2)}\n`
);

const summary = {
  pages: pages.length,
  visuals: visualAssets.length,
  output: "src/data/manualIndex.json"
};
writeFileSync(join(publicDir, "knowledge-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(`Built OmniPro knowledge index: ${summary.pages} pages, ${summary.visuals} visual assets.`);
