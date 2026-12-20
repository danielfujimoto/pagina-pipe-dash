import { type FormEvent, useState } from "react";
import { api } from "../api.ts";
import { BrandMark, MadeWith, useAction } from "../lib.tsx";

export function LoginPage({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const action = useAction();
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => {
      await api("/auth/login", { body: { password } });
      onDone();
    });
  };

  return (
    <main className="center-screen">
      <form className="login card" onSubmit={submit}>
        <div className="stack tight">
          <span className="brand">
            <BrandMark />
            Página, pipe e dash
          </span>
          <p className="muted">Quem preencheu a página, em que etapa está, e quanto você vendeu.</p>
        </div>
        <div className="field">
          <label htmlFor="senha">Senha do painel</label>
          <input
            id="senha"
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            autoFocus
          />
          {local && <span className="muted small">No seu computador, a senha aparece onde o sistema foi ligado (npm run local).</span>}
        </div>
        {action.error && <p className="error" role="alert">{action.error}</p>}
        <button type="submit" className="btn accent" disabled={action.busy || !password}>
          Entrar
        </button>
      </form>
      <MadeWith />
    </main>
  );
}
