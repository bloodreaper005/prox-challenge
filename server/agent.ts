import { readFileSync } from "node:fs";
import { createSdkMcpServer, query, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { AssistantResponse, ChatRequest } from "../src/shared/types.js";
import {
  assetById,
  contextForPrompt,
  enrichAgentResponse,
  loadManualIndex,
  localFallback,
  rootPath,
  searchManual
} from "./knowledge.js";
import {
  createDutyCycleTool,
  createPorosityFlow,
  createWireFeedFlow,
  dutyCyclePoints,
  nearestDutyGuidance,
  polaritySetups
} from "./facts.js";

const responseSchema = {
  type: "object",
  properties: {
    answer: {
      type: "string",
      description: "Helpful conversational answer with exact technical guidance."
    },
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"]
    },
    safetyNote: {
      type: "string",
      description: "Short safety note when setup, welding, power, gas, or maintenance is involved."
    },
    manualFacts: {
      type: "array",
      description: "Clean facts extracted from the manual. These are shown before source links.",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          value: { type: "string" },
          detail: { type: "string" },
          sourcePages: {
            type: "array",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                docId: { type: "string" },
                page: { type: "number" },
                url: { type: "string" }
              },
              required: ["label", "docId", "page", "url"]
            }
          }
        },
        required: ["label", "value", "sourcePages"]
      }
    },
    manualLinks: {
      type: "array",
      description: "Compact rendered manual page links, such as Owner's Manual p.24.",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          docId: { type: "string" },
          page: { type: "number" },
          url: { type: "string" }
        },
        required: ["label", "docId", "page", "url"]
      }
    },
    citations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          document: { type: "string" },
          docId: { type: "string" },
          page: { type: "number" },
          title: { type: "string" },
          quote: { type: "string" }
        },
        required: ["document", "docId", "page"]
      }
    },
    visuals: {
      type: "array",
      description: "Manual pages or product images the UI should show beside the answer.",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["manual_page", "product_image"] },
          id: { type: "string" },
          title: { type: "string" },
          imagePath: { type: "string" },
          document: { type: "string" },
          docId: { type: "string" },
          page: { type: "number" },
          reason: { type: "string" }
        },
        required: ["type", "id", "title", "imagePath", "reason"]
      }
    },
    components: {
      type: "array",
      description: "Interactive or diagrammatic UI components to render.",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: ["polarity_diagram", "duty_cycle_calculator", "troubleshooting_flow"]
          }
        },
        required: ["type"],
        additionalProperties: true
      }
    },
    followups: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: ["answer", "confidence", "manualFacts", "manualLinks", "citations", "visuals", "components", "followups"]
} as const;

const SYSTEM_PROMPT = `You are OmniGuide, a multimodal reasoning agent for the Vulcan OmniPro 220 multiprocess welder.

Your job is to answer from the provided owner's manual, quick-start guide, selection chart, deterministic tools, and surfaced manual images. Be accurate, practical, and friendly, like helping a capable homeowner in a garage.

Hard rules:
- Use the manual tools before answering technical questions.
- Extract the actionable manual guidance into manualFacts first; do not make page citations the first thing the user sees.
- Put compact rendered-page links in manualLinks after the extracted facts. Use URLs like /manual-pages/owner-manual/page-24.png.
- Keep citations for optional detail, but do not rely on citations as the primary visible answer.
- If polarity, wiring, sockets, controls, wire feed, weld diagnosis, settings, or duty cycle are involved, include a visual or component in the structured response.
- If a question is ambiguous, answer the most likely interpretation and ask a brief clarifying follow-up.
- Never invent settings that are not in the manual. For duty cycle, use rated points unless the tool says otherwise.
- Mention safety only when it matters, and keep it short.
- Do not answer as plain text only when a diagram, page image, calculator, or flowchart would reduce cognitive load.`;

const searchManualTool = tool(
  "search_manual",
  "Search the OmniPro 220 owner's manual, quick-start guide, and settings chart. Returns exact pages and snippets.",
  {
    query: z.string(),
    limit: z.number().int().min(1).max(12).default(6)
  },
  async ({ query, limit }) => {
    const hits = searchManual(query, limit);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            hits.map((hit) => ({
              document: hit.page.docTitle,
              docId: hit.page.docId,
              page: hit.page.page,
              snippet: hit.snippet,
              imagePath: hit.page.imagePath
            })),
            null,
            2
          )
        }
      ],
      structuredContent: {
        hits: hits.map((hit) => ({
          document: hit.page.docTitle,
          docId: hit.page.docId,
          page: hit.page.page,
          snippet: hit.snippet,
          imagePath: hit.page.imagePath
        }))
      }
    };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const listVisualAssetsTool = tool(
  "list_visual_assets",
  "List known product/manual visuals the UI can display, including polarity pages, diagnosis charts, duty cycle pages, and the settings chart.",
  {
    query: z.string().default("")
  },
  async ({ query }) => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const assets = loadManualIndex().visualAssets
      .filter((asset) => {
        if (!terms.length) return true;
        const haystack = `${asset.title} ${asset.description} ${asset.keywords.join(" ")}`.toLowerCase();
        return terms.some((term) => haystack.includes(term));
      })
      .slice(0, 10);
    return {
      content: [{ type: "text", text: JSON.stringify(assets, null, 2) }],
      structuredContent: { assets }
    };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const getManualPageTool = tool(
  "get_manual_page",
  "Fetch a manual page's extracted text and, optionally, the rendered page image for visual reasoning.",
  {
    docId: z.enum(["owner-manual", "quick-start-guide", "selection-chart"]),
    page: z.number().int().min(1).max(48),
    includeImage: z.boolean().default(false)
  },
  async ({ docId, page, includeImage }) => {
    const manualPage = loadManualIndex().pages.find((candidate) => candidate.docId === docId && candidate.page === page);
    if (!manualPage) {
      return {
        isError: true,
        content: [{ type: "text", text: `No page ${page} found in ${docId}.` }]
      };
    }

    const content: Array<
      { type: "text"; text: string } | { type: "image"; data: string; mimeType: string }
    > = [
      {
        type: "text",
        text: JSON.stringify(
          {
            document: manualPage.docTitle,
            docId: manualPage.docId,
            page: manualPage.page,
            imagePath: manualPage.imagePath,
            text: manualPage.text
          },
          null,
          2
        )
      }
    ];

    if (includeImage) {
      const imageFile = rootPath("public", manualPage.imagePath.slice(1));
      content.push({
        type: "image",
        data: readFileSync(imageFile).toString("base64"),
        mimeType: "image/png"
      });
    }

    return { content };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const getVisualAssetTool = tool(
  "get_visual_asset",
  "Fetch metadata and optional image bytes for a known visual asset by id.",
  {
    assetId: z.string(),
    includeImage: z.boolean().default(false)
  },
  async ({ assetId, includeImage }) => {
    const asset = assetById(assetId);
    if (!asset) {
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown visual asset id: ${assetId}` }]
      };
    }
    const content: Array<
      { type: "text"; text: string } | { type: "image"; data: string; mimeType: string }
    > = [{ type: "text", text: JSON.stringify(asset, null, 2) }];
    if (includeImage) {
      const imageFile = rootPath("public", asset.imagePath.slice(1));
      content.push({
        type: "image",
        data: readFileSync(imageFile).toString("base64"),
        mimeType: asset.imagePath.endsWith(".webp") ? "image/webp" : "image/png"
      });
    }
    return { content, structuredContent: { asset } };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const getPolaritySetupTool = tool(
  "get_polarity_setup",
  "Get exact cable/socket setup for MIG, flux-cored, TIG, Stick, or spool gun polarity.",
  {
    process: z.enum(["MIG", "Flux-Cored", "TIG", "Stick", "Spool Gun"])
  },
  async ({ process }) => {
    const setup = polaritySetups[process];
    return {
      content: [{ type: "text", text: JSON.stringify(setup, null, 2) }],
      structuredContent: setup
    };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const calculateDutyCycleTool = tool(
  "calculate_duty_cycle",
  "Look up OmniPro 220 rated duty-cycle points and rest/weld minutes in each 10-minute window.",
  {
    process: z.enum(["MIG", "TIG", "Stick"]),
    voltage: z.enum(["120V", "240V"]),
    amps: z.number().int().min(1).max(260).optional()
  },
  async ({ process, voltage, amps }) => {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              process,
              voltage,
              amps,
              guidance: nearestDutyGuidance(process, voltage, amps),
              points: dutyCyclePoints[process][voltage],
              component: createDutyCycleTool(process, voltage, amps)
            },
            null,
            2
          )
        }
      ],
      structuredContent: {
        process,
        voltage,
        amps,
        guidance: nearestDutyGuidance(process, voltage, amps),
        points: dutyCyclePoints[process][voltage],
        component: createDutyCycleTool(process, voltage, amps)
      }
    };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const diagnoseWeldTool = tool(
  "diagnose_weld_issue",
  "Return structured troubleshooting flow for common OmniPro weld issues such as porosity or wire-feed failures.",
  {
    symptom: z.string()
  },
  async ({ symptom }) => {
    const flow = /wire|feed|bird|nest|stall/i.test(symptom) ? createWireFeedFlow() : createPorosityFlow();
    return {
      content: [{ type: "text", text: JSON.stringify(flow, null, 2) }],
      structuredContent: flow
    };
  },
  { annotations: { readOnlyHint: true, openWorldHint: false } }
);

const omniProServer = createSdkMcpServer({
  name: "omnipro",
  version: "1.0.0",
  tools: [
    searchManualTool,
    listVisualAssetsTool,
    getManualPageTool,
    getVisualAssetTool,
    getPolaritySetupTool,
    calculateDutyCycleTool,
    diagnoseWeldTool
  ]
});

function hasUsableApiKey(): boolean {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return Boolean(key && key !== "your-api-key-here");
}

function conversationContext(history: ChatRequest["history"]): string {
  if (!history?.length) return "No previous turns.";
  return history
    .slice(-6)
    .map((entry) => `${entry.role.toUpperCase()}: ${entry.content}`)
    .join("\n");
}

export async function askOmniGuide(request: ChatRequest): Promise<AssistantResponse> {
  const question = request.question.trim();
  if (!question) {
    return {
      answer: "Ask me anything about setup, settings, troubleshooting, duty cycle, polarity, or the manual diagrams.",
      confidence: "high",
      manualFacts: [],
      manualLinks: [],
      citations: [],
      visuals: [],
      components: [],
      followups: ["What polarity do I need for TIG?", "What is the MIG duty cycle at 200 A on 240 V?"],
      mode: "local-fallback"
    };
  }

  if (!hasUsableApiKey()) {
    return localFallback(question);
  }

  const hits = searchManual(question, 10);
  const prompt = `User question:
${question}

Recent conversation:
${conversationContext(request.history)}

Pre-retrieved manual context and suggested multimodal affordances:
${contextForPrompt(question)}

Answer the user. Use the tools as needed to verify exact pages, duty-cycle points, polarity, or visuals. Return structured output only through the schema.`;

  try {
    let structured: Partial<AssistantResponse> | undefined;
    let textResult = "";
    for await (const message of query({
      prompt,
      options: {
        cwd: rootPath(),
        env: {
          ...process.env,
          CLAUDE_AGENT_SDK_CLIENT_APP: "omnipro-guide"
        },
        systemPrompt: SYSTEM_PROMPT,
        mcpServers: {
          omnipro: omniProServer
        },
        allowedTools: ["mcp__omnipro__*"],
        tools: [],
        permissionMode: "dontAsk",
        maxTurns: 8,
        maxBudgetUsd: 0.4,
        outputFormat: {
          type: "json_schema",
          schema: responseSchema
        }
      }
    })) {
      if (message.type === "result") {
        if (message.subtype === "success") {
          structured = message.structured_output as Partial<AssistantResponse> | undefined;
          textResult = typeof message.result === "string" ? message.result : "";
        } else {
          throw new Error(`Claude Agent SDK returned ${message.subtype}`);
        }
      }
    }

    return enrichAgentResponse(structured ?? { answer: textResult }, question, hits);
  } catch (error) {
    const fallback = localFallback(question);
    return {
      ...fallback,
      answer: `${fallback.answer}\n\nI could not reach the Claude Agent SDK for this turn, so I answered from the local manual index instead.`,
      mode: "local-fallback"
    };
  }
}
