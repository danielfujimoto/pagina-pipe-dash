import { type DragEvent, useState } from "react";
import { STAGE_NAMES, STAGES } from "../../worker/domain/stages.ts";
import { api, type Card, moveLead, type Pipe, type Stage } from "../api.ts";
import { LeadDrawer } from "../components/LeadDrawer.tsx";
import { SaleDialog } from "../components/SaleDialog.tsx";
import { ago, go, Icon, money, OrigemChip, phone, useAction, useLoad, whatsappLink } from "../lib.tsx";

const HINTS: Record<Stage, string> = {
  novo: "Preencheu a página",
  em_conversa: "Você já chamou",
  vendeu: "Fechou",
  perdido: "Não fechou",
};

export function PipePage({ openId }: { openId: string | null }) {
  const { data, error, reload, setData } = useLoad(() => api<Pipe>("/api/pipe"), []);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [selling, setSelling] = useState<Card | null>(null);
  const [moves, setMoves] = useState(0);
  const move = useAction();

  /** Every move goes through here: drag and drop, and the buttons in the card's drawer. */
  const requestMove = (card: Card, stage: Stage) => {
    if (card.stage === stage) return;
    if (stage === "vendeu") {
      move.setError(null);
      setSelling(card);
      return;
    }
    // Moves on screen at once; the server confirms, or the pipe reloads as it was.
    if (data) setData({ ...data, leads: data.leads.map((lead) => (lead.id === card.id ? { ...lead, stage, sale_cents: null, stage_changed_at: Date.now() } : lead)) });
    void move.run(async () => {
      try {
        await moveLead(card.id, stage);
      } finally {
        setMoves((value) => value + 1);
        void reload();
      }
    });
  };

  const confirmSale = (cents: number) => {
    const card = selling;
    if (!card) return;
    void move.run(async () => {
      await moveLead(card.id, "vendeu", cents);
      setSelling(null);
      setMoves((value) => value + 1);
      await reload();
    });
  };

  const drop = (stage: Stage) => (event: DragEvent) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    setDragging(null);
    setOver(null);
    const card = data?.leads.find((lead) => lead.id === id);
    if (card) requestMove(card, stage);
  };

  if (error) return <main className="main"><p className="error">{error}</p></main>;
  if (!data) return <main className="main"><p className="muted">Carregando…</p></main>;

  const total = data.leads.length;
  return (
    <main className="main wide">
      <div className="page-head">
        <div className="stack tight">
          <h1>Pipe</h1>
          <p className="muted">
            {total === 0
              ? "Quando alguém preencher a página, o card aparece em Novo."
              : "Arraste um card para mudar de etapa, ou abra o card e escolha a etapa."}
          </p>
        </div>
        <p className="muted small">{total} {total === 1 ? "lead" : "leads"}</p>
      </div>
      {move.error && !selling && <p className="error" role="alert">{move.error}</p>}
      {data.truncated && <p className="muted small">Mostrando os 1.000 leads mais recentes.</p>}

      <div className="board">
        {STAGES.map((stage) => {
          const cards = data.leads.filter((lead) => lead.stage === stage).sort((a, b) => b.stage_changed_at - a.stage_changed_at);
          const sum = cards.reduce((value, card) => value + (card.sale_cents ?? 0), 0);
          return (
            <section
              key={stage}
              className={`column s-${stage}`}
              data-over={over === stage ? "true" : undefined}
              data-dragging={dragging ? "true" : undefined}
              aria-labelledby={`col-${stage}`}
              onDragOver={(event) => {
                event.preventDefault();
                if (over !== stage) setOver(stage);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
              }}
              onDrop={drop(stage)}
            >
              <header className="column-head">
                <div className="column-title">
                  <h2 id={`col-${stage}`}>{STAGE_NAMES[stage]}</h2>
                  <span className="column-count" aria-label={`${cards.length} cards`}>{cards.length}</span>
                </div>
                <p className="column-sub">{stage === "vendeu" ? money(sum) : HINTS[stage]}</p>
              </header>
              <div className="column-cards">
                {cards.map((card) => (
                  <PipeCard key={card.id} card={card} dragging={dragging === card.id} onDrag={setDragging} />
                ))}
                {cards.length === 0 && <p className="column-empty">{dragging ? "Solte aqui" : "Nenhum card"}</p>}
              </div>
            </section>
          );
        })}
      </div>

      {openId && (
        <LeadDrawer
          id={openId}
          refreshKey={moves}
          onClose={() => go("/pipe")}
          onMove={requestMove}
          onSaleValue={(card) => {
            move.setError(null);
            setSelling(card);
          }}
          onChanged={() => void reload()}
        />
      )}
      {selling && (
        <SaleDialog
          name={selling.name}
          initialCents={selling.sale_cents}
          busy={move.busy}
          error={move.error}
          onConfirm={confirmSale}
          onCancel={() => {
            setSelling(null);
            move.setError(null);
          }}
        />
      )}
    </main>
  );
}

function PipeCard({ card, dragging, onDrag }: { card: Card; dragging: boolean; onDrag: (id: string | null) => void }) {
  return (
    <article
      className="deal"
      data-dragging={dragging ? "true" : undefined}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", card.id);
        event.dataTransfer.effectAllowed = "move";
        onDrag(card.id);
      }}
      onDragEnd={() => onDrag(null)}
      onClick={(event) => {
        // The whole card opens it with the mouse; the name is the button for the keyboard.
        if (!(event.target as HTMLElement).closest("a, button")) go(`/pipe/${card.id}`);
      }}
    >
      <div className="deal-top">
        <button type="button" className="deal-name" onClick={() => go(`/pipe/${card.id}`)} aria-label={`Abrir ${card.name}`}>
          {card.name}
        </button>
        <span className="deal-grip" aria-hidden="true"><Icon name="grip" /></span>
      </div>
      <a className="deal-phone" href={whatsappLink(card.phone)} target="_blank" rel="noreferrer" draggable={false}>
        <Icon name="whatsapp" size={14} /> {phone(card.phone)}
      </a>
      {card.procura && <p className="deal-procura">{card.procura}</p>}
      <div className="deal-meta">
        <OrigemChip origem={card.origem} />
        {card.sale_cents ? <span className="chip-value">{money(card.sale_cents)}</span> : null}
        {card.submissions > 1 && <span className="chip-plain" title="Preencheu a página mais de uma vez">{card.submissions}×</span>}
        <span className="deal-time" title={new Date(card.created_at).toLocaleString("pt-BR")}>{ago(card.created_at)}</span>
      </div>
    </article>
  );
}
