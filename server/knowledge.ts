import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  AssistantComponent,
  AssistantResponse,
  ManualCitation,
  ManualFact,
  ManualLink,
  ManualVisual
} from "../src/shared/types.js";
import {
  ampsFromQuestion,
  createDutyCycleTool,
  createPorosityFlow,
  createWireFeedFlow,
  findDutyPoint,
  nearestDutyGuidance,
  polaritySetups,
  processFromQuestion,
  voltageFromQuestion
} from "./facts.js";

type DeterministicProcess = "MIG" | "Flux-Cored" | "TIG" | "Stick";

const root = process.cwd();
const indexPath = join(root, "src", "data", "manualIndex.json");

type ManualPage = {
  id: string;
  docId: string;
  docTitle: string;
  sourcePdf: string;
  page: number;
  imagePath: string;
  text: string;
};

export type VisualAsset = {
  id: string;
  title: string;
  type: "manual_page" | "product_image";
  imagePath: string;
  docId?: string;
  page?: number;
  description: string;
  keywords: string[];
};

type ManualIndex = {
  generatedAt: string;
  documents: Array<{
    id: string;
    title: string;
    sourcePdf: string;
    pageCount: number;
  }>;
  pages: ManualPage[];
  visualAssets: VisualAsset[];
};

export type SearchHit = {
  page: ManualPage;
  score: number;
  snippet: string;
  matchedTerms: string[];
};

const stopWords = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "can",
  "do",
  "does",
  "for",
  "from",
  "getting",
  "go",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "me",
  "my",
  "need",
  "of",
  "on",
  "or",
  "out",
  "should",
  "the",
  "this",
  "to",
  "up",
  "what",
  "when",
  "where",
  "which",
  "with"
]);

let cachedIndex: ManualIndex | undefined;

export function loadManualIndex(): ManualIndex {
  if (cachedIndex) return cachedIndex;
  if (!existsSync(indexPath)) {
    throw new Error("Manual index is missing. Run npm run build:knowledge first.");
  }
  cachedIndex = JSON.parse(readFileSync(indexPath, "utf8")) as ManualIndex;
  return cachedIndex;
}

export function rootPath(...parts: string[]): string {
  return join(root, ...parts);
}

export function tokenize(input: string): string[] {
  return Array.from(
    new Set(
      input
        .toLowerCase()
        .replace(/[^a-z0-9.+-]+/g, " ")
        .split(/\s+/)
        .filter((term) => term.length > 1 && !stopWords.has(term))
    )
  );
}

function lineSnippet(text: string, terms: string[]): string {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const index = lines.findIndex((line) => {
    const lower = line.toLowerCase();
    return terms.some((term) => lower.includes(term));
  });
  const start = Math.max(index - 1, 0);
  const selected = index >= 0 ? lines.slice(start, start + 4) : lines.slice(0, 4);
  return selected.join(" ").replace(/\s+/g, " ").slice(0, 560);
}

function pageBoost(page: ManualPage, question: string): number {
  const q = question.toLowerCase();
  let boost = 0;
  if (/duty|cycle|overheat|rest|continuous/.test(q) && [7, 19, 29].includes(page.page)) boost += 14;
  if (/porosity|holes|cavities|spatter/.test(q) && [35, 37, 42, 43].includes(page.page)) boost += 14;
  if (/polarity|socket|ground clamp|positive|negative/.test(q) && [8, 13, 14, 24, 27].includes(page.page)) boost += 14;
  if (/wire feed|tension|roller|bird|nest|spool/.test(q) && [9, 12, 15, 17, 42].includes(page.page)) boost += 12;
  if (/tig/.test(q) && page.page >= 24 && page.page <= 31) boost += 10;
  if (/stick|electrode/.test(q) && page.page >= 27 && page.page <= 40) boost += 10;
  if (/mig|flux/.test(q) && page.page >= 10 && page.page <= 23) boost += 10;
  if (/setting|chart|thickness|wire speed|voltage/.test(q) && page.docId === "selection-chart") boost += 20;
  return boost;
}

export function searchManual(question: string, limit = 8): SearchHit[] {
  const index = loadManualIndex();
  const terms = tokenize(question);
  const exact = question.toLowerCase();
  return index.pages
    .map((page) => {
      const text = page.text.toLowerCase();
      let score = pageBoost(page, question);
      const matchedTerms: string[] = [];
      for (const term of terms) {
        const count = text.split(term).length - 1;
        if (count > 0) {
          matchedTerms.push(term);
          score += Math.min(count, 8) * (term.length > 4 ? 2.3 : 1.3);
        }
      }
      if (exact.length > 8 && text.includes(exact)) score += 12;
      return {
        page,
        score,
        snippet: lineSnippet(page.text, terms),
        matchedTerms
      };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function assetById(assetId: string): VisualAsset | undefined {
  return loadManualIndex().visualAssets.find((asset) => asset.id === assetId);
}

function toManualVisual(asset: VisualAsset, reason: string): ManualVisual | undefined {
  if (asset.type === "product_image") {
    return {
      type: "product_image",
      id: asset.id,
      title: asset.title,
      imagePath: asset.imagePath,
      reason
    };
  }
  if (!asset.docId || !asset.page) return undefined;
  const doc = loadManualIndex().documents.find((candidate) => candidate.id === asset.docId);
  return {
    type: "manual_page",
    id: asset.id,
    title: asset.title,
    imagePath: asset.imagePath,
    document: doc?.title ?? asset.docId,
    docId: asset.docId,
    page: asset.page,
    reason
  };
}

function pickAssets(question: string, hits: SearchHit[]): ManualVisual[] {
  const q = question.toLowerCase();
  const assetIds = new Set<string>();

  if (/polarity|socket|ground clamp|positive|negative/.test(q)) {
    const process = processFromQuestion(question);
    if (allFourPolarityRequested(question)) {
      assetIds.add("mig-polarity-gas");
      assetIds.add("flux-cored-polarity");
      assetIds.add("tig-polarity");
      assetIds.add("stick-polarity");
    }
    if (process === "Flux-Cored") assetIds.add("flux-cored-polarity");
    if (process === "MIG") assetIds.add("mig-polarity-gas");
    if (process === "TIG") assetIds.add("tig-polarity");
    if (process === "Stick") assetIds.add("stick-polarity");
    if (process === "Spool Gun") assetIds.add("mig-polarity-gas");
    assetIds.add("front-panel-controls");
  }

  if (/duty|cycle|overheat|continuous|rest/.test(q)) {
    const process = processFromQuestion(question);
    if (!process || process === "MIG" || process === "Flux-Cored") assetIds.add("mig-duty-cycle");
    if (!process || process === "TIG" || process === "Stick") assetIds.add("tig-stick-duty-cycle");
  }

  if (/porosity|holes|cavities|spatter|diagnos/.test(q)) {
    assetIds.add("porosity-wire-weld");
    assetIds.add("wire-weld-diagnosis");
    assetIds.add("mig-troubleshooting");
  }

  if (/wire feed|tension|roller|bird|nest|spool|contact tip|nozzle/.test(q)) {
    assetIds.add("product-inside");
    assetIds.add("wire-feed-tension");
    assetIds.add("quick-start-wire-feed");
  }

  if (/setting|chart|thickness|wire speed|voltage|gas|tungsten|material/.test(q)) {
    assetIds.add("settings-selection-chart");
  }

  for (const hit of hits.slice(0, 4)) {
    const pageAsset = loadManualIndex().visualAssets.find(
      (asset) => asset.type === "manual_page" && asset.docId === hit.page.docId && asset.page === hit.page.page
    );
    if (pageAsset) assetIds.add(pageAsset.id);
  }

  if (assetIds.size === 0) assetIds.add("product-front");

  return Array.from(assetIds)
    .map((id) => assetById(id))
    .filter((asset): asset is VisualAsset => Boolean(asset))
    .map((asset) => toManualVisual(asset, asset.description))
    .filter((visual): visual is ManualVisual => Boolean(visual))
    .slice(0, 4);
}

function citationsFromHits(hits: SearchHit[], max = 4): ManualCitation[] {
  const seen = new Set<string>();
  const citations: ManualCitation[] = [];
  for (const hit of hits) {
    const key = `${hit.page.docId}:${hit.page.page}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({
      document: hit.page.docTitle,
      docId: hit.page.docId,
      page: hit.page.page,
      title: hit.page.docTitle,
      quote: hit.snippet
    });
    if (citations.length >= max) break;
  }
  return citations;
}

function manualPageUrl(docId: string, page: number): string {
  return `/manual-pages/${docId}/page-${String(page).padStart(2, "0")}.png`;
}

function manualLink(document: string, docId: string, page: number): ManualLink {
  const shortDocument =
    document === "Owner's Manual"
      ? "Owner's Manual"
      : document === "Welder Settings Selection Chart"
        ? "Selection Chart"
        : document;
  return {
    label: `${shortDocument} p.${page}`,
    docId,
    page,
    url: manualPageUrl(docId, page)
  };
}

function linksFromCitations(citations: ManualCitation[], max = 4): ManualLink[] {
  const seen = new Set<string>();
  const links: ManualLink[] = [];
  for (const citation of citations) {
    const key = `${citation.docId}:${citation.page}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(manualLink(citation.document, citation.docId, citation.page));
    if (links.length >= max) break;
  }
  return links;
}

function linksFromFacts(facts: ManualFact[], max = 6): ManualLink[] {
  const seen = new Set<string>();
  const links: ManualLink[] = [];
  for (const fact of facts) {
    for (const link of fact.sourcePages) {
      const key = `${link.docId}:${link.page}`;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push(link);
      if (links.length >= max) return links;
    }
  }
  return links;
}

function ownerLink(page: number): ManualLink {
  return manualLink("Owner's Manual", "owner-manual", page);
}

function cleanExtract(snippet: string): string {
  return snippet
    .replace(/\b(Safety|CONTROLS|Wire|TIG \/ Stick|Welding Tips|MAINTENANCE)\b/g, " ")
    .replace(/\bFor technical questions, please call 1-800-444-3353\.\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

function allFourPolarityRequested(question: string): boolean {
  const q = question.toLowerCase();
  return /polarity|socket|ground clamp|positive|negative/.test(q) && /(all|four|4).*(process|setup)|processes/.test(q);
}

function polaritySourcePage(process: string): number {
  if (process === "Flux-Cored") return 13;
  if (process === "MIG") return 14;
  if (process === "TIG") return 24;
  if (process === "Stick") return 27;
  return 8;
}

function polarityFactsForProcess(process: DeterministicProcess): ManualFact[] {
  const setup = polaritySetups[process];
  const sourcePages = [ownerLink(polaritySourcePage(process))];
  return [
    {
      label: process,
      value: setup.electrodePolarity,
      detail: `Positive (+): ${setup.positiveSocket}. Negative (-): ${setup.negativeSocket}.${setup.gas ? ` ${setup.gas}` : ""}`,
      sourcePages
    }
  ];
}

function allFourPolarityFacts(): ManualFact[] {
  return (["MIG", "Flux-Cored", "TIG", "Stick"] as DeterministicProcess[]).flatMap((process) =>
    polarityFactsForProcess(process)
  );
}

function dutyFacts(question: string): ManualFact[] {
  const process = processFromQuestion(question);
  const dutyProcess = process === "Flux-Cored" ? "MIG" : process;
  const voltage = voltageFromQuestion(question);
  const amps = ampsFromQuestion(question);
  if (dutyProcess !== "MIG" && dutyProcess !== "TIG" && dutyProcess !== "Stick") return [];
  const sourcePages = [ownerLink(dutyProcess === "MIG" ? 19 : 29)];
  if (voltage && amps !== undefined) {
    const exact = findDutyPoint(dutyProcess, voltage, amps);
    if (exact) {
      return [
        {
          label: `${dutyProcess} duty cycle`,
          value: `${exact.dutyPercent}% at ${exact.amps} A on ${voltage}`,
          detail: `In each 10-minute window: weld about ${exact.weldMinutes} minutes and rest about ${exact.restMinutes} minutes.`,
          sourcePages
        }
      ];
    }
    return [
      {
        label: `${dutyProcess} duty cycle`,
        value: voltage,
        detail: nearestDutyGuidance(dutyProcess, voltage, amps),
        sourcePages
      }
    ];
  }
  if (voltage) {
    return [
      {
        label: `${dutyProcess} duty cycle`,
        value: voltage,
        detail: nearestDutyGuidance(dutyProcess, voltage),
        sourcePages
      }
    ];
  }
  return [];
}

function troubleshootingFacts(question: string): ManualFact[] {
  const q = question.toLowerCase();
  if (/porosity|holes|cavities|spatter/.test(q)) {
    const sourcePages = [ownerLink(37), ownerLink(43)];
    return createPorosityFlow().steps.map((step) => ({
      label: step.label.replace(/^\d+\.\s*/, ""),
      value: "Check",
      detail: step.detail,
      sourcePages
    }));
  }
  if (/wire feed|tension|roller|bird|nest|wire stops/.test(q)) {
    const sourcePages = [ownerLink(17), ownerLink(42)];
    return createWireFeedFlow().steps.map((step) => ({
      label: step.label.replace(/^\d+\.\s*/, ""),
      value: "Check",
      detail: step.detail,
      sourcePages
    }));
  }
  return [];
}

function factsFromHits(hits: SearchHit[]): ManualFact[] {
  return hits.slice(0, 3).map((hit, index) => ({
    label: index === 0 ? "Most relevant extract" : "Related extract",
    value: cleanExtract(hit.snippet) || "Manual section found",
    sourcePages: [manualLink(hit.page.docTitle, hit.page.docId, hit.page.page)]
  }));
}

function manualFactsForQuestion(question: string, hits: SearchHit[]): ManualFact[] {
  if (allFourPolarityRequested(question)) return allFourPolarityFacts();

  const process = processFromQuestion(question);
  if (/polarity|socket|ground clamp|positive|negative/.test(question.toLowerCase()) && process) {
    if (process === "MIG" || process === "Flux-Cored" || process === "TIG" || process === "Stick") {
      return polarityFactsForProcess(process);
    }
  }

  const duty = dutyFacts(question);
  if (duty.length) return duty;

  const troubleshooting = troubleshootingFacts(question);
  if (troubleshooting.length) return troubleshooting;

  return factsFromHits(hits);
}

function componentsForQuestion(question: string): AssistantComponent[] {
  const components: AssistantComponent[] = [];
  const q = question.toLowerCase();
  const process = processFromQuestion(question);
  const voltage = voltageFromQuestion(question);
  const amps = ampsFromQuestion(question);

  if (/polarity|socket|ground clamp|positive|negative/.test(q) && process && polaritySetups[process]) {
    components.push(polaritySetups[process]);
  }

  if (/duty|cycle|overheat|continuous|rest/.test(q)) {
    const dutyProcess = process === "Flux-Cored" ? "MIG" : process;
    if (dutyProcess === "MIG" || dutyProcess === "TIG" || dutyProcess === "Stick" || !dutyProcess) {
      components.push(createDutyCycleTool(dutyProcess, voltage, amps));
    }
  }

  if (/porosity|holes|cavities|spatter/.test(q)) {
    components.push(createPorosityFlow());
  } else if (/wire feed|tension|roller|bird|nest|wire stops/.test(q)) {
    components.push(createWireFeedFlow());
  }

  return components;
}

function directAnswer(question: string): string | undefined {
  const q = question.toLowerCase();
  const process = processFromQuestion(question);
  const voltage = voltageFromQuestion(question);
  const amps = ampsFromQuestion(question);

  if (allFourPolarityRequested(question)) {
    return "Here are the polarity setups extracted from the manual for the four main welding processes.";
  }

  if (/duty|cycle|overheat|continuous|rest/.test(q)) {
    const dutyProcess = process === "Flux-Cored" ? "MIG" : process;
    if (dutyProcess === "MIG" || dutyProcess === "TIG" || dutyProcess === "Stick") {
      if (voltage && amps !== undefined) {
        const exact = findDutyPoint(dutyProcess, voltage, amps);
        if (exact) {
          return `${dutyProcess} at ${amps} A on ${voltage} is rated for a ${exact.dutyPercent}% duty cycle. In a 10-minute window, weld for about ${exact.weldMinutes} minutes and let the welder rest for about ${exact.restMinutes} minutes.`;
        }
        return `${dutyProcess} duty cycle on ${voltage}: ${nearestDutyGuidance(dutyProcess, voltage, amps)}`;
      }
      if (voltage) return `${dutyProcess} duty cycle on ${voltage}: ${nearestDutyGuidance(dutyProcess, voltage)}`;
    }
  }

  if (/polarity|socket|ground clamp|positive|negative/.test(q) && process) {
    const setup = polaritySetups[process];
    return `${setup.title}: put ${setup.positiveSocket} in the positive (+) socket and ${setup.negativeSocket} in the negative (-) socket. ${setup.gas ?? ""}`.trim();
  }

  if (/porosity|holes|cavities/.test(q)) {
    return "Porosity usually means gas coverage, contamination, CTWD, or polarity is off. For flux-cored welds, first confirm DCEN polarity: wire feed power cable in negative (-), ground clamp in positive (+). Then clean the workpiece and wire, reduce CTWD, keep travel speed steady, and make sure the wire/feed setup is not contaminated or slipping.";
  }

  return undefined;
}

export function localFallback(question: string): AssistantResponse {
  const hits = searchManual(question);
  const citations = citationsFromHits(hits);
  const manualFacts = manualFactsForQuestion(question, hits);
  const manualLinks = manualFacts.length ? linksFromFacts(manualFacts) : linksFromCitations(citations, 6);
  const visuals = pickAssets(question, hits);
  const components = componentsForQuestion(question);
  const answer =
    directAnswer(question) ??
    (manualFacts.length
      ? "Here is the relevant guidance extracted from the manual."
      : "Ask a little more specifically and I can narrow this down.");

  return {
    answer,
    confidence: citations.length ? "medium" : "low",
    safetyNote:
      "Before changing cables, wire feed parts, or gas connections: turn the welder off, unplug it, and let hot parts cool.",
    manualFacts,
    manualLinks,
    citations,
    visuals,
    components,
    followups: ["Show me the polarity diagram", "Open the duty cycle calculator", "What should I check next?"],
    mode: "local-fallback"
  };
}

export function enrichAgentResponse(
  response: Partial<AssistantResponse>,
  question: string,
  hits: SearchHit[]
): AssistantResponse {
  const fallback = localFallback(question);
  return {
    answer: response.answer || fallback.answer,
    confidence: response.confidence ?? fallback.confidence,
    safetyNote: response.safetyNote ?? fallback.safetyNote,
    manualFacts: response.manualFacts?.length ? response.manualFacts : fallback.manualFacts,
    manualLinks: response.manualLinks?.length ? response.manualLinks : fallback.manualLinks,
    citations: response.citations?.length ? response.citations : fallback.citations,
    visuals: response.visuals?.length ? response.visuals : fallback.visuals,
    components: response.components?.length ? response.components : fallback.components,
    followups: response.followups?.length ? response.followups : fallback.followups,
    mode: "agent"
  };
}

export function contextForPrompt(question: string): string {
  const hits = searchManual(question, 10);
  const citations = citationsFromHits(hits, 8);
  const visuals = pickAssets(question, hits);
  const components = componentsForQuestion(question);
  const manualFacts = manualFactsForQuestion(question, hits);
  const manualLinks = manualFacts.length ? linksFromFacts(manualFacts, 8) : linksFromCitations(citations, 8);
  return JSON.stringify(
    {
      retrievedPages: hits.map((hit) => ({
        document: hit.page.docTitle,
        docId: hit.page.docId,
        page: hit.page.page,
        snippet: hit.snippet,
        matchedTerms: hit.matchedTerms
      })),
      likelyManualFacts: manualFacts,
      likelyManualLinks: manualLinks,
      likelyVisuals: visuals,
      likelyComponents: components,
      deterministicHint: directAnswer(question)
    },
    null,
    2
  );
}
