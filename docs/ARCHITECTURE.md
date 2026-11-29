# Arquitetura do catlab

Editor 3D de gatificação. O usuário desenha um cômodo (paredes, portas, janelas, zonas impedidas), monta peças de gatificação e as fixa nas paredes. O visual segue o estilo CAD.

Este documento guarda só as decisões que o código sozinho não explica: o porquê, o que foi descartado e o que ficou de fora. Valores, atalhos e regras de comportamento ficam no código e nos testes. Quando uma mudança contrariar uma decisão, atualize a decisão no mesmo commit.

## Modelo

- O modelo (`src/model/`) é a fonte da verdade. O 3D, a planta 2D e a toolbar são vistas dele. Nenhum estado vive em objetos do three.js.
- As unidades são milímetros inteiros (`Mm`). O comprimento de parede é a exceção e volta como `number`, porque paredes diagonais têm comprimento decimal.
- As paredes ligam cantos (`Node`) compartilhados, então mover um canto move todas as paredes ligadas a ele. Aberturas, zonas e peças ficam presas à parede por `wallId`, `side`, `offset` e `elevation`, com o `offset` medido a partir do nó `a` na linha central.
- O lado de dentro vem de `insideSides`, e não do sentido em que a parede foi desenhada. Assim o sentido do desenho não importa e cômodos em L funcionam.
- Peças, arrasto, ferramentas e avisos usam a face útil (`usableSpan`). A planta e o 3D desenham a face inteira, para não abrir buraco na parede que segue reta num T.
- Os construtores de id não validam a entrada. A validação fica no `parseProject`, na fronteira, e dentro do app o tipo é confiável.
- Os ids novos são o menor livre de cada prefixo. Depois de desfazer, um id pode voltar a ser usado.

## Comandos e avisos

- Toda edição é um `Command` aplicado por `apply`, uma função pura. A toolbar, os atalhos, a paleta e um agente chamam os mesmos comandos. Os ids novos vêm no comando, então `apply` é determinístico.
- Comando inválido lança erro. Comando que não muda nada devolve o mesmo projeto e não cria passo de desfazer.
- Problemas de posicionamento (`checkPlacement`, `checkOpening`) são avisos, não erros. O projeto pode ficar num estado com avisos.
- Mudar a espessura ou a altura de uma parede não move nada que está nela. O que ficar fora gera aviso.

## Planta 2D

- Tudo se cria e se edita no 3D. A planta é uma vista opcional, escondida no início (**Planta 2D**, `p`), com as mesmas ferramentas. Ela serve para medir e desenhar com precisão, não é passagem obrigatória.
- A planta é um SVG com `viewBox` em milímetros, e não uma câmera ortográfica do R3F. O y é invertido em cada ponto, e não por uma transformação, para o texto das cotas não sair espelhado.
- As ferramentas (`src/tools/`) são funções puras sobre pontos em milímetros da planta e emitem comandos. O estado da ferramenta de parede é derivado do projeto a cada render, então desfazer e refazer no meio de um desenho funcionam sem caso especial.

## 3D

- O 3D enquadra a câmera ao montar e ao abrir um arquivo. Desenhar não mexe na câmera, nem quando a primeira parede aparece num projeto vazio, porque o usuário desenha com ela. **Enquadrar** (`f`) reenquadra quando ele pedir.
- O ponteiro do 3D é o primeiro ponto atingido entre as paredes, os painéis das aberturas e um chão invisível na altura 0, levado para a planta. Peças e zonas não contam, para o clique cair na parede atrás delas. A tolerância de encaixe é a mesma da planta em pixels, convertida pelo zoom da câmera.
- Com uma ferramenta de criação, o botão esquerdo cria, o do meio gira e o direito arrasta a vista, e as peças não começam arrasto. Em **Selecionar**, a câmera usa os botões padrão e o clique seleciona parede, abertura, zona ou peça. Um clique que veio de arrastar a câmera não conta.
- Porta e janela ganham um painel fino no vão (folha ou vidro), para ter o que clicar.
- O arrasto prende a peça à face útil e à altura da parede, então nunca deixa a peça fora da parede.

## Casca

- A ferramenta ativa e o ponteiro ficam na casca. Cada vista só traduz o mouse num `Pointer` em milímetros da planta, relata cliques e desenha a prévia que a casca calcula. Assim teclas, dica e prévia ficam num lugar só, e o que se desenha numa vista aparece na outra sem código a mais.
- A seleção fica na casca e é derivada do projeto a cada render, como a ferramenta de parede. Se o item some, ela vira nula. Se desfazer traz o item de volta, ele volta selecionado.
- Um registro de ações (`src/shell/actions.ts`) alimenta a toolbar, os atalhos e a paleta. Com o foco num campo de texto, os atalhos são ignorados, exceto desfazer e refazer nos campos de propriedades: com rascunho, Ctrl+Z volta o rascunho, e sem rascunho desfaz o projeto.
- A casca não tem testes de componente. Ela é verificada no navegador pela skill `verify-catlab`.

## Arquivo

- O arquivo é o JSON do `Project`, com `version: 1`. O `parseProject` valida tudo na fronteira, sem dependência nova, e devolve um erro em português com o caminho, como `walls.w2.a: canto n9 não existe`.
- A porta exige `swing`. Arquivos salvos antes disso não abrem.
- Zonas de parede e peças aceitam offset negativo, porque a face de fora de um canto em meia-esquadria começa antes do nó `a`.
- Para saber se há mudança não salva, o projeto é comparado por referência. Desfazer até o estado salvo também conta como salvo.

## Fora do escopo por enquanto

Estes recursos ficam para quando fizerem falta:

- Desenhar zonas de piso, e zonas de piso afetarem as peças.
- Junção em T que divide a parede. Hoje, clicar no meio de uma parede deixa o canto novo solto em cima dela.
- Trocar a peça de parede ou de lado arrastando. O lado muda pelo painel.
- Peças na planta e seleção por clique na planta.
