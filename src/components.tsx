import { useMemo, useState, type CSSProperties } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Image,
  RotateCcw,
  X,
  Zap,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import type {
  AssistantComponent,
  DutyCycleTool,
  ManualFact,
  ManualCitation,
  ManualLink,
  ManualVisual,
  PolarityDiagram,
  TroubleshootingFlow
} from "./shared/types";

type DutyProcess = keyof DutyCycleTool["points"];
type DutyVoltage = keyof DutyCycleTool["points"][DutyProcess];

export function Markdownish({ text }: { text: string }) {
  return (
    <div className="prose-lite">
      {text.split(/\n{2,}/).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}

export function PolarityDiagramView({ diagram }: { diagram: PolarityDiagram }) {
  const [highlight, setHighlight] = useState<"positive" | "negative" | "both">("both");

  return (
    <section className="component-card polarity-card">
      <div className="component-heading">
        <Zap size={18} />
        <div>
          <h3>{diagram.title}</h3>
          <span>{diagram.electrodePolarity}</span>
        </div>
      </div>

      <div className="socket-toggle" aria-label="Highlight cable socket">
        {(["both", "positive", "negative"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            className={highlight === mode ? "active" : ""}
            onClick={() => setHighlight(mode)}
          >
            {mode === "both" ? "Both cables" : mode === "positive" ? "+ socket" : "- socket"}
          </button>
        ))}
      </div>

      <div className="welder-face">
        <div className="display">LCD / Controls</div>
        <div className="socket-row">
          <div className={`socket negative ${highlight === "positive" ? "dimmed" : ""}`}>
            <span>-</span>
            <strong>Negative socket</strong>
            <em>{diagram.negativeSocket}</em>
          </div>
          <div className={`socket positive ${highlight === "negative" ? "dimmed" : ""}`}>
            <span>+</span>
            <strong>Positive socket</strong>
            <em>{diagram.positiveSocket}</em>
          </div>
        </div>
        <div className="cable-traces">
          <div className={`trace negative ${highlight === "positive" ? "dimmed" : ""}`}>
            <span>-</span>
            <strong>{diagram.negativeSocket}</strong>
          </div>
          <div className={`trace positive ${highlight === "negative" ? "dimmed" : ""}`}>
            <span>+</span>
            <strong>{diagram.positiveSocket}</strong>
          </div>
        </div>
        <div className="cable-note">Ground clamp attaches to clean bare metal near the weld.</div>
      </div>

      {diagram.gas ? <p className="gas-note">{diagram.gas}</p> : null}
      <ul className="tight-list">
        {diagram.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

function nearestDuty(tool: DutyCycleTool, process: DutyProcess, voltage: DutyVoltage, amps: number) {
  const points = tool.points[process]?.[voltage] ?? [];
  const exact = points.find((point) => point.amps === amps);
  if (exact) return { point: exact, label: "Exact manual rating" };

  const continuous = points.find((point) => point.dutyPercent === 100);
  if (continuous && amps <= continuous.amps) {
    return { point: continuous, label: `At or below the 100% continuous rating (${continuous.amps} A)` };
  }

  const conservative = [...points].sort((a, b) => a.amps - b.amps).find((point) => amps <= point.amps) ?? points[0];
  return { point: conservative, label: "Use the nearest conservative manual rating" };
}

export function DutyCycleCalculatorView({ tool }: { tool: DutyCycleTool }) {
  const processes = Object.keys(tool.points);
  const [process, setProcess] = useState<DutyProcess>(tool.selectedProcess ?? "MIG");
  const [voltage, setVoltage] = useState<DutyVoltage>(tool.selectedVoltage ?? "240V");
  const maxPoint = tool.points[process]?.[voltage]?.[0];
  const [amps, setAmps] = useState(tool.selectedAmps ?? maxPoint?.amps ?? 120);

  const result = useMemo(() => nearestDuty(tool, process, voltage, amps), [tool, process, voltage, amps]);
  const points = tool.points[process]?.[voltage] ?? [];
  const maxAmps = Math.max(...points.map((point) => point.amps), 220);

  return (
    <section className="component-card">
      <div className="component-heading">
        <Calculator size={18} />
        <div>
          <h3>{tool.title}</h3>
          <span>Rated points per 10-minute window</span>
        </div>
      </div>

      <div className="duty-controls">
        <label>
          Process
          <select value={process} onChange={(event) => setProcess(event.target.value as DutyProcess)}>
            {processes.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Input
          <select value={voltage} onChange={(event) => setVoltage(event.target.value as DutyVoltage)}>
            <option>120V</option>
            <option>240V</option>
          </select>
        </label>
        <label>
          Amps
          <input value={amps} onChange={(event) => setAmps(Number(event.target.value))} type="number" min="1" max="260" />
        </label>
      </div>

      <div className="amp-slider">
        <input
          aria-label="Adjust amperage"
          type="range"
          min="30"
          max={maxAmps}
          value={Math.min(amps, maxAmps)}
          onChange={(event) => setAmps(Number(event.target.value))}
        />
        <div className="rating-buttons">
          {points.map((point) => (
            <button key={`${point.dutyPercent}-${point.amps}`} type="button" onClick={() => setAmps(point.amps)}>
              {point.amps} A
            </button>
          ))}
        </div>
      </div>

      {result.point ? (
        <div className="duty-result">
          <strong>{result.label}</strong>
          <div className="duty-meter" style={{ "--duty": `${result.point.dutyPercent}%` } as CSSProperties}>
            <span>Weld {result.point.weldMinutes} min</span>
            <span>Rest {result.point.restMinutes} min</span>
          </div>
          <p>
            {result.point.dutyPercent}% at {result.point.amps} A: weld for {result.point.weldMinutes} minutes, rest for{" "}
            {result.point.restMinutes} minutes.
          </p>
        </div>
      ) : null}

      <div className="rating-grid">
        {points.map((point) => (
          <div key={`${point.dutyPercent}-${point.amps}`}>
            <strong>{point.dutyPercent}%</strong>
            <span>{point.amps} A</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TroubleshootingFlowView({ flow }: { flow: TroubleshootingFlow }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const completed = flow.steps.filter((step) => checked[step.label]).length;
  const progress = Math.round((completed / flow.steps.length) * 100);

  return (
    <section className="component-card">
      <div className="component-heading">
        <GitBranch size={18} />
        <div>
          <h3>{flow.title}</h3>
          <span>{flow.symptom}</span>
        </div>
      </div>
      <div className="flow-progress">
        <div>
          <strong>{completed} of {flow.steps.length}</strong>
          <span>checks marked done</span>
        </div>
        <div className="progress-track">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="flow">
        {flow.steps.map((step) => (
          <button
            type="button"
            className={`flow-step ${checked[step.label] ? "checked" : ""}`}
            key={step.label}
            onClick={() => setChecked((current) => ({ ...current, [step.label]: !current[step.label] }))}
          >
            {checked[step.label] ? <Check size={18} /> : <CheckCircle2 size={18} />}
            <div>
              <strong>{step.label}</strong>
              <p>{step.detail}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

export function ComponentRenderer({ component }: { component: AssistantComponent }) {
  if (component.type === "polarity_diagram") return <PolarityDiagramView diagram={component} />;
  if (component.type === "duty_cycle_calculator") return <DutyCycleCalculatorView tool={component} />;
  if (component.type === "troubleshooting_flow") return <TroubleshootingFlowView flow={component} />;
  return null;
}

export function ManualExtraction({ facts, links }: { facts: ManualFact[]; links: ManualLink[] }) {
  if (!facts.length && !links.length) return null;
  const useTable = facts.length >= 3;

  return (
    <section className="manual-extraction">
      <div className="section-label">Extracted from the manual</div>

      {facts.length ? (
        useTable ? (
          <div className="fact-table-wrap">
            <table className="fact-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Manual output</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {facts.map((fact, index) => (
                  <tr key={`${fact.label}-${index}`}>
                    <td>{fact.label}</td>
                    <td>{fact.value}</td>
                    <td>{fact.detail ?? "See linked manual page."}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="fact-grid">
            {facts.map((fact, index) => (
              <article key={`${fact.label}-${index}`} className="fact-card">
                <span>{fact.label}</span>
                <strong>{fact.value}</strong>
                {fact.detail ? <p>{fact.detail}</p> : null}
              </article>
            ))}
          </div>
        )
      ) : null}

      {links.length ? (
        <div className="manual-link-row" aria-label="Manual page links">
          {links.map((link) => (
            <a key={`${link.docId}-${link.page}-${link.url}`} href={link.url} target="_blank" rel="noreferrer">
              {link.label}
              <ExternalLink size={13} />
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function VisualGallery({ visuals }: { visuals: ManualVisual[] }) {
  const [selected, setSelected] = useState<ManualVisual | undefined>();
  const [zoom, setZoom] = useState(1);

  if (!visuals.length) return null;

  function closeLightbox() {
    setSelected(undefined);
    setZoom(1);
  }

  return (
    <section className="visual-gallery">
      <div className="section-label">
        <Image size={16} />
        Manual visuals
      </div>
      <div className="visual-grid">
        {visuals.map((visual) => (
          <figure key={visual.id} className="visual-card">
            <button
              type="button"
              className="visual-thumb"
              onClick={() => {
                setSelected(visual);
                setZoom(1);
              }}
            >
              <img src={visual.imagePath} alt={visual.title} loading="lazy" />
              <span>Inspect</span>
            </button>
            <figcaption>
              <strong>{visual.title}</strong>
              <span>
                {visual.type === "manual_page" ? `${visual.document}, page ${visual.page}` : "Product photo"}
              </span>
              <p>{visual.reason}</p>
              <a href={visual.imagePath} target="_blank" rel="noreferrer">
                Open image <ExternalLink size={13} />
              </a>
            </figcaption>
          </figure>
        ))}
      </div>

      {selected ? (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={selected.title}>
          <button className="lightbox-backdrop" type="button" aria-label="Close image viewer" onClick={closeLightbox} />
          <div className="lightbox-panel">
            <header>
              <div>
                <strong>{selected.title}</strong>
                <span>{selected.type === "manual_page" ? `${selected.document}, page ${selected.page}` : "Product photo"}</span>
              </div>
              <button type="button" onClick={closeLightbox} aria-label="Close image viewer">
                <X size={18} />
              </button>
            </header>
            <div className="lightbox-toolbar">
              <button type="button" onClick={() => setZoom((current) => Math.max(0.7, current - 0.15))}>
                <ZoomOut size={16} /> Zoom out
              </button>
              <button type="button" onClick={() => setZoom(1)}>
                <RotateCcw size={16} /> Reset
              </button>
              <button type="button" onClick={() => setZoom((current) => Math.min(2.2, current + 0.15))}>
                <ZoomIn size={16} /> Zoom in
              </button>
            </div>
            <div className="lightbox-image">
              <img src={selected.imagePath} alt={selected.title} style={{ transform: `scale(${zoom})` }} />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function CitationList({ citations }: { citations: ManualCitation[] }) {
  if (!citations.length) return null;
  return (
    <section className="citations">
      <div className="section-label">Optional source detail</div>
      {citations.map((citation) => (
        <details key={`${citation.docId}-${citation.page}`}>
          <summary>
            {citation.document}, page {citation.page}
          </summary>
          {citation.quote ? <p>{citation.quote}</p> : null}
        </details>
      ))}
    </section>
  );
}

export function SafetyNote({ note }: { note?: string }) {
  if (!note) return null;
  return (
    <div className="safety-note">
      <AlertTriangle size={17} />
      <span>{note}</span>
    </div>
  );
}
