# Atualizar

As melhorias chegam pelo repositório público da KROB, que na sua pasta se chama `krob`.

1. `git fetch krob`
2. `git merge krob/main`. As suas páginas (`index.html`, `obrigado.html`, `pagina/marca.css`) e o `wrangler.jsonc`
   ficam como estão; se a atualização mexer nelas, a IA te mostra o que mudou antes.
3. `npm install`, depois `npm run local` para ver no computador.
4. Já publicado? `npm run deploy` (ele aplica as mudanças do banco antes de publicar), depois `npm run doctor`.
5. `git push` para a sua cópia.

Peça para a sua IA: "atualize o meu Página, pipe e dash". Ela segue estes passos e te conta o que mudou.
