# frontier-models-ui

Site do arquivo [Frontier Models](https://github.com/bielxdh3/Frontiers-Models): jogos de corrida e sistemas solares que modelos de IA fizeram a partir de dois pedidos. O visitante está dentro de um planetário e gira a maquete para trocar o que aparece na cúpula.

React 19, TypeScript, three.js e CSS puro. Controles em [Radix](https://www.radix-ui.com/primitives).

## Rodar

Requer Node 20 ou mais novo.

```sh
npm install
npm run dev       # servidor de desenvolvimento
npm run build     # tsc -b && vite build, sai em dist/
npm run lint
```

Os dados e as imagens já estão no repositório: nada disso precisa do repo de benchmarks.

## Atualizar os dados

O sync lê o repo de benchmarks num commit fixo, só com `git show`, e nunca escreve nele. Precisa do clone ao lado (`../Frontiers-Models`) e do `ffmpeg` para o som.

```sh
npm run sync -- --fork ../Frontiers-Models --commit fb069d3
npm run sync -- --commit fb069d3 --only laps,audio   # só uma parte: scenes, laps, audio, thumbs
```

| Sai em | O que é |
|---|---|
| `src/data/archive.json` | execuções, pedidos e links |
| `src/data/tracks.json` | os traçados reais, num formato só |
| `public/scenes/` | cenas fixas de cada jogo, 640 e 1600 px |
| `public/laps/` | 40 fotos de uma volta por jogo: a folha de 5 × 8 e, em `<runId>/`, cada foto em 1120 px para o jogo aberto |
| `public/audio/` | som de uma volta |
| `public/thumbs/` | miniatura das corridas antigas |

Os mapas dos astros do Orbitarium saem do próprio projeto, rodando num navegador sem janela, e o papel do globo sai deles:

```sh
node scripts/planet-maps.mjs <runId> <pasta do build do projeto>   # gera public/planets/<runId>/ e src/data/planetPoses.json
node scripts/globe.mjs                                             # gera public/globe/
```

## Organização

`src/entry` é a entrada, `src/state` o estado ligado à URL, `src/dome` o motor da sala, `src/ui` a interface. As regras do projeto e o passo a passo para um projeto novo estão em [AGENTS.md](AGENTS.md); o contrato do desenho, em [_spec/spec-v5.md](_spec/spec-v5.md).

## Licenças

Fonte [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1, servida pelo próprio site. Os nomes dos modelos identificam os sistemas usados em cada execução.
