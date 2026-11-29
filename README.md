# Tiago Surfers — Download

Site oficial de distribuição do **Tiago Surfers** (Android). Publicado pelo GitHub Pages em
<https://kaka202l.github.io/Tiago-Surfers-Download/>.

O código-fonte do jogo é privado. Este repositório guarda só o site e as **Releases** com os APKs.

## Como o site funciona
- `app.js` consulta a API pública `https://api.github.com/repos/Kaka202l/Tiago-Surfers-Download/releases` (sem token) e usa a release publicada **mais recente que tenha um arquivo `.apk`**.
- Só arquivos `.apk` aparecem nos downloads. Releases sem APK e rascunhos são ignorados. Pré-releases aparecem com a etiqueta BETA.
- O resultado fica em cache no navegador por 10 minutos (o limite da API sem login é 60 consultas/hora por IP).
- O botão baixa direto de `browser_download_url`.

## Publicar uma nova versão
1. Crie uma **Release** neste repositório (tag como `v1.28.10`).
2. Anexe o `.apk` aos assets e publique. O site mostra a nova versão sozinho, sem novo deploy.
3. As notas da release aparecem no histórico (listas com `-` funcionam bem).

## Arquivos
| Arquivo | Função |
|---|---|
| `index.html` | Estrutura da página e textos |
| `style.css` | Visual (paleta, painéis octogonais, botões 3D, faixa de alerta) |
| `app.js` | Releases, download, histórico, compartilhar |
| `assets/` | Sprites e cenário renderizados pelo próprio jogo, ícone e calabresa (SVG) |
| `.github/workflows/pages.yml` | Publica o site no Pages a cada push na `main` |

## Configurar o Pages (uma vez)
**Settings → Pages → Build and deployment → Source: GitHub Actions.**

Fontes (Bangers e Baloo 2) vêm do Google Fonts; sem internet o site usa fontes do sistema.
