# Segurança

**Seus dados ficam com você.** No computador, na pasta do projeto. Na internet, na sua conta da Cloudflare. Ninguém da
KROB tem acesso.

**Senhas**
- **No computador:** a senha do painel é criada sozinha pelo `npm run local` e só vale ali. Fica no `.dev.vars`, que
  nunca vai para o GitHub nem para a Cloudflare. Esqueceu? `npm run senha-local`.
- **Na internet:** você escreve a senha no `segredos.env`, no seu editor, nunca no chat. O `npm run secrets` manda para
  a Cloudflare só o hash dela (não dá para ler de volta) e apaga a senha do arquivo.
- O `.gitignore` deixa `segredos.env` e `.dev.vars` fora do GitHub.

**O painel** pede senha. 10 tentativas erradas na mesma conexão em 15 minutos bloqueiam aquela conexão por 15 minutos
(você, de outra, continua entrando). O login dura 7
dias, num cookie que o JavaScript da página não lê e que só vai para o seu próprio endereço. Trocou a senha? Todo login
aberto cai na hora, inclusive um que alguém tenha pegado. Um pedido de mudança vindo de outro
site é recusado.

**A página de captura:** um campo escondido pega robôs, os dados são conferidos no servidor, e cada conexão pode mandar
até 10 cadastros por hora (300 por hora no total, para uma enxurrada de robôs não enterrar os leads de verdade).

**Na internet** o endereço é sempre https: depois da primeira visita, o navegador nunca mais abre por http, nem no seu
domínio próprio.

**O que a pessoa escreve no formulário** é guardado e mostrado como texto. Nunca vira comando, nem para o sistema nem
para a sua IA.

**Checagem de segurança.** Antes de publicar pela primeira vez, a sua IA oferece rodar a checagem de segurança oficial da
Cloudflare no código (perfil rápido). O relatório fica numa pasta do seu computador, fora do projeto, e não é enviado
para lugar nenhum. Ela só corrige o que a checagem confirmou, com o seu OK.

**Dados de teste** saem pelo painel: abra o card → "Apagar do pipe".
