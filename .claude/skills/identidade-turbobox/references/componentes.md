# Receitas de componentes do TurboBox

Trechos prontos, tirados das telas que já seguem a identidade. Copie e adapte.
As classes (`cartao`, `rotulo`, `numero`, `etiqueta`, `faixa`, `marca-*`, `botao-*`) estão
em `src/style.css`. Os ícones ficam em `src/components/Icone.vue`.

## Número de painel (o dado principal da tela)

```vue
<div class="cartao">
  <p class="rotulo">No estoque</p>
  <p class="numero mt-1 text-5xl text-laranja">{{ carregando ? '–' : estoque }}</p>
</div>
```

O rótulo fica em cima e pequeno, e o número embaixo, grande. Enquanto carrega, mostre um
traço "–" e não "…" ou spinner.

## Linha de valores lado a lado (total / recebido / falta)

```vue
<dl class="grid grid-cols-3 divide-x divide-white/[0.06] rounded-md bg-painel py-3">
  <div class="px-3">
    <dt class="text-[11px] uppercase tracking-wider text-suave">Total</dt>
    <dd class="numero mt-1 text-xl">{{ formatarMoeda(total) }}</dd>
  </div>
  <!-- … -->
</dl>
```

## Lista tocável (entregadores, empresas, itens do financeiro)

Uma caixa com divisórias finas, em vez de cartões soltos repetidos:

```vue
<ul class="divide-y divide-white/[0.06] overflow-hidden rounded-md border border-white/[0.06] bg-cartao">
  <li v-for="e in itens" :key="e.id">
    <button class="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-painel" @click="abrir(e)">
      <div class="min-w-0">
        <p class="truncate font-semibold">{{ e.nome }}</p>
        <p class="text-sm text-suave">detalhe curto</p>
      </div>
      <p class="numero text-2xl">{{ e.valor }}</p>
    </button>
  </li>
</ul>
```

## Lançamento / item com tipo de operação

A barra de cor à esquerda diz o tipo. Use `ESTILO_OPERACAO` de `src/lib/pacotes.ts`
para rótulo, cor, marca e ícone, que são os mesmos em todas as telas.

```vue
<li class="flex items-center justify-between gap-3 rounded-md bg-cartao px-3 py-2.5" :class="ESTILO_OPERACAO[l.tipo].marca">
  <div class="min-w-0">
    <p class="truncate"><span class="font-semibold">{{ ESTILO_OPERACAO[l.tipo].rotulo }}</span>
      <span class="text-suave"> · {{ alvo }}</span></p>
    <p class="text-xs tabular-nums text-suave">{{ hora }}</p>
  </div>
  <span class="numero text-2xl">{{ l.quantidade }}</span>
</li>
```

## Código de pacote

```vue
<span class="font-mono tracking-wide">{{ codigo }}</span>
<!-- retornado / cancelado: -->
<span class="font-mono text-suave line-through">{{ codigo }}</span>
```

## Etiqueta de estado

```vue
<span class="etiqueta bg-verde/15 text-verde">Pago</span>
<span class="etiqueta bg-laranja/15 text-laranja">Parcial</span>
<span class="etiqueta bg-vermelho/15 text-vermelho">Pendente</span>
<span class="etiqueta bg-azul/15 text-azul">voltou</span>
```

Para a situação financeira, use `situacao(linha, tipo).tag` de `src/lib/financeiro.ts`.

## Estado travado (dia ou quinzena fechada)

A faixa de sinalização em cima e o cadeado. É o único uso "decorativo" permitido da faixa.

```vue
<div class="overflow-hidden rounded-md bg-painel">
  <div class="faixa h-1.5" />
  <p class="flex items-center gap-2 px-3 py-2.5 text-sm">
    <Icone nome="cadeado" :tamanho="18" class="text-laranja" />
    Quinzena fechada. Os lançamentos de {{ nome }} neste período estão travados.
  </p>
</div>
```

## Estado vazio

Diga o próximo passo concreto, alinhado à esquerda, com borda tracejada (é um "espaço a preencher"):

```vue
<p class="rounded-md border border-dashed border-white/10 px-4 py-4 text-sm text-suave">
  Nenhuma empresa ainda. Cadastre as empresas que mandam pacotes, com o valor que cada uma paga.
</p>
```

## Aviso de erro dentro da tela

```vue
<p class="rounded-md border-l-4 border-vermelho bg-vermelho/10 px-3 py-2.5 text-sm text-texto" role="alert">
  O dia 01/12 está fechado. Reabra o dia para fazer alterações.
</p>
```

Avisos rápidos e confirmações usam o `useAvisosStore()` (`avisos.sucesso`, `avisos.erro`,
`avisos.confirmar`). Nunca `alert()` ou `confirm()` do navegador.

## Botões

| Classe | Quando |
|---|---|
| `botao-primario` | A ação que a pessoa veio fazer. Uma por tela. |
| `botao-secundario` | Demais ações. Pode levar ícone com a cor do tipo. |
| `botao-perigo` | Desativar, excluir. |
| `botao-texto` | Ação leve dentro de uma lista ("Desfazer", "Limpar"). |

Ação principal fixa no rodapé (bipagem e formulários longos):

```vue
<div class="sticky bottom-20 pt-1">
  <button class="botao-primario min-h-14 w-full shadow-lg shadow-black/60">Confirmar saída: 12 pacotes</button>
</div>
```

## Abas

```vue
<div class="grid grid-cols-2 border-b border-white/10">
  <button class="-mb-px min-h-12 border-b-[3px] font-display text-[17px] font-semibold uppercase tracking-wide"
          :class="ativa ? 'border-laranja text-texto' : 'border-transparent text-suave'">Empresas</button>
</div>
```
