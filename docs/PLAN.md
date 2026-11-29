# Plano do catlab

Editor 3D de gatificação. O usuário desenha um cômodo (paredes, portas, janelas, zonas impedidas), monta peças de gatificação e as fixa nas paredes. O visual segue o estilo CAD.

## Decisões de arquitetura

- O modelo (`src/model/`) é a fonte da verdade. O 3D, a planta 2D e a toolbar são vistas dele. Nenhum estado vive em objetos do three.js.
- As unidades são milímetros inteiros (`Mm`). O comprimento de parede é a exceção e volta como `number`, porque paredes diagonais têm comprimento decimal.
- As paredes ligam cantos (`Node`) compartilhados. Mover um canto move todas as paredes ligadas a ele.
- Aberturas, zonas de parede e peças ficam presas à parede por `wallId`, `side`, `offset` (a partir do nó `a`, medido na linha central) e `elevation`.
- A porta não tem peitoril, e o tipo impede isso.
- Toda edição é um `Command` aplicado por `apply`, uma função pura. A toolbar, os atalhos, a paleta, a linha de comando estilo AutoCAD e um agente chamam os mesmos comandos. Os ids novos vêm no comando.
- Os problemas de posicionamento (`checkPlacement`) são avisos, não erros. Comando inválido lança erro.
- O cômodo é desenhado em planta 2D, e o 3D serve para ver e posicionar peças. A toolbar fica em cima. Embaixo, em painéis redimensionáveis, ficam a barra lateral (árvore em cima, propriedades embaixo), a planta e o 3D.
- A planta é um SVG com `viewBox` em milímetros de planta e y invertido, e não uma câmera ortográfica do R3F. O y é invertido em cada ponto, e não por uma transformação, então o texto das cotas não sai espelhado. Traço, fonte e alcance do snap são medidos em pixels e divididos pela escala.
- A ferramenta de parede é uma máquina de estados pura (`src/plan/wallTool.ts`) que emite o `addWall` existente. Cada parede é um passo de desfazer. O estado da ferramenta é derivado do projeto a cada render: se desfazer apaga o canto de onde ela desenhava, ela volta a ficar parada.
- O clique encaixa primeiro num canto a até 10 px. Senão, encaixa na horizontal ou na vertical que passa pelo último canto, se estiver a até 10 px dela. Senão, encaixa no grid de 100 mm. O ponto encaixado é sempre em milímetros inteiros.
- Uma sequência de paredes termina quando o fim cai num canto que já existia. É assim que clicar no primeiro canto fecha o cômodo. Um ponto livre na mesma posição de um canto reaproveita esse canto.
- O comprimento digitado vai do último canto na direção do cursor já encaixado.
- A ferramenta não cria duas paredes entre os mesmos dois cantos, nem parede de comprimento zero.
- Os ids novos são o menor `n<k>`, `w<k>`, `o<k>` (aberturas), `z<k>` (zonas) ou `p<k>` (peças) livre. Depois de desfazer, um id pode voltar a ser usado.
- Cada cota fica do lado de fora do seu cômodo, longe do centro dos cantos ligados àquela parede.
- O 3D reenquadra a câmera quando a extensão das paredes muda.
- A planta tem uma ferramenta por vez: parede, porta, janela ou zona impedida. Trocar de ferramenta descarta a parede em andamento, e Esc volta para a parede.
- Pôr porta, janela ou zona é uma função pura (`src/plan/placeTool.ts`) que emite o `addOpening` ou o `addZone` existente. Uma tabela guarda o rótulo e o tamanho padrão de cada item: porta de 800 × 2100, janela de 1200 × 1200 com peitoril de 1000, e zona de 600 de largura na altura toda da parede.
- O cursor acerta a parede cuja face está a até 10 px dele. O item fica centrado no cursor, em passos de 10 mm, e preso dentro da parede.
- Porta e janela atravessam a parede, então ficam dentro das duas faces e longe dos cantos em meia-esquadria. A zona fica dentro da face do lado em que o cursor está. Num nó com três ou mais paredes, o item recua meia espessura da parede mais grossa que chega ali, para não entrar na parede que cruza em T.
- A largura digitada, em milímetros inteiros, substitui a padrão até o próximo clique.
- Não cabe item mais largo que a parede, nem porta ou janela sobre outra porta ou janela da mesma parede. A prévia fica vermelha e o clique não faz nada. Zonas podem sobrepor qualquer coisa.
- A planta desenha as aberturas no estilo CAD: a parede aparece cortada no vão, a porta tem folha e arco abrindo para o centro do cômodo, e a janela tem as duas faces e a linha do vidro. A zona de parede é uma faixa vermelha do lado dela, e a zona de piso é um polígono vermelho translúcido.
- O arquivo do projeto é o JSON do `Project`, com `version: 1`. O `parseProject` valida tudo na fronteira, sem dependência nova, e devolve um erro em português com o caminho, como `walls.w2.a: canto n9 não existe`. Dentro do app, o tipo é confiável.
- No arquivo, zonas de parede e peças aceitam offset negativo. A face de fora de um canto em meia-esquadria começa antes do nó `a`, e a ferramenta e o arrasto já põem coisas ali. Aberturas, larguras, alturas e elevações seguem com os limites de antes.
- Salvar baixa `catlab.json`. Abrir troca o projeto, zera o histórico e remonta a planta e o 3D, que reenquadram. Um arquivo inválido mostra o erro num toast e não muda nada.
- `resizeWall`, `updateOpening` e `updateZone` editam pelo painel de propriedades. Aberturas e zonas não trocam de parede por esses comandos. Comando que não muda nada devolve o mesmo projeto e não cria passo de desfazer.
- A seleção fica na casca e é derivada do projeto a cada render, como a ferramenta de parede. Se o item some, ela vira nula. Se desfazer traz o item de volta, ele volta selecionado.
- Seleciona-se pela árvore, ou apertando uma peça no 3D. A planta pinta de azul a parede, abertura ou zona selecionada, e o 3D contorna de azul a peça selecionada.
- Uma tabela de campos por tipo de item monta o painel de propriedades. Cada valor confirmado com Enter ou ao sair do campo é um passo de desfazer. O lado usa um controle de duas opções.
- Um registro de ações alimenta a toolbar, os atalhos e a paleta. Os atalhos são ignorados com o foco num campo de texto. Delete apaga a seleção.
- Adicionar peça usa a parede selecionada, ou a parede do item selecionado. A peça vai para a face voltada para o centro do cômodo, centrada, com a base a 1200 mm, presa à face. Depois ela fica selecionada.
- Stack: React 19, Vite, Tailwind, ui-sdk com o `web.css` (toolbar, toggle, resizable, tree, number-input, segmented-control, command, dialog, file-input, toast), three com @react-three/fiber e drei, e Vitest.

## Etapas

| # | Etapa | Status |
|---|---|---|
| 0 | Modelo, geometria e `checkPlacement`, com testes | feito |
| 1 | Comandos e undo/redo (`commands.ts`, `history.ts`) | feito |
| 2 | Visualizador 3D só de leitura do `sampleProject` (R3F, câmera ortográfica e orbital, `Edges`, parede montada em segmentos ao redor do vão, sem CSG) e histórico ligado ao React | feito |
| 3 | Peças na parede sobre o cômodo fixo: arrastar na face (offset e elevação), avisos de colisão | feito |
| 4 | Planta 2D: ferramenta de parede com snap (grid, cantos, 0°/90°), comprimento digitado e cotas | feito |
| 5 | Portas, janelas e zonas impedidas pela interface | feito |
| 6 | Casca de UI com ui-sdk (toolbar, painéis, propriedades, árvore, paleta) e salvar/abrir JSON com parse na fronteira | feito |

Primeiro marco de produto: desenhar um retângulo de 4 × 3 m com snap, ver as cotas, ver o mesmo cômodo em 3D ao lado e desfazer com Ctrl+Z.

## Decisões em aberto

- As zonas de piso ainda não afetam as peças de parede.
- Qual lado da parede fica para dentro depende da orientação de y. No exemplo, os cantos estão em sentido anti-horário com y para cima, e o lado `left` aponta para dentro. A ferramenta de parede não corrige o sentido, então um cômodo desenhado no sentido horário fica com o lado `right` para dentro.
- Os offsets ainda são medidos na linha central, mas as peças respeitam o fim da face nos cantos em meia-esquadria. Nos nós com três ou mais paredes a ponta fica reta, então uma peça ainda pode entrar numa parede que chega em T.
- No 3D, os cantos levam meia-esquadria só nos nós com exatamente duas paredes. Nós com três ou mais paredes, ou com uma só, ficam com a ponta reta. Duas paredes a menos de 15° de ficarem retas ou de dobrarem sobre si também ficam com a ponta reta.
- Uma abertura a menos de meia espessura de um canto em meia-esquadria fica com o batente torto. A ferramenta da planta não deixa isso acontecer, mas um comando direto ainda deixa. O `checkPlacement` pode avisar disso depois.
- Os construtores de id não validam a entrada.
- Arrastar uma peça encaixa em passos de 10 mm e para no fim da face em que está (canto incluído) e na altura da parede, então o arrasto nunca deixa a peça fora da parede.
- Ainda não dá para trocar a peça de parede ou de lado arrastando.
- Não há junção em T. Clicar no meio de uma parede não a divide, e o novo canto fica solto em cima dela.
- A planta ainda não mostra peças.
- O lado para onde a porta abre não está no modelo. A porta sempre abre para dentro, com a dobradiça no começo do vão.
- Ainda não dá para desenhar zonas de piso.
- Nem a ferramenta nem o painel de propriedades conferem se a porta ou a janela cabe na altura da parede. Um arquivo aberto pode ter paredes de outras alturas.
- Refazer depois de um desfazer no meio de uma sequência retoma o desenho a partir do canto restaurado.
- O comprimento digitado aceita só milímetros inteiros.
- O lado da cota usa o centro dos cantos do cômodo, então pode cair do lado de dentro em cômodos côncavos, como um L.
- Reenquadrar o 3D quando a extensão das paredes muda desfaz o zoom que o usuário tinha dado.
- No `vite` dev, o Vite DevTools pega o Ctrl+K antes do app, para a paleta dele. A paleta do catlab abre pelo botão `Paleta`. No build, o Ctrl+K funciona.
- Com o foco num campo de propriedades, Ctrl+Z desfaz o texto do campo, não o projeto.
- Abrir um arquivo descarta o projeto atual sem perguntar.
- A planta ainda não seleciona por clique, e a árvore não abre sozinha a parede de uma peça selecionada no 3D.
- Mudar a espessura de uma parede não reposiciona o que está nela.
- A casca não tem testes de componente. Ela é verificada no navegador pelo verify-catlab.
