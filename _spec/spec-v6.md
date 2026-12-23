# Spec v6: A garagem

Vale sobre tudo o que veio antes. A cúpula (spec v5) foi descartada pelo dono: não reaproveitar nada do visual dela. Ficam só o conteúdo e o encanamento: `src/data`, `src/state`, `src/i18n`, `src/lib`, `scripts/sync.mjs`, `scripts/planet-maps.mjs`, `public/planets`, `public/audio`, `public/scenes`, `public/thumbs`.

Pedido do dono: "continue com o mock 'A garagem' com esse fundo laranja, e o globo recebendo iluminação como se fosse um objeto de verdade". O alvo é **`_spec/garagem/mock.webp`**. O caminho entre as telas é o do esqueleto (`_spec/garagem/mesa.js`, prints ao lado), que ele viu e gostou.

## 1. O que é

Uma foto de produto em que dá pra mexer. Em cima de uma mesa laranja, num estúdio, está uma maquete de museu: globo de 6 gomos (um por autor do Orbitarium), 7 anéis de fotos (um por jogo de corrida), eixo de metal, base preta com gaveta e uma manivela de pega vermelha. Uma luz só, forte como sol de janela. O site não rola: cada item do menu leva a câmera até uma parte da maquete.

- **Vontade de mexer:** tudo que parece mexer, mexe. Globo, anéis, manivela, gaveta e **a própria luz**.
- **Assinatura:** arrastar a mesa move a luz. A sombra dos anéis corre pela mesa e a do globo gira junto. É a prova de que o objeto é de verdade.
- **Nunca:** placar de quem ganhou; desenho infantil; cara de jogo de celular (botão gordo em grade, brilho em tudo, azul com laranja saturados, contorno neon). Nada de glow, vidro fosco, degradê decorativo, barra de status.

## 2. Cor e letra

Medidas no mock (2000 × 1125). O chão e o fundo são um material só, laranja-ocre, iluminado: a cor muda com a luz, não por degradê desenhado.

| Onde | Ponto no mock | Cor |
|---|---|---|
| Mesa ao sol | 300,1070 / 640,1050 | #e9a535 / #e9a331 |
| Fundo atrás do título | 650,450 | #e69a22 |
| Fundo alto, esquerda / centro / direita | 250,80 / 900,150 / 1800,150 | #e59d28 / #d98d1e / #c87f1a |
| Mancha de sombra da janela, à esquerda | 15,480 | #ac6808 |
| Sombra dos anéis na mesa, longe / perto | 700,760 / 830,930 | #bc791c / #c88526 |
| Sombra do globo na mesa (miolo) | 1650,760 | #8a5208 |
| Base preta: topo / lado | 1250,850 / 1200,1000 | #2a1e11 / #3a3533 |
| Eixo | 1482,150 | #342c25 |
| Globo: brilho / meio claro / lado escuro / embaixo | 1240,385 / 1560,460 / 1635,480 / 1300,650 | #bbb7c0 / #7b7a61 / #443b1f / #141509 |

- **Tinta** #181918: todo texto e ícone. **Creme** #eee8df: plaquinhas, papel e botão secundário. **Vermelho** #b3261a: só a pega da manivela e o ponto que corre no traçado. Mais nada tem cor própria; o resto da cor vem das fotos e dos planetas.
- Texto claro sobre laranja não passa em contraste: nunca usar.
- **Archivo** variável, como no mock. Título: peso 750, largura 75%, entrelinha .885. Menu: 700, 78%. Texto: 400 a 500, largura 100%. Nada abaixo de 14 px; texto corrido a partir de 16.
- Cantos: 10 px nas plaquinhas, 6 px nos botões. Sem borda. A única sombra em HTML é a de papel sobre a mesa, na direção do sol.

## 3. Luz (o ponto principal)

Uma função de luz só, usada por **todas** as superfícies (mesa, base, metal, globo, fotos). Sem mapa de sombra, sem luz assada, sem bloom.

1. **Sol:** fonte com tamanho (raio angular perto de 1,6°, ajustar pela penumbra do mock), quente, do alto à esquerda e à frente. A sombra nasce dura junto da peça e amolece com a distância.
2. **Sombra calculada na conta, não em textura.** As peças são formas simples: esfera (globo), 7 coroas no plano inclinado (anéis, com os vãos), cone baixo (base), cápsulas (eixo, coluna, manivela), caixa (gaveta). Para cada ponto, segue-se o raio até o sol e se mede quanto cada peça tapa, com a penumbra proporcional à distância. Sai liso, sem grão, em qualquer resolução e em movimento, inclusive com a luz sendo arrastada. Sombra de cada peça em todas as outras: os anéis riscam o globo e a base; o globo escurece os anéis atrás dele.
3. **Luz que volta da mesa:** o laranja iluminado sobe e pinta de quente a parte de baixo do globo, dos anéis e da base; onde a mesa está na sombra, volta menos.
4. **Céu do estúdio e oclusão:** preenchimento fraco e neutro, tapado por perto (vão entre anel e globo, encontro da base com a mesa).
5. **Reflexo:** o globo é papel litografado com **verniz acetinado**. Reflete a janela (retângulo macio com cruzeta discreta, à esquerda), a mesa laranja embaixo e a faixa escura dos anéis. A base é metal com pintura fosca texturizada: só um brilho largo na quina. O eixo e as nervuras são metal pintado, com filete de luz. As fotos têm um leve brilho de laminação.
6. **Superfície:** grão de papel quase invisível no globo, textura miúda na mesa (como no mock), leve irregularidade no verniz. As nervuras pretas entre os gomos têm espessura: fazem sombra fina e pegam luz.
7. **Mancha de janela** larga e macia nas bordas esquerda e direita do fundo, como no mock.
8. **Câmera de verdade:** lente longa (26°), foco no globo e um desfoque leve na ponta de trás dos anéis, se couber no custo. Curva de tom suave, sem estourar o branco das fotos nem desbotar o laranja.

O globo usa os mapas de superfície que já existem (`public/planets/<autor>/earth-map-*.webp`): é cor de superfície, sem luz. **Nunca** usar as fotos `earth-1024.webp`, que já vêm com luz e fazem o globo parecer colado.

**Como saber que ficou bom:** pôr o print ao lado do mock, na mesma largura. Mesa e fundo dentro de ±12 por canal nos pontos da tabela; penumbra e tamanho da sombra parecidos; e, olhando só o globo recortado, ele parece uma foto de um objeto, não um círculo com textura.

## 4. Movimento

- A maquete parada gira muito devagar (globo, uma volta em 2 min; anéis no sentido contrário, uma volta em 4 min), começa 6 s depois do último toque e para depois de 2 min. Parado de verdade, zero quadro novo.
- Molas criticamente amortecidas, sem quique. Tudo que a mão solta tem inércia curta (1 s) e peso: a base não se mexe nunca.
- Câmera: 1,1 s entre lugares, curva suave nas duas pontas, a peça certa se mexendo no meio do caminho.
- `prefers-reduced-motion`: sem viagem, sem giro, sem inércia; a luz ainda pode ser movida.

## 5. Lugares

Endereços iguais aos de hoje (`src/state/routes.ts`).

### Início (`#/`)
Composição do mock, medida em proporção da largura: título à esquerda (margem 4,75%), corpo 8,75% da largura; linha "Dois pedidos, 13 projetos." (o número vem dos dados); menu Corrida, Orbitarium, Pedidos, Arquivo em texto grande, um embaixo do outro, com a **plaquinha creme** no item em foco; embaixo, a frase do item. PT e EN no alto à direita, o ativo sublinhado. Plaquinha "Gire" junto da manivela. Em janela alta e estreita, como no esqueleto: maquete em cima, título embaixo, menu numa faixa única no pé.

A maquete responde ao item: Corrida solta os anéis um dedo acima e os põe pra girar; Orbitarium anda um gomo; Pedidos abre a gaveta uma fresta; Arquivo levanta a câmera uns graus.

Mão: globo gira o globo; anéis giram os sete juntos (o mesmo trecho da volta nos 7 jogos); manivela gira tudo; **mesa ou fundo move a luz**. Clique no globo leva ao Orbitarium; num anel, à Corrida com aquele jogo; na gaveta, aos Pedidos. Na primeira visita, quando a luz acende, o sol anda uns 10° e volta, com a plaquinha "Arraste a mesa para mover a luz".

### Corrida (`#/corrida`)
Os anéis nivelam e abrem como arquibancada, um degrau por jogo, e as fotos ficam de pé numa onda da esquerda pra direita. A fileira do jogo escolhido mostra fotos com o dobro do tamanho. Arrastar dá a volta. Nome de cada jogo numa plaquinha no começo da fileira.

À esquerda, direto sobre o laranja, **o traçado**: ver item 6. Embaixo dele, nome do modelo, nome do circuito, comprimento e subida; botões Jogar (tinta) e Ver as fotos (creme). No pé, os trechos da volta: Orla, Falésia, Vila, Bosque.

### Jogo aberto (`#/corrida/<id>`)
A foto da frente sai do anel e vem até a frente da câmera como uma cópia grande em papel, com margem creme fina e sombra. A maquete fica atrás, fora de foco. Arrastar a foto ou o anel anda pela volta. Jogar, Ouvir a volta, Código, O que foi pedido, Comparar com…, Cenas. Comparando: duas cópias, no mesmo trecho.

### Orbitarium (`#/orbitarium`)
A câmera chega no globo; os anéis descem até a mesa e abrem espaço. O gomo da frente é o autor escolhido; os 6 nomes ficam à esquerda, em texto grande como o menu, com a plaquinha no escolhido. Girar o globo troca o autor.

### Autor aberto (`#/orbitarium/<id>`)
As nervuras do globo dão uma volta em torno do eixo e deixam atrás delas a superfície daquele autor: o globo inteiro vira o planeta dele, no mesmo objeto, na mesma luz. Terra, Lua, Marte, Júpiter e Saturno trocam do mesmo jeito; em Saturno entram os anéis dele. **Arrastar gira o planeta nos dois sentidos** (inclinação até 65°) e nunca troca de autor. Comparando: o globo é dividido em duas metades por uma nervura, uma de cada autor, e as duas giram juntas. Abrir, Código, O que foi pedido, Comparar com….

### Pedidos (`#/pedidos/<chave>`)
A câmera vai à base, a gaveta abre e as fichas de papel sobem até o tamanho de leitura. O texto é o de hoje (`src/data/prompts.ts`), com as palavras marcadas que levam ao lugar onde aquilo aconteceu, e os links das outras versões.

### Arquivo (`#/arquivo`)
A câmera sobe e olha a mesa de cima. Em volta da maquete, as execuções antigas estão espalhadas como cópias em papel, com nome e versão, na mesma luz. Sem foto no arquivo: cartão em branco com o nome. Escolher uma mostra Jogar, Código e Registro. Uma linha explica como entram as próximas: corrida nova ganha um anel, Orbitarium novo ganha um gomo.

## 6. O traçado ("Cada um inventou a sua pista")

Pedido do dono, com dois defeitos que ele apontou: a foto dentro da pista estava ruim e as linhas passavam por cima dela.

- Os 7 traçados reais, na mesma escala, em linha fina de tinta (1,5 px, 45%).
- O escolhido é uma **foto recortada na forma da pista**, em papel, com sombra leve na direção do sol e contorno de tinta.
- **Ordem de baixo pra cima: linhas dos outros traçados → sombra → foto → contorno → rastro e ponto vermelho.** Nenhuma linha de outra pista aparece sobre a foto.
- A foto é um print novo do próprio jogo, no mínimo 2 px de imagem por px de CSS no maior tamanho em que aparece. Enquadrada pra o assunto cair dentro da forma.
- O ponto anda com os anéis. Clicar num traçado escolhe o jogo; trocar de jogo transforma uma forma na outra.

## 7. Entrada

Ideia do dono, traduzida pra este lugar: tela de carregamento com o nome em "shine text" e, no fim, a maquete vista de cima, a câmera descendo até a posição e as luzes ligando quando ela para.

1. Fundo: a própria mesa laranja **na sombra** (#b0751c). "Frontier Models" grande, em tinta; uma faixa de sol atravessa as letras e o chão conforme as imagens chegam. "3 de 13 imagens" embaixo. Aparece antes de qualquer script.
2. Pronto: a maquete surge vista exatamente de cima, na sombra, e a câmera desce até o lugar do início, com o nome voando pro título.
3. A câmera para. **O sol acende:** as sombras nascem compridas e correm até o lugar, e a cor acorda. Só então o sol faz o aceno.
4. Uma vez por sessão; toque ou tecla pula; link direto não toca.

## 8. Regras que continuam

`AGENTS.md`, itens 1 a 8 de "Regras que não se quebram" (sem ranking, só ler o arquivo, PT e EN completos, tudo por teclado, alvo de 44 px, arquivo com menos de 500 linhas, sem travessão). Mais: sem rolagem lateral de 375 a 1920; `hidden` nunca vencido por `display`; sem placa de vídeo entra a sala parada, com fotos tiradas deste motor; `?3d` força o 3D.

Desempenho: 60 quadros por segundo em placa integrada a 1440 × 900. A resolução interna baixa sozinha se o quadro passar de 22 ms.
