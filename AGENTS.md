# AGENTS.md

Instruções para qualquer agente (Claude Code, Codex, Cursor…) que mexa neste repo. Leia inteiro antes da primeira edição.

## O que é

Site para navegar pelos projetos do arquivo **Frontier Models** (`bielxdh3/Frontiers-Models`): os 7 jogos de corrida e os 6 sistemas solares que modelos de IA fizeram a partir de dois pedidos, mais as execuções antigas. As quantidades vêm dos dados.

O visitante está dentro de um planetário. No meio, uma maquete é o projetor: um globo de 6 gomos (um por autor do Orbitarium) e 7 anéis (um por jogo). O que ele gira muda o que aparece na cúpula: um planeta em cima, 7 fileiras de fotos da volta no horizonte.

**O contrato é `_spec/spec-v5.md`.** Ele vale sobre este arquivo. Enquadramento e movimento vieram de `_spec/esqueleto-cupula/`; a entrada, de `_spec/entrada/`. As specs v1 a v4 e a pasta `design/` são do site antigo, só histórico.

## Regras que não se quebram

1. **Nada de ranking.** Nenhuma nota, posição, pódio, vencedor ou "melhor", na tela, no código ou nos dados. Nunca mostrar FPS, contagem de testes nem `reported_verification`. Ordem de exibição = `current_arena` do `RUNS.json`.
2. **Nunca escrever no repo de benchmarks.** O sync só lê com `git show`.
3. **Link de código** sempre para a cópia arquivada, no commit de `archive.json`, nunca para o repo de origem do modelo.
4. **Não inventar.** O pedido exato dos Orbitariums atuais não está confirmado no arquivo: dizer "da geração do V2", nunca "recebeu o V2".
5. **PT e EN completos.** Todo texto da tela vive em `src/i18n/pt.ts` e `en.ts` (o tipo de `en` é o de `pt`, então texto faltando não compila). Os trechos dos pedidos vivem em `src/data/prompts.ts` e o inglês deles é o texto exato do original.
6. **Tudo por teclado e por botão.** O que a mão faz na maquete também existe em HTML. Alvo de 44 px, foco visível.
7. Nenhum arquivo passa de 500 linhas. Código, nomes e comentários em inglês; comentário só quando o motivo não é óbvio.
8. Sem travessão nos textos do site. Nada abaixo de 13 px; texto corrido a partir de 16 px.

## Onde fica cada coisa

| Pasta | O que é |
|---|---|
| `src/entry/` | A chapa de metal e a entrada. `plate.ts`, `plate.css` e `readable.ts` são escritos dentro do `index.html` pelo plugin do `vite.config.ts`: aparecem antes de qualquer script. No build, o plugin `first-paint` põe também a folha de estilo dentro do `index.html` |
| `src/state/` | Lugar e escolhas (`store.ts`), ligados à URL (`routes.ts`), e o som da volta. Girar os anéis com o som tocando leva o som junto (evento `seek`) |
| `src/dome/` | O motor, sem React. Recebe estado e tamanhos, devolve eventos e posições. Nunca escreve texto na tela |
| `src/ui/` | O HTML por cima. `room.ts` é a porta para o motor, `useStage.ts` mede a página e recebe de volta onde cada bloco vai |
| `src/data/` | `archive.json` e `tracks.json` (gerados) e as funções que os leem |
| `src/styles/` | CSS puro. Cores e medidas em `:root`, em `base.css` |
| `public/` | Imagens e sons gerados, versionados: o deploy não tem o repo de benchmarks |

### O caminho de uma escolha

1. Clique num botão ou gesto no canvas (`dome/input.ts` → evento → `state/domeEvents.ts`) chama uma função do `store.ts`.
2. O store muda, escreve a URL e avisa o React.
3. Depois de cada render, `useStage` mede título, faixa de ações e console e chama `dome.update(estado, medidas)`.
4. O motor escolhe o enquadramento (`dome/framing.ts`, tudo descrito em pixels da tela) e devolve a âncora do bloco daquele lugar.
5. A cada quadro o motor chama quem segue `room.follow`: etiquetas, traçado, dica e controles de teclado se posicionam por ref, sem render.

O three.js fica num pedaço separado (`dome/stage.ts`), baixado durante a chapa. Nada em `src/ui` pode importar arquivo que importe `three`.

### Sala parada e movimento reduzido

- Sem placa de vídeo, sem WebGL2 ou com o contexto perdido, `StillRoom.tsx` entra no lugar do canvas: a foto da sala e as mesmas fileiras e planeta em `<img>`. O resto da página é o mesmo.
- As fotos da sala são o quadro final da entrada com a luz acesa e nada projetado: `public/room-1440.webp` (janela de 1950 × 900) e `public/room-390.webp` (792 × 1040, para janela em pé). O tamanho importa: `ui/roomPhoto.ts` calcula por ele o recorte da maquete, que fica na frente das fileiras. Mudou a câmera do início ou a luz, refazer as duas.
- O motor continua dando as posições nesse modo, já assentadas: nada viaja, nenhum quadro novo com a sala parada.
- `prefers-reduced-motion`: o 3D continua, sem descida, sem ociosidade e sem viagem de câmera.
- `?3d` no endereço, antes do `#` (`/?3d#/corrida`), força o 3D em navegador sem placa, para tirar prints. Sem ele, navegador headless mostra a sala parada.
- A entrada toca uma vez por sessão. Para pular: link direto para um lugar, ou `sessionStorage['fm-entry'] = '1'`.

### Celular deitado

Janela com menos de 500 px de altura e de 600 a 1095 de largura: `.foot` (ações, aviso e console) vira uma coluna de `--side` à direita e o palco fica com o resto. O motor não sabe disso: `useStage` mede a largura do canvas e diz que console e ações têm altura 0. As consultas `@media` de tela estreita incluem esse caso.

### O planeta que gira

Com um autor aberto, arrastar o planeta gira o planeta (gestos na spec, item 5.1; contas e arquivos em `_spec/giro-do-planeta.md`). Parado é a foto do projeto; na mão vira um globo, desenhado no mesmo plano da foto:

- `dome/spin.ts`: ângulos, atrito, limite, setas e o aceno da primeira vez. `core.spin` é lido por todos.
- `dome/planet.ts`: qual planeta está na cúpula, o círculo da troca, quando pedir e quando soltar os mapas.
- `dome/model.ts`: arquivos de cada planeta e números para o sombreador. `dome/planetShader.ts`: a esfera, a luz e os anéis.
- `data/planetPoses.json` (gerado) diz a pose de cada foto. Astro sem entrada ali mostra só a foto e não gira.

Os nomes `uTo`, `uToScale` e `uLight` do material do planeta são lidos de fora: não trocar.

### O chão

O dono escolheu água e pistas (spec, item 2; fonte em `_spec/entrada/chao-agua-pistas.js`). `src/dome/water.ts` é a peça, com o sombreador em `waterShaders.ts`; `circuits.ts` diz onde cada circuito fica em cada formato de janela. O desenho só continua enquanto algo se mexe: o giro lento começa 8 s depois do último toque, vai a 30 quadros por segundo e para numa foto depois de uma volta (2 min).

### A luz

Regra em `_spec/spec-v5.md`, item 4: só brilha o que é fonte de luz. `src/dome/glow.ts` desenha a sala de novo, pequena e só com as fontes (`onlySources`, em `stage.ts`), espalha e soma por cima. Fonte nova no sombreador usa `uSource` para se desenhar mais grossa e mais forte nessa passagem. `src/dome/halo.ts` é a luz em volta do planeta e lê a foto pelos uniforms `uTo`, `uToScale` e `uLight` de `planet.ts`. O neon do traçado é CSS, em `track.css`. Mudou a luz, refazer as fotos da sala e o `og.jpg`.

## Como adicionar um projeto novo

1. Atualizar o clone do repo de benchmarks e rodar o sync no commit novo (comandos no `README.md`). Trocar o `DEFAULT_COMMIT` em `scripts/sync.mjs`.
2. Racing: o sync gera cenas, folha da volta, traçado e som. Gravação muito mais longa que a volta (modelo gravado em máquina lenta) vira uma volta montada com trechos dela (`scripts/lib/sound.mjs`). Se um print tiver contador de FPS gravado, acrescentar a caixa em `OVERLAYS`, no mesmo script.
3. Orbitarium: dizer em `scripts/lib/planetProjects.mjs` como chegar a cada astro dentro do projeto novo e rodar `scripts/planet-maps.mjs` com a pasta do build dele. Depois escolher a fatia dele na tabela de `scripts/globe.mjs` e rodar.
4. A quantidade de anéis, gomos, fileiras e lugares do arquivo sai dos dados. Conferir a legibilidade: 7 anéis e 6 gomos foram o que se testou.
5. Se mudou o pedido atual, atualizar o trecho em `src/data/prompts.ts`. Se há pedido com cena nova, dar nome a ela em `src/data/scenes.ts`.

## Antes de entregar

- `npm run build` e `npm run lint` limpos.
- Prints dos 7 lugares em 375, 390, 768, 1024, 1440 e 1920 de largura, em 1366 × 640 e em 844 × 390, com `?3d` e sem.
- Voltar e avançar do navegador, `Esc`, teclado inteiro, PT e EN.
- Commit em inglês com prefixo `added:`, `updated:`, `fixed:` ou `deleted:`.
