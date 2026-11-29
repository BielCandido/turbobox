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

## Perfis

- Administrador e entregadores com login próprio **desde a primeira versão**.
- O entregador só acessa os próprios dados, garantido no servidor (RLS).

## Pendências

- [ ] Protótipo HTML original do cliente (referência de telas e regras)
- [ ] Fotos das etiquetas de cada empresa (formato do código de barras)
- [ ] Volume real por dia (especificação diz 400, conversa diz 200)
