import { useState } from "react";
import { PERIODS, type Period } from "../../worker/domain/dash.ts";
import { STAGE_NAMES, STAGES } from "../../worker/domain/stages.ts";
import { api, type Dash } from "../api.ts";
import { money, percent, shortDay, useLoad, useWidth } from "../lib.tsx";

const TIME_ZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "America/Sao_Paulo";
  }
})();

function readPeriod(): Period {
  try {
    const saved = Number(localStorage.getItem("dash:dias"));
    return (PERIODS as readonly number[]).includes(saved) ? (saved as Period) : 30;
  } catch {
    return 30;
  }
}

export function DashPage() {
  const [days, setDays] = useState<Period>(readPeriod);
  const { data, error } = useLoad(() => api<Dash>(`/api/dash?days=${days}&tz=${encodeURIComponent(TIME_ZONE)}`), [days]);

  const choose = (value: Period) => {
    setDays(value);
    try {
      localStorage.setItem("dash:dias", String(value));
    } catch {
      // private mode: the choice just isn't remembered
    }
  };

  return (
    <main className="main">
      <div className="page-head">
        <div className="stack tight">
          <h1>Dash</h1>
          <p className="muted">Os leads que chegaram nos últimos {days} dias, e onde cada um está agora no pipe.</p>
        </div>
        <div className="segmented" role="group" aria-label="Período">
          {PERIODS.map((value) => (
            <button key={value} type="button" aria-pressed={days === value} onClick={() => choose(value)}>
              {value} dias
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Carregando…</p>}
      {data && data.days === days && <DashBody dash={data} />}
    </main>
  );
}

function DashBody({ dash }: { dash: Dash }) {
  return (
    <>
      <section className="kpis" aria-label="Resumo do período">
        <Kpi label="Leads" value={String(dash.leads)} hint={`${shortDay(dash.from)} a ${shortDay(dash.to)}`} />
        <Kpi label="Vendas" value={String(dash.vendas)} hint={dash.vendas === 1 ? "card em Vendeu" : "cards em Vendeu"} />
        <Kpi label="Total vendido" value={money(dash.vendido_cents)} accent />
        <Kpi label="Conversão" value={percent(dash.conversao)} hint="vendas ÷ leads" />
        <Kpi label="Ticket médio" value={dash.ticket_cents === null ? "—" : money(dash.ticket_cents)} hint="total ÷ vendas" />
      </section>

      <section className="card stack">
        <div className="row between">
          <h2>Leads por dia</h2>
          <span className="muted small">{dash.leads} no período</span>
        </div>
        <DailyChart days={dash.by_day} />
      </section>

      <div className="grid-2">
        <section className="card stack">
          <h2>Leads por origem</h2>
          {dash.by_origem.length === 0 ? (
            <p className="muted small">Nenhum lead no período.</p>
          ) : (
            <Bars rows={dash.by_origem.map((row) => ({ key: row.origem, label: row.label, value: row.leads }))} total={dash.leads} />
          )}
        </section>
        <section className="card stack">
          <h2>Em cada etapa</h2>
          <Bars
            rows={STAGES.map((stage) => ({ key: stage, label: STAGE_NAMES[stage], value: dash.by_stage[stage], tone: stage }))}
            total={dash.leads}
          />
        </section>
      </div>
    </>
  );
}

function Kpi({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div className={`kpi${accent ? " accent" : ""}`}>
      <span className="section-label">{label}</span>
      <span className="kpi-value">{value}</span>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

function Bars({ rows, total }: { rows: Array<{ key: string; label: string; value: number; tone?: string }>; total: number }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="bars">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="bar-label">
            <span>{row.label}</span>
            <span className="bar-value">
              {row.value}
              {total > 0 && <span className="muted"> · {percent(row.value / total)}</span>}
            </span>
          </div>
          <div className="bar-track" aria-hidden="true">
            <div className={`bar-fill${row.tone ? ` s-${row.tone}` : ""}`} style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Leads per day as inline SVG, drawn at the container's real width so the labels stay legible on a phone. */
function DailyChart({ days }: { days: Dash["by_day"] }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const height = 200;
  const pad = { top: 12, right: 8, bottom: 26, left: 30 };
  const max = Math.max(...days.map((day) => day.leads), 0);
  // Whole-number ticks: 0, the middle and the top.
  const top = max <= 4 ? Math.max(max, 1) : Math.ceil(max / 2) * 2;
  const ticks = top <= 4 ? Array.from({ length: top + 1 }, (_, index) => index) : [0, top / 2, top];
  const innerW = Math.max(0, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const slot = days.length > 0 ? innerW / days.length : 0;
  const barW = Math.max(2, Math.min(28, slot * 0.68));
  const labelEvery = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(innerW / 56))));
  const best = days.reduce((winner, day) => (day.leads > winner.leads ? day : winner), days[0] ?? { day: "", leads: 0 });
  const summary =
    max === 0
      ? `Nenhum lead nos últimos ${days.length} dias.`
      : `Leads por dia nos últimos ${days.length} dias. O dia com mais leads foi ${shortDay(best.day)}, com ${best.leads}.`;

  return (
    <div ref={ref} className="chart">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={summary}>
          {ticks.map((tick) => {
            const y = pad.top + innerH - (tick / top) * innerH;
            return (
              <g key={tick}>
                <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className={tick === 0 ? "axis" : "grid"} />
                <text x={pad.left - 8} y={y} dy="0.32em" textAnchor="end" className="tick">
                  {tick}
                </text>
              </g>
            );
          })}
          {days.map((day, index) => {
            const h = (day.leads / top) * innerH;
            const x = pad.left + index * slot + (slot - barW) / 2;
            const isLast = index === days.length - 1;
            return (
              <g key={day.day}>
                <rect x={pad.left + index * slot} y={pad.top} width={slot} height={innerH} className="hit">
                  <title>{`${shortDay(day.day)}: ${day.leads} ${day.leads === 1 ? "lead" : "leads"}`}</title>
                </rect>
                {day.leads > 0 && <rect x={x} y={pad.top + innerH - h} width={barW} height={h} rx={Math.min(3, barW / 2)} className="bar" pointerEvents="none" />}
                {(index % labelEvery === 0 || isLast) && (index + labelEvery <= days.length - 1 || isLast) && (
                  <text x={x + barW / 2} y={height - 8} textAnchor="middle" className="tick">
                    {isLast ? "hoje" : shortDay(day.day)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
