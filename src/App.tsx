import { FormEvent, useEffect, useRef, useState } from "react";
import { Bot, Cable, ClipboardCheck, Gauge, Loader2, Send, Sparkles, User, Wrench } from "lucide-react";
import type { AssistantResponse } from "./shared/types";
import { CitationList, ComponentRenderer, ManualExtraction, Markdownish, SafetyNote, VisualGallery } from "./components";

type ChatMessage =
  | {
      id: string;
      role: "user";
      content: string;
    }
  | {
      id: string;
      role: "assistant";
      content: string;
      response: AssistantResponse;
    };

const starterPrompts = [
  "What's the duty cycle for MIG welding at 200A on 240V?",
  "I'm getting porosity in my flux-cored welds. What should I check?",
  "What polarity setup do I need for TIG welding? Which socket does the ground clamp go in?",
  "Show me how to set wire feed tension."
];

const processCards = [
  {
    process: "MIG",
    label: "MIG",
    subtitle: "Solid wire + shielding gas",
    polarity: "DCEP",
    sockets: "+ wire feed, - ground",
    visual: "/manual-pages/owner-manual/page-14.png",
    question: "Show me the MIG solid-core polarity setup with the manual image."
  },
  {
    process: "Flux-Cored",
    label: "Flux",
    subtitle: "Gasless self-shielded wire",
    polarity: "DCEN",
    sockets: "+ ground, - wire feed",
    visual: "/manual-pages/owner-manual/page-13.png",
    question: "Show me the flux-cored gasless polarity setup and what can go wrong."
  },
  {
    process: "TIG",
    label: "TIG",
    subtitle: "Torch + argon",
    polarity: "DCEN",
    sockets: "+ ground, - torch",
    visual: "/manual-pages/owner-manual/page-24.png",
    question: "What polarity setup do I need for TIG welding? Which socket does the ground clamp go in?"
  },
  {
    process: "Stick",
    label: "Stick",
    subtitle: "Electrode holder",
    polarity: "DCEP",
    sockets: "+ holder, - ground",
    visual: "/manual-pages/owner-manual/page-27.png",
    question: "Show me the Stick welding polarity setup and duty cycle limits."
  }
];

const symptomPrompts = [
  { label: "Porosity", prompt: "I'm getting porosity in my flux-cored welds. What should I check?" },
  { label: "Wire feed", prompt: "The wire feed motor runs but the wire does not feed properly. Walk me through it." },
  { label: "Duty cycle", prompt: "Help me calculate duty cycle for MIG on 240V." }
];

function uid() {
  return Math.random().toString(36).slice(2);
}

function MessageView({ message, onAsk }: { message: ChatMessage; onAsk: (question: string) => void }) {
  if (message.role === "user") {
    return (
      <article className="message user-message">
        <div className="avatar user-avatar">
          <User size={17} />
        </div>
        <div className="message-body">
          <p>{message.content}</p>
        </div>
      </article>
    );
  }

  return (
    <article className="message assistant-message">
      <div className="avatar assistant-avatar">
        <Bot size={18} />
      </div>
      <div className="message-body">
        <div className="answer-card">
          <div className="answer-meta">
            <span>{message.response.mode === "agent" ? "Claude Agent SDK" : "Local manual index"}</span>
            <span>{message.response.confidence} confidence</span>
          </div>
          <Markdownish text={message.response.answer} />
          <ManualExtraction facts={message.response.manualFacts ?? []} links={message.response.manualLinks ?? []} />
          <SafetyNote note={message.response.safetyNote} />
        </div>

        {message.response.components.map((component, index) => (
          <ComponentRenderer key={`${component.type}-${index}`} component={component} />
        ))}

        <VisualGallery visuals={message.response.visuals} />
        <CitationList citations={message.response.citations} />

        {message.response.followups.length ? (
          <div className="followups">
            {message.response.followups.map((followup) => (
            <button key={followup} type="button" onClick={() => onAsk(followup)}>
              {followup}
            </button>
          ))}
        </div>
      ) : null}
      </div>
    </article>
  );
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(starterPrompts[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [health, setHealth] = useState<{ mode: string; pages: number; visuals: number } | null>(null);
  const [activeProcess, setActiveProcess] = useState(processCards[0]);
  const [questionDraft, setQuestionDraft] = useState("Show me setup and polarity");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isLoading]);

  async function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || isLoading) return;

    const history = messages.map((message) => ({
      role: message.role,
      content: message.content
    }));
    const userMessage: ChatMessage = { id: uid(), role: "user", content: trimmed };
    setMessages((current) => [...current, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, history })
      });
      if (!response.ok) throw new Error(await response.text());
      const data = (await response.json()) as AssistantResponse;
      setMessages((current) => [
        ...current,
        {
          id: uid(),
          role: "assistant",
          content: data.answer,
          response: data
        }
      ]);
    } catch {
      setMessages((current) => [
        ...current,
        {
          id: uid(),
          role: "assistant",
          content: "I hit a local issue while answering. Check the server terminal and try again.",
          response: {
            answer: "I hit a local issue while answering. Check the server terminal and try again.",
            confidence: "low",
            manualFacts: [],
            manualLinks: [],
            citations: [],
            visuals: [],
            components: [],
            followups: [],
            mode: "local-fallback"
          }
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void ask(input);
  }

  function askWorkbenchQuestion() {
    void ask(`${questionDraft} for ${activeProcess.process}. Include the manual image and any safety-critical socket details.`);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="/assets/product.webp" alt="Vulcan OmniPro 220" />
          <div>
            <h1>OmniGuide</h1>
            <p>Vulcan OmniPro 220 multimodal assistant</p>
          </div>
        </div>

        <div className="status-panel">
          <div>
            <Sparkles size={16} />
            <span>{health?.mode === "agent" ? "Agent mode" : "Manual fallback mode"}</span>
          </div>
          <p>
            {health ? `${health.pages} manual pages indexed, ${health.visuals} visual references ready.` : "Checking manual index..."}
          </p>
        </div>

        <div className="prompt-list">
          <span>Try a hard question</span>
          {starterPrompts.map((prompt) => (
            <button key={prompt} type="button" onClick={() => void ask(prompt)}>
              {prompt}
            </button>
          ))}
        </div>

        <section className="workbench">
          <div className="section-label">
            <Wrench size={15} />
            Setup workbench
          </div>
          <div className="process-tabs">
            {processCards.map((card) => (
              <button
                key={card.process}
                type="button"
                className={activeProcess.process === card.process ? "active" : ""}
                onClick={() => setActiveProcess(card)}
              >
                {card.label}
              </button>
            ))}
          </div>

          <div className="process-preview">
            <img src={activeProcess.visual} alt={`${activeProcess.process} setup manual page`} />
            <div>
              <strong>{activeProcess.process}</strong>
              <span>{activeProcess.subtitle}</span>
            </div>
            <dl>
              <div>
                <dt>Polarity</dt>
                <dd>{activeProcess.polarity}</dd>
              </div>
              <div>
                <dt>Sockets</dt>
                <dd>{activeProcess.sockets}</dd>
              </div>
            </dl>
            <button type="button" onClick={() => void ask(activeProcess.question)}>
              Ask about this setup
            </button>
          </div>

          <label className="question-builder">
            Build a question
            <select value={questionDraft} onChange={(event) => setQuestionDraft(event.target.value)}>
              <option>Show me setup and polarity</option>
              <option>Calculate duty cycle</option>
              <option>Diagnose a bad weld</option>
              <option>Find the manual image</option>
            </select>
          </label>
          <button className="workbench-ask" type="button" onClick={askWorkbenchQuestion}>
            Ask generated question
          </button>
        </section>

        <section className="symptom-strip">
          <div className="section-label">
            <ClipboardCheck size={15} />
            Quick diagnosis
          </div>
          <div>
            {symptomPrompts.map((symptom) => (
              <button key={symptom.label} type="button" onClick={() => void ask(symptom.prompt)}>
                {symptom.label}
              </button>
            ))}
          </div>
        </section>

        <figure className="inside-shot">
          <img src="/assets/product-inside.webp" alt="Inside panel and wire feed compartment" />
          <figcaption>Manual images appear inline when they clarify the answer.</figcaption>
        </figure>
      </aside>

      <section className="chat-panel">
        <header className="chat-header">
          <div>
            <h2>Ask about setup, polarity, duty cycle, settings, or weld problems</h2>
            <p>Answers can include diagrams, page images, citations, and small interactive tools.</p>
          </div>
        </header>

        <div className="messages">
          {messages.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon-row">
                <Bot size={34} />
                <Cable size={34} />
                <Gauge size={34} />
              </div>
              <h2>Ready for the garage questions.</h2>
              <p>
                I’ll cite the manual, show the relevant image when it helps, and draw diagrams for cable/socket setup.
              </p>
              <div className="empty-actions">
                <button type="button" onClick={() => void ask(activeProcess.question)}>
                  Start with {activeProcess.process} setup
                </button>
                <button type="button" onClick={() => void ask("Open the settings selection chart and explain how to use it.")}>
                  Explain settings chart
                </button>
              </div>
            </div>
          ) : (
            messages.map((message) => <MessageView key={message.id} message={message} onAsk={(question) => void ask(question)} />)
          )}

          {isLoading ? (
            <article className="message assistant-message loading-message">
              <div className="avatar assistant-avatar">
                <Bot size={18} />
              </div>
              <div className="message-body">
                <Loader2 className="spin" size={20} />
                Reading the manual and choosing the right visual...
              </div>
            </article>
          ) : null}
          <div ref={bottomRef} />
        </div>

        <form className="composer" onSubmit={onSubmit}>
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask a technical question about the OmniPro 220..."
            rows={2}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void ask(input);
              }
            }}
          />
          <button type="submit" disabled={isLoading || !input.trim()} aria-label="Send question">
            {isLoading ? <Loader2 className="spin" size={18} /> : <Send size={18} />}
          </button>
        </form>
      </section>
    </main>
  );
}
