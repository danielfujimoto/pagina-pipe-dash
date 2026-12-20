import { useEffect, useRef, useState } from "react";
import { STAGE_NAMES, STAGES } from "../../worker/domain/stages.ts";
import { api, type Card, type HistoryRow, type Lead, type LeadDetail, type Stage } from "../api.ts";
import { full, Icon, money, OrigemChip, phone, useAction, useLoad, whatsappLink } from "../lib.tsx";

/** The card opened: details, where the person came from, notes, history, and the way to move it without dragging. */
export function LeadDrawer({
  id,
  refreshKey,
  onClose,
  onMove,
  onSaleValue,
  onChanged,
}: {
  id: string;
  /** Changes after every move made on the pipe, so the drawer shows it at once. */
  refreshKey: number;
  onClose: () => void;
  onMove: (card: Card, stage: Stage) => void;
  onSaleValue: (card: Card) => void;
  onChanged: () => void;
}) {
  const detail = useLoad(() => api<LeadDetail>(`/api/leads/${id}`), [id, refreshKey]);
  const panel = useRef<HTMLElement>(null);
  const lead = detail.data?.lead;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A dialog on top (the sale value) closes first.
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    panel.current?.focus();
  }, [id]);

  return (
    <div className="drawer-layer">
      <button type="button" className="drawer-backdrop" aria-label="Fechar" tabIndex={-1} onClick={onClose} />
      <aside ref={panel} className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-nome" tabIndex={-1}>
        {detail.error && (
          <div className="drawer-body">
            <p className="error">{detail.error}</p>
            <button type="button" className="btn" onClick={onClose}>Fechar</button>
          </div>
        )}
        {!detail.error && !lead && <div className="drawer-body"><p className="muted">Carregando…</p></div>}
        {lead && detail.data && (
          <>
            <header className="drawer-head">
              <div className="stack tight grow">
                <h2 id="drawer-nome">{lead.name}</h2>
                <span className="muted small">Chegou em {full(lead.created_at)}</span>
              </div>
              <button type="button" className="btn icon" onClick={onClose} aria-label="Fechar">
                <Icon name="close" />
              </button>
            </header>
            <div className="drawer-body">
              <a className="btn whatsapp" href={whatsappLink(lead.phone)} target="_blank" rel="noreferrer">
                <Icon name="whatsapp" /> {phone(lead.phone)}
              </a>

              <section className="drawer-section">
                <span className="section-label">O que procura</span>
                <p className="pre">{lead.procura || <span className="muted">Não escreveu.</span>}</p>
              </section>

              <StageButtons lead={lead} onMove={(stage) => onMove(lead, stage)} onSaleValue={() => onSaleValue(lead)} />

              <Origin lead={lead} />
              <Notes lead={lead} onSaved={() => void detail.reload()} />
              <History rows={detail.data.history} />
              <Danger lead={lead} onDeleted={() => { onChanged(); onClose(); }} />
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function StageButtons({ lead, onMove, onSaleValue }: { lead: Lead; onMove: (stage: Stage) => void; onSaleValue: () => void }) {
  return (
    <section className="drawer-section">
      <span className="section-label" id="etapa-label">Etapa</span>
      <div className="stage-buttons" role="group" aria-labelledby="etapa-label">
        {STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            className={`stage-btn s-${stage}`}
            aria-pressed={lead.stage === stage}
            onClick={() => onMove(stage)}
          >
            {STAGE_NAMES[stage]}
          </button>
        ))}
      </div>
      {lead.stage === "vendeu" && (
        <p className="row between small">
          <span>Valor da venda: <strong>{money(lead.sale_cents)}</strong></span>
          <button type="button" className="btn link sm" onClick={onSaleValue}>
            Mudar valor
          </button>
        </p>
      )}
    </section>
  );
}

function Origin({ lead }: { lead: Lead }) {
  const rows: Array<[string, string | null]> = [
    ["utm_source", lead.utm_source],
    ["utm_medium", lead.utm_medium],
    ["utm_campaign", lead.utm_campaign],
    ["utm_content", lead.utm_content],
    ["utm_term", lead.utm_term],
    ["fbclid", lead.fbclid],
    ["gclid", lead.gclid],
    ["Veio de", lead.referrer],
    ["Página", lead.page_path],
  ];
  const filled = rows.filter(([, value]) => value);
  return (
    <section className="drawer-section">
      <span className="section-label">De onde veio</span>
      <div><OrigemChip origem={lead.origem} /></div>
      {filled.length > 0 ? (
        <dl className="kv">
          {filled.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd title={value ?? ""}>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted small">Sem UTM nem página de origem: entrou direto pelo endereço.</p>
      )}
    </section>
  );
}

function Notes({ lead, onSaved }: { lead: Lead; onSaved: () => void }) {
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [saved, setSaved] = useState(false);
  const save = useAction();
  useEffect(() => setNotes(lead.notes ?? ""), [lead.id, lead.notes]);
  const dirty = notes !== (lead.notes ?? "");

  return (
    <section className="drawer-section">
      <label className="section-label" htmlFor="notas">Anotações</label>
      <textarea
        id="notas"
        className="textarea"
        value={notes}
        maxLength={5000}
        onChange={(event) => {
          setNotes(event.target.value);
          setSaved(false);
        }}
        placeholder="O que essa pessoa precisa, combinados, próximos passos"
      />
      <div className="row between">
        <span className="muted small">{saved && !dirty ? "Salvo." : ""}</span>
        <button
          type="button"
          className="btn sm"
          disabled={!dirty || save.busy}
          onClick={() =>
            void save.run(async () => {
              await api(`/api/leads/${lead.id}`, { method: "PATCH", body: { notes } });
              setSaved(true);
              onSaved();
            })
          }
        >
          Salvar anotações
        </button>
      </div>
      {save.error && <p className="error small">{save.error}</p>}
    </section>
  );
}

function History({ rows }: { rows: HistoryRow[] }) {
  const line = (row: HistoryRow) => {
    if (row.kind === "entrou") return "Preencheu a página e entrou em Novo";
    if (row.kind === "reenvio") {
      return row.from_stage === "perdido" && row.to_stage === "novo" ? "Preencheu de novo e voltou para Novo" : "Preencheu a página de novo";
    }
    if (row.kind === "valor") return `Valor da venda mudou para ${money(row.sale_cents)}`;
    const to = row.to_stage ? STAGE_NAMES[row.to_stage] : "";
    const from = row.from_stage ? STAGE_NAMES[row.from_stage] : "";
    return `${from} → ${to}${row.to_stage === "vendeu" && row.sale_cents ? ` (${money(row.sale_cents)})` : ""}`;
  };
  return (
    <section className="drawer-section">
      <span className="section-label">Histórico</span>
      <ul className="history">
        {rows.map((row, index) => (
          <li key={index}>
            <span className="muted">{full(row.at)}</span>
            <span>{line(row)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Danger({ lead, onDeleted }: { lead: Lead; onDeleted: () => void }) {
  const remove = useAction();
  const run = () => {
    if (!window.confirm(`Apagar ${lead.name} do pipe? Some do pipe e do dash, e não dá para desfazer.`)) return;
    void remove.run(async () => {
      await api(`/api/leads/${lead.id}`, { method: "DELETE" });
      onDeleted();
    });
  };
  return (
    <section className="drawer-section danger-zone">
      <button type="button" className="btn outline-danger sm" onClick={run} disabled={remove.busy}>
        <Icon name="trash" /> Apagar do pipe
      </button>
      <span className="muted small">Para dados de teste e enganos.</span>
      {remove.error && <p className="error small">{remove.error}</p>}
    </section>
  );
}
