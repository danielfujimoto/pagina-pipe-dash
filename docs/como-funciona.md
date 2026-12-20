# Como funciona

```
Página de captura ──▶ card em "Novo" no pipe (nome, WhatsApp, o que procura, de onde veio)
       │
Página de obrigado ("Recebemos seu contato")
       │
Você chama a pessoa no WhatsApp (um clique no card) ──▶ arrasta para "Em conversa"
       │
Fechou? ──▶ "Vendeu", com o valor da venda    Não fechou? ──▶ "Perdido"
       │
Dash: leads por dia, por origem, em cada etapa, total vendido, conversão e ticket médio
```

**Onde roda.**
- **No seu computador** (`npm run local`): tudo fica na pasta do projeto (o banco na pasta `.wrangler`). Não precisa de
  conta nenhuma. A senha do painel é criada sozinha e só vale aí.
- **Na internet** (quando você pedir): um Worker (o programa) e um banco D1 na sua conta da Cloudflare. O plano grátis
  basta para um negócio pequeno. É outra cópia, com outros dados e outra senha.

**Um WhatsApp, um card.** Se o número já estiver cadastrado (com ou sem o 9 depois do DDD), a página confirma o envio.
O nome, os detalhes e a etapa do card existente só podem ser alterados pelo painel.

**De onde veio cada pessoa.** A página guarda as UTMs do link (`utm_source`, `utm_medium`, `utm_campaign`,
`utm_content`, `utm_term`), os códigos de clique de anúncio (`fbclid` da Meta, `gclid` do Google) e a página que mandou
a pessoa. Com isso o card ganha uma origem fácil de ler:

| Origem | Quando |
|---|---|
| Anúncio Meta | `utm_medium` pago (cpc, paid, ads, paid_social…) com `utm_source` facebook, instagram, ig, meta; ou só o `fbclid` |
| Google Ads | `gclid`, ou `utm_source=google` com `utm_medium` pago |
| Instagram | `utm_source=instagram` sem mídia paga, ou veio do instagram.com sem UTM (mesmo com `fbclid`) |
| Google orgânico | `utm_source=google` sem mídia paga, ou veio de uma busca no Google |
| Indicação/Direto | sem UTM e sem página de origem (digitou o endereço, link no WhatsApp…), ou `utm_source=whatsapp`, `indicacao` |
| Outro | qualquer outra fonte |

A origem que vale é a primeira: de onde a pessoa chegou da primeira vez.

**Dica:** use UTM em todo link que você divulga. Exemplos:
- bio do Instagram: `seu-endereco/?utm_source=instagram&utm_medium=bio`
- anúncio da Meta: `seu-endereco/?utm_source=facebook&utm_medium=cpc&utm_campaign=nome-da-campanha`
- status do WhatsApp: `seu-endereco/?utm_source=whatsapp&utm_medium=status`

**Etapas.** Novo, Em conversa, Vendeu e Perdido. Arraste o card, ou abra o card e toque na etapa (funciona no celular e
pelo teclado). Ao ir para Vendeu, o painel pergunta o valor da venda; ao sair de Vendeu, o valor sai junto.

**O dash** conta os leads que chegaram no período (7, 30 ou 90 dias, no fuso do seu navegador) e onde cada um está
agora. Por isso os números fecham: a soma das etapas é o total de leads; vendas são os cards em Vendeu; o total vendido
é a soma dos valores deles; conversão = vendas ÷ leads; ticket médio = total ÷ vendas.

**Atualiza sozinho.** Com o painel aberto, ele pergunta a cada 5 segundos "mudou algo?" e recarrega só quando mudou.
