// The capture form: sends the name, the WhatsApp, what the person is looking for
// and where they came from (UTMs, ad click IDs, the page that sent them) to the
// pipe, then goes to the thank-you page.
const form = document.getElementById("captura") as HTMLFormElement;
const phoneInput = document.getElementById("whatsapp") as HTMLInputElement;
const errorBox = document.getElementById("erro") as HTMLParagraphElement;
const button = form.querySelector("button[type=submit]") as HTMLButtonElement;

// (11) 98765-4321 while typing; a number typed with + is left alone.
phoneInput.addEventListener("input", () => {
  const value = phoneInput.value;
  if (value.trim().startsWith("+")) return;
  const digits = value.replace(/\D/g, "").slice(0, 11);
  let masked = digits;
  if (digits.length > 2) masked = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length > 7) masked = `(${digits.slice(0, 2)}) ${digits.slice(2, digits.length - 4)}-${digits.slice(-4)}`;
  phoneInput.value = masked;
});

function showError(message: string) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  const data = new FormData(form);
  const nome = String(data.get("nome") ?? "").trim();
  const whatsapp = String(data.get("whatsapp") ?? "").trim();
  if (nome.length < 2) return showError("Escreva o seu nome.");
  if (whatsapp.replace(/\D/g, "").length < 10) return showError("Confira o seu WhatsApp, com DDD.");

  const params = new URLSearchParams(window.location.search);
  const body: Record<string, string> = {
    nome,
    whatsapp,
    procura: String(data.get("procura") ?? "").trim(),
    empresa_site: String(data.get("empresa_site") ?? ""),
    page: window.location.pathname,
    referrer: document.referrer,
  };
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"]) {
    const value = params.get(key);
    if (value) body[key] = value;
  }

  button.disabled = true;
  try {
    const response = await fetch("/api/public/lead", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      button.disabled = false;
      return showError(result.error ?? "Não deu certo. Tente de novo em instantes.");
    }
    try {
      sessionStorage.setItem("cadastro", JSON.stringify({ nome }));
    } catch {
      // private mode: the thank-you page still works, without the name
    }
    window.location.href = `/obrigado${window.location.search}`;
  } catch {
    button.disabled = false;
    showError("Sem conexão. Tente de novo.");
  }
});
