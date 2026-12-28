# Auditoria preventiva — bloco 2: mídia e áudio

Data: 2026-10-23. Versão resultante: 0.1.0-alpha.100.

Escopo: pontos 2 (player) e 3 (som/microfone), incluindo estados, contratos,
persistência, concorrência, interface, acessibilidade, segurança e ciclo de vida.
Executada no Cinnamon 6.6.9. Os demais blocos permanecem em rodadas próprias.

## Problemas corrigidos

| Problema confirmado | Correção e evidência |
|---|---|
| Perder um player durante SetPosition deixava o serviço ocupado até a resposta ou timeout, bloqueando outro player. | Seek pertence ao Scope do player; perda do owner cancela o pedido e libera a operação. Token impede resposta antiga de concluir uma operação nova. Reproduzido em D-Bus real com player temporário, antes/depois. |
| Um evento Volume/LoopStatus invalidava GetAll em andamento, sem agendar nova reconciliação, deixando capacidades antigas. | Somente propriedades de reprodução relevantes invalidam a resposta. Fixture D-Bus emite Volume antes da resposta GetAll: alpha.99 perde a capacidade; alpha.100 a recupera. |
| Alto-falante/fone ou microfones que compartilham um stream podiam ter a primeira porta marcada como selecionada e legenda incorreta. | Seleção considera stream padrão, porta anunciada e ID do dispositivo. Entrada também identifica a porta no nome. Casos de duas portas com sinal de ID atrasado. |
| Uma consulta da central podia entrar no caminho nativo inseguro de Cvc quando a porta atual não estava na lista durante hotplug. | Verificar a consistência antes de lookup/seleção e ler a propriedade string port. Evitar chamar MixerStream.get_port nessa transição; try/catch não recupera um abort nativo. |
| Volume/mute/seleção aceitos não removiam aviso anterior; exceção em push_volume mantinha o volume local incorreto. | Sucesso limpa o erro. Falha ao enviar volume restaura o valor local anterior, preservando o mute do microfone. |
| Stream-changed não atualizava certas descrições; dispositivos descobertos antes de READY podiam aparecer enquanto o mixer estava indisponível. | Observar stream-changed e só expor a lista quando READY, mantendo as descobertas precoces para a retomada. |
| Fechar, navegar ou ocultar um controle durante o arraste mantinha _dragging e sinais de movimento/liberação, impedindo sincronização ao reabrir. | Cancelamento compartilhado em fechamento, navegação, ocultação, mudança de alvo e destruição. Libera grab, sinais e passEvents. Reproduzido com o Slider nativo, dispositivo de entrada simulado e áudio fictício. |
| Um gesto/mute referente ao dispositivo anterior podia atingir um novo default, inclusive outra porta do mesmo stream, antes do redraw. | Token estável de stream + porta observado pela UI, validado antes de cada escrita. Trocar só o microfone não interrompe um gesto no som. Não gerar novo token a cada renderização. |
| Desaparecer o player deixava foco em um botão de transporte oculto. | Mover o foco para uma ação visível antes de ocultar o cartão. |
| Medida do título misturava pixels Pango e CSS na escala 2. Os botões mute de som e microfone tinham nomes acessíveis iguais. | Converter largura/altura pela escala e manter contexto Volume/Microphone nos nomes acessíveis. Não houve mudança de tema ou de escala real. |

## Cobertura repetível

| Frente | Cenários verificados |
|---|---|
| Player e relógio | Play/Pause separados por capacidade, anterior/próxima, comandos rápidos, falha e retry, rates positivo/negativo, pausa, Seeked zero, duração longa, limites e timing somente leitura. |
| Metadados e capa | Trocas manual/automática, ID reutilizado, atualização parcial, omissão e remoção explícita, preservação somente da mesma identidade, carga assíncrona de imagem e proporção sem corte. |
| Múltiplos players | Seleção por reprodução anunciada, owner único, respostas antigas, remoção e retomada; nenhum player iniciado pela central. |
| Som e microfone | Default independente, múltiplas portas, volume zero versus mute, captura já mutada, ausência de saída/entrada, dummy, fallback, falha nativa, mudanças externas e retomada do mixer. |
| Interação | Arraste encerrado/ocultado, troca de stream e de porta antes do redraw, foco perdido, seleção e paginação, fechamento/reabertura, nomes acessíveis. |
| Layout | 430/320px, capa presente/ausente, título e artista longos, tempos acima de uma hora, limites dos atores, alinhamento e hit test dos três controles. |
| Persistência e lifecycle | Preferências preservadas na recarga, nenhum mute/volume automático no startup, callbacks descartados, Scope encerrado, sinais/timers liberados e consultas por eventos. |
| Segurança/orquestração | Capacidades anunciadas, destino único, validação de track/posição/Rate, filtragem de URLs/desktop entry e encaminhamento de áudio pelo mixer nativo. |

Testes permanentes novos:

- `tests/media-audit.test.cjs`: 7 cenários.
- `tests/audio-audit.test.cjs`: 16 cenários.
- `tests/media-audio-ui.test.cjs`: 7 cenários.
- `tests/native_media_audio_test.py`: 5 testes offline do verificador nativo.
- `tests/native/media_audio.py`: verificador somente leitura de Cvc/PulseAudio e
  MPRIS. Usa pactl já existente quando disponível; sua ausência produz skip.
  Compara duas amostras, distingue estado mudando de divergência e omite dados
  pessoais na saída. Nunca envia Play, Seek, seleção, volume ou mute.

## Execução e evidências

- `npm run check`: typecheck/build e 41 arquivos JavaScript aprovados; 39 testes
  Python executados, 36 aprovados e três ignorados.
- Baseline JavaScript: 13 dos 16 cenários de áudio falham contra a alpha.99;
  dois dos sete de mídia falham antes dos fixes. Os primeiros seis cenários UI
  também reproduzem falhas antes. Todos passam na alpha.100, incluindo o caso
  adicional de gesto antigo após mudança da porta no mesmo stream.
- Fixture MPRIS nativa: GetAll/Volume e desaparecimento durante seek reproduzidos
  na alpha.99 e corrigidos na alpha.100. Resposta tardia ignorada, fixture removida,
  apresentação do player restaurada e zero comandos a players reais.
- UI nativa: quatro cenários com Slider real e áudio fictício falhavam na alpha.99
  e passam na alpha.100. A versão final permite testar foco mesmo sem player real.
- Quatro capturas com metadados fictícios aprovadas: todos os atores dentro do
  cartão, relógios completos/alinhados, controles acessíveis no centro do clique,
  capa proporcional. Com capa, cartão de 175px; sem capa, 161px nas duas larguras.
- Leitura real antes da rodada: 25 checks Cvc/Pulse/MPRIS aprovados com um player.
  Na leitura final não havia player real ativo: 15 checks aprovados, zero falhas,
  um skip por ausência de player. MPRIS continua coberto pela fixture nativa acima.
- Verificador de rede da fase anterior: 19 checks aprovados, uma checagem ignorada
  por Blueman ausente. Não foram introduzidas alterações na rede nesta fase.
- Alpha.100 instalada: 17 arquivos/catálogos conferidos; preferências idênticas
  byte a byte, instâncias, painel e disposição dos monitores preservados. Estados
  de som/microfone e rede iguais aos anteriores; fixtures removidas e sem novos
  erros JavaScript/críticos. Não foram instaladas dependências.
- Backup anterior: `~/.local/state/control-center/backups/20261024-022840-4df83d33`.
  O identificador do backup usa UTC; a rodada ocorreu em 23/10 no fuso local.

Evidências em `verification/alpha100/`: `check.log`, `audio-before.log`,
`audio-after.log`, `media-audit-before.log`, `media-audit-after.log`,
`ui-before.log`, `ui-after.log`, `native-before.json`, `native-after.json`,
`mpris-baseline.json`, `mpris-recovered.json`, `native-ui-99.json`,
`native-ui-100.json`, `layout-native.json`, `media-*-art.png`,
`media-*-no-art.png`, `native-connectivity.json`, `final-install.json`,
`final-check-output.json`, `final-session.log`.

Durante a janela de verificação, o brilho lido variou de 35% para 30% e voltou a
35%; não foi enviada alteração de brilho pelos testes. A instalação preservou
o estado inicial, e a amostra final voltou a coincidir. A variação intermediária
está registrada em `after-verification-session.json`, sem atribuição de causa.

## Limites

USB/Bluetooth físicos, falha física de perfil/porta, suspensão e uso prolongado
com navegador minimizado não foram provocados. Eventos correspondentes foram
simulados. A escala 2 foi verificada no cálculo Pango/CSS por regressão; as capturas
reais usam a escala/tema atuais, sem trocar preferências do desktop. Orca real
não foi exercitado.

Cvc.change_input/change_output retornam void: sucesso da chamada não confirma
que o servidor terminou uma troca de perfil. A central acompanha os eventos,
sem inventar confirmação nem corrigir a Cvc internamente. As proteções evitam
caminhos inseguros iniciados pela central; não garantem ausência de falhas na
biblioteca ou drivers. Nenhum comando foi enviado à reprodução ou ao áudio reais.

## Contratos primários

- [MPRIS Player](https://specifications.freedesktop.org/mpris/latest/Player_Interface.html).
- [Cinnamon Desktop: mixer control](https://github.com/linuxmint/cinnamon-desktop/blob/master/libcvc/gvc-mixer-control.c)
  e [mixer stream](https://github.com/linuxmint/cinnamon-desktop/blob/master/libcvc/gvc-mixer-stream.c),
  com conferência da GI Cvc instalada.
- [Slider do Cinnamon](https://github.com/linuxmint/cinnamon/blob/master/js/ui/slider.js),
  também conferido em `/usr/share/cinnamon/js/ui/slider.js` da sessão.
- [Pango.Layout.get_pixel_size](https://docs.gtk.org/Pango/method.Layout.get_pixel_size.html).
