# Página, pipe e dash

Uma página de captura, um pipe de vendas e um dash com os seus números. Grátis, no **seu** computador e, quando você
quiser, na **sua** conta da Cloudflare. Quem monta e roda é a **sua** IA.

- **Página:** a pessoa deixa nome, WhatsApp e o que procura. O sistema guarda de onde ela veio: anúncio da Meta, Google
  Ads, Instagram, Google orgânico, indicação ou direto (e as UTMs do link).
- **Pipe:** cada pessoa vira um card em **Novo**. Você arrasta para **Em conversa**, **Vendeu** (com o valor da venda) ou
  **Perdido**. O card tem o WhatsApp com um clique, as anotações e o histórico.
- **Dash:** leads por dia, por origem, quantos em cada etapa, total vendido, taxa de conversão e ticket médio, nos
  últimos 7, 30 ou 90 dias.

## Como rodar (uma frase)

1. Abra o app do Claude, na aba **Code**, numa pasta vazia.
2. Cole:

   ```
   Clone o repositório github.com/gustavokrob/pagina-pipe-dash nesta pasta, leia o README e rode o sistema no meu computador. Quando estiver rodando, abra no navegador para eu testar a página, o pipe e o dash.
   ```

3. A sua IA instala o que falta, liga o sistema e abre a página. Ela te mostra a senha do painel (que só vale no seu
   computador). Preencha a página três vezes, arraste um card para **Vendeu** e veja o dash contar.

Prefere o terminal? Na pasta: `npm run local`. Funciona no Mac e no Windows.

## O que você vai precisar

| | Custo |
|---|---|
| Um computador (Mac ou Windows) e o Claude | o seu plano |
| Para colocar na internet: conta no **GitHub** (a sua cópia fica num repositório privado seu) | grátis |
| Para colocar na internet: conta na **Cloudflare** (onde o sistema roda) | grátis |

Para rodar no seu computador não precisa de conta nenhuma nem de senha para digitar. Para colocar na internet, peça à
sua IA: "publique na minha conta da Cloudflare, com o código num repositório privado no meu GitHub". Antes ela oferece
uma checagem de segurança do código.

**Seus dados são seus.** No computador, tudo fica na pasta do projeto. Na internet, na sua conta da Cloudflare. A senha
do painel na internet fica num arquivo do seu computador (`segredos.env`) até ir para a Cloudflare, nunca no chat e
nunca no GitHub.

## Documentação

- [Como funciona](docs/como-funciona.md) · [Segurança](docs/seguranca.md)
- [GitHub](docs/github.md) · [Cloudflare](docs/cloudflare.md) · [Domínio próprio](docs/dominio.md) · [Atualizar](docs/atualizar.md)

Licença MIT: use, modifique e adapte à vontade ([LICENSE](LICENSE)). A checagem de segurança em
`.claude/skills/security-audit/` é da Cloudflare, também MIT ([SOURCE.md](.claude/skills/security-audit/SOURCE.md)).

---

Feito pela [KROB](https://krob.com.br). Quer ir além (rastrear de onde vem cada venda, agentes de IA atendendo, outros
sistemas prontos para montar na sua conta)? Isso é o que a gente faz na Comunidade KROB.
