# Domínio próprio

Por padrão o site fica num endereço grátis `*.workers.dev`. Para usar, por exemplo, `contato.suaempresa.com.br`:

1. O domínio precisa estar na **mesma conta** da Cloudflare (Add a site, e trocar os servidores DNS no registro.br ou
   onde ele foi comprado).
2. `npm run provision -- --domain contato.suaempresa.com.br` (a conta e o banco já gravados continuam).
3. `npm run deploy`.

O endereço workers.dev deixa de responder: fica um endereço só. Os links com UTM que você já divulgou precisam do
endereço novo.
