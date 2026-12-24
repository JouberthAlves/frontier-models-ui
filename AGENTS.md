# AGENTS.md

Para qualquer agente ou pessoa que mexa neste repo. Leia inteiro antes da primeira edição.

## O que é

Site para navegar pelos projetos do arquivo **Frontier Models** (`bielxdh3/Frontiers-Models`): os jogos de corrida e os Sistemas Solares ("Orbitarium") que modelos de IA fizeram a partir de dois pedidos, mais as execuções antigas. As quantidades vêm dos dados.

É uma foto de produto em que dá pra mexer: em cima de uma mesa laranja, sob uma luz só, está uma maquete com um globo (um gomo por autor do Orbitarium), anéis de fotos (um por jogo), base com gaveta e manivela. O site não rola: cada item do menu leva a câmera a uma parte da maquete.

| Leia | Quando |
|---|---|
| [`_spec/spec-v6.md`](_spec/spec-v6.md) | Sempre. É o contrato do desenho: cor, letra, luz, movimento, o que cada tela mostra. Vale sobre este arquivo |
| [`_spec/lugares.md`](_spec/lugares.md) | Antes de mexer em `src/studio` ou criar uma tela. É o guia do motor |
| `_spec/antigas/`, `design/` | Nunca como regra. São versões que o dono descartou |

A abertura foi aprovada pelo dono e é a régua das outras telas: mesma mesa, mesma luz, mesmo acabamento. Ou é objeto na mesa, com luz e sombra de verdade, ou é tinta direto no laranja. Nada de painel, cartão flutuante, brilho, vidro fosco ou borda.

## Regras que não se quebram

1. **Nada de ranking.** Nenhuma nota, posição, pódio, vencedor ou "melhor", na tela, no código ou nos dados. Nunca mostrar FPS, contagem de testes nem `reported_verification`. Ordem de exibição = `current_arena` do `RUNS.json`.
2. **Nunca escrever no repo de benchmarks.** O sync só lê, com `git show` e `git ls-tree`.
3. **Link de código** sempre para a cópia arquivada, no commit de `archive.json`, nunca para o repo de origem do modelo.
4. **Não inventar o pedido.** Quem recebeu o quê sai do campo `prompt` do `RUNS.json`. Quatro Orbitariums atuais receberam o V3. Sobre os outros o arquivo só diz que são anteriores ao V3 e que o pedido não está confirmado: escrever isso, nunca "recebeu o V2" nem "da geração do V2".
5. **PT e EN completos.** Todo texto da tela vive em `src/i18n` (o tipo do inglês é o do português: faltou texto, não compila). Os trechos dos pedidos vivem em `src/data/prompts.ts`, e o inglês deles é o texto exato do original.
6. **Tudo por teclado e por botão.** O que a mão faz na maquete também existe em HTML. Alvo de 44 px, foco visível.
7. Nenhum arquivo de código passa de 500 linhas. Código, nomes e comentários em inglês; comentário só quando o motivo não é óbvio. Na mesma pasta, dois nomes nunca diferem só em maiúscula (`Room.tsx` e `room.ts`): no Windows e no macOS o import pega o errado. O `npm run lint` para se houver um par.
8. Sem travessão nos textos do site. Nada abaixo de 14 px; texto corrido a partir de 16 px.
9. Cor própria só em três coisas: tinta `#181918`, creme `#eee8df` e vermelho `#b3261a` (pega da manivela e ponto do traçado). O resto da cor vem das fotos e dos planetas.
10. A página nunca rola, e nada passa da largura da janela de 375 a 1920 px.

## Onde fica cada coisa

| Pasta | O que é |
|---|---|
| `src/entry/` | O que existe antes da página. `plate` e `readable` (a mesa na sombra e a lista de projetos sem JavaScript) e `head.ts` (título, descrição e imagem para buscadores e conversas) são escritos no HTML por `vite.config.ts`, que no build também gera a mesma página em inglês em `/en/`. `entry.ts` é a animação de abertura |
| `src/state/` | Lugar e escolhas (`store.ts`), ligados ao endereço (`routes.ts`); os eventos do motor (`studioEvents.ts`); o som da volta (`lapSound.ts`); o guia (`guide.ts`); com ou sem placa de vídeo (`version.ts`) |
| `src/studio/` | O motor 3D, sem React. Recebe estado e medidas, devolve eventos e posições. Nunca escreve texto na tela |
| `src/ui/` | O HTML por cima: `places/` (uma página por lugar), `stage.ts` (a única porta para o motor), `useStage.ts` (mede a página), `lay.ts` (põe HTML em cima de uma peça), `Handles.tsx` (as peças pelo teclado), `Guide.tsx` e `guide/` (as dicas, só para quem disse sim), `still/` (a versão com fotos) |
| `src/data/` | `archive.json`, `tracks.json` e `planetPoses.json` (gerados), e as funções que os leem. Endereços de imagem e som em `assets.ts`, sempre por `fileAt` (`address.ts`): o build põe neles uma soma do que há em cada pasta de `public`, e por isso o navegador pode guardar tudo por um ano (`vercel.json`) |
| `src/i18n/` | Os textos: um arquivo por lugar, com PT e EN juntos; o que é de todos em `pt.ts` e `en.ts` |
| `src/styles/` | CSS puro. Cores e medidas em `:root`, em `base.css`; `1 u` é um centésimo da largura da composição 16:9 |
| `src/lib/` | Conta, imagens, conexão, placa de vídeo, movimento reduzido |
| `scripts/` | Tudo o que gera `src/data` e `public`. Cada arquivo diz no topo o que faz e como se usa |
| `public/` | Imagens e sons gerados, versionados: o deploy não tem o repo de benchmarks |

A página não carrega `three`: de `src/studio`, `src/ui` importa só tipos e arquivos que também não o importam (`frame.ts`, `input.ts`, `places/table.ts`…). O motor entra por `entry/studioCode.ts`, e só para quem vai ver o 3D.

### O caminho de uma escolha

1. Um clique no HTML chama uma função do `store.ts`. Um gesto na maquete vira evento (`studio/input.ts`) e chega à mesma função por `state/studioEvents.ts`.
2. O store muda, escreve o endereço e avisa o React.
3. Depois de cada render, `useStage` mede o que o texto deixou livre e chama `studio.update(estado, medidas)`.
4. O motor leva a câmera, move as peças e, a cada quadro, reescreve um objeto só, o `Frame`: onde está cada coisa na tela.
5. Quem precisa ficar em cima de uma peça segue o `Frame` com `useFrame` e escreve em refs. Nenhum quadro passa por render do React.

### Os arquivos de um lugar

| | Motor | Página | Texto |
|---|---|---|---|
| Corrida | `studio/places/racing.ts` | `ui/places/Racing.tsx`, `styles/places/racing.css` | `i18n/racing.ts` |

O mesmo vale para `race` (jogo aberto), `orbitarium`, `author` (Orbitarium aberto), `prompts` e `archive`. Na abertura (`home`) o estilo está em `styles/home.css` e o texto em `pt.ts` e `en.ts`. Os lugares são registrados em `studio/places/index.ts` e `ui/places/index.ts`; os nomes, em `Place` (`state/store.ts`); o endereço, em `state/routes.ts`. Como se escreve um: `_spec/lugares.md`.

### A luz

Sem mapa de sombra e sem luz assada. Cada ponto da cena calcula quanto da lâmpada cada peça tapa (`studio/glsl/light.ts`; papéis, aro e anéis de Saturno em `extras.ts`). Por isso as medidas das peças moram num lugar só, `studio/measures.ts`: a peça e a sombra leem o mesmo número. A posição e a força da lâmpada estão em `studio/lamp.ts`.

### Sem placa de vídeo

Sem GPU, sem WebGL2 ou com o contexto perdido, `state/version.ts` escolhe a versão com fotos. A página é a mesma; no lugar do motor entra `ui/still/engine.ts`, que cumpre as mesmas promessas (`Studio`, em `studio/types.ts`), e `ui/still/Room.tsx` mostra as fotos de `public/still`. Quem está nela não baixa o three.js, e quem tem placa não baixa as fotos.

As fotos saem do próprio motor, por `scripts/still.mjs`. Mudou a luz, uma peça, uma câmera ou a lista de projetos, refazer. O script abre o motor trocando trechos do código (`scripts/lib/stillStudio.mjs`): se um trecho mudou de lugar, ele para e diz qual.

Uma linha no pé (`ui/Notice.tsx`) avisa que são fotos. Com `prefers-reduced-motion` o 3D continua, sem viagem de câmera nem giro sozinho, e a mesma linha diz isso.

## Rodar e conferir sem placa de vídeo

- `?3d` no endereço, antes do `#` (`/?3d#/corrida`), força o 3D em navegador sem placa. Sem ele, navegador headless mostra a versão com fotos.
- A entrada toca uma vez por sessão. Para pular: link direto para um lugar, ou `sessionStorage['fm-entry'] = '1'`.
- Mexeu em `src/studio/glsl`, reinicie o servidor antes de olhar.
- Os scripts que abrem navegador usam o Playwright, que não está no `package.json`: ver o `README.md`.

## Como entra uma execução nova

Comandos completos no topo de cada script. Sempre nesta ordem, porque um passo lê o que o outro escreveu.

1. **Sync.** Atualizar o clone do repo de benchmarks e rodar `npm run sync -- --commit <sha>`. Trocar o `DEFAULT_COMMIT` de `scripts/sync.mjs` pelo mesmo commit: é ele que diz de onde vieram os dados do site, e nenhum documento repete o número. O sync apaga as fotos de volta de quem saiu da lista atual.
2. **Corrida nova: prints do jogo.** O sync já deixa as fotos do arquivo, menores. Para as boas, escrever `scripts/shots/<id>.mjs` (como pôr o carro em cada ponto da volta), rodar com uma cópia da pasta do jogo e publicar com `scripts/shots/publish.mjs <id> --masters <pasta> --cover <imagem>`. Com esse arquivo ali, o próximo sync não troca mais as fotos dela. A capa é a foto dentro do traçado; o recorte se ajusta em `ui/track/photo.ts`.
3. **Corrida nova: conferir.** O traçado (cada modelo inventou o seu formato de `track.json`: `scripts/lib/track.mjs`), as cenas fixas e o som. O nome de cada cena em `src/data/scenes.ts` tem que valer para a foto de todos os jogos; cena sem nada para ver vai em `BLANK`. Nenhum print pode mostrar FPS.
4. **Orbitarium novo: mapas dos astros.** Dizer em `scripts/lib/planetProjects.mjs` (WebGPU) ou `planetProjectsGl.mjs` (WebGL) como chegar a cada astro (no WebGPU, também a curva de cor, em `planetTone.mjs`) e rodar `scripts/planet-maps.mjs <id> <pasta do build>`. Num projeto WebGL a pose de cada astro entra antes, à mão, em `planetPoses.json`. A lista `LARGE` diz quais astros ganham mapa de 4096. Mapa que a luz da mesa apaga ou estoura se corrige em `INK`, em `src/data/poses.ts`.
5. **Papel do globo.** Escolher o pedaço da Terra do autor novo em `CHOSEN`, em `scripts/globe.mjs`. Rodar o script duas vezes: sem opção e com `--large <pasta>`, a pasta dos mapas grandes que o `planet-maps.mjs --large <pasta>` guardou.
6. **Autor da frente.** Os três gomos da frente da abertura foram escolhidos pelo desenho: vizinhos bem diferentes. Mudou a lista de autores, conferir `FRONT_AUTHOR` em `studio/measures.ts`, e usar o mesmo em `facts.front`, em `scripts/still.mjs`.
7. **Quem saiu da lista atual** vai para o Arquivo. Corrida: escolher a cena que vira miniatura em `scripts/lib/thumbs.mjs`. Orbitarium: pôr à mão uma imagem quadrada em `public/thumbs/<id>.webp`. Depois, `npm run sync -- --only thumbs`. Apagar o que era dele em `public/covers`, `public/planets`, `public/still` e `planetPoses.json`.
8. **Pedido novo.** Trocar o trecho em `src/data/prompts.ts` (o inglês é o texto exato). Cena nova ganha nome em `src/data/scenes.ts`.
9. **Fotos e imagem de link.** Rodar `scripts/still.mjs` e `scripts/og.mjs`.
10. **Olhar.** Anéis, gomos, fileiras e textos se ajustam sozinhos à quantidade. O que foi testado é 7 jogos e 6 Orbitariums.

## Antes de entregar

- `npm run lint` (ESLint e tipos dos scripts) e `npm run build` (tipos do site e build) limpos.
- As duas varreduras de `scripts/audit`, nos lugares em que se mexeu. **Texto:** com `npm run preview` ligado, `node scripts/audit/text.mjs --quick --states '^archive' --lights start,left,rightlow` mede o contraste de cada linha sobre o que está mesmo atrás dela, e o que foi cortado, em 14 janelas (`--photos --notice` para a versão sem placa de vídeo). **Fotos:** `node scripts/audit/photos.mjs --only archive,hand` compara cada foto e cada planeta com o arquivo de onde veio, com a luz em cinco posições. As duas dizem no topo as opções, e exigem o Playwright.
- Os 7 lugares em 375, 390, 768, 1024, 1440 e 1920 de largura, em 1366 × 640 e em 844 × 390 (celular deitado), com `?3d` e sem.
- Voltar e avançar do navegador, `Esc`, teclado inteiro, PT e EN, `prefers-reduced-motion`.
- A abertura não muda sem o dono pedir. Mexeu em `studio/`, comparar com o print de antes.
- Commit em inglês, com prefixo `added:`, `updated:`, `fixed:` ou `deleted:`.
