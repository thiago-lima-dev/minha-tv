# Minha TV

Player para TVs Samsung (Tizen) de listas no padrão **Xtream Codes**: canais ao vivo com guia de programação, filmes e
séries organizados por categoria, com capas, sinopse, temporadas e episódios.

- **Ao Vivo:** categorias, lista de canais com prévia em janela, "agora/a seguir" do guia, troca de canal com ▲▼,
  CH+/CH– ou digitando o número, favoritos.
- **Filmes e Séries:** grade de capas, detalhes com fundo, nota, duração e elenco; temporadas e episódios com o que já
  foi visto; continuar de onde parou; próximo episódio automático.
- **Player:** o player nativo da TV (AVPlay), que toca MPEG-TS, HLS, MP4 e MKV; ◀▶ volta e avança 10 s (⏪⏩ 1 min),
  OK pausa, ▼ escolhe áudio e legenda.
- **Busca** em filmes, séries e canais, sem diferenciar acentos.
- **Ajustes:** formato dos canais (MPEG-TS ou HLS), prévia, próximo episódio, ocultar conteúdo adulto, trocar de lista.

Os dados de acesso são digitados na TV na primeira vez e ficam só nela. Nada é enviado para outro lugar além do próprio
servidor da lista.

## Instalar

1. Na TV, ative o Modo Desenvolvedor com o IP do computador.
2. No computador, abra o [TizenBrew Installer](https://github.com/reisxd/TizenBrewInstaller), conecte à TV e use
   **Install from GitHub** com o nome deste repositório (`usuario/minha-tv`).

## Desenvolver

```
python3 dev/mock_server.py 8765 algum-video.mp4   # um servidor Xtream de mentira
# abra app/index.html no Chrome e entre com http://127.0.0.1:8765, usuário demo, senha demo
python3 build.py                                  # gera MinhaTV.wgt
```

O app funciona com qualquer lista Xtream. Use apenas listas e conteúdos que você tem direito de assistir.
