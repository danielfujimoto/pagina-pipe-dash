# GitHub: a sua cópia privada

Por que: a sua versão (textos da página, configurações) fica num repositório **privado seu**. Serve de backup, de
histórico, e é por onde chegam as atualizações da KROB.

1. **Conta:** crie em github.com (grátis), se ainda não tiver.
2. **Git e GitHub CLI** no computador:
   - Mac: `brew install git gh` (ou o Git pelo `xcode-select --install`, e o `gh` em cli.github.com);
   - Windows: `winget install Git.Git GitHub.cli`.
3. **Entrar:** `gh auth login` → GitHub.com → HTTPS → Login with a web browser. Ele mostra um código e abre o navegador.
4. **A sua cópia:** a IA renomeia o repositório público para `krob` e cria o seu, **privado**, como `origin`:
   ```
   git remote rename origin krob
   gh repo create pagina-pipe-dash --private --source . --remote origin --push
   ```
5. **Salvar mudanças:** `git add -A && git commit -m "o que mudou" && git push`. A IA faz isso com o seu OK, sempre no
   seu repositório (`origin`), nunca no da KROB.

O `segredos.env`, o `.dev.vars` e os dados do seu computador (`.wrangler`) nunca vão para o GitHub.
