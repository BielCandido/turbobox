# TurboBox: manual do administrador

O app controla cada pacote pelo código de barras: quando chega, quando sai com o entregador,
quando volta e quando é devolvido. Com isso ele calcula sozinho quanto cada empresa deve
e quanto cada entregador tem a receber.

## Começar

1. Abra o endereço do app no celular e entre com o seu login e senha.
2. Instale na tela inicial, para abrir como um aplicativo:
   - **Android (Chrome)**: menu ⋮ → **Instalar app**.
   - **iPhone (Safari)**: botão de compartilhar → **Adicionar à Tela de Início**.
3. Em **Cadastros**, cadastre:
   - **Empresas**: nome e quanto a empresa paga por pacote.
   - **Entregadores**: nome, login, senha inicial e quanto ele recebe por pacote.
     Passe o login e a senha para o entregador.

## O dia a dia

Cada bipagem funciona igual: escolha a empresa ou o entregador, bipe os pacotes e aperte o
botão laranja embaixo (ele mostra quantos pacotes vão ser registrados).

Para bipar: use o **leitor** (Bluetooth ou USB), a **câmera** (botão **Ler com a câmera**) ou
**digite** o código e aperte Enter.

- **Verde**: o pacote está certo.
- **Vermelho**: tem problema (por exemplo, já está com outro entregador). Tire da lista
  antes de confirmar. O motivo aparece embaixo do código.

| Quando | Onde | O que fazer |
|---|---|---|
| Chegou pacote da empresa | Início → **Entrada** | Escolha a empresa e bipe os pacotes |
| Entregador vai sair | Início → **Saída** | Escolha o entregador e bipe os pacotes dele |
| Pacote voltou sem entregar | Início → **Retorno** | Escolha o entregador e bipe o que voltou |
| Devolver pacote à empresa | Estoque → **Devolução** | Escolha a empresa e bipe |

Se a internet cair ou o celular desligar no meio de uma bipagem, a lista **não se perde**:
ao abrir a mesma operação de novo, ela volta.

Pacote que saiu com o entregador e não voltou conta como **entregue**.

## Procurar um pacote

Em **Início → Procurar pacote**, bipe ou digite o código (pode ser só um pedaço). Aparece onde o
pacote está e por onde passou: quando entrou, com quem saiu, se voltou. Na mesma tela fica a lista
do que está no **estoque**, começando pelo mais antigo. Em vermelho, o que está parado há 3 dias
ou mais.

## Errou um lançamento?

Em **Dias**, toque no dia, ache o lançamento (toque nele para ver os códigos) e toque em **Desfazer**. Os pacotes voltam para
onde estavam. Só dá para desfazer em dia que não está fechado.

## Fechar o dia

No fim do expediente, em **Início → Fechar o dia de hoje**. Dia fechado ninguém altera
(nem você, até reabrir). Serve para garantir que o que foi conferido não muda depois.

## Dinheiro (Financeiro)

O pagamento é por **quinzena** (dia 1 ao 15 e dia 16 ao fim do mês). Use as setas no topo
para trocar de quinzena.

- **A receber das empresas** e **A pagar aos entregadores**, com o total de cada um.
- **Em aberto de quinzenas anteriores**: aparece quando ficou algo sem receber ou sem pagar
  nas últimas 6 quinzenas. Toque para abrir.
- Toque num nome para ver o detalhe dia a dia e:
  - copiar a **chave PIX** do entregador (se ele mudou os dados há menos de 15 dias, aparece
    um aviso: confirme a chave com ele antes de pagar);
  - marcar como **recebido / pago**: o valor que falta já vem preenchido (troque se foi
    parcial), confira a data e toque no botão verde de "certo";
  - **Enviar relatório no WhatsApp** ou **Copiar** o texto;
  - **Fechar quinzena** quando estiver tudo conferido.
- **Baixar planilha da quinzena**: os totais em planilha.

## Planilhas e cópia de segurança

Em **Início → Planilhas** dá para baixar os dados (pacotes, saídas, lançamentos, recebimentos
e pagamentos, cadastros). Abrem no Excel e no Google Planilhas. Baixe de vez em quando:
é uma cópia sua, além do backup automático diário.

## Entregadores

Em **Cadastros → Entregadores**, toque no nome para:
- **Redefinir a senha** (quando ele esquecer);
- **Desativar** (quem saiu não consegue mais entrar; o histórico fica guardado).

O entregador vê só os próprios pacotes e valores. Ele nunca vê quanto as empresas pagam.
