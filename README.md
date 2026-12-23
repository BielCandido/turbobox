# TurboBox Simples

App web (PWA) para controlar pacotes, entregadores e acertos de uma operação de entregas:
entrada por empresa, saída para entregadores por bipagem de código de barras, retornos,
valores a receber das empresas e a pagar aos entregadores, com fechamento por dia e quinzena.

## Tecnologia

- **Vue 3 + TypeScript** (Vite), Tailwind CSS, Pinia, Vue Router
- **Supabase**: banco Postgres, login, tempo real e Edge Functions
- **PWA**: instalável na tela inicial do Android, iPhone e computador
- Hospedagem: **Cloudflare Pages** (gratuito), em <https://turbobox.pages.dev>

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # e preencha com os dados do Supabase
npm run dev
```

A configuração do Supabase (tabelas, administrador, função de entregadores) está em
[docs/CONFIGURACAO.md](docs/CONFIGURACAO.md).

## Estrutura

```
src/
  lib/         cliente Supabase e utilitários
  stores/      estado global (login, avisos)
  router/      rotas e proteção por papel
  layouts/     layout do administrador e do entregador
  views/       telas
  components/  componentes reutilizáveis
supabase/
  migrations/  SQL do banco (tabelas, RLS, funções)
  functions/   Edge Functions
  scripts/     SQL de manutenção (zerar o movimento de teste)
.github/       backup diário (GitHub Actions)
scripts/       testes automáticos (npm run testar:banco, npm run testar:etapa1)
docs/          especificação e decisões do projeto
```

## Documentos

- [Decisões do projeto](docs/DECISOES.md)
- [Configuração do Supabase](docs/CONFIGURACAO.md)
- [Publicar no Cloudflare Pages](docs/PUBLICACAO.md)
- [Backup e Supabase sempre ativo](docs/BACKUP.md)
- [Manual do administrador](docs/MANUAL-ADMINISTRADOR.md) · [Guia do entregador](docs/MANUAL-ENTREGADOR.md)
- [Especificação original](docs/especificacao.docx)

## Andamento

- [x] Etapa 1 — Base: login, perfis, regras de acesso, cadastros
- [x] Etapa 2 — Operação: bipagem de entrada, saída, retorno, devolução; estoque
- [x] Etapa 3 — Financeiro: cálculos, baixas, relatórios, fechamentos
- [ ] Etapa 4 — Acabamento: publicação, planilhas, backup, manuais, testes com entregadores
      (publicado e com backup diário; falta testar nos celulares)
