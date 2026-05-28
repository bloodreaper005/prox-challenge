import type {
  DutyCyclePoint,
  DutyCycleTool,
  PolarityDiagram,
  TroubleshootingFlow
} from "../src/shared/types.js";

export type WeldingProcess = "MIG" | "Flux-Cored" | "TIG" | "Stick" | "Spool Gun";
export type InputVoltage = "120V" | "240V";

function point(dutyPercent: number, amps: number): DutyCyclePoint {
  const weldMinutes = dutyPercent / 10;
  return {
    dutyPercent,
    amps,
    weldMinutes,
    restMinutes: 10 - weldMinutes
  };
}

export const dutyCyclePoints: DutyCycleTool["points"] = {
  MIG: {
    "120V": [point(40, 100), point(60, 85), point(100, 75)],
    "240V": [point(25, 200), point(60, 130), point(100, 115)]
  },
  TIG: {
    "120V": [point(40, 125), point(60, 105), point(100, 90)],
    "240V": [point(30, 175), point(60, 125), point(100, 105)]
  },
  Stick: {
    "120V": [point(40, 80), point(60, 70), point(100, 60)],
    "240V": [point(25, 175), point(60, 115), point(100, 100)]
  }
};

export const polaritySetups: Record<WeldingProcess, PolarityDiagram> = {
  MIG: {
    type: "polarity_diagram",
    process: "MIG",
    title: "MIG solid-core gas-shielded polarity",
    electrodePolarity: "DCEP",
    positiveSocket: "Wire feed power cable",
    negativeSocket: "Ground clamp cable",
    gas: "Use shielding gas; set flow around 20-30 SCFH per the manual setup screen.",
    notes: [
      "This is for solid-core gas-shielded MIG.",
      "The manual calls this DCEP: Direct Current Electrode Positive.",
      "If you are using gasless flux-cored wire, use the Flux-Cored setup instead."
    ]
  },
  "Flux-Cored": {
    type: "polarity_diagram",
    process: "Flux-Cored",
    title: "Flux-cored gasless polarity",
    electrodePolarity: "DCEN",
    positiveSocket: "Ground clamp cable",
    negativeSocket: "Wire feed power cable",
    notes: [
      "This is for self-shielded gasless flux-cored welding.",
      "The manual calls this DCEN: Direct Current Electrode Negative.",
      "Incorrect polarity is a common cause of porosity, spatter, and unstable arc."
    ]
  },
  TIG: {
    type: "polarity_diagram",
    process: "TIG",
    title: "TIG torch polarity",
    electrodePolarity: "DCEN",
    positiveSocket: "Ground clamp cable",
    negativeSocket: "TIG torch cable",
    gas: "Use 100% argon; set flow around 10-25 SCFH.",
    notes: [
      "The TIG torch cable goes in the negative socket.",
      "The ground clamp goes in the positive socket.",
      "The optional foot pedal plugs into the foot pedal socket inside the welder."
    ]
  },
  Stick: {
    type: "polarity_diagram",
    process: "Stick",
    title: "Stick electrode polarity",
    electrodePolarity: "DCEP",
    positiveSocket: "Electrode holder cable",
    negativeSocket: "Ground clamp cable",
    notes: [
      "This is the manual's basic Stick setup.",
      "Some electrodes have special polarity requirements; check the electrode packaging if it disagrees."
    ]
  },
  "Spool Gun": {
    type: "polarity_diagram",
    process: "Spool Gun",
    title: "Spool gun polarity",
    electrodePolarity: "DCEP",
    positiveSocket: "Wire feed power cable",
    negativeSocket: "Ground clamp cable",
    gas: "Use the spool gun gas outlet and shielding gas appropriate for the aluminum wire.",
    notes: [
      "The optional spool gun setup follows the DCEP cable arrangement.",
      "Connect the spool gun gas hose to the spool gun gas outlet on the front panel."
    ]
  }
};

export function createDutyCycleTool(
  selectedProcess?: "MIG" | "TIG" | "Stick",
  selectedVoltage?: InputVoltage,
  selectedAmps?: number
): DutyCycleTool {
  return {
    type: "duty_cycle_calculator",
    title: "Duty cycle calculator",
    selectedProcess,
    selectedVoltage,
    selectedAmps,
    points: dutyCyclePoints
  };
}

export function createPorosityFlow(): TroubleshootingFlow {
  return {
    type: "troubleshooting_flow",
    title: "Porosity troubleshooting flow",
    symptom: "Small cavities or holes in a wire weld bead",
    steps: [
      {
        label: "1. Confirm polarity",
        detail: "MIG solid-core gas-shielded should be DCEP. Flux-cored self-shielded should be DCEN."
      },
      {
        label: "2. Check shielding gas",
        detail: "For MIG, verify the bottle is not empty, flow is not too low or too high, the nozzle is clean, and the gas type matches the wire."
      },
      {
        label: "3. Shorten CTWD",
        detail: "Keep contact-tip-to-work distance under control. The diagnosis chart specifically flags long CTWD."
      },
      {
        label: "4. Clean metal and wire",
        detail: "Remove rust, oil, paint, coatings, and other contamination down to bare metal. Dirty wire can introduce contamination too."
      },
      {
        label: "5. Stabilize technique",
        detail: "Keep travel speed consistent and avoid holding the gun too far from the workpiece."
      }
    ]
  };
}

export function createWireFeedFlow(): TroubleshootingFlow {
  return {
    type: "troubleshooting_flow",
    title: "Wire feed troubleshooting flow",
    symptom: "Wire feed motor runs, wire stalls, or wire bird-nests",
    steps: [
      {
        label: "1. Inspect feed pressure",
        detail: "Too little pressure slips; too much pressure can crush flux-cored wire or cause bird-nesting."
      },
      {
        label: "2. Match roller and contact tip",
        detail: "Use the correct feed roller groove and contact tip size for the wire diameter."
      },
      {
        label: "3. Straighten the gun cable",
        detail: "A severe bend or clogged liner can stop wire during welding."
      },
      {
        label: "4. Seat the gun connector fully",
        detail: "The manual warns that an incompletely seated connector can leak gas and cause feed or weld quality problems."
      },
      {
        label: "5. Test drive tension",
        detail: "Feed wire against wood from 2 to 3 inches away and increase tension until the wire bends instead of stopping."
      }
    ]
  };
}

export function processFromQuestion(question: string): WeldingProcess | undefined {
  const q = question.toLowerCase();
  if (/\bspool\s*gun\b/.test(q)) return "Spool Gun";
  if (/\bflux|flux-cored|flux cored|gasless|self-shield/.test(q)) return "Flux-Cored";
  if (/\btig\b|tungsten|argon|foot pedal/.test(q)) return "TIG";
  if (/\bstick\b|smaw|electrode holder/.test(q)) return "Stick";
  if (/\bmig\b|solid core|solid-core|shielding gas/.test(q)) return "MIG";
  return undefined;
}

export function voltageFromQuestion(question: string): InputVoltage | undefined {
  const q = question.toLowerCase();
  if (/\b240\s*v|\b240vac|\b240\b/.test(q)) return "240V";
  if (/\b120\s*v|\b120vac|\b120\b/.test(q)) return "120V";
  return undefined;
}

export function ampsFromQuestion(question: string): number | undefined {
  const match = question.match(/\b(\d{2,3})\s*(?:a|amp|amps|amperes)\b/i);
  return match ? Number(match[1]) : undefined;
}

export function findDutyPoint(
  process: "MIG" | "TIG" | "Stick",
  voltage: InputVoltage,
  amps: number
): DutyCyclePoint | undefined {
  const points = dutyCyclePoints[process]?.[voltage] ?? [];
  return points.find((candidate) => candidate.amps === amps);
}

export function nearestDutyGuidance(
  process: "MIG" | "TIG" | "Stick",
  voltage: InputVoltage,
  amps?: number
): string {
  const points = [...(dutyCyclePoints[process]?.[voltage] ?? [])].sort((a, b) => b.amps - a.amps);
  if (!points.length) return "I do not have a duty-cycle table for that process and voltage.";
  if (amps === undefined) {
    return points
      .map((p) => `${p.dutyPercent}% at ${p.amps} A (${p.weldMinutes} min welding, ${p.restMinutes} min resting per 10 minutes)`)
      .join("; ");
  }
  const exact = points.find((p) => p.amps === amps);
  if (exact) {
    return `${exact.dutyPercent}% at ${exact.amps} A, which means ${exact.weldMinutes} minutes welding and ${exact.restMinutes} minutes resting in each 10-minute window.`;
  }
  const continuous = points.find((p) => p.dutyPercent === 100);
  if (continuous && amps <= continuous.amps) {
    return `The manual rates ${process} on ${voltage} for 100% continuous use at ${continuous.amps} A. At ${amps} A or below, stay within that continuous-use rating.`;
  }
  return `The manual gives rated points rather than a full interpolation table: ${points
    .map((p) => `${p.dutyPercent}% at ${p.amps} A`)
    .join(", ")}. For ${amps} A, use the next more conservative rated point unless the LCD/settings chart says otherwise.`;
}
