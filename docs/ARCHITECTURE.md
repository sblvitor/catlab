# Arquitetura do catlab

Editor 3D de gatificação. O usuário desenha um cômodo (paredes, portas, janelas, zonas impedidas), monta peças de gatificação e as fixa nas paredes. O visual segue o estilo CAD.

Este documento guarda as decisões que o código sozinho não explica. Quando uma mudança contrariar uma delas, atualize a decisão no mesmo commit.

## Modelo

- O modelo (`src/model/`) é a fonte da verdade. O 3D, a planta 2D e a toolbar são vistas dele. Nenhum estado vive em objetos do three.js.
- As unidades são milímetros inteiros (`Mm`). O comprimento de parede é a exceção e volta como `number`, porque paredes diagonais têm comprimento decimal.
- As paredes ligam cantos (`Node`) compartilhados. Mover um canto move todas as paredes ligadas a ele.
- Aberturas, zonas de parede e peças ficam presas à parede por `wallId`, `side`, `offset` (a partir do nó `a`, medido na linha central) e `elevation`.
- A porta não tem peitoril, e o tipo impede isso.
- A porta guarda `swing: { side, hinge }`. `side` é a face para onde a folha abre, e `hinge` diz se a dobradiça fica no começo (perto do nó `a`) ou no fim do vão. A ferramenta abre a porta para dentro, com a dobradiça no começo.
- O lado de dentro de cada parede vem de `insideSides` (`src/model/room.ts`). Quando o cômodo, sem as paredes soltas, é um único laço fechado, um teste de paridade decide o lado. Senão, vale o lado voltado para o centro dos cantos. Cotas, arco da porta e "adicionar peça" usam esse lado, então o sentido do desenho não importa, e cômodos em L funcionam.
- A face útil de uma parede (`usableSpan`) é a face com meia-esquadria, recuada meia espessura da parede mais grossa nos nós com três ou mais paredes. Peças, arrasto, ferramenta da planta e avisos usam a face útil. A planta e o 3D desenham a parede com a face inteira, para não abrir buraco na parede que segue reta num T.
- Os cantos levam meia-esquadria só nos nós com exatamente duas paredes. Nós com três ou mais paredes, ou com uma só, ficam com a ponta reta. Duas paredes a menos de 15° de ficarem retas ou de dobrarem sobre si também ficam com a ponta reta.
- Os construtores de id (`nodeId`, `wallId` e os outros) não validam a entrada. A validação fica no `parseProject`, na fronteira, e dentro do app o tipo é confiável.
- Os ids novos são o menor `n<k>`, `w<k>`, `o<k>` (aberturas), `z<k>` (zonas) ou `p<k>` (peças) livre. Depois de desfazer, um id pode voltar a ser usado.

## Comandos e avisos

- Toda edição é um `Command` aplicado por `apply`, uma função pura. A toolbar, os atalhos, a paleta e um agente chamam os mesmos comandos. Os ids novos vêm no comando.
- Comando inválido lança erro. Comando que não muda nada devolve o mesmo projeto e não cria passo de desfazer.
- Os problemas de posicionamento são avisos, não erros. `checkPlacement` avisa da peça fora da face útil ou sobre abertura, zona ou outra peça. `checkOpening` avisa da abertura fora da face útil (inclusive perto de um canto em meia-esquadria, onde o batente sairia torto), mais alta que a parede ou sobre outra abertura.
- `resizeWall`, `updateOpening` e `updateZone` editam pelo painel de propriedades. Aberturas e zonas não trocam de parede por esses comandos.
- Mudar a espessura ou a altura de uma parede não move nada que está nela. O que ficar fora gera aviso.

## Planta 2D

- O cômodo é desenhado em planta 2D, e o 3D serve para ver e posicionar peças.
- A planta é um SVG com `viewBox` em milímetros de planta e y invertido, e não uma câmera ortográfica do R3F. O y é invertido em cada ponto, e não por uma transformação, então o texto das cotas não sai espelhado. Traço, fonte e alcance do snap são medidos em pixels e divididos pela escala.
- A planta tem uma ferramenta por vez: parede, porta, janela ou zona impedida. Trocar de ferramenta descarta a parede em andamento, e Esc volta para a parede.
- A ferramenta de parede é uma máquina de estados pura (`src/plan/wallTool.ts`) que emite `addWall`. Cada parede é um passo de desfazer. O estado da ferramenta é derivado do projeto a cada render. Se desfazer apaga o canto de onde ela desenhava, ela para. Se refazer traz o canto de volta, o desenho continua dali.
- O clique encaixa primeiro num canto a até 10 px. Senão, encaixa na horizontal ou na vertical que passa pelo último canto, se estiver a até 10 px dela. Senão, encaixa no grid de 100 mm. O ponto encaixado é sempre em milímetros inteiros.
- Uma sequência de paredes termina quando o fim cai num canto que já existia. É assim que clicar no primeiro canto fecha o cômodo. Um ponto livre na mesma posição de um canto reaproveita esse canto.
- Comprimento e largura digitados aceitam vírgula ou ponto e são arredondados para milímetros inteiros (`typedMm`). O comprimento vai do último canto na direção do cursor já encaixado. A largura substitui a padrão até o próximo clique.
- A ferramenta não cria duas paredes entre os mesmos dois cantos, nem parede de comprimento zero. Clicar no meio de uma parede não a divide, e o novo canto fica solto em cima dela.
- Cada cota fica do lado de fora do seu cômodo.
- Pôr porta, janela ou zona é uma função pura (`src/plan/placeTool.ts`) que emite `addOpening` ou `addZone`. Uma tabela guarda o rótulo e o tamanho padrão de cada item: porta de 800 × 2100, janela de 1200 × 1200 com peitoril de 1000, e zona de 600 de largura na altura toda da parede.
- O cursor acerta a parede cuja face está a até 10 px dele. O item fica centrado no cursor, em passos de 10 mm, e preso dentro da face útil. Porta e janela atravessam a parede, então ficam dentro das duas faces úteis. A zona fica na face do lado em que o cursor está.
- A prévia fica vermelha, e o clique não faz nada, quando o item não cabe na largura da parede, quando porta ou janela passa da altura da parede, ou quando porta ou janela cai sobre outra porta ou janela da mesma parede. Zonas podem sobrepor qualquer coisa.
- A planta desenha as aberturas no estilo CAD. A parede aparece cortada no vão, a porta tem folha e arco saindo da dobradiça para o lado de `swing.side`, e a janela tem as duas faces e a linha do vidro. A zona de parede é uma faixa vermelha do lado dela, e a zona de piso é um polígono vermelho translúcido.
- A planta não mostra peças e não seleciona por clique.

## 3D

- O 3D enquadra a câmera ao montar, ao abrir um arquivo e quando o primeiro cômodo aparece num projeto vazio. Desenhar mais paredes não mexe no zoom do usuário. A ação **Enquadrar** (tecla `f`) reenquadra quando o usuário pedir.
- Arrastar uma peça encaixa em passos de 10 mm e para no fim da face útil e na altura da parede, então o arrasto nunca deixa a peça fora da parede. A peça não troca de parede nem de lado pelo arrasto. O lado muda pelo painel.

## Casca

- A toolbar fica em cima. Embaixo, em painéis redimensionáveis, ficam a barra lateral (árvore em cima, propriedades embaixo), a planta e o 3D.
- A seleção fica na casca e é derivada do projeto a cada render, como a ferramenta de parede. Se o item some, ela vira nula. Se desfazer traz o item de volta, ele volta selecionado.
- Seleciona-se pela árvore, ou apertando uma peça no 3D. A planta pinta de azul a parede, abertura ou zona selecionada, e o 3D contorna de azul a peça selecionada. A árvore não abre sozinha a parede de uma peça selecionada no 3D.
- Uma tabela de campos por tipo de item monta o painel de propriedades. Cada valor confirmado com Enter ou ao sair do campo é um passo de desfazer. Escolhas de duas opções (lado, sentido e dobradiça da porta) usam um controle segmentado. Os campos de número têm mínimo e, para altura e peitoril de porta e janela, máximo pela altura da parede.
- Um registro de ações (`src/shell/actions.ts`) alimenta a toolbar, os atalhos e a paleta. Com o foco num campo de texto, os atalhos são ignorados. Os campos do painel de propriedades são a exceção para desfazer e refazer. Se o campo tem um rascunho, Ctrl+Z volta o rascunho. Senão, Ctrl+Z desfaz o projeto.
- Delete apaga a seleção.
- Adicionar peça usa a parede selecionada, ou a parede do item selecionado. A peça vai para a face de dentro, centrada, com a base a 1200 mm, presa à face útil. Depois ela fica selecionada.
- A casca não tem testes de componente. Ela é verificada no navegador pela skill `verify-catlab`.

## Arquivo

- O arquivo do projeto é o JSON do `Project`, com `version: 1`. O `parseProject` valida tudo na fronteira, sem dependência nova, e devolve um erro em português com o caminho, como `walls.w2.a: canto n9 não existe`.
- A porta exige `swing`. Arquivos salvos antes disso não abrem.
- No arquivo, zonas de parede e peças aceitam offset negativo. A face de fora de um canto em meia-esquadria começa antes do nó `a`, e a ferramenta e o arrasto já põem coisas ali. Aberturas, larguras, alturas e elevações seguem com os limites de antes.
- Salvar baixa `catlab.json`. Abrir troca o projeto, zera o histórico e remonta a planta e o 3D. Um arquivo inválido mostra o erro num toast e não muda nada.
- Se o projeto mudou desde o último salvar ou abrir, abrir pede confirmação antes de descartar. A comparação é por referência, então desfazer até o estado salvo também conta como salvo.

## Fora do escopo por enquanto

Estes recursos ficam para quando fizerem falta:

- Desenhar zonas de piso, e zonas de piso afetarem as peças.
- Junção em T que divide a parede.
- Trocar a peça de parede ou de lado arrastando.
- Peças na planta e seleção por clique na planta.

## Stack

React 19, Vite, Tailwind, ui-sdk com o `web.css` (toolbar, toggle, resizable, tree, number-input, segmented-control, command, dialog, alert-dialog, file-input, toast), three com @react-three/fiber e drei, e Vitest.
