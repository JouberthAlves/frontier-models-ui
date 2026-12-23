# frontier-models-ui

Site do arquivo [Frontier Models](https://github.com/bielxdh3/Frontiers-Models): jogos de corrida e Sistemas Solares que modelos de IA fizeram a partir de dois pedidos. É uma maquete em cima de uma mesa laranja, com um globo e anéis de fotos, em que dá pra mexer em tudo, até na luz.

React 19, TypeScript, three.js, Vite e CSS puro. Sem biblioteca de interface.

## Rodar

Requer Node 20.19 ou mais novo.

```sh
npm install
npm run dev       # servidor de desenvolvimento
npm run build     # confere os tipos e gera dist/
npm run lint      # ESLint e tipos dos scripts
```

Os dados, as imagens e os sons já estão no repositório: nada disso precisa do repo de benchmarks. Numa máquina sem placa de vídeo o site abre com fotos da maquete; `/?3d` força o 3D.

## Refazer dados e imagens

Só quando entra um projeto novo ou muda o desenho. A ordem e os cuidados estão em [AGENTS.md](AGENTS.md), em "Como entra uma execução nova"; as opções, no topo de cada script.

| Comando | Gera |
|---|---|
| `npm run sync -- --fork ../Frontiers-Models --commit <sha>` | `src/data/archive.json`, `src/data/tracks.json` e, em `public/`, `scenes`, `laps`, `audio` e `thumbs` |
| `node scripts/shots/<id>.mjs --src <jogo> --out <pasta>` | fotos da volta, tiradas do próprio jogo |
| `node scripts/shots/publish.mjs <id> --masters <pasta> --cover <imagem>` | `public/laps` e `public/covers` |
| `node scripts/planet-maps.mjs <id> <build do projeto>` | `public/planets` e `src/data/planetPoses.json` |
| `node scripts/globe.mjs` | `public/globe`, o papel do globo |
| `node scripts/still.mjs` | `public/still` e `src/ui/still/photos.json`, a versão sem placa de vídeo |
| `node scripts/og.mjs` | `public/og.jpg` e `public/og-en.jpg`, a imagem do link (com `npm run dev` ligado) |
| `node scripts/icons.mjs` | os ícones, a partir de `public/favicon.svg` |

- O sync só lê o repo de benchmarks (`git show` num commit fixo) e nunca escreve nele. O som precisa do `ffmpeg`. Sem `--commit` vale o `DEFAULT_COMMIT` do script.
- `shots`, `planet-maps`, `still` e `og` abrem um navegador. O Playwright não está no `package.json`; instale à parte: `npm install --no-save playwright && npx playwright install chromium`.

## Entender o código

- [AGENTS.md](AGENTS.md): regras, pastas e passo a passo.
- [_spec/spec-v6.md](_spec/spec-v6.md): o contrato do desenho.
- [_spec/lugares.md](_spec/lugares.md): o guia do motor.

## Licenças

Fonte [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1, servida pelo próprio site. Os nomes dos modelos identificam os sistemas usados em cada execução.
