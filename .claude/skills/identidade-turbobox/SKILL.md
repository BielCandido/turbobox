---
name: identidade-turbobox
description: Identidade visual e de texto do TurboBox Simples (app Vue 3 + Tailwind 4 de controle de pacotes e entregadores). Use sempre que for criar, alterar ou revisar qualquer tela, componente, botão, cartão, lista, formulário, ícone, cor, fonte, mensagem ou texto do app, inclusive em pedidos como "faz a tela de X", "melhora o visual", "tira a cara de IA", "deixa mais bonito" ou "ajusta esse botão", mesmo que o pedido não fale em design. Também serve para revisar se uma tela nova segue o padrão antes de entregar.
---

# Identidade do TurboBox

O TurboBox é usado **no celular, de pé, com pressa**: o dono e os entregadores bipam
200 a 400 pacotes por dia no galpão ou no carro, às vezes no sol, às vezes com uma mão só.
O visual vem desse mundo: **etiqueta de pacote, código de barras, faixa de sinalização,
painel de galpão**. Tudo serve para ler rápido e tocar sem errar.

Antes de mexer em qualquer tela, leia `src/style.css`. Os tokens e as classes do app
ficam lá, e é por eles que tudo passa. Se uma necessidade nova aparecer, crie a classe
em `style.css` (com `@utility`), em vez de repetir uma sequência longa de classes do
Tailwind em vários arquivos.

## Por que existe esta skill

Telas feitas às pressas (por gente ou por IA) tendem a sair iguais: cartões muito
arredondados com sombra, emoji no lugar de ícone, tudo centralizado, gradiente, vidro
fosco, texto genérico. Isso deixa o app com cara de modelo pronto. O TurboBox precisa ter
cara de ferramenta de trabalho de uma empresa de entregas, a mesma em todas as telas.

## Cores (da especificação, não trocar)

| Token | Hex | Para que serve |
|---|---|---|
| `fundo` | #0A0C14 | Fundo da página |
| `cartao` | #161B2E | Superfície de cartões e listas |
| `painel` | #1E2540 | Campos, botões secundários, superfície dentro de cartão |
| `laranja` | #FF6B00 | **Ação principal** e o número mais importante da tela. Só isso. |
| `verde` | #50C878 | Entregue, recebido, pago, tudo certo |
| `azul` | #4A9EFF | Em rota, informação, retorno |
| `vermelho` | #FF5050 | Problema, recusa, devolução, ação destrutiva |
| `texto` / `suave` | #E8EAF2 / #8B93B0 | Texto principal / secundário |

Cada cor tem **um significado** e ele é o mesmo em todo o app: verde nunca quer dizer
"entrada" numa tela e "pago" em outra sem relação. Na prática:

- **Laranja é escasso.** No máximo um botão laranja por tela, que é a ação que a pessoa
  veio fazer. Se tudo é laranja, nada chama atenção.
- Tipo de operação: entrada = verde, saída = laranja, retorno = azul, devolução = vermelho.
  É o mesmo código de cor nas listas, nos totais e nas tags.
- Use cores com transparência (`bg-verde/15`, `border-azul/40`) para fundos de tags e avisos.
  Nunca use a cor cheia como fundo de área grande.

## Tipografia

- **Barlow** para o texto corrido. É a fonte de painel de sinalização, legível no sol.
- **Barlow Condensed** (classe `font-display`) para **números grandes, títulos de tela e
  rótulos em caixa alta**. Números de contagem e valores usam `numero` (condensada, com
  algarismos de largura fixa, para não "pular" quando mudam).
- **Monoespaçada** (`font-mono`) só para **códigos de pacote**, como numa etiqueta.
- Rótulos de seção e de campo usam a classe `rotulo`: caixa alta, condensada, espaçada,
  cor `suave`. É o "carimbo" do app.
- Tamanho mínimo de texto útil: 14px. Números que a pessoa precisa ler de longe (estoque,
  bipados, em rota): 32px ou mais.

## Formas e superfícies

- **Cantos retos ou quase**: `rounded-md` (6px) em cartões e botões, `rounded` em tags.
  Nada de `rounded-2xl`/`rounded-3xl` (a janela modal no celular é a única exceção,
  só nos cantos de cima).
- Separação por **borda fina** (`border-white/[0.06]`) e diferença de superfície, não por sombra.
  Sombra só em elemento que flutua (janela, aviso, botão fixo no rodapé).
- **Sem** gradiente, vidro fosco (`backdrop-blur`), brilho ou sombra colorida.
- **Faixa de sinalização** (classe `faixa`): listras diagonais laranja e escuras, como fita
  de galpão. Use com moderação, só para estados que travam algo (dia fechado, quinzena
  fechada) e como detalhe da marca no topo. Nunca como enfeite de cartão comum.
- **Barra lateral de cor** (classe `marca-*`) num cartão ou linha identifica o tipo
  (entrada, saída, etc.) sem precisar de bolinha nem emoji.

## Ícones

- SVG de traço (`stroke`, largura 1.8 a 2), 20 a 24px, `currentColor`. Use o componente
  `src/components/Icone.vue` e acrescente ícones nele quando precisar.
- **Nada de emoji** como ícone (🔒, ✅, 📦…) e nada de "●" como marcador. Emoji muda de
  aparência em cada celular e passa uma imagem amadora.

## Toque e leitura (uso de pé, com pressa)

- Alvo de toque com no mínimo **48px** de altura. A ação principal da tela fica **embaixo**,
  ao alcance do polegar, em largura total.
- Contraste alto: texto importante em `texto` sobre `cartao`/`fundo`. `suave` só para
  informação secundária.
- O número que importa vem **primeiro e grande**, e a explicação vem pequena embaixo, como
  num painel: "**110** entregues", e não "Total de entregues: 110".
- Confirmação de bipagem também pelo som e pela vibração, não só pela tela.

## Texto (microcopy)

Quem lê é o dono da operação e os entregadores, não programadores.

- Português simples e direto, com verbo no imperativo: "Bipe os pacotes", "Escolha o entregador".
- Botão diz **o que acontece**, com a quantidade quando houver: "Confirmar saída: 12 pacotes".
  Evite "OK", "Enviar" ou "Prosseguir" soltos.
- Mensagem de erro diz **o que houve e o que fazer**: "O dia 01/12 está fechado. Reabra o
  dia para fazer alterações." Sem "Ops!", sem "Algo deu errado", sem exclamação.
- Sem jargão técnico (RLS, RPC, banco, sincronizar). Sem gírias de app ("Bora!", "Uhuul").
- Datas no formato curto brasileiro (01/12, ter. 01/12) e valores em R$ com vírgula.

## O que evitar (sinais de "cara de IA")

Revise a tela procurando por isto antes de entregar:

1. Cartões todos iguais em grade, com o mesmo peso, sem hierarquia.
2. `rounded-2xl`, sombra em tudo, gradiente, `backdrop-blur`.
3. Emoji como ícone ou bolinha "●" como marcador.
4. Estado vazio genérico e centralizado ("Nenhum item encontrado"). Em vez disso, diga o
   próximo passo concreto: "Nenhuma empresa ainda. Cadastre a primeira para lançar entradas."
5. Laranja usado em vários botões da mesma tela.
6. Texto explicando o óbvio, ou títulos que repetem o que o menu já diz.
7. Ícones decorativos que não ajudam a reconhecer nada.
8. Fonte do sistema/Inter genérica em números grandes (use `numero`).

## Como trabalhar

1. Leia `src/style.css` e use as classes de lá (`cartao`, `botao-primario`, `rotulo`,
   `numero`, `etiqueta`, `faixa`, `marca-*`, …). Para receitas de componentes prontos,
   veja `references/componentes.md`.
2. Monte a tela pensando primeiro no **número ou na ação principal**, depois no resto.
3. Confira no navegador em **375px de largura** (celular), que é onde o app vive.
4. Passe a lista "O que evitar" antes de dizer que terminou.
