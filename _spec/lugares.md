# Como se constrói um lugar

Para quem for fazer Corrida, Orbitarium, Pedidos e Arquivo. O contrato do que cada tela mostra é o `spec-v6.md`; aqui está onde cada coisa se encaixa. A abertura foi aprovada: com os mesmos dados, o motor de hoje dá o print aprovado pixel por pixel. Continue assim.

## Quem mexe onde

| Agente | Motor | Página |
|---|---|---|
| R: corrida e jogo aberto | `studio/places/racing.ts`, `race.ts`, `studio/glsl/prints.ts` (fotos dos anéis) | `ui/places/Racing.tsx`, `Race.tsx`, `ui/Track.tsx`, `ui/track/`, `styles/places/racing.css`, `race.css`, `i18n/racing.ts`, `race.ts` |
| O: Orbitarium e autor aberto | `studio/places/orbitarium.ts`, `author.ts`, `studio/glsl/globe.ts`, em `shapes.ts` só o aro e as nervuras | `ui/places/Orbitarium.tsx`, `Author.tsx`, os dois CSS, `i18n/orbitarium.ts`, `author.ts` |
| P: pedidos, arquivo, faixas do alto e do pé | `studio/places/prompts.ts`, `archive.ts` | `ui/places/Prompts.tsx`, `Archive.tsx`, `ui/Navigation.tsx`, `styles/navigation.css`, os dois CSS, `i18n/prompts.ts`, `archive.ts` |

Dos três, com edição mínima e relendo antes: `studio/types.ts` (Frame, Target, StudioEvent), `report.ts` (`createFrame`), `state/`, `i18n/pt.ts` e `en.ts`, `styles/places.css`, `ui/Handles.tsx`; `paper.ts` e `glsl/paper.ts` são de R e P.
**De ninguém:** `studio.ts`, `journey.ts`, `camera.ts`, `input.ts`, `loop.ts`, `plates.ts`, `backdrop.ts`, `model.ts` (ver "Pose"), `lamp.ts`, `glsl/light.ts`, `extras.ts`, `rings.ts`, `table.ts`, `paint.ts`, `places/home.ts`, `ui/places/Home.tsx`, `home.css`. Se faltar algo ali, a mudança tem que deixar a abertura igual (medir, ver "Conferir").

## O módulo de um lugar

`studio/places/place.ts` é a interface, comentada. `(kit) => StudioPlace`, registrado em `places/index.ts`. Só `shot` é obrigatório. `amount` é sempre quanto o lugar está ali, de 0 a 1; numa viagem dois se cruzam, e numa viagem cortada, três. Cada lugar vai de onde estava: nada de guardar "comecei agora".

Ordem de um quadro: `step(dt, amount)` → `pose(pose, amount)` → câmera (`shot`) → `arrange(amount)` → desenho → `write(frame, amount)`.

- **`on`**: o lugar em que este se apoia. `race` está em cima de `racing`, `author` de `orbitarium`: o de baixo continua em 1 e a pose dele já veio aplicada.
- **`shot(layout, view)`**: chamado todo quadro, então pode depender de molas. Dois jeitos em `shots.ts`: `shotOf(stance, layout)` (direção, ponto e caixa em volta) e `fitShot(pontos, az, el, retângulo, layout)`, exato: a câmera mais perto em que todos os pontos cabem no retângulo da página. `windowOf(layout)` é o que a página deixou livre.
- **Na saída**: a página já mede o texto do próximo lugar. O que depende de `kit.layout` e ainda aparece indo embora guarda a sua medida (`measure` em `race.ts`), senão pula de tamanho num quadro só.
- **`pose`**: muda as peças de todos, sempre por mistura: `pose.x = mix(pose.x, alvo, part(amount, .2, .8))`. `part` é o pedaço da viagem em que aquela peça anda. Em 1 tem que dar exatamente a pose do lugar; em 0, nada.
- **`arrange`**: põe as peças do lugar (as de `root` e `front`), com a pose e a câmera deste quadro prontas.
- **`root`** fica entre as outras peças; **`front`** é o que está na mão, na frente da câmera: desenhado por último e nunca desfocado.
- **`blur(amount)`**: desfoca tudo menos `front`, de 0 a 1. Já é barato: a cena vai pequena para uma textura. Com 1, o quadro inteiro custa metade do da abertura.
- **`update(view, before)`**: a página mudou; `before` nulo é quem acabou de chegar. **`leave`**: foi embora, mas ainda aparece por um segundo.
- **`prepare`**: baixa e monta o que precisa pra abrir bem. Roda sozinho, depois da entrada, um lugar por vez. Não pôr ali o que só se vê depois de um clique.
- Molas: `const s = kit.spring(0, 7)`; mude `s.target`, leia `s.x`. O estúdio anda, para e respeita movimento reduzido. Só use `step` pro que mola não faz, e devolva `true` só enquanto andar: parado de verdade, zero quadro novo.

## Pose

`pose.ts`: globo (`lean`, `globe`, `tilt`, `hop`, `axis`, `cup`, `peel`), manivela, gaveta e anéis. Anéis: `ringLean` do conjunto e, em cada um, `height`, `grow` (abre sem alargar), `stand` (0 deitada, 1 de pé, em onda da esquerda pra direita), `tall` (altura da foto de pé), `fan` (espaço das fotos da frente; as de trás se apertam, como cartas na mão), `elected` (a fileira escolhida: a foto da frente avança), `lifts` (fotos que a mão levanta) e `gone` (a foto que saiu do anel). Na arquibancada cada degrau avança 0,1 sobre o de cima e as fotos ficam quase a prumo, pra nenhuma ficar na sombra do degrau de cima; em janela pequena, os anéis de antes da 1ª fileira deitam dentro dela, no mesmo plano, como na abertura. `ringTurn` vira o conjunto: pra que lado olha a foto da frente. `arc` diz entre que ângulos as fotos ficam de pé; `whole` tira o recorte fechado.
Onde está uma foto, na CPU: `writePhoto(pose, anel, foto, frame)` em `rings.ts` (meio, direita, cima, fora, tamanho). O shader faz a mesma conta em `glsl/rings.ts` e `glsl/prints.ts`; mudou um, muda o outro.
Campo novo: `Pose`, `createPose`, `rest` (o valor da abertura) e `model.pose`, que move a peça **e** conta à luz.

## Luz

Sem mapa de sombra: cada ponto pergunta a cada peça quanto da lâmpada ela tapa. São dois conjuntos de shaders: o da abertura e o completo (`#ifdef FULL`). O estúdio troca sozinho quando outro lugar aparece. **Código novo de shader vai sempre dentro de `#ifdef FULL`.**

Fazer uma peça jogar sombra:
- **Papel, cópia, folha:** nada a fazer. `kit.paper()` já joga a dela e a de contato, em tudo; `plate.strength` de 0 a 1. Papel segurado na frente da câmera leva `plate.near = true`: ali ele só faz sombra nos papéis ao lado, não na mesa. `plate.modelOnly = true` é a sombra que cai só na maquete (a da cópia aberta na arquibancada): na mesa ela seria uma caixa escura embaixo das palavras. Até 8 papéis por pedaço do chão; o total vem de `PLATES`.
- **Aro da coluna:** `pose.cup`. **Anéis de Saturno:** `kit.light.uVeilAt` (centro e quanto), `uVeilAxis`, `uVeilSize` (raios das duas metades), `uVeilCut` (onde uma vira a outra, na comparação), `uVeil` (textura de 256 × 1, vermelho = quanto tapa, verde = a outra metade, com mipmaps). Some com `uVeilAt.w = 0`.
- **Peça nova de outra forma:** função `algoLight(p, ray)` em `glsl/extras.ts`, multiplicada em `extraLight`, com saída rápida quando não está ali.

## Material

- **Papel** (`paper.ts`): `size(largura, altura, margem)`, `picture(textura, recorte)`, `next(...)` com `uTurn` de uma pra outra, `uBend`, `uBlur`, `uGloss`, `uGrip`, `uAppear`. `uNear` em 1 pro que está na mão, perto da câmera: ali a lâmpada vale como sol. A face olha pro z do mesh. `cover(proporção, proporção)` dá o recorte que preenche.
- **Tinta e metal:** `kit.materials.paint(COATS.metal)` com `kit.materials.mesh(geometria, pele)`.
- **Shader próprio:** `kit.materials.surface({ vertex: PLACE, fragment, uniforms, transparent, thin })`, começando por `${LIGHT}${SEEN}` e terminando em `develop(cor)`. Uniform novo do globo: no objeto `paper` de `model.ts`.
- Cor só de foto e planeta. Fora isso, tinta, creme e metal preto.

## Mão

- `pick(eye, ray, offer)`: ofereça as peças do lugar com a distância; a mais perto ganha. `hitPaper(mesh, w, h, eye, ray)` serve pra qualquer papel. Tipo novo de alvo: `Target` em `types.ts`.
- `click(target)`: sem ele o clique não faz nada; `leads(kit, target)` leva globo, anel e gaveta aos seus lugares.
- `grab(target, x, y)`: devolva `{ piece, move, drop }` pra segurar algo do seu jeito, ou `null` pro jeito normal (globo, anéis, manivela, luz).
- O que a mão escolhe vira escolha da página por `kit.emit(evento)` → `state/studioEvents.ts` → `store`. O módulo nunca muda o `store`.

## Página

- O motor diz onde tudo está em `Frame`, um objeto só, reescrito a cada quadro: `prints` (cópia aberta e a comparada), `sheets`, `older`, `rows`, `front`, `globe`, `wedge`, `spin`, `light.shadow`, e `there` (quanto cada lugar está ali). Campo novo: `types.ts` e `createFrame` em `report.ts`; escreva em `write`. `writeSlab(camera, mesh, w, h, there, saída)` acha meio, tamanho e giro de um papel.
- Em `ui/lay.ts`: `useFrame(frame => ...)` segue os quadros (escreva em refs, nunca em estado) e `lay(elemento, slab)` põe HTML em cima de um papel, no mesmo lugar e giro.
- O texto do lugar é a coluna (`columnRef`). O que mais precisar ficar livre leva `data-covers="top|bottom|left|right"`, e o enquadramento se ajusta.
- Controles de teclado das peças: `ui/Handles.tsx`; ponha na página os que o lugar usa.
- Textos: `src/i18n/<lugar>.ts`, PT e EN no mesmo arquivo. O que é de todos continua em `pt.ts` e `en.ts`.

## O globo e o planeta aberto

- `places/planet.ts`: o papel do planeta (`glsl/planet.ts`), a forma achatada, onde ele encosta no aro e as duas nervuras, a que varre e a do meio. `places/saturn.ts`: os anéis. `places/frame.ts`: o enquadramento dos dois lugares; em janela em pé o quadro desce até o anel da frente, porque o texto precisa de mesa livre.
- O que está à esquerda de `uPeel` (ângulo na vista da câmera, `peelAngle` em `glsl/light.ts`) é planeta; à direita ainda são gomos. `pose.peel` de 0 a 1 move isso.
- Trocar de astro ou de autor: `lay` em `author.ts` só põe o mapa novo quando ele já está na placa; aí a nervura passa. Pedido no meio de uma troca espera a vez.
- `uBallIn` leva do estúdio para onde o globo é uma bola perfeita: a sombra e a forma saem dele. Fora do autor aberto é a identidade.
- `public/globe/earth-4096.webp` é o papel do globo com o dobro da definição, só no Orbitarium e só em tela grande. Mudou um mapa da Terra, refazer (comentário em `scripts/globe.mjs`).

## Imagens

`kit.pictures.load(src, textura => ..., { sharp, around })`: baixa uma vez, tenta de novo, com mipmaps. `kit.show(uniform)` traz de 0 a 1 em vez de estalar. Confira no retorno se a imagem ainda é a pedida. Imagem grande que saiu de cena: `kit.pictures.release(src)`. Endereços em `data/assets.ts`.

## Conferir

Roteiros em `/tmp/claude-0/s/828563260207/scratchpad/gar/ground` (copie pra sua pasta; mude porta e `cacheDir`; GLSL mudou, reinicie o servidor): `voltas.cjs` (todos os lugares, ida, volta e viagem cortada; erros, NaN e se o desenho para), `mao.cjs` (mão e teclado), `meio.cjs` (fotos do meio das viagens), `links.cjs` (nenhum shader compilado depois da espera), `perf.cjs` (ms por quadro), `diff.py` com `OLD=1` no `serve.sh` (abertura contra a aprovada: tem que dar 0).
Custo hoje, mesma janela, abertura = 1: corrida 1,3; jogo 0,5; Orbitarium 0,9; autor 1,2; pedidos 1,25; arquivo 0,75. Teto: 1,5.

## Pontas abertas

- **Corrida e jogo aberto:** prontos. Medidas da arquibancada em `places/racing.ts` (`ALL` para 7 fileiras, `FEW` para 3), a pilha de cópias em `studio/deck.ts`, as fotos grandes das fileiras em `studio/fine.ts`.
- **Pedidos:** a folha de trás fica toda na sombra da outra. **Arquivo:** nomes, títulos dos grupos e a cópia escolhida vindo pra perto.
- **Sala parada:** ninguém desenha ainda; o `Frame` já sai certo sem placa de vídeo.

## Papel, tinta e faixas (Pedidos e Arquivo)

- **`Layout.column`**: a caixa do texto do lugar. Em Pedidos ela está vazia no HTML e diz onde a folha fica; o estúdio segura o papel exatamente ali.
- **`standOf(shot, tamanho)`** em `shots.ts`: onde fica a câmera de um enquadramento, sem depender de onde ela está agora. O que um lugar segura na frente da câmera se posiciona por ela: na ida e na volta o papel não anda junto com a viagem.
- **Tinta em papel que se mexe**: `Slab.corners` são os quatro cantos vistos; `layOn(elemento, slab, largura, altura)` deita o HTML neles, com perspectiva, no tamanho que ele tem em repouso. `around(slab)` é o `clip-path` da página sem o que aquele papel cobre: o texto de baixo some por baixo do de cima. Quem escreve num papel fica montado até o `there` do lugar chegar a 0 (`ui/prompts/Sheets.tsx`, `ui/archive/Prints.tsx`, em `App.tsx`).
- **`uBright`** no papel: 1,36 para o que fica deitado na mesa. **`kit.light.uPlateSoft`**: 1 é a sombra da lâmpada; o Arquivo usa 5 e devolve a 1 ao sair.
- **`studio/places/table.ts`**: a conta das cópias na mesa, em px. Os dois grupos juntos quando cabem com 84 px por papel; senão, lado a lado, e a mesa corre (`Studio.slide`, `Frame.pitch` e `part`). Quem não tem imagem é uma tira de papel só com o nome, depois das fotos (`olderRuns` já vem nessa ordem); as tiras entram duas a duas no buraco da última fileira.
- **`uCream` é de cada papel**: mudar o creme de um não muda o dos outros. Papel por cima de papel na mão (`papersInFront`): `x` é o sol que passa, `y` o vão junto da borda, que escurece um pouco mesmo do lado da luz. É o que separa duas folhas da mesma cor.
- **Coluna**: começa em `--left` + 0,34 u, no prumo das palavras da abertura; o nome grande recua 0,03 em.
- **Faixas**: `ui/Navigation.tsx` está sempre montada (no início, escondida). `--line` é o meio da linha do alto e `--strip` a altura da faixa do pé, em `navigation.css`. `ui/useTag.ts` é a plaquinha que desliza atrás de um item.
- **Sala parada**: os papéis já saem em HTML, com o fundo creme (`.is-flat`). A foto de fundo desses dois lugares tem que ser tirada sem os papéis.
