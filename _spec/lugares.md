# O motor e os lugares

Guia de `src/studio`: como o motor desenha e como se constrói ou muda um lugar (uma tela). O que cada tela mostra está no `spec-v6.md`; pastas, dados e passo a passo, no `AGENTS.md`. A abertura foi aprovada pelo dono: mudança no motor não pode mexer num pixel dela (ver "Conferir").

## As peças do motor

| Arquivo | O que faz |
|---|---|
| `studio.ts` | Junta tudo e desenha o quadro. Não sabe o que é cada lugar |
| `places/` | Um módulo por lugar, registrado em `places/index.ts` |
| `measures.ts` | Medidas das peças. A peça e a sombra dela leem o mesmo número |
| `pose.ts`, `model.ts` | Onde cada peça comum está; move a peça e conta à luz |
| `lamp.ts`, `glsl/light.ts`, `glsl/extras.ts` | A lâmpada e a conta da luz |
| `materials.ts`, `glsl/` | Os materiais: mesa, globo, tinta, fotos, papel |
| `journey.ts`, `camera.ts`, `shots.ts` | A viagem entre lugares e o enquadramento |
| `input.ts`, `pick.ts`, `hand.ts`, `rig.ts`, `springs.ts` | A mão: toque, o que está embaixo dela, arrastar, inércia |
| `paper.ts`, `plates.ts`, `deck.ts` | Papéis e a sombra deles, a pilha de cópias do jogo aberto |
| `pictures.ts`, `sheets.ts`, `fine.ts` | Imagens a caminho da placa, as folhas de fotos dos anéis, as fotos grandes da frente |
| `loop.ts`, `backdrop.ts` | Quando desenhar, em que definição, e o desfoque do fundo |
| `types.ts`, `frame.ts`, `report.ts` | O que a página recebe a cada quadro |

## O módulo de um lugar

`studio/places/place.ts` é a interface, comentada. `(kit) => StudioPlace`, registrado em `places/index.ts`. Só `shot` é obrigatório. `amount` é sempre quanto o lugar está ali, de 0 a 1; numa viagem dois se cruzam, e numa viagem cortada, três. Cada lugar vai de onde estava: nada de guardar "comecei agora".

Ordem de um quadro: `step(dt, amount)` → `pose(pose, amount)` → câmera (`shot`) → `arrange(amount)` → desenho → `write(frame, amount)`.

- **`on`**: o lugar em que este se apoia. `race` está em cima de `racing`, `author` de `orbitarium`: o de baixo continua em 1 e a pose dele já veio aplicada.
- **`shot(layout, view)`**: chamado todo quadro, então pode depender de molas. Dois jeitos em `shots.ts`: `shotOf(stance, layout)` (direção, ponto e caixa em volta) e `fitShot(pontos, az, el, retângulo, layout)`, exato: a câmera mais perto em que todos os pontos cabem no retângulo da página. `windowOf(layout)` é o que a página deixou livre.
- **Texto sempre em mesa livre.** `Layout.words` traz a caixa de cada linha de tinta da página, medida (`ui/useStage.ts`), a cada texto que muda e a cada tamanho de janela. `clearShot(shot, layout, escuro, fica)` em `shots.ts` devolve o mesmo enquadramento, movido só o necessário para nenhuma linha cair em cima da maquete, em qualquer janela: `escuro` são contornos convexos (anéis, base, globo), `fica` são os pontos que não podem sair da janela. A conta está em `clear.ts`, sem three.js, e a versão com fotos usa a mesma. Lugar novo: passe por ela antes de devolver o `shot`. Nunca uma medida escrita à mão para uma janela, nem caixa, sombra ou brilho atrás da letra.
- **Na saída**: a página já mede o texto do próximo lugar. O que depende de `kit.layout` e ainda aparece indo embora guarda a sua medida (`measure` em `race.ts`), senão pula de tamanho num quadro só.
- **`pose`**: muda as peças de todos, sempre por mistura: `pose.x = mix(pose.x, alvo, part(amount, .2, .8))`. `part` é o pedaço da viagem em que aquela peça anda. Em 1 tem que dar exatamente a pose do lugar; em 0, nada.
- **`arrange`**: põe as peças do lugar (as de `root` e `front`), com a pose e a câmera deste quadro prontas.
- **`root`** fica entre as outras peças; **`front`** é o que está na mão, na frente da câmera: desenhado por último e nunca desfocado.
- **`blur(amount)`**: desfoca tudo menos `front`, de 0 a 1. Já é barato: a cena vai pequena para uma textura. Com 1, o quadro inteiro custa metade do da abertura.
- **`update(view, before)`**: a página mudou; `before` nulo é quem acabou de chegar. **`leave`**: foi embora, mas ainda aparece por um segundo.
- **`prepare`**: baixa o que precisa pra abrir bem. É chamado quando a pessoa aponta pro caminho e quando ela chega, então pedir de novo tem que sair de graça. Os shaders de `root` e `front` o estúdio monta sozinho, depois da entrada.
- Molas: `const s = kit.spring(0, 7)`; mude `s.target`, leia `s.x`. O estúdio anda, para e respeita movimento reduzido. Só use `step` pro que mola não faz, e devolva `true` só enquanto andar: parado de verdade, zero quadro novo.

## Pose

`pose.ts`: globo (`lean`, `globe`, `tilt`, `hop`, `axis`, `cup`, `peel`), manivela, gaveta e anéis. Anéis: `ringLean` do conjunto e, em cada um, `height`, `grow` (abre sem alargar), `stand` (0 deitada, 1 de pé, em onda da esquerda pra direita), `tall` (altura da foto de pé), `fan` (espaço das fotos da frente; as de trás se apertam, como cartas na mão), `elected` (a fileira escolhida: a foto da frente avança), `lifts` (fotos que a mão levanta) e `gone` (a foto que saiu do anel). Na arquibancada cada degrau avança 0,1 sobre o de cima e as fotos ficam quase a prumo, pra nenhuma ficar na sombra do degrau de cima; em janela pequena, os anéis de antes da 1ª fileira deitam dentro dela, no mesmo plano, como na abertura. `ringTurn` vira o conjunto: pra que lado olha a foto da frente. `arc` diz entre que ângulos as fotos ficam de pé; `whole` tira o recorte fechado.
Onde está uma foto, na CPU: `writePhoto(pose, anel, foto, frame)` em `rings.ts` (meio, direita, cima, fora, tamanho). O shader faz a mesma conta em `glsl/rings.ts` e `glsl/prints.ts`; mudou um, muda o outro.
Campo novo: `Pose`, `createPose`, `rest` (o valor da abertura) e `model.pose`, que move a peça **e** conta à luz.

## Luz

Sem mapa de sombra: cada ponto pergunta a cada peça quanto da lâmpada ela tapa. São dois conjuntos de shaders: o da abertura e o completo (`#ifdef FULL`). O estúdio troca sozinho quando outro lugar aparece. **Código novo de shader vai sempre dentro de `#ifdef FULL`.**

**Mover a luz muda sombra e brilho, nunca se dá pra ver a foto.** O que é impresso é exposto como se a lâmpada estivesse no lugar do começo (`START` em `lamp.ts`), onde quer que ela esteja; a sombra que passa por cima tem um mínimo de luz. Papel: `glsl/paper.ts` (a margem em volta da foto ainda responde à lâmpada). Fileiras de pé: `glsl/prints.ts`, `LEAST`. Fotos deitadas nos anéis: `uExposed`, que vale 1 exato com a luz no começo. Globo e planeta continuam com a luz de verdade: `LIMITS` diz até onde a lâmpada vai e `uCard` é a luz que a mesa devolve ao lado escuro.

Fazer uma peça jogar sombra:
- **Papel, cópia, folha:** nada a fazer. `kit.paper()` já joga a dela e a de contato, em tudo; `plate.strength` de 0 a 1. Papel segurado na frente da câmera leva `plate.near = true`: ali ele só faz sombra nos papéis ao lado, não na mesa. `plate.modelOnly = true` é a sombra que cai só na maquete (a da cópia aberta na arquibancada): na mesa ela seria uma caixa escura embaixo das palavras. Até 8 papéis por pedaço do chão; o total vem de `PLATES`.
- **Aro da coluna:** `pose.cup`. **Anéis de Saturno:** `kit.light.uVeilAt` (centro e quanto), `uVeilAxis`, `uVeilSize` (raios das duas metades), `uVeilCut` (onde uma vira a outra, na comparação), `uVeil` (textura de 256 × 1, vermelho = quanto tapa, verde = a outra metade, com mipmaps). Some com `uVeilAt.w = 0`.
- **Peça nova de outra forma:** função `algoLight(p, ray)` em `glsl/extras.ts`, multiplicada em `extraLight`, com saída rápida quando não está ali.

## Material

- **Papel** (`paper.ts`): `size(largura, altura, margem)`, `picture(textura, recorte)`, `next(...)` com `uTurn` de uma pra outra, `uBend`, `uBlur`, `uGloss`, `uGrip`, `uAppear`. `uNear` em 1 pro que está na mão, perto da câmera: ali a lâmpada vale como sol. A face olha pro z do mesh.
- **Tinta e metal:** `kit.materials.paint(COATS.metal)` com `kit.materials.mesh(geometria, pele)`.
- **Shader próprio:** `kit.materials.surface({ vertex: PLACE, fragment, uniforms, transparent, thin })`, começando por `${LIGHT}${SEEN}` e terminando em `develop(cor)`. Uniform novo do globo: no objeto `paper` de `model.ts`.
- Cor só de foto e planeta. Fora isso, tinta, creme e metal preto.

## Mão

- `pick(eye, ray, offer)`: ofereça as peças do lugar com a distância; a mais perto ganha. `hitPaper(mesh, w, h, eye, ray)` serve pra qualquer papel. Tipo novo de alvo: `Target` em `types.ts`.
- `click(target)`: sem ele o clique não faz nada; `leads(kit, target)` leva globo, anel e gaveta aos seus lugares.
- `grab(target, x, y)`: devolva `{ piece, move, drop }` pra segurar algo do seu jeito, ou `null` pro jeito normal (globo, anéis, manivela, luz).
- O que a mão escolhe vira escolha da página por `kit.emit(evento)` → `state/studioEvents.ts` → `store`. O módulo nunca muda o `store`.

## Página

- O motor diz onde tudo está em `Frame`, um objeto só, reescrito a cada quadro: `prints` (cópia aberta e a comparada), `sheets`, `older`, `rows`, `front`, `globe`, `wedge`, `spin`, `light.shadow`, e `there` (quanto cada lugar está ali). Campo novo: `types.ts` e `createFrame` em `frame.ts`; escreva em `write`. `writeSlab(camera, mesh, w, h, there, saída)` acha meio, tamanho e giro de um papel.
- Em `ui/lay.ts`: `useFrame(frame => ...)` segue os quadros (escreva em refs, nunca em estado) e `lay(elemento, slab)` põe HTML em cima de um papel, no mesmo lugar e giro.
- O texto do lugar é a coluna (`columnRef`). O que mais precisar ficar livre leva `data-covers="top|bottom|left|right"`, e o enquadramento se ajusta.
- Controles de teclado das peças: `ui/Handles.tsx`; ponha na página os que o lugar usa.
- O caminho de volta de um projeto aberto é `WayUp`, em cima do nome, em `ui/Navigation.tsx`. Em janela em pé ou baixa ele está na faixa do alto, e o da coluna some.
- Textos: `src/i18n/<lugar>.ts`, PT e EN no mesmo arquivo. O que é de todos continua em `pt.ts` e `en.ts`.

## O globo e o planeta aberto

- `places/planet.ts`: o papel do planeta (`glsl/planet.ts`), a forma achatada, onde ele encosta no aro e as duas nervuras, a que varre e a do meio. `places/saturn.ts`: os anéis. `places/frame.ts`: o enquadramento dos dois lugares; em janela em pé o quadro desce até o anel da frente, porque o texto precisa de mesa livre, e nas outras os anéis saem da frente do texto (`clearShot`).
- O que está à esquerda de `uPeel` (ângulo na vista da câmera, `peelAngle` em `glsl/light.ts`) é planeta; à direita ainda são gomos. `pose.peel` de 0 a 1 move isso.
- Trocar de astro ou de autor: `lay` em `author.ts` só põe o mapa novo quando ele já está na placa; aí a nervura passa. Pedido no meio de uma troca espera a vez.
- `uBallIn` leva do estúdio para onde o globo é uma bola perfeita: a sombra e a forma saem dele. Fora do autor aberto é a identidade.
- **Mapas de 4096** (`places/largeMaps.ts`): em tela que precisa (`wantsLarge`), só do astro aberto e parado, por cima do de 2048, com `uLarge` de 0 a 1. Nunca mais de dois na placa. Existem para os astros com `large: true` em `planetPoses.json`, que `scripts/planet-maps.mjs` escreve pela lista `LARGE`: só onde o próprio projeto tem mais detalhe que 2048.
- `public/globe/earth-4096.webp` é o papel do globo com o dobro da definição, só no Orbitarium e só em tela grande. Mudou um mapa da Terra, refazer (comentário em `scripts/globe.mjs`).

## Imagens

- `kit.pictures.load(src, textura => ..., { sharp, around })`: baixa uma vez, com mipmaps, e insiste enquanto a conexão falhar. `kit.show(uniform)` traz de 0 a 1 em vez de estalar. Confira no retorno se a imagem ainda é a pedida. `kit.pictures.expect(src)` só baixa o arquivo, sem pressa. Endereços em `data/assets.ts`.
- **Quem sai solta o que é grande:** em `write` com `amount` 0, tire a textura do uniform e chame `release(src)`. A cópia na memória some assim que a imagem chega na placa, então textura solta não pode voltar a ser desenhada.
- **Fotos dos anéis** (`studio/sheets.ts`): folha pequena na abertura (1200 px, 720 no celular), a grande só pra fileira de pé que passa do que a pequena tem (`kit.sheets.want`).
- **O que cada endereço espera** antes de abrir: `firstPictures` em `data/assets.ts`. O resto do que aparece sobe depois, sozinho.
- `three` e o estúdio são um pedaço à parte (`entry/studioCode.ts`), pedido só por quem vai ver o 3D. A página só importa de `studio/` tipos e arquivos que também não usam `three` (`frame.ts`, `input.ts`, `places/spots.ts`, `places/table.ts`…).

## Papel, tinta e faixas (Pedidos e Arquivo)

- **`Layout.column`**: a caixa do texto do lugar. Em Pedidos ela está vazia no HTML e diz onde a folha fica; o estúdio segura o papel exatamente ali.
- **`standOf(shot, tamanho)`** em `shots.ts`: onde fica a câmera de um enquadramento, sem depender de onde ela está agora. O que um lugar segura na frente da câmera se posiciona por ela: na ida e na volta o papel não anda junto com a viagem.
- **Tinta em papel que se mexe**: `Slab.corners` são os quatro cantos vistos; `layOn(elemento, slab, largura, altura)` deita o HTML neles, com perspectiva, no tamanho que ele tem em repouso. `around(slab)` é o `clip-path` da página sem o que aquele papel cobre: o texto de baixo some por baixo do de cima. Quem escreve num papel fica montado até o `there` do lugar chegar a 0 (`ui/prompts/Sheets.tsx`, `ui/archive/Prints.tsx`, em `App.tsx`).
- **`uBright`** no papel: 1,36 para o que fica deitado na mesa. **`kit.light.uPlateSoft`**: 1 é a sombra da lâmpada; o Arquivo usa 5 e devolve a 1 ao sair.
- **`studio/places/table.ts`**: a conta das cópias na mesa, em px. Os dois grupos juntos quando cabem com 84 px por papel; senão, lado a lado, e a mesa corre (`Studio.slide`, `Frame.pitch` e `part`). Quem não tem imagem é uma tira de papel só com o nome, depois das fotos (`olderRuns` já vem nessa ordem); as tiras entram duas a duas no buraco da última fileira.
- **`uCream` é de cada papel**: mudar o creme de um não muda o dos outros. Papel por cima de papel na mão (`papersInFront`): `x` é o sol que passa, `y` o vão junto da borda, que escurece um pouco mesmo do lado da luz. É o que separa duas folhas da mesma cor.
- **Coluna**: começa em `--left` + 0,34 u, no prumo das palavras da abertura; o nome grande recua 0,03 em.
- **Faixas**: `ui/Navigation.tsx` está sempre montada (no início, escondida). `--line` é o meio da linha do alto e `--strip` a altura da faixa do pé, em `navigation.css`. `ui/useTag.ts` é a plaquinha que desliza atrás de um item.

## Sala parada (`src/ui/still`, `public/still`)

Quem não tem placa de vídeo vê o mesmo site em fotos deste motor, com as mesmas funções. A escolha é feita uma vez, em `src/state/version.ts` (`useVersion()`: `3d` ou `still`), antes de baixar qualquer código ou imagem das duas. Contexto perdido troca para `still` sem recarregar, no mesmo lugar.

- **`engine.ts`** cumpre o contrato `Studio` sem three.js: o mesmo `Frame`, as mesmas molas, a mesma mão (`studio/input.ts`). Por isso etiquetas, trechos, traçado, folhas e teclado da página funcionam sem saber em qual versão estão. Nada em `src/ui/still` pode importar arquivo que importe `three`; conta que as duas usam mora em arquivo puro (`studio/frame.ts`, `places/table.ts`, `places/spots.ts`, `data/poses.ts`).
- **As fotos** são tiradas com um comando: `node scripts/still.mjs` (uns 6 min; `--only racing,home` refaz só essas). Mudou luz, peça, câmera, arena ou o tamanho de uma coluna de texto: tirar de novo, por último. Ele abre o motor por dentro (`scripts/lib/stillStudio.mjs` diz o que troca no código a caminho do navegador; se o trecho mudou, ele para e diz qual).
- **`photos.json`** é gerado junto: onde está cada coisa em cada foto, e o enquadramento do motor perguntado para várias formas de janela livre. A página faz a mesma conta (`photos.ts`), então a foto cai onde o 3D poria a maquete, com diferença de poucos px. A foto tem mesa de sobra em volta para cobrir de 375 a 1920.
- **O que fica fora da foto** é desenhado pela página, no lugar exato: as 7 cópias da frente da fileira escolhida (`Row.tsx`, com a sombra delas já na foto), a pilha do jogo aberto (`deck.ts`), as folhas (`Papers.tsx`), as cópias do arquivo, com a sombra da maquete por cima (`Shade.tsx`), e o planeta aberto.
- **Orbitarium**: uma foto e um recorte do globo por autor.
- **O planeta aberto tem três fotos**: deitada, em pé e `-square`, para janela quase quadrada. Ali a câmera do motor fica mais longe e os anéis aparecem mais fechados; com a foto deitada eles entravam embaixo dos nomes dos astros.
- **O planeta** (`planetPaint.ts`) é desenhado pelo processador, px por px, num canvas 2D. A luz vem de uma foto da bola branca do estúdio separada em três: lâmpada, sala e verniz (`planet-light.webp`). Na mão ele perde px até caber no tempo; parado, é desenhado uma vez com o dobro. A nervura que troca de astro e a que divide dois autores são a mesma conta.
- A luz não se move, a maquete não gira sozinha e a manivela não gira: `Pieces.tsx` não aparece nesta versão.

## O guia (`src/ui/Guide.tsx`, `src/ui/guide/`)

Plaquinhas de papel, uma de cada vez, ao lado da peça de que falam: o que a mão faz ali e o que vem disso. Pedido do dono, com uma condição: **só aparece para quem disse sim**. A abertura pergunta uma vez ("Quer um guia rápido?"); depois, "Guia", ao lado de PT e EN, liga e desliga em qualquer lugar.

- **`state/guide.ts`**: respondeu (para sempre, `localStorage`), ligado e dicas já feitas (até o fim da visita, `sessionStorage`). Sem armazenamento, vale enquanto a página viver.
- **`guide/hints.ts`**: a lista de cada lugar, na ordem em que são ditas. **`i18n/guide.ts`**: as frases.
- **`guide/teller.ts`**: qual dica, quando, e o que a responde. **`guide/room.ts`**: mede o texto, os botões e a maquete e acha o lado com lugar. **`guide/draw.ts`**: a linha e as marcas.
- Desligado, só o botão existe: nada ouve nem mede. Ligado, segue o `Frame` que já existe e não pede quadro nenhum.

Para pôr uma dica num lugar:

1. O nome em `HintName` e a frase em PT e EN, em `i18n/guide.ts`: 3 a 7 palavras, o gesto e o que vem dele. `press` troca Clique por Toque; `keys` é a frase para quem está na peça com o teclado.
2. A dica em `HINTS[lugar]`, em `guide/hints.ts`:
   - `gesture`: `drag` (seta), `click` (argola) ou `point` (só a linha, para um botão que já diz o que é).
   - `aim(frame)`: os pontos da peça onde a marca pode ficar, o melhor primeiro, e o contorno que a plaquinha não pode cobrir. `null` enquanto a peça não está à vista. Seta em tinta sobre a mesa leva `table: true`; em cima de peça escura a marca é de papel. Falta um ponto da maquete no `Frame`? Ver "Página", acima; as duas versões têm que escrever.
   - `follows: true` para peça da maquete. Um botão da página usa `control(seletor)`, medido só quando a página muda.
   - `handle`: o seletor do controle de teclado da peça (`data-piece` em `ui/Handles.tsx`).
   - `done(sinal)`: o gesto que a responde. Fazer sem ter lido também conta, e ela não volta na visita.
   - `live: true` se a versão com fotos não faz aquilo.
3. Olhar em 1918 x 986 e em 390 x 664: tem que parecer etiqueta de museu, e não tour de aplicativo. Sem véu, sem balão, sem piscar. Se a plaquinha não acha lugar, mudar os pontos.

## Conferir

- **A abertura continua igual:** print da abertura antes e depois da mudança, na mesma janela, com `?3d` e movimento reduzido. A diferença tem que ser zero.
- **Viagens:** todos os lugares, ida, volta e viagem cortada no meio. Sem erro no console, e o desenho para quando tudo para.
- **Shader:** o Vite não recarrega GLSL direito com a página aberta: reinicie o servidor. Nenhum shader novo pode ser compilado depois da espera da entrada.
- **Custo:** nenhum lugar passa de 1,5 vez o tempo de quadro da abertura, na mesma janela.
