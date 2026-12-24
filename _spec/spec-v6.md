# Spec v6: A garagem

Vale sobre tudo o que veio antes. A cúpula (spec v5) foi descartada pelo dono: não reaproveitar nada do visual dela. Ficam só o conteúdo e o encanamento: `src/data`, `src/state`, `src/i18n`, `src/lib`, `scripts/sync.mjs`, `scripts/planet-maps.mjs`, `public/planets`, `public/audio`, `public/scenes`, `public/thumbs`.

Pedido do dono: "continue com o mock 'A garagem' com esse fundo laranja, e o globo recebendo iluminação como se fosse um objeto de verdade". O alvo é **`_spec/garagem/mock.webp`**. O caminho entre as telas é o do esqueleto (`_spec/garagem/mesa.js`, prints ao lado), que ele viu e gostou.

## 1. O que é

Uma foto de produto em que dá pra mexer. Em cima de uma mesa laranja, num estúdio, está uma maquete de museu: globo com um gomo por autor do Orbitarium, um anel de fotos por jogo de corrida, eixo de metal, base preta com gaveta e uma manivela de pega vermelha. Uma luz só, forte como sol de janela. O site não rola: cada item do menu leva a câmera até uma parte da maquete.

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
2. **Sombra calculada na conta, não em textura.** As peças são formas simples: esfera (globo), uma coroa por jogo no plano inclinado (anéis, com os vãos), cone baixo (base), cápsulas (eixo, coluna, manivela), caixa (gaveta). Para cada ponto, segue-se o raio até o sol e se mede quanto cada peça tapa, com a penumbra proporcional à distância. Sai liso, sem grão, em qualquer resolução e em movimento, inclusive com a luz sendo arrastada. Sombra de cada peça em todas as outras: os anéis riscam o globo e a base; o globo escurece os anéis atrás dele.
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

A abertura foi aprovada pelo dono em 2026-12-23 ("é essa"). Ela é a régua: **mesma mesa, mesma luz, mesmo acabamento em todas as telas.** Nada de painel, cartão flutuante, barra com fundo ou grade de botões: ou é objeto na mesa (com luz e sombra de verdade), ou é tinta direto no laranja.

Endereços iguais aos de hoje (`src/state/routes.ts`). As quantidades vêm dos dados: com a lista enxuta (PR 54 do arquivo) são **7 jogos e 6 Orbitariums**, os mesmos 7 anéis e 6 gomos do print aprovado.

### O alto e o pé, nos lugares de dentro
Janela deitada: no alto, à esquerda, "Frontier Models" (letra do título, 1,7 u) leva ao início; ao lado, Corrida, Orbitarium, Pedidos, Arquivo na letra do menu (1,5 u), com a plaquinha creme no lugar atual. Sem fundo nem linha. PT e EN continuam no alto à direita. Janela em pé: no alto à esquerda, seta e nome do lugar de cima; no pé, a mesma faixa de quatro nomes do início, na mesma posição, com a plaquinha no lugar atual. Trocar de lugar nunca mexe essa faixa.

### Início (`#/`)
Composição do mock, medida em proporção da largura: título à esquerda (margem 4,75%), corpo 8,75% da largura; linha "Dois pedidos, 13 projetos." (o número vem dos dados); menu Corrida, Orbitarium, Pedidos, Arquivo em texto grande, um embaixo do outro, com a **plaquinha creme** no item em foco; embaixo, a frase do item. PT e EN no alto à direita, o ativo sublinhado. Plaquinha "Gire" junto da manivela. Em janela alta e estreita: maquete em cima, título embaixo, menu numa faixa única no pé. No pé da página, em letra pequena, quem a fez (pedido do dono, 2026-12-24); em janela alta e estreita ela vai logo abaixo de "Dois pedidos, 13 projetos.", e em janela mais baixa que 520 px não aparece.

A medida dos anéis e do globo fica igual à aprovada. Mudam os autores do globo: saíram GPT-6.1 Sol e Grok 4.7 e entraram Opus 5.6, Sonnet 5.6 e as versões V3 dos dois Astra. Os três gomos da frente são escolhidos pelo desenho: vizinhos bem diferentes entre si, com o verde claro do Gemini 4 Argon entre eles, para a abertura continuar com o mesmo contraste do print.

A maquete responde ao item: Corrida solta os anéis um dedo acima e os põe pra girar; Orbitarium anda um gomo; Pedidos abre a gaveta uma fresta; Arquivo levanta a câmera uns graus.

Mão: globo gira o globo; anéis giram juntos (o mesmo trecho da volta em todos os jogos); manivela gira tudo; **mesa ou fundo move a luz, em todos os lugares**. Clique no globo leva ao Orbitarium; num anel, à Corrida com aquele jogo; na gaveta, aos Pedidos.

### Corrida (`#/corrida`)
Os anéis nivelam e abrem como **arquibancada**: um degrau por jogo (7), o de dentro mais alto. As fotos **ficam de pé** numa onda da esquerda pra direita. Cada foto é uma cópia em papel, com borda, espessura e sombra na fileira de trás e na de baixo. A fileira do jogo escolhido mostra as fotos com o dobro do tamanho; trocar de jogo faz uma fileira baixar enquanto a outra cresce. A foto da frente mostra a cena inteira (sem o recorte fechado da abertura). Arrastar dá a volta; as fileiras giram juntas e param numa foto.

Nome de cada jogo numa plaquinha no começo da fileira; o escolhido em tinta com letra creme. Clicar numa fileira escolhe o jogo; clicar numa foto da fileira escolhida abre o jogo.

À esquerda, direto sobre o laranja, **o traçado**: ver item 6 (já pronto e aprovado). Embaixo dele, nome do modelo, nome do circuito, comprimento e subida; Jogar (tinta), Ver as fotos (creme) e as setas. No pé, debaixo das fileiras, os trechos da volta: Orla, Falésia, Vila, Bosque, em texto, com a plaquinha creme no trecho da frente, que desliza enquanto a volta anda.

Em pé (celular): três fileiras de cada vez em volta da escolhida, embaixo o traçado pequeno e o nome.

### Jogo aberto (`#/corrida/<id>`)
A foto da frente **sai do anel e vem até a frente da câmera** como uma cópia grande em papel, com margem creme fina, leve curva do papel e sombra. É um objeto na mesma luz, não uma imagem na página. A arquibancada fica atrás, **fora de foco**. Fonte: `public/laps/<id>/<n>.webp` (1920 × 1080), nítida em tela de 2 px por px. Arrastar a cópia ou o anel anda pela volta: a cópia sai pro lado e a próxima entra por trás dela, como quem passa fotos numa pilha.

Coluna da esquerda: nome do modelo, circuito, comprimento e subida, trecho e foto ("Falésia, foto 13 de 40") com setas; Jogar (tinta), Ouvir a volta (creme, a volta anda com o som); em texto sublinhado: Código, O que foi pedido, Comparar com…. Embaixo da cópia, a fita de cenas fixas: nomes em texto, divididos em "Fim da tarde" e "Noite e cockpit"; escolher uma troca a foto da cópia. Comparando: duas cópias do mesmo tamanho, no mesmo trecho, com os nomes; os dois traçados não aparecem por cima das fotos.

### Orbitarium (`#/orbitarium`)
A câmera chega no globo; os anéis descem até a mesa e pousam em volta da base. O gomo da frente é o autor escolhido; os 6 nomes ficam à esquerda, em texto grande como o menu do início, com a plaquinha no escolhido. Girar o globo troca o autor, e a plaquinha corre junto. Embaixo dos nomes: Abrir (tinta) e Ver a Terra dele (creme). O globo aqui é grande: usar os mapas de 2048 de cada autor nos gomos visíveis, nunca o mapa junto do início esticado.

### Autor aberto (`#/orbitarium/<id>`)
**O globo sai do eixo e pousa num aro preto em cima da coluna, como uma bola num suporte:** por isso ele pode girar pra todo lado. No caminho, as nervuras dão uma volta em torno do globo e deixam atrás delas a superfície daquele autor; no fim o globo inteiro é o planeta dele, sem nervura, no mesmo papel com verniz, na mesma luz. Terra, Lua, Marte, Júpiter e Saturno trocam com uma nervura que varre o globo. Em Saturno entram os anéis dele, com transparência e sombra no globo e na mesa.

**Arrastar gira o planeta nos dois sentidos** (inclinação até 65°; em Saturno, até onde os anéis não batem na coluna), com inércia, e nunca troca de autor. Foi pedido do dono. Comparando: uma nervura parada no meio, de frente pra câmera, divide o globo: metade esquerda de um autor, metade direita do outro, e as duas giram juntas.

Coluna da esquerda: nome, "Terra, no Orbitarium dele", "Arraste para girar"; Abrir (tinta); em texto: Código, O que foi pedido, Comparar com…. No pé, os cinco astros em texto com a plaquinha.

### Pedidos (`#/pedidos/<chave>`)
A câmera vai à base e a gaveta abre. As duas folhas (Corrida V4 e Orbitarium V3) saem dela e vêm pra frente. **Folha é papel de verdade:** creme, sombra na direção do sol, um grau de giro, a de trás aparecendo pela borda com o seu nome. O texto da folha é HTML por cima, no mesmo lugar e no mesmo giro. Conteúdo: nome do pedido; o trecho em letra grande, com as palavras marcadas que levam ao lugar onde aquilo aconteceu; o original na outra língua, menor; quem recebeu (pelos dados; ver abaixo); Ler o pedido inteiro; as outras versões em links.

Quem recebeu: Corrida, agrupado pela versão de cada execução. Orbitarium: os 4 com `prompt` nos dados receberam o V3; sobre os outros 2 vale `prompts.unknown` (anteriores ao V3, pedido sem confirmação: é o que o arquivo diz). Nunca escrever que receberam o V2, nem que são da geração dele.

### Arquivo (`#/arquivo`)
A câmera sobe e olha a mesa de cima. A maquete fica inteira num lado e, na mesa, as execuções antigas estão **espalhadas como cópias em papel**, com pequenos giros, sombra de contato e a sombra da maquete passando por cima: 16:9 para as corridas, quadradas para os Orbitariums, em dois grupos com título (Corrida, Orbitarium). Nome e versão em tinta embaixo de cada uma. Sem imagem no arquivo: papel em branco com o nome. Passar por cima levanta a cópia; escolher traz ela pra perto, maior, com Jogar ou Abrir, Código e Registro. Uma linha explica: corrida nova ganha um anel, Orbitarium novo ganha um gomo.

### Sala parada
Sem placa de vídeo, sem WebGL2 ou com o contexto perdido, nada some: cada lugar tem a foto tirada deste motor como fundo (deitada e em pé) e todo o HTML por cima, com as fotos, a cópia aberta e o planeta como imagens. Uma faixa discreta no pé diz que a versão com movimento precisa de placa de vídeo, com × que fecha até o fim da visita. Com `prefers-reduced-motion` o 3D fica, sem viagem, e a mesma faixa diz que as animações foram reduzidas a pedido do sistema.

## 6. O traçado ("Cada um inventou a sua pista")

Pedido do dono, com dois defeitos que ele apontou: a foto dentro da pista estava ruim e as linhas passavam por cima dela.

- Os traçados reais de todos os jogos, na mesma escala, em linha fina de tinta (1,5 px, 45%).
- O escolhido é uma **foto recortada na forma da pista**, em papel, com sombra leve na direção do sol e contorno de tinta.
- **Ordem de baixo pra cima: linhas dos outros traçados → sombra → foto → contorno → rastro e ponto vermelho.** Nenhuma linha de outra pista aparece sobre a foto.
- A foto é um print novo do próprio jogo, no mínimo 2 px de imagem por px de CSS no maior tamanho em que aparece. Enquadrada pra o assunto cair dentro da forma.
- O ponto anda com os anéis. Clicar num traçado escolhe o jogo; trocar de jogo transforma uma forma na outra.

## 7. Entrada

Ideia do dono, traduzida pra este lugar: tela de carregamento com o nome em "shine text" e, no fim, a maquete vista de cima, a câmera descendo até a posição e as luzes ligando quando ela para.

1. Fundo: a própria mesa laranja **na sombra** (#b0751c). "Frontier Models" grande, em tinta; uma faixa de sol atravessa as letras e o chão conforme as imagens chegam. "3 de 9 imagens" embaixo. Aparece antes de qualquer script.
2. Pronto: a maquete surge vista exatamente de cima, na sombra, e a câmera desce até o lugar do início, com o nome voando pro título.
3. A câmera para. **O sol acende:** as sombras nascem compridas e correm até o lugar, e a cor acorda. Só então o sol faz o aceno.
4. Uma vez por sessão; toque ou tecla pula; link direto não toca.

## 8. Regras que continuam

`AGENTS.md`, itens 1 a 8 de "Regras que não se quebram" (sem ranking, só ler o arquivo, PT e EN completos, tudo por teclado, alvo de 44 px, arquivo com menos de 500 linhas, sem travessão). Mais: sem rolagem lateral de 375 a 1920; `hidden` nunca vencido por `display`; sem placa de vídeo entra a sala parada, com fotos tiradas deste motor; `?3d` força o 3D.

Desempenho: 60 quadros por segundo em placa integrada a 1440 × 900. A resolução interna baixa sozinha se o quadro passar de 22 ms.
