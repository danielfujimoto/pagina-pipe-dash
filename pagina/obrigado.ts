// The thank-you page: greets the person by first name, if the form left it.
let cadastro: { nome?: string } = {};
try {
  cadastro = JSON.parse(sessionStorage.getItem("cadastro") ?? "{}");
} catch {
  cadastro = {};
}

const firstName = String(cadastro.nome ?? "").trim().split(/\s+/)[0] ?? "";
const title = document.getElementById("titulo");
if (firstName && title) title.textContent = `${firstName}, recebemos seu contato!`;
