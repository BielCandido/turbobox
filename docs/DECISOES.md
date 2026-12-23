# Decisões do projeto

Registro das decisões tomadas sobre o TurboBox Simples. A especificação original
do cliente está em `docs/especificacao.docx`.

## Tecnologia (29/11/2026)

| Item | Decisão | Motivo |
|---|---|---|
| Formato | PWA web (instalável na tela inicial) | Funciona em Android, iPhone e computador com um só código, sem loja |
| Front-end | Vue 3 + TypeScript (Vite) | Próximo do Alpine/Livewire que o desenvolvedor já usa |
| Banco, login, tempo real | Supabase (Postgres + Auth + Realtime + Edge Functions) | Gratuito, SQL relacional, sem cota diária de leituras |
| Hospedagem | Cloudflare Pages (plano gratuito) | Permite uso comercial no plano free, banda ilimitada |
| Custo | R$ 0 | Requisito do cliente |

Regras de negócio e segurança ficam no banco (RLS, funções e triggers no Postgres),
não só no navegador.

Cuidados do plano gratuito:
- Supabase pausa após 7 dias sem acesso → tarefa agendada (GitHub Actions) mantém ativo.
- Supabase free não tem backup automático → backup agendado via GitHub Actions + exportação CSV no app.

## Controle de pacotes (29/11/2026)

- **Controle por pacote, via código de barras** (não por quantidade).
  - Entrada: o administrador escolhe a empresa e bipa o lote de pacotes dela.
  - Saída: escolhe o entregador e bipa os pacotes.
  - Retorno: bipa o pacote que voltou; ele sai da carga do entregador e volta ao estoque.
  - Devolução à empresa: bipa os pacotes devolvidos.
- Como cada pacote sabe de qual empresa veio, **a estimativa PEPS/FIFO da especificação deixa de existir**:
  o valor a receber de cada empresa passa a ser exato.
- Entregues = pacotes que saíram com o entregador e não retornaram.
- Leitura por câmera do celular e por leitor Bluetooth/USB (o leitor funciona como teclado).
- O app recusa código bipado duas vezes na mesma operação e avisa se o pacote já está com outro entregador.

### Regras da bipagem (01/12/2026)

- Cada confirmação de bipagem vira um **lote** (o "lançamento" da especificação), com data,
  quantidade e quem registrou. É a base para a tela Dias e para os fechamentos.
- **Saída** só aceita pacote que está no estoque. Pacote sem entrada bipada é recusado
  ("falta bipar a entrada").
- **Retorno pelo entregador**: só os próprios pacotes e só os que saíram no mesmo dia,
  como na especificação. **O administrador** pode retornar qualquer pacote com entregador,
  para corrigir erros.
- **Devolução** só aceita pacote no estoque e da empresa escolhida.
- Um código pode voltar a ser usado depois que o pacote foi entregue ou devolvido.
- **Valores congelados**: o valor da empresa fica gravado no pacote na entrada, e o do
  entregador fica gravado na saída. Mudar o preço no cadastro não altera o histórico.
- Ninguém grava nas tabelas de pacotes direto. Tudo passa por funções no banco
  (`registrar_entrada`, `registrar_saida`, `registrar_retorno`, `registrar_devolucao`),
  que conferem as regras numa transação. O app confere cada bipe na hora só para avisar
  antes; quem decide é o banco.
- Pacote com entregador conta como entregue. "Em rota hoje" são os que saíram hoje e
  não retornaram.
- A lista bipada e ainda não confirmada fica **salva no próprio celular** (por usuário e
  por operação). Se a página recarregar, o celular desligar ou o navegador fechar, a lista
  volta ao abrir a operação de novo, com os códigos conferidos outra vez. Ela é apagada ao
  confirmar, ao limpar ou ao sair escolhendo "Sair e descartar".

### Leitura pela câmera (23/12/2026)

- Motor trocado de `@zxing/library` para `zxing-wasm`. O antigo **inventava códigos** sem haver
  nenhum na frente: o formato RSS-14 junta pedaços de imagens diferentes até formar um número
  válido. Em 200 cenas simuladas sem código, inventou em 28; o novo, em nenhuma. O novo também
  lê etiqueta na vertical, que o antigo não lia.
- **Formatos aceitos**: Code 128, Code 39, EAN-13, UPC-A e QR Code. Se alguma etiqueta não for
  lida, conferir o formato dela e incluir em `src/lib/leitorCamera.ts`.
- Só a área da **mira** é lida, e o código de barras precisa aparecer igual em 2 quadros
  (3 no Code 39, que não tem dígito de conferência).
- Código parado na frente da câmera conta uma vez só. Para ler de novo, tem que sair da mira.
- Na entrada, link de site e código com mais de 100 caracteres são recusados.
- **A confirmar com as etiquetas reais**: se a etiqueta tiver código de barras e QR Code com
  conteúdos diferentes, o mesmo pacote pode entrar duas vezes.

## Financeiro e fechamentos (01/12/2026)

- **A receber da empresa** = pacotes dela entregues no período × valor da empresa
  congelado na entrada. **A pagar ao entregador** = pacotes entregues por ele no período ×
  valor dele congelado na saída. O dia que conta é o da **saída**.
- **Baixas**: cada "marcar como recebido/pago" é uma baixa da quinzena, com valor e data.
  Pode haver mais de uma (pagamento parcial). Pendente = total − baixas. "Desfazer" exclui
  a baixa só logicamente; nada é apagado.
- **Fechamento do dia**: bloqueia criar e desfazer lançamentos com aquela data, e também
  o retorno de pacotes que saíram naquele dia.
- **Fechamento da quinzena** é individual (por empresa ou por entregador) e bloqueia só os
  lançamentos que mexem com ela ou com ele naquele período. Uma saída mexe com o entregador
  e com as empresas dos pacotes.
- Marcar recebido/pago funciona mesmo com o período fechado, como na especificação.
- **Desfazer lançamento** (tela Dias) devolve os pacotes para onde estavam. Só é permitido
  se eles não andaram depois. Por exemplo, para desfazer uma saída com pacotes já
  retornados, é preciso desfazer o retorno primeiro. O lançamento fica guardado como excluído.
- **Relatório da quinzena** sai em texto pronto para o WhatsApp. Se a empresa ou o
  entregador tiver telefone cadastrado, o botão já abre a conversa com ele.
- Ainda não há **edição** de lançamento: para corrigir, desfaz e bipa de novo.

## Publicação, planilhas e backup (07/12/2026)

- Publicação no **Cloudflare Pages** ligado ao GitHub: cada `git push` na `main` publica.
  Passo a passo em `docs/PUBLICACAO.md`.
- **Planilhas (CSV)** em Início → Planilhas e no Financeiro (planilha da quinzena), no formato
  do Excel em português (`;`, vírgula decimal, datas dd/mm/aaaa).
- **Backup diário** pelo GitHub Actions, que também mantém o Supabase ativo. Como o repositório
  é público, o backup sai **criptografado** (AES-256, senha guardada nos segredos do GitHub).
  Recomendado deixar o repositório privado. Detalhes em `docs/BACKUP.md`.
- **Zerar os dados de teste** é um script SQL rodado à mão no painel
  (`supabase/scripts/zerar-movimento.sql`), não um botão no app, para não ser apertado sem querer.
- Modo offline completo para o entregador (registrar sem sinal e sincronizar depois) ficou de
  fora por enquanto. A lista bipada já sobrevive a quedas; avaliar após o teste com os entregadores.

## Perfis

- Administrador e entregadores com login próprio **desde a primeira versão**.
- O entregador só acessa os próprios dados, garantido no servidor (RLS).

## Pendências

- [ ] Protótipo HTML original do cliente (referência de telas e regras)
- [ ] Fotos das etiquetas de cada empresa (formato do código de barras)
- [ ] Volume real por dia (especificação diz 400, conversa diz 200)
