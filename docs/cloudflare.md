# Cloudflare

Onde o sistema roda na internet: um Worker (o programa) e um banco D1. O plano grátis basta. Para rodar no seu
computador, nada disso é preciso.

1. **Conta:** dash.cloudflare.com → Sign up (grátis).
2. **Endereço workers.dev:** numa conta nova, abra **Workers & Pages** uma vez. A Cloudflare dá um endereço grátis do tipo
   `seu-nome.workers.dev`.
3. **Entrar pelo computador:** `npx wrangler login`. Abre o navegador; clique em **Allow**. Uma vez por computador.
4. **Criar o banco:** `npm run provision`. Se o seu login tiver mais de uma conta, a IA pergunta qual e usa
   `--account <id>`.
5. **A senha do painel:** escreva `PAINEL_SENHA` no `segredos.env` (no editor, 12 caracteres ou mais) e rode
   `npm run secrets`.
6. **Publicar:** `npm run deploy`. No fim aparecem os endereços: a página (`/`), o obrigado (`/obrigado`) e o painel
   (`/painel`).

**Plano grátis** (confira os números atuais em developers.cloudflare.com): 100 mil acessos por dia e 5 milhões de
leituras no banco por dia. Um negócio pequeno usa uma fração disso. O painel aberto pergunta "mudou algo?" a cada 5
segundos, com uma leitura só.
