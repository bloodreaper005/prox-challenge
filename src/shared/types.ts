export type ManualCitation = {
  document: string;
  docId: string;
  page: number;
  title?: string;
  quote?: string;
};

export type ManualLink = {
  label: string;
  docId: string;
  page: number;
  url: string;
};

export type ManualFact = {
  label: string;
  value: string;
  detail?: string;
  sourcePages: ManualLink[];
};

export type ManualVisual =
  | {
      type: "manual_page";
      id: string;
      title: string;
      imagePath: string;
      document: string;
      docId: string;
      page: number;
      reason: string;
    }
  | {
      type: "product_image";
      id: string;
      title: string;
      imagePath: string;
      reason: string;
    };

export type PolarityDiagram = {
  type: "polarity_diagram";
  process: "MIG" | "Flux-Cored" | "TIG" | "Stick" | "Spool Gun";
  title: string;
  electrodePolarity: "DCEP" | "DCEN";
  positiveSocket: string;
  negativeSocket: string;
  gas?: string;
  notes: string[];
};

export type DutyCyclePoint = {
  dutyPercent: number;
  amps: number;
  weldMinutes: number;
  restMinutes: number;
};

export type DutyCycleTool = {
  type: "duty_cycle_calculator";
  title: string;
  selectedProcess?: "MIG" | "TIG" | "Stick";
  selectedVoltage?: "120V" | "240V";
  selectedAmps?: number;
  points: Record<string, Record<string, DutyCyclePoint[]>>;
};

export type TroubleshootingFlow = {
  type: "troubleshooting_flow";
  title: string;
  symptom: string;
  steps: Array<{
    label: string;
    detail: string;
  }>;
};

export type AssistantComponent = PolarityDiagram | DutyCycleTool | TroubleshootingFlow;

export type AssistantResponse = {
  answer: string;
  confidence: "high" | "medium" | "low";
  safetyNote?: string;
  manualFacts: ManualFact[];
  manualLinks: ManualLink[];
  citations: ManualCitation[];
  visuals: ManualVisual[];
  components: AssistantComponent[];
  followups: string[];
  mode: "agent" | "local-fallback";
};

export type ChatRequest = {
  question: string;
  history?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
};
