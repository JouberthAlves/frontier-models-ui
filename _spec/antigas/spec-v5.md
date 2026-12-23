# Spec v5: Dentro da cúpula

Redesign completo, aprovado pelo dono em 2026-12-22. Substitui a v4 inteira (Pista e Céu).
Fonte de verdade do movimento e do enquadramento: o esqueleto aprovado, em
`_spec/antigas/esqueleto-cupula/` (`cupula.js`, `cupula.css`, `maquete.js`, `pista.js`, `pista.css`).
Ele já resolve câmera, faixa, arrasto, inércia, troca de autor, comparação, arquivo e celular.
**O trabalho é portar esse motor e trocar o cinza por matéria e imagem reais, não reinventar a composição.**

## 1. O que é

O visitante está dentro de um planetário. No meio, uma maquete de museu é o projetor: um globo
cortado em 6 gomos (um por autor do Orbitarium) e 7 anéis (um por jogo de corrida). O que ele gira
na mão muda o que aparece na cúpula: um planeta enorme em cima, 7 fileiras de fotos da volta no
horizonte. Emoção: vontade de mexer. Mistura: menu de videogame de corrida × planetário.

Nunca: ranking, nota, posição, pódio, "melhor", FPS, contagem de testes, `reported_verification`;
cara de desenho infantil; poltronas (vetadas pelo dono); neon, brilho por todo lado, degradê roxo ou
azul, letra mono de painel, rótulo em caixa alta espaçada, 01/02/03, engrenagem de latão.

Ordem dos jogos e autores = `current_arena`. Nada na tela diz ou sugere quem foi melhor.
Quando várias coisas acendem ou se desenham juntas, todas terminam juntas.

## 2. Entrada

1. **Chapa.** Tela inteira de metal escovado em círculo: é a cúpula vista de cima, por fora. Emendas =
   7 anéis e 6 cortes, medidos pela projeção da maquete que está embaixo. "Frontier Models" no meio,
   em Archivo condensada. A luz do metal dá uma volta e o nome vai de grafite a branco conforme as
   imagens chegam (progresso real, só cresce). Embaixo, "N de M imagens".
   A chapa é CSS e SVG: aparece antes do three.js e do React terminarem de carregar.
2. **Abre.** Uma fresta, depois os 6 gomos correm para fora (1 s). A maquete está encaixada no desenho.
3. **Desce.** A câmera sobe um pouco, mostra a sala e desce até o lugar do visitante (2,9 s). A luz do dia
   que entrou pelo teto vai ficando para trás: a sala chega quase escura. O nome vai para o canto.
4. **Acende.** A câmera para, 0,2 s de escuro, e a luz liga (1,7 s): projetor, chão, fileiras de baixo
   para cima, planeta por último. **O site já responde a partir da parada**, não do fim da luz.

- Um toque, clique ou tecla pula para o estado aceso. Quem já viu na sessão (`sessionStorage`) ou chega
  por link direto a um projeto vê a chapa só enquanto carrega e um fade curto.
- Só entra na conta o que a primeira tela usa: folhas das 7 voltas, 6 Terras, fontes. O resto baixa
  depois, em segundo plano, e as cenas de 1600 px e o som só quando a pessoa abre.
- Arquivo que falha conta como chegado depois de 1 nova tentativa: a chapa nunca prende o visitante.
  Teto de 12 s: passou disso, abre com o que tem e o resto entra em fade.
- Referência rodando: `_spec/antigas/entrada/` (chapa, tempos e luzes).

**Chão: água e pistas** (escolha do dono). Um espelho d'água escuro que reflete a sala, com os 7 circuitos reais em luz
fina na superfície e um ponto laranja por circuito, preso ao anel do jogo dele. Fonte: `_spec/antigas/entrada/chao-agua-pistas.js`.
Entra pelo encaixe `cria(ctx) → { grupo, poe(estado), antes?(), tamanho?(w, h), toca?(x, z, clique) }`.
- Tocar na água faz onda; o circuito mais perto acende. Um clique num circuito aceso abre o jogo dele.
- Nos outros lugares do site a água continua lá e reflete o que estiver projetado. Com a sala parada, nenhum quadro novo:
  o respiro da água só anda enquanto algo já estiver se movendo ou por 8 s depois do último toque.
- Arquivo com a luz acesa: a água fica clara e calma, linhas apagadas.

**Uma sala só.** O esqueleto e a entrada usam proporções diferentes; vale a da entrada (`_spec/antigas/entrada/cena.js`):
maquete na origem, unidade = raio do globo, cúpula de raio 9,2 centrada na maquete, chão em y = -2,08, campo de visão 62°.
Lugar do visitante: câmera a 6,3 da maquete, 0,105 rad acima do horizonte, olhando para y = 0,72 (desktop); 8, 0,13 rad e
y = 0,95 (celular em pé). Do esqueleto vem a **conta**: as projeções
continuam descritas em pixels e jogadas na esfera por raio da câmera (`noDomo`, `curvaY`, `bacia`, `linhas`), agora
com a câmera fora do centro. Enquadramento:
- **Início** = o quadro final da entrada: maquete inteira no meio (perto de 45% da largura no desktop, a largura toda no
  celular), as 7 fileiras dando a volta atrás dela, planeta em cima, e o chão bem visível na frente e dos lados: é nele
  que a sala se reflete.
- **Outros lugares** = os do esqueleto (o que aparece, onde e com que tamanho), com a câmera indo e voltando na mesma sala.
  A maquete nunca cobre a foto aberta nem o texto.
- A descida da entrada termina exatamente no enquadramento do início, sem salto.

## 3. Lugares

Um só estado, na URL (`#/`, `#/corrida`, `#/corrida/<runId>`, `#/orbitarium`, `#/orbitarium/<runId>`,
`#/pedidos/<promptKey>`, `#/arquivo`), com voltar e avançar do navegador funcionando e título da aba
próprio. `Esc` volta um nível. Enquadramento de cada lugar: função `enquadra()` do esqueleto.

| Lugar | O que mostra | O que faz |
|---|---|---|
| Início | planeta do autor da vez, 7 fileiras, maquete | girar globo troca autor; girar anel corre a volta |
| Corrida | fileiras maiores; a pista do jogo eleito no alto, cheia com uma foto do jogo, as outras em linha fina; nome da pista, extensão, subida | apontar fileira ou anel elege; os 4 trechos pulam na volta |
| Jogo aberto | a fileira cresce e a foto da frente fica grande e nítida | Jogar, Código, O que foi pedido, Ouvir a volta, Cenas, Comparar com… |
| Orbitarium | planeta maior, lista de autores | girar troca; clicar abre |
| Autor aberto | planeta enorme; escolher Terra, Lua, Marte, Júpiter, Saturno | arrastar gira o planeta (item 5.1); Abrir, Código, O que foi pedido, Comparar com… (metade e metade) |
| Pedidos | trecho do pedido projetado em letra grande; original em inglês | palavras marcadas levam ao lugar (item 3.2); ler inteiro no GitHub |
| Arquivo | luz da sala acesa, todos os projetos, antigos menores, lugar vazio para os próximos | abrir, jogar ou ver código |

### 3.1 Jogo aberto
- A foto da frente troca da folha (480 px) para a **cena fixa** quando a pessoa entra em "Cenas": S1 a S15
  em 1600 px, com o nome da cena (`src/data/scenes.ts`), setas, teclado e arraste. S13 e S14 são noite,
  S15 é o cockpit: as três ficam num grupo "Noite e cockpit". Opus 5.5 (V3.4) não tem: mostrar
  "O pedido V3.4 não tinha noite nem cockpit.", sem espaço vazio nem culpa.
- **Ouvir a volta:** toca `public/audio/<runId>.mp3` (uma volta) e o anel, a fileira e o ponto na pista
  andam junto com o som, pela fração da volta. Só por clique, com pausar. Um som por vez; sair do jogo para.
- **Comparar com…**: a segunda fileira abre junto, no mesmo trecho; as **duas** pistas aparecem (a do jogo
  aberto cheia, a outra só em contorno tracejado; decidido na conferência final, o contorno grosso virava a linha principal). "Parar de comparar" fecha.

### 3.2 Pedidos
- Racing V4 e Orbitarium V2, com os trechos do esqueleto. Embaixo, sem inventar: quem recebeu qual pedido
  (`run.prompt`). Para os 6 Orbitariums o prompt exato não está confirmado no arquivo: dizer
  "da geração do V2", nunca "recebeu o V2".
- As versões antigas do Racing (V2.6 a V3.5) e a V3 do Orbitarium entram numa lista curta com linhas de
  texto e link. V3 do Orbitarium: "aprovado, ainda sem execução".
- Palavras com lugar no site (circuito de litoral, à noite, 5 adversários, Sistema Solar) são botões
  sublinhados: "circuito de litoral" leva à Corrida no trecho Orla, "à noite" abre a S13 de um jogo que
  tem noite, "Sistema Solar" leva ao Orbitarium.

## 4. Matéria e luz

| O que | Cor |
|---|---|
| Sala | #10161C no escuro, cúpula #2B3640; Arquivo aceso: cúpula #8E9BA3 |
| Luz do projetor | #F0DCB8 |
| Texto na cúpula | #F4F1EA; secundário no mínimo 4,5:1 sobre o pior fundo |
| Acento (ponto da volta, foco, item ativo) | #E8742A, menos de 5% da tela |
| Console | #141A1F, botão #242C33 |

Fonte: Archivo variável (largura 62 a 125), hospedada no próprio site em woff2 com o subconjunto latino (pacote `@fontsource-variable/archivo`, eixo de largura);
títulos em 78%, texto em 100%. Sem segunda fonte. Texto corrido a partir de 16 px, nada abaixo de 13 px.

Cada coisa na cena:
- **Gomos:** a Terra real de cada projeto, em projeção plana (mesma conta do `_spec/antigas/entrada/cena.js`), com
  aba escura fina entre gomos. O gomo eleito sai alguns milímetros do globo.
- **Anéis:** 40 fotos da volta por anel, da folha `public/laps/<runId>-{2400,1200}.webp` (5 × 8), numa
  bandeja de metal escuro. Uma malha por anel.
- **Faixa:** a mesma folha na projeção, com a conta de curvatura do esqueleto. Mistura aditiva (preto não
  acende). As fotos já estão alinhadas por trecho: 10 por trecho, 4 trechos.
- **Planeta:** `public/planets/<runId>/<corpo>-{1024,512}.webp`, disco centrado; Saturno com anéis em
  imagem de 1280 × 1068 (`saturn-{1280,640}.webp`), céu preto. Troca de autor por círculo que cresce (450 ms, do esqueleto).
  Com o autor aberto, a mão troca a foto por um globo de verdade: mapa da superfície × luz + brilho, tirados do próprio
  projeto. O mapa gira, a luz fica na tela. Contas e arquivos em `_spec/antigas/giro-do-planeta.md`.
- **Luz:** quente vinda do globo, mais um resto frio para a borda da maquete não sumir. Sem mapa de
  sombra, sem pós-processamento, sem bloom. Facho quase invisível (≤ .05).

**Luz que emite brilho** (pedido do dono depois de ver a primeira versão: "tá tudo muito opaco"). Vale para o que é fonte
de luz na sala, e só para isso: os circuitos na água (tubo âmbar), os pontos da volta (laranja-vermelho), a faixa azul no pé da
parede, os planetas projetados e o traçado da Corrida. Texto, botão e fundo não brilham; o sinal do menu aberto, sim, por ser
uma lampadinha. Receita, a mesma da coluna de luz do Off-Template e do feixe do UFO do Motionshelf: miolo quase branco, corpo na
cor, halo largo que soma com o que está atrás, e a luz caindo no que está em volta (água, parede, pedra). As fotos não podem
perder contraste, e a cor do halo nunca vira branco ou amarelo por excesso.

## 5. Controles e movimento

Controles do shadcn sobre Radix, com o CSS do projeto (o repo não usa Tailwind): Select em "Comparar com…",
ToggleGroup nos corpos, trechos, idiomas e pedidos, Slider acessível no globo e nos anéis (já no esqueleto),
Dialog não é usado. Nada de `<select>` cru.

| O que | Movimento |
|---|---|
| Botão | encolhe a .97 ao apertar, 100 ms |
| Select | abre com fade e escala .97 → 1, 140 ms |
| Toggle | fundo em fade, 120 ms |
| Foco | contorno entra em 100 ms |
| Troca de lugar | câmera 700 a 950 ms (esqueleto) |
| Globo e anéis | seguem a mão 1:1, inércia por mola crítica, encaixe na peça |
| Planeta do autor aberto | segue a mão 1:1 nos dois sentidos, inércia com atrito (item 5.1) |
| Ociosidade | 8 s parado: os anéis andam devagar, o globo troca a cada 7 s no início |

Mão no celular: arrastar na horizontal gira; a página não rola (tela única). Alvo mínimo 44 × 44 px (exceções: nomes das fileiras no desktop, que têm a altura da fileira, e palavras sublinhadas no meio do texto do pedido),
inclusive as fileiras fechadas (a área de toque passa da altura desenhada). `touch-action` só nas peças.

### 5.1 Girar o planeta aberto

Só no lugar "Autor aberto" e só com 3D. Fora dele, e na sala parada, nada muda.

| Gesto | O que acontece |
|---|---|
| Arrastar o planeta, ou a cúpula vazia em volta | gira o planeta, 1:1 no centro do disco: o ponto pego segue o dedo. Para os lados sem limite; para cima e para baixo até 65°, mais pesado nos últimos 15°. Nunca troca de autor |
| Soltar em movimento | continua com atrito `exp(-3 t)`, até 6 rad/s. Se a mão parou antes de soltar, fica onde está |
| Segurar um planeta que ainda gira | para |
| Toque ou clique sem arrastar | nada. Para sair: botão de voltar ou `Esc` |
| Arrastar o globo da maquete | troca de autor, como antes |
| Setas (alça invisível sobre o disco) | ← → giram 15°, ↑ ↓ inclinam 15°, `Home` volta à foto |

- Outro autor, outro astro ou sair do lugar começa de novo no 0. No círculo da troca o planeta antigo fica no ângulo dele.
- Comparando, as duas metades giram juntas, cada uma com o seu mapa e a sua pose.
- Parado no 0 aparece a foto, que é mais nítida. A mão troca para o globo em 0,2 s, com a foto já girando junto (senão
  apareceria tudo dobrado); de volta ao 0, a foto volta.
- O ar em volta do globo e o céu com estrelas não giram: continuam vindo da foto também com o globo à mostra, para nada saltar
  na troca. O céu que estava atrás dos anéis de Saturno é completado com a cor do que aparece logo fora deles.
- Arrastar antes de o mapa chegar conta: ele entra já no ângulo certo. Mapa que falha deixa a foto, sem aviso, e o arrasto não faz nada.
- Na primeira vez da sessão em que dá para girar, o planeta se mexe sozinho uma vez (10° e volta, 1,2 s).
- Movimento reduzido: sem inércia, sem o aceno, setas sem deslize.

## 6. Desempenho e sala sem 3D

- `src/dome/` é um pedaço separado do pacote, baixado durante a chapa. DPR até 1,5 no desktop e 1 no
  toque; 30 quadros no toque quando nada se move sob o dedo; sem quadro novo quando nada muda;
  pausa fora da aba. Vigia: 5 quadros acima de 120 ms baixam o DPR para 1; mais 5 vão para a sala parada.
- Mapas do planeta: pedidos com o autor aberto, 150 ms depois de o planeta parar de trocar, e só os do que está aberto; saem da
  placa ao fechar. Cada astro baixa de 60 a 560 KB no desktop. Na placa: mapa de 2048 × 1024, 11 MB com as versões menores (celular:
  1024 × 512, 3 MB); luz, menos de 1 MB; relevo, onde há, 6 MB; anéis, menos de 1 MB. Parado no 0 é a foto: mesmo custo de antes e
  nenhum quadro novo. Os cálculos do globo só rodam com ele à mostra.
- Textura só entra na placa durante a chapa (`renderer.initTexture`), para a descida não engasgar.
- `webglcontextlost` leva à sala parada; `restored` volta.
- **Sala parada** (sem placa, sem WebGL2, contexto perdido): foto da sala (desktop e celular) e o mesmo
  HTML por cima, com fileiras e planeta em `<img>`. Tudo que dá para fazer no 3D dá para fazer aqui com
  botão: trocar autor, jogo, trecho, corpo, cena, comparar. É a mesma árvore de componentes, não outra página.
- **Movimento reduzido:** 3D continua, sem descida, sem ociosidade, sem viagem de câmera: tudo troca em fade.
- Faixa de aviso discreta na base para os dois casos (o que muda, × que fecha na sessão, sem culpar o aparelho).

## 7. Textos

PT e EN completos, em `src/i18n/`. Partir dos textos do esqueleto. Voz: direta, curta, sem propaganda.
Links "Código" e "Pedido inteiro" sempre para o arquivo no commit de `archive.json`, nunca para o repo de
origem do modelo. "Jogar" e "Abrir" vão para o endereço ao vivo, em aba nova.

Conteúdo legível sem JavaScript no `index.html`: título, uma frase, e a lista dos 13 projetos com os links
(gerada no build a partir de `archive.json`), dentro de `<noscript>` e no HTML inicial sob a chapa.

## 8. Marca

- **Logo:** nome em duas linhas, Archivo 78%.
- **Favicon:** globo de 6 gomos com um anel, em SVG, legível a 16 px, em fundo escuro e claro.
- **og.jpg** 1200 × 630: a sala acesa com o nome, foto da cena de verdade.
- Título e descrição em PT e EN; `theme-color` #10161C.

## 9. Arquivos

Sai: `Hero`, `Racing`, `Orbitarium`, `OrbitMap`, `CompareBar`, `SceneViewer`, `SplitFlap`, `Loader`, `Nav`,
`SectionTitle`, `components/race`, `components/space`, `components/bits` sem uso, `CompareContext`, e as fontes
antigas. O que ficar sem uso no `package.json` sai também.

Entra: `src/dome/` (motor em TS, sem React), `src/ui/` (HTML por cima), `src/state/` (lugar e escolhas,
ligado à URL), `src/entry/` (chapa). O motor recebe estado e devolve eventos; nunca escreve texto na tela.
Nenhum arquivo passa de 500 linhas.

Dados: `npm run sync` já gera `archive.json`, `tracks.json`, `scenes`, `laps`, `audio`, `thumbs`.
`AGENTS.md` e `README.md` do repo passam a descrever a v5.

## 10. Pronto quando

1. Os 7 lugares, os 13 projetos atuais e os antigos abrem por mouse, toque e teclado, em PT e EN.
2. Sem rolagem lateral e sem texto cortado em 375, 390, 768, 1024, 1440 e 1920, e em janela baixa (1366 × 640).
3. Voltar e avançar do navegador funcionam; link direto abre no lugar certo.
4. Sem erro no console, sem 404, sem quadro novo com a sala parada.
5. Sala parada e movimento reduzido completos.
6. Primeira tela: chapa pintada em até 1 s no celular (Lighthouse móvel); LCP ≤ 2,5 s; CLS ≤ 0,1.
7. impeccable e design-critique sem achado aberto, ou com o motivo escrito.
