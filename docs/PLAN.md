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
- O cômodo é desenhado em planta 2D (câmera ortográfica de cima), e o 3D serve para ver e posicionar peças.
- Stack: React 19, Vite, Tailwind, ui-sdk (toolbar, resizable, number-input, tree, command), three com @react-three/fiber e drei, e Vitest.

## Etapas

| # | Etapa | Status |
|---|---|---|
| 0 | Modelo, geometria e `checkPlacement`, com testes | feito |
| 1 | Comandos e undo/redo (`commands.ts`, `history.ts`) | feito |
| 2 | Visualizador 3D só de leitura do `sampleProject` (R3F, câmera ortográfica e orbital, `Edges`, parede montada em segmentos ao redor do vão, sem CSG) e histórico ligado ao React | feito |
| 3 | Peças na parede sobre o cômodo fixo: arrastar na face (offset e elevação), avisos de colisão | feito |
| 4 | Planta 2D: ferramenta de parede com snap (grid, cantos, 0°/90°), comprimento digitado e cotas | próxima |
| 5 | Portas, janelas e zonas impedidas pela interface | |
| 6 | Casca de UI com ui-sdk (toolbar, painéis, propriedades, árvore, paleta) e salvar/abrir JSON com parse na fronteira | |

Primeiro marco de produto: desenhar um retângulo de 4 × 3 m com snap, ver as cotas, ver o mesmo cômodo em 3D ao lado e desfazer com Ctrl+Z.

## Decisões em aberto

- As zonas de piso ainda não afetam as peças de parede.
- Qual lado da parede fica para dentro depende da orientação de y. No exemplo, os cantos estão em sentido anti-horário com y para cima, e o lado `left` aponta para dentro.
- Os offsets ainda são medidos na linha central, mas as peças respeitam o fim da face nos cantos em meia-esquadria. Nos nós com três ou mais paredes a ponta fica reta, então uma peça ainda pode entrar numa parede que chega em T.
- No 3D, os cantos levam meia-esquadria só nos nós com exatamente duas paredes. Nós com três ou mais paredes, ou com uma só, ficam com a ponta reta. Duas paredes a menos de 15° de ficarem retas ou de dobrarem sobre si também ficam com a ponta reta.
- Uma abertura a menos de meia espessura de um canto em meia-esquadria fica com o batente torto. O `checkPlacement` pode avisar disso depois.
- Ainda é possível criar duas paredes entre os mesmos dois cantos. Barrar isso na ferramenta de parede.
- Os construtores de id não validam a entrada.
- Arrastar uma peça encaixa em passos de 10 mm e para no fim da face em que está (canto incluído) e na altura da parede, então o arrasto nunca deixa a peça fora da parede.
- Ainda não dá para trocar a peça de parede ou de lado arrastando.
- Ainda não dá para adicionar peças pela interface. A paleta vem na etapa 6.
