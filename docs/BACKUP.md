# Backup e Supabase sempre ativo

O plano gratuito do Supabase **não faz backup** e **pausa o projeto depois de 7 dias sem uso**.
Para cobrir os dois, existe uma tarefa agendada no GitHub (`.github/workflows/backup.yml`)
que roda todo dia às 3h (horário de Brasília):

1. **Manter ativo**: faz uma consulta simples no banco.
2. **Backup**: copia o banco inteiro (estrutura, dados e logins), **criptografa com uma senha
   sua** e guarda o arquivo no GitHub por 60 dias.

Além disso, o app tem **Início → Planilhas**, para baixar os dados em planilha a qualquer momento.

> **Repositório público:** hoje o repositório `turbobox` está público. O código pode ficar
> público, mas por isso o backup sai sempre criptografado: sem a senha, ninguém lê o arquivo.
> Mesmo assim, o recomendado é deixar o repositório **privado** (GitHub → Settings →
> General → Danger Zone → Change visibility). Repositório privado também evita que o GitHub
> desligue a tarefa agendada depois de 60 dias sem commits, o que acontece com os públicos.

## Configurar (uma vez só)

No GitHub: repositório **turbobox** → **Settings** → **Secrets and variables** → **Actions**
→ **New repository secret**. Crie os quatro:

| Nome | Onde pegar |
|---|---|
| `SUPABASE_URL` | o mesmo `VITE_SUPABASE_URL` do `.env.local` |
| `SUPABASE_ANON_KEY` | o mesmo `VITE_SUPABASE_ANON_KEY` do `.env.local` |
| `SUPABASE_DB_URL` | Supabase → botão **Connect** (no topo) → **Session pooler** → copie a URI e troque `[YOUR-PASSWORD]` pela senha do banco (a que você definiu ao criar o projeto; se não lembrar, redefina em **Project Settings → Database**) |
| `BACKUP_SENHA` | invente uma senha forte. **Guarde num lugar seguro**: sem ela o backup não abre |

Use o **Session pooler** (e não a "Direct connection"): os computadores do GitHub não conseguem
usar a conexão direta.

Para testar na hora: aba **Actions** → **Backup diário** → **Run workflow**. Em 1 ou 2 minutos
os dois passos devem ficar verdes.

## Se a tarefa falhar

O GitHub manda e-mail quando uma execução falha. As mensagens mais comuns:

- **"Faltam os segredos…"**: algum dos quatro segredos não foi criado ou o nome está diferente.
- **"O Supabase respondeu 5xx / O projeto pode estar pausado"**: abra o painel do Supabase;
  se aparecer **Paused**, clique em **Restore project**.
- Erro de senha no passo **Copiar o banco**: a senha dentro de `SUPABASE_DB_URL` está errada.

## Baixar e abrir um backup

1. **Actions** → **Backup diário** → clique numa execução → em **Artifacts**, baixe
   `turbobox-backup-AAAA-MM-DD`. Vem um `.zip` com o arquivo `.tar.gz.gpg` dentro.
2. Para abrir, é preciso o **GPG** (no Windows, instale o [Gpg4win](https://gpg4win.org);
   no Git Bash ele já vem). Num terminal, na pasta do arquivo:

   ```bash
   gpg -o backup.tar.gz -d turbobox-backup-AAAA-MM-DD.tar.gz.gpg   # pede a BACKUP_SENHA
   tar -xzf backup.tar.gz
   ```

   Saem três arquivos em `backup/`: `roles.sql`, `schema.sql` e `data.sql`.

## Restaurar (só em caso de perda)

Restaurar é para emergência: por exemplo, o projeto do Supabase foi apagado. O caminho é criar
um projeto novo e carregar os três arquivos nele, nesta ordem:

```bash
psql "URL-DO-PROJETO-NOVO (Session pooler)" -f backup/roles.sql
psql "URL-DO-PROJETO-NOVO (Session pooler)" -f backup/schema.sql
psql "URL-DO-PROJETO-NOVO (Session pooler)" -c "SET session_replication_role = replica" -f backup/data.sql
```

Depois: publicar de novo a função `gerenciar-entregador` (docs/CONFIGURACAO.md, passo 5) e trocar
`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no `.env.local` e no Cloudflare Pages.
Os logins voltam junto, com as mesmas senhas.

Guia oficial do Supabase sobre esse processo:
<https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore>

## Zerar os dados de teste

Antes de começar a usar de verdade, dá para apagar todo o movimento de teste (pacotes,
lançamentos, recebimentos, fechamentos), mantendo empresas, entregadores e logins:
rode `supabase/scripts/zerar-movimento.sql` no **SQL Editor** do Supabase.
**Não tem como desfazer.**
