import { type FormEvent, useEffect, useRef, useState } from "react";
import { parseReais } from "../../worker/domain/money.ts";
import { money, moneyInput } from "../lib.tsx";

/**
 * "Quanto foi a venda?": asked every time a card goes to Vendeu (by dragging or
 * with the button), and to change the value of a card already there.
 */
export function SaleDialog({
  name,
  initialCents,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  name: string;
  initialCents: number | null;
  busy: boolean;
  error: string | null;
  onConfirm: (cents: number) => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(moneyInput(initialCents));
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  const cents = parseReais(value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (cents === null) {
      setProblem("Escreva o valor, por exemplo 1.500,00");
      return;
    }
    onConfirm(cents);
  };

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="venda-titulo"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <form className="stack" onSubmit={submit}>
        <div className="stack tight">
          <h2 id="venda-titulo">Quanto foi a venda?</h2>
          <p className="muted small">
            {initialCents ? `O valor da venda de ${name}.` : `${name} vai para Vendeu.`} O valor entra no total do dash.
          </p>
        </div>
        <div className="field">
          <label htmlFor="venda-valor">Valor da venda (R$)</label>
          <input
            id="venda-valor"
            className="input money"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setProblem(null);
            }}
            autoFocus
          />
          <span className="muted small">{cents !== null ? money(cents) : "Ex.: 1.500,00"}</span>
        </div>
        {(problem || error) && <p className="error small" role="alert">{problem ?? error}</p>}
        <div className="btn-row end">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn won" disabled={busy}>
            {initialCents ? "Salvar valor" : "Marcar como vendeu"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
