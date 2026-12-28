# Espaçamento dos números no painel — alpha.113 (2026-10-30)

Instalada. Medição e inspeção visual reais confirmaram 3 px entre ícone e número
de bateria/notificações; 6 px entre indicadores distintos. Conferidos modos
agrupado/compacto; eixo vertical coberto por simulação. `npm run check`: 61
arquivos JS aprovados, 71 testes Python executados (68 aprovados, três skips).
Dezenove arquivos instalados e 60 traduções conferidos; preferências idênticas,
avisos reais preservados e fixtures/grabs removidos. Log final sem erros JS/críticos.

A primeira abordagem com margem negativa causou medidas inválidas no St e foi
revertida imediatamente para alpha.112. A solução instalada usa somente valores
positivos. Evidências dessa tentativa preservadas em negative-margin-attempt/.
A comparação geral de dispositivos no fim diferiu somente na leitura do brilho
(100% → 30%); não se atribui causalidade ao ajuste de espaçamento, nem se força
restauração. O teste visual e as verificações de arquivos/preferências passaram;
o comparador integral registrou essa divergência. Evidências/revisão em
verification/alpha113/: before.json, native-panel.json, final-state.json,
state-differences.json e review.json.

# Indicador de notificações no painel — alpha.112 (2026-10-30)

Instalada e validada no Cinnamon 6.6.9/X11. `npm run check`: 61 arquivos JS
aprovados e 71 testes Python executados (68 aprovados, três ignorados).
Vinte e oito cenários de notificações, incluindo quatro novos e dois ampliados.
Cobertura de histórico vazio/transitório, chegada e remoção, 99+, Não perturbe,
configuração por instância, modo compacto, orientação e descarte dos atores.

Capturas reais do painel agrupado/compacto mostram sino e contador centralizados
verticalmente. Desativação visual conferida sem gravar preferências. Página de
notificações aberta e inspecionada em 430 px, com grab/modal válidos. A falha de
abertura da rodada anterior não se repetiu; sua causa original não foi isolada.
Avisos de teste removidos, histórico real preservado, nenhum fixture/grab/modal
restante. Dezenove arquivos e 60 valores de tradução instalados conferidos;
preferências byte a byte idênticas, dispositivos e painel preservados.
Log final sem novos erros JS/críticos. Painel vertical apenas simulado.

[Capturas, evidências e limites](audits/NOTIFICATION-PANEL.md).

# Configuração e texto das notificações — alpha.111

Implementada e instalada em 2026-10-27; evidências revisadas em 2026-10-28.
`npm run check`: 60 arquivos JS aprovados; 71 testes Python executados,
68 aprovados e três ignorados. Os 24 cenários de notificações incluem quatro
novos casos de configuração, persistência e compartilhamento entre instâncias.

O liga/desliga real da configuração confirmou ocultação do sino, encerramento
da integração após a última instância habilitada, restauração ao reativar e
preservação dos avisos e do Não perturbe. Instalação: 19 arquivos conferidos,
valores anteriores das preferências, painel e dispositivos preservados.

**Layout ainda não validado visualmente nesta versão.** As capturas só mostram
o fundo; o roteiro aceitou geometria sem verificar mapeamento/grab. Seu resultado
visual foi invalidado e a condição de captura corrigida. A sessão foi confirmada
desbloqueada; há um aviso de falha de `begin_modal`, cuja causa permanece em aberto.
A tentativa seguinte de inspeção não foi executada porque a revisão automática
de permissões ficou sem créditos. Não equivale a uma rejeição por risco.

[Implementação, evidências e limites](audits/NOTIFICATION-PREFERENCE-TEXT.md).

# Correções de notificações — alpha.109 (2026-10-27)

Histórico em subpágina, sino nativo, texto passivo, ações explícitas verificadas
no backend, horário abaixo da mensagem e cache por revisão/largura. Removidos
menu filho, posicionamento e foco sobrepostos. Vinte cenários automatizados de
notificações; 60 arquivos JS aprovados e 71 testes Python executados (três skips).
Trinta aberturas nativas, oito controles por Tab, cliques, três larguras e texto
extenso aprovados. Zero leituras do histórico em doze refreshes gerais reais.
Dezenove arquivos e 52 traduções instaladas conferidos. Preferências preservadas.

A travada intermitente não foi reproduzida; amostras não isoladas não demonstram
redução global de CPU. Avisos do roteiro inicial ficaram identificados e
preservados. A janela final não contém novos erros JS/críticos. Inibição liberada.

[Relatório, capturas e limites](audits/NOTIFICATION-CENTER-FIXES.md).

# Central de notificações — alpha.108 (2026-10-27)

Sino com contador, importância e cartão flutuante integrado ao gerenciador
nativo de menus. Histórico, ações, dispensa, limpeza e Não perturbe acompanham
os objetos do Cinnamon sem mover seus atores. Cache somente na sessão.

Quinze cenários novos; npm run check com 60 arquivos JS aprovados e 71 testes
Python executados (68 aprovados, três ignorados). Validação nativa de banner,
ações, coexistência, oito controles percorridos por Tab, Escape, textos longos,
três larguras e trinta ciclos de abertura. Nove capturas, incluindo modelo vazio
sem apagar avisos reais. Preferências, dispositivos e painel preservados.
Dezoito arquivos e 44 valores de tradução instalados conferidos; sem novos erros
JS/críticos no log final. Inibição de inatividade liberada. Orca/Wayland não testados.

[Implementação, capturas e limites](audits/NOTIFICATION-CENTER.md).

# Dispositivos removíveis e tooltips — alpha.107 (2026-10-27)

- [Relatório](audits/REMOVABLE-DEVICES-SAFETY.md): montagem isolada, confirmação
  de remoção nativa, notificações, traduções e tooltips alinhados/nítidos.
- npm run check: 59 arquivos JS; 68 testes Python aprovados/três skips.
- Sete cenários nativos, inclusive helper interrompido e ejeção demorada;
  mensagens visíveis de andamento/cancelamento/conclusão verificadas.
- Confirmação reapresentada após expirar o primeiro banner. Seis capturas de
  tooltip com texto em pixels inteiros. Doze mensagens × quatro idiomas instalados.
- 18 arquivos conferidos; preferências, painel e monitores preservados,
  fixtures/grabs removidos, inibição temporária liberada e log final limpo.
- Logs intermediários preservados, incluindo falhas dos roteiros e o parâmetro
  incompatível de notificação corrigido após o relato de uso real.
- Dispositivo criptografado físico, outros sistemas de arquivos, Orca e Wayland
  não testados. Nenhum pacote/driver do sistema alterado.

# Correções pontuais de interação — alpha.106 (2026-10-26)

- [Relatório](audits/INTERACTION-FIXES.md): reticências no final, legendas
  passivas para dispositivo único, foco por modalidade e Ethernet sem cabo.
- npm run check: 59 arquivos JS; 57 testes Python/três skips; sete cenários novos.
- 56 layouts aprovados, 320/420 px, dois temas, fonte normal/135%.
- 13 ciclos X11 e dez critérios de interação, incluindo primeiro Tab no topo.
- Instalada; 17 arquivos conferidos e preferências idênticas. Logs limpos,
  modelos/tema/métodos/grabs restaurados e idle temporário liberado.
- Estados preservados na instalação; conectividade Wi-Fi e mute de entrada
  mudaram durante a rodada e foram registrados sem reversão forçada.
- Orca e outros hardwares não testados; sem desconexão física de cabo.

# Auditoria visual, UX e interatividade — alpha.105 (2026-10-25)

- Concluída: [VISUAL-RESPONSIVENESS.md](audits/VISUAL-RESPONSIVENESS.md).
- 188/188 layouts aprovados, dois temas, 320–800 px, 1080p/720p e fonte 135%.
  Inclui contenção dos cartões, picking e paginação; amostra inspecionada visualmente.
- Mouse/teclado reais confirmaram repouso, hover, pressão, foco, retorno,
  área clicável de 32 px e nenhuma ação de serviço; quatro capturas de estados.
- npm run check: 58 arquivos JS e 57 testes Python aprovados/três skips;
  21 novos cenários JS. Esforço: 100 ciclos/1500 visitas sem acúmulo detectado.
- Alpha.105 instalada, 17 arquivos conferidos, preferências idênticas e estados
  preservados. Tema, resolução, métodos, foco e grabs restaurados; idle liberado.
- Rodada final sem novos erros JS/críticos/modal. Histórico preservado, incluindo
  falhas intermediárias e notificação externa que invalidou capturas antes do rerun.
- Evidências/galeria em verification/alpha105/. Limites: Orca, Wayland,
  HiDPI físico e equipamentos adicionais não exercitados.

# Auditoria preventiva: validação integrada — alpha.104 (2026-10-25)

- Bloco 5 concluído no Cinnamon 6.6.9/X11 do ambiente de desenvolvimento.
  Correções, evidências e limites em
  [INTEGRATED-VALIDATION.md](audits/INTEGRATED-VALIDATION.md).
- npm run check: 54 arquivos JS aprovados; 57 testes Python aprovados/três skips.
  Novos 30 cenários JS, sem dependências novas.
- 32 capturas em Mint-Y/Mint-Y-Dark, 430/320 px, 1080p/720p: limites, rolagem,
  picking e restauração aprovados. Dez checks ATK e tooltip nativo aprovados.
- 100 ciclos/1500 visitas sem acúmulo detectado de atores, labels, sinais ou
  timers; 13 sequências X11 com foco/grabs restaurados. Nenhuma ação de hardware.
- 80 checks nativos de contratos aprovados, sete skips explícitos; CUPS consultado
  por leitura. Sem executar Lock/Logout/Shutdown, montagem/ejeção ou impressão.
- Alpha.104 instalada, 17 arquivos conferidos, preferências byte a byte idênticas,
  painel, monitores e estados preservados. Métodos e fixtures restaurados.
- Erros de tema/Clutter e pushModal do roteiro antigo foram investigados e o
  roteiro corrigido. Histórico preservado; janela final e reruns sem novos erros
  JS, críticos ou falhas de modal. Não se afirma que todo o log da sessão é vazio.
- Evidências/galeria: verification/alpha104/. Não validados Orca, HiDPI
  físico, Wayland, equipamentos adicionais ou uso prolongado em todos eles.

# Auditoria preventiva: serviços e ações do sistema — alpha.103 (2026-10-24)

- Bloco 4 concluído: impressoras, mídias removíveis, ajustes desktop, políticas,
  sessão e atalhos. Cobertura/limites em [SYSTEM-SERVICES-ACTIONS.md](audits/SYSTEM-SERVICES-ACTIONS.md).
- npm run check: 49 arquivos JS aprovados; 57 testes Python aprovados, três ignorados.
  Novos 30 cenários JS e 15 testes Python, sem dependências novas.
- Seis casos UI nativos falhavam na alpha.102 e passam na alpha.103, com modelos
  fictícios/ações bloqueadas e restauração confirmada.
- Leituras reais: 15 checks de serviços e dez de sessão aprovados, três skips
  explicitados. Duas capturas conferem fila problemática e ausência de removíveis.
- Alpha.103 instalada, 17 arquivos/catálogos conferidos, preferências byte a byte
  idênticas, painel/monitores/estados preservados. Sem novos erros JS/críticos.
- Evidências: verification/alpha103/. Backup:
  ~/.local/state/control-center/backups/20261024-134918-5c640615.
- Sem Lock/Logout/Shutdown, montagem/ejeção, impressão, Wayland ou Orca reais.
  Hotplug/permissões/falhas simulados; o bloco 5 ainda não foi iniciado.

# Auditoria preventiva: vídeo, brilho e energia — alpha.102 (2026-10-24)

- Bloco 3 concluído; correções, cobertura e limites em
  [VIDEO-BRIGHTNESS-POWER.md](audits/VIDEO-BRIGHTNESS-POWER.md).
- npm run check aprovado: 45 arquivos JS; 42 testes Python aprovados e três ignorados.
  Novos 34 cenários JS e seis testes offline do verificador de contratos.
- Sessão nativa: 22 checks de vídeo/energia aprovados com menu aberto; DDC físico
  ignorado. Cinco capturas e dois casos de recuperação de foco aprovados.
  Fixture removida, sem comandos de alteração aos dispositivos reais.
- Alpha.102 instalada: 17 arquivos/catálogos conferidos, preferências idênticas,
  painel, instâncias, monitores e estados preservados na instalação; sem erros
  JS/críticos. Os 29 ícones de bateria existem no tema atual.
- Rechecagem final: rede 19 pass/um skip; mídia/áudio 15 pass/um skip.
  Brilho lido variou posteriormente de 30% para 35%, sem escrita dos testes.
- Evidências: verification/alpha102/. Backup:
  ~/.local/state/control-center/backups/20261024-130033-6ee0cbd3.
- Hotplug/reinícios/múltiplos dispositivos foram simulados; sem monitor DDC
  físico confirmado, alterações de limites/perfis, suspensão ou Orca reais.

# Indicador do microfone mutado — alpha.101 (2026-10-23)

- Reproduzido na sessão: entrada disponível, mute=true, volume 0 e ícone de
  serviço correto, mas sem indicador no painel porque refreshPanel excluía mute.
- O indicador agora permanece no painel agrupado com o ícone mutado e texto
  explícito no tooltip. Níveis continuam no helper existente; volume zero não
  altera a flag de mute. Preferência de ocultação e ausência de entrada respeitadas.
- Regressão cobre mudanças externas, baixo/médio/alto, mute com nível alto e
  zero, modo compacto/tooltip, ocultação, hardware ausente e ausência de escritas.
  Atualizados os testes antigos que exigiam o desaparecimento do indicador.
- npm run check aprovado: 41 arquivos JS e 36 testes Python; três testes Python
  ignorados. Cinco cenários de microphone-state aprovados.
- Alpha.101 instalada: ícone mutado efetivamente mapeado no painel; painel,
  cartão e controle de nível com o mesmo glyph, tooltip correto e quatro ícones
  disponíveis no tema atual. Mute/volume e preferências preservados, 17 arquivos
  conferidos e nenhum novo erro JS/crítico. Nenhuma alteração do microfone real.
- Evidências: verification/alpha101/{native-before.json,native-after.json,
  microphone-before.log,microphone-after.log,check.log,final-install.json,final-session.log}.
  Backup: ~/.local/state/control-center/backups/20261024-024219-65647c0d (UTC).
- Outros hardwares e temas não foram exercitados nesta correção pontual.

# Auditoria preventiva: mídia e áudio — alpha.100 (2026-10-23)

- Bloco 2 concluído: player, som, microfone, portas, interação e contratos.
  Cobertura/evidências/limites em [MEDIA-AUDIO.md](audits/MEDIA-AUDIO.md).
- npm run check aprovado: 41 arquivos JS; 36 testes Python aprovados e três ignorados.
  Novos 30 cenários JS e cinco testes do verificador somente leitura.
- Dois bugs MPRIS reproduzidos antes/depois em D-Bus: evento Volume descartando
  GetAll e desaparecimento durante seek. Fixture removida, nenhuma ação no player real.
- Quatro regressões UI nativas aprovadas com Slider real/áudio fictício: arraste,
  gesto antigo após troca de porta, porta selecionada e foco em player oculto.
- Quatro capturas 430/320px com/sem capa e título/tempos longos: geometria,
  proporção, relógios e centros de clique aprovados. Escala/tema reais preservados.
- Checks reais de áudio/mídia: 25 aprovados antes com um player; 15 aprovados ao
  final e um skip por ausência de player. Rede: 19 aprovados, um skip por Blueman ausente.
- Alpha.100 instalada, 17 arquivos/catálogos conferidos, preferências/painel/monitores
  preservados, áudio/rede iguais aos anteriores, sem novos erros JS/críticos.
- Backup: ~/.local/state/control-center/backups/20261024-022840-4df83d33 (UTC).
  Evidências: verification/alpha100/. USB/Bluetooth físicos, suspensão,
  uso prolongado, escala 2 real e Orca não foram exercitados nesta rodada.

# Auditoria preventiva: rede e conectividade — alpha.99 (2026-10-23)

- Bloco 1 revisado com correções de contratos, owner, concorrência, restauração,
  estados por interface, Bluetooth e modo avião. Relatório completo, matriz de
  cobertura e fontes: [NETWORK-CONNECTIVITY.md](audits/NETWORK-CONNECTIVITY.md).
- npm run check aprovado: 38 arquivos JavaScript; 31 testes Python aprovados e
  três ignorados. Novos 24 cenários JS e cinco testes do verificador nativo.
- Na sessão real, Device.get_path retornava ID_PATH físico ou null. O verificador
  independente reprovou a chave Ethernet na alpha.98 e aprovou na alpha.99.
  Antes: 18 pass/1 fail/1 skip. Depois: 19 pass/0 fail/1 skip.
- Três cenários UI reproduzidos no Cinnamon antes/depois: portal Wi-Fi com cabo
  fora, Ethernet primário com Wi-Fi conectado e ação impossível do modo avião.
  Todos falhavam na alpha.98 e passam na alpha.99, sem comandos aos serviços.
- Alpha.99 instalada: 17 arquivos/catálogos conferidos, preferências idênticas,
  painel, instâncias, monitores e estados dos serviços preservados. Sem novos
  erros JavaScript/críticos na instalação.
- Bluetooth físico, VPN, modem, portal e reinícios reais não foram provocados;
  cobertura correspondente é simulada. BlueZ presente sem adaptadores e Blueman
  ausente na sessão; a checagem ignorada está explicitada, sem afirmar suporte físico.
- Evidências: verification/alpha99/. Backup anterior:
  ~/.local/state/control-center/backups/20261023-182555-85a14282.

# Transição automática de mídia — alpha.98 (2026-10-22)

- Na sessão real, Firefox usa /org/mpris/MediaPlayer2/firefox para recursos
  diferentes. A identidade anterior considerava somente esse caminho válido,
  podendo manter duração/posição da mídia anterior. xesam:url agora distingue
  esses recursos, preservando a URL confirmada se uma atualização parcial da
  mesma identidade omitir o campo. Identidade alternativa sem track ID também
  mantém a URL quando título/artista permanecem iguais.
- Metadados são snapshots próprios. Capa/URL confirmadas permanecem somente
  em omissões da mesma mídia; remoção explícita limpa o valor e outra identidade
  não herda a capa ou duração. Nenhuma imagem é inferida a partir da página.
- GetAll do proprietário único reconcilia capacidades e metadados em eventos
  relevantes e na abertura. Debounce de 150ms, um retry em falha, cancelamento
  pelo Scope do player e revisão impedem aplicar respostas antigas. Tipos são
  validados e variantes iguais não são reprocessadas. Volume/LoopStatus e o
  relógio local não disparam a consulta. Position continua com seu fluxo próprio.
- A abertura consulta também players registrados cujo cache está Stopped,
  permitindo recuperar atualizações de reprodução perdidas. Não inicia apps.
- UI e comando usam a mesma guarda. Play usa CanPlay; Pause usa CanPause.
  Next/Previous respeitam as capacidades próprias e CanControl. Comandos vão
  ao dono único; perder o player libera a operação e ignora sua resposta tardia.
- Reproduzido em D-Bus nativo na alpha.97 com um servidor temporário: parada
  breve, reutilização do ID, URL diferente, sinais parciais e capacidades não
  notificadas. Ao reabrir: três botões desabilitados, capa ausente e duração
  antiga de 180s. Resultado salvo em baseline-native.json/baseline-output.json.
- O MESMO cenário na alpha.98 recupera três botões, capa nova efetivamente
  carregada e duração de 73s. A transição ocorre com a central fechada. Comandos
  nativos confirmados apenas no servidor de teste: Pause, Play, Next, Previous.
  Servidor encerrado e seleção, página e estado de abertura originais restaurados.
- A captura real identificou reticências na duração após sua largura mudar.
  Os dois relógios agora desativam a elipse nativa, mantendo o valor completo.
  A captura final confirma ambos sem reticências e os três centros de clique.
- npm run check aprovado: TypeScript, build, 34 arquivos JavaScript e 26 testes
  Python aprovados, três ignorados. Dez regressões novas cobrem transição em
  segundo plano, ID reutilizado, capas parciais/removidas, permissões separadas,
  releitura na abertura, estado parado, resposta antiga, retry limitado, eventos
  irrelevantes e perda do proprietário durante um comando.
- Observação passiva de cinco minutos no Firefox registrou duas atualizações
  de Metadata do mesmo recurso, sem artUrl nem length. Não houve troca real de
  faixa registrada nessa janela. Não alterei a reprodução real para forçá-la.
- Alpha.98 instalada e 17 arquivos/catálogos conferidos; preferências idênticas,
  painel, monitores e demais estados dos serviços preservados. Player de teste
  removido, sem probes, operação pendente ou novos erros JavaScript/críticos.
- O cache de duração da alpha.97 não foi migrado para a nova identidade, evitando
  perpetuar uma possível duração herdada da faixa errada. Valores realmente
  anunciados para uma mesma identidade seguem preservados em omissões posteriores.
- Na leitura real final, Firefox voltou a anunciar capa e as três ações são
  permitidas, em acordo com GetAll. Capa efetivamente carregada e centros dos
  três botões acertam os próprios controles na cena, sem sobreposição. A URL
  real também mudou entre o primeiro snapshot de instalação e encerramento; não foi
  inferido se o avanço foi automático ou solicitado pelo usuário.
- Uma duração de 518s, confirmada para a identidade atual, permaneceu disponível
  apesar de sua omissão no GetAll final. Capa e duração continuam dependentes
  dos dados anunciados pelo player; nenhum dado foi inventado para suprir ausência.
- Backup final: ~/.local/state/control-center/backups/20261022-184836-339cdb92. O backup anterior à alpha.98
  está registrado em first-install/final-install.json.
- Outros navegadores/apps e reprodução automática real com janela minimizada
  não foram validados nesta rodada; a transição completa foi validada no player
  nativo de teste. Nenhum comando de transporte foi enviado ao Firefox.

Contrato: [MPRIS Player](https://specifications.freedesktop.org/mpris/latest/Player_Interface.html)
(Play/Pause, capacidades e PropertiesChanged).

Evidências: verification/alpha98/{check.log,browser-events.log,
baseline-native.json,baseline-transition.png,recovered-native.json,
recovered-transition.png,fixture-calls.json,install-output.json,
final-check-output.json,final-session.json,final-live-properties.json,
real-browser-player.json,real-browser-player.png,real-capture-output.json,
final-session.log}.

# Fila e avisos de impressão — alpha.97 (2026-10-22)

- Reproduzido com a HP Ink Tank Wireless 410: lpstat mostrava um trabalho,
  enquanto o helper instalado da alpha.96 e a central retornavam zero. A
  consulta omitira job-id em requested_attributes; o pycups descarta cada
  entrada sem esse identificador. Incluí-lo retornou o trabalho #1, estado
  IPP 3 (queued), motivo printer-stopped. A impressora anuncia estado 5,
  cups-pki-expired e paused. Nenhuma impressão/cancelamento/retomada executada.
- Leitura de motivos aceita palavra única ou lista, preserva mensagens e
  distingue progresso normal de avisos. Código desconhecido permanece
  identificável. O bit CUPS_PRINTER_REJECTING de printer-type supre o atributo
  accepting-jobs omitido por getPrinters, sem acrescentar consultas por fila.
- Resumo e painel refletem atenção mesmo com zero trabalhos; estados aparecem
  no texto da linha, pois a linha interativa não exibe o antigo campo status.
  Títulos ausentes usam Print job #ID e estados repetidos são removidos.
- Refresh no cabeçalho usa o mesmo componente e estilo do Wi-Fi; gerenciador
  continua abaixo. Verificados running → emblem-ok-symbolic → view-refresh-symbolic,
  sem texto extra no botão. A ação é somente uma leitura da fila.
- Nova consulta na abertura da central/página, sem depender do cache de 15s;
  módulo oculto evita a leitura na abertura. Eventos continuam agrupados e
  pedidos durante consultas resultam em uma nova leitura. Nenhum polling novo.
- Falha de consulta conserva a última fila conhecida, com título explícito,
  estado de serviço indisponível e erro. Sucesso posterior remove o erro e
  substitui a fila. A lista completa respeita a disponibilidade do gerenciador.
- Caminho lpstat lê mensagens/alertas com -l e aceitação com -a. A ausência
  de impressora padrão não interrompe a leitura dos demais atributos.
- Capturas compactas expuseram corte vertical nos detalhes com quebra.
  SelectableRow reserva a altura medida pelo Pango para a largura disponível,
  com WORD_CHAR, conversão de escala e limpeza da altura no retorno a uma
  linha. Nome, mensagem e limites do cartão verificados na sessão nativa.
- npm run check aprovado: TypeScript, build, 33 arquivos JavaScript e 26 testes
  Python aprovados, três ignorados. Casos novos cobrem erros sem trabalhos,
  progresso informativo, código desconhecido, cache, cabeçalho, ocultação,
  ausência de gerenciador, falha/recuperação e altura das descrições.
- Oito cenários no Cinnamon 6.6.9/X11: home real, fila real normal/compacta,
  impressora ociosa sem trabalhos, erro sem trabalhos, trabalho retido,
  último estado conhecido e 75 trabalhos com 50 exibidos. Rolagem interna,
  limites horizontais, altura dos detalhes e total real conferidos.
- Alpha.97 instalada; 17 arquivos/catálogos verificados. Preferências idênticas,
  painel, monitores e demais serviços preservados. Firefox permanece pausado
  em 0:02. Simulações removidas; nenhum novo erro JavaScript/crítico no log.
- A central final mostra 1 print job · Needs attention, com motivo explícito
  de certificado expirado/pausa. O estado e a fila do CUPS antes/depois da
  verificação nativa são idênticos.
- Backup final: ~/.local/state/control-center/backups/20261022-174338-62a28ede. O backup anterior à primeira
  instalação da alpha.97 é registrado em first-install/final-install.json.
- Outras impressoras físicas, servidores remotos, fontes e escalas não foram
  validados nesta rodada. O problema de certificado/pausa permanece no CUPS;
  a central apenas apresenta o diagnóstico e encaminha ao gerenciador nativo.

Contratos consultados: [pycups — getJobs e getPrinters](https://github.com/OpenPrinting/pycups/blob/master/cupsconnection.c)
e [CUPS — tipo e flags das impressoras](https://github.com/OpenPrinting/cups/blob/master/cups/cups.h).

Evidências: verification/alpha97/{check.log,before-native-printers.json,
installed-helper-before-install.json,corrected-helper-before-install.json,
native-printers-layout.json,native-refresh.json,cups-before-native.json,
cups-after-native.json,final-printers.png,compact-printers.png,last-known.png,
final-install.json,final-printer-status.json,final-check-output.json,
final-session.json,final-session.log}.

# Largura do texto restaurada — alpha.96 (2026-10-22)

- Reverte somente o recuo de título/artista introduzido na alpha.95: o texto
  volta a preencher a largura do corpo, como na alpha.94. Removidos campos,
  observadores e getter usados apenas para reservar a coluna da duração.
- Mantidos cartão compacto, título estático em até duas linhas/reticências,
  capa original proporcional e preferência de moldura quadrada desativada.
- npm run check aprovado: TypeScript, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Regressão cobre largura disponível estável
  com duração longa e barra oculta/restaurada, sem chamadas de seek.
- Dezessete cenários no Cinnamon 6.6.9/X11: larguras 430/320px, com/sem capa,
  formas de capa e moldura opcional, título longo, duração longa e ausência de
  timing nos dois modos. Texto ocupa o corpo inteiro sem ultrapassar o cartão;
  relógios continuam centralizados na barra e controles de reprodução simétricos.
- Sete cenários comuns comparados às medidas nativas salvas da alpha.94:
  cartão, corpo, título, artista, capa, barra e controles com dimensões iguais
  (tolerância de um pixel). Cartão com capa permanece em 175px de altura.
- Conferidos proporção, centro e quatro cantos das capas sintéticas nos dois
  modos. Preferência real permaneceu false; alterações temporárias removidas.
- Alpha.96 instalada e 17 arquivos/catálogos conferidos. Preferências idênticas,
  painel, monitores e estado dos serviços preservados. Firefox permaneceu
  pausado em 0:02, com duração 14:41; nenhum comando de transporte enviado.
- Nenhum novo erro JavaScript ou crítico no log da sessão.
- Backup: ~/.local/state/control-center/backups/20261022-130259-1816bca8.
- Outras fontes/escalas e reprodutores reais não validados nesta rodada.

Evidências: verification/alpha96/{check.log,final-install.json,
native-player-layout.json,alpha94-layout-comparison.json,normal-player.png,
compact-player.png,long-title-player.png,final-check-output.json,
final-session.json,final-session.log}.

# Limite do texto alinhado à barra — alpha.95 (2026-10-22)

- Título e artista terminavam 35px depois da barra nas capturas da alpha.94.
  Agora o bloco recebe margem direita igual à largura preferida nativa do
  relógio da duração mais o espaçamento computado da linha do tempo. A margem
  Clutter usa pixels físicos, evitando reconverter a medida por CSS.
- Atualização por notify::text e notify::visible, além da releitura existente
  de tema/layout. A comparação do recuo evita refazer o layout quando somente
  o tempo decorrido muda. Observadores pertencem ao Scope da view. Sem barra,
  margem zero. Nenhuma consulta periódica, serviço, comando ou timer novo.
- Medição do título desconta o recuo; largura arredondada para baixo para o
  Pango receber pixels inteiros, mantendo duas linhas e reticências.
- npm run check aprovado: TypeScript, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Caso novo cobre mudanças de largura do
  relógio, medida fracionária, esconder/restaurar barra e ausência de seek.
- Dezessete cenários no Cinnamon 6.6.9/X11: larguras 430/320px, com/sem capa,
  formas de capa e moldura opcional, título longo, duração longa e ausência de
  timing nos dois modos. Diferença entre borda direita do título/artista e da
  barra igual a zero em todos os cenários com timing. Sem timing, margem zero
  e texto preenchendo a largura do corpo do player.
- Relógio de 14:41 reserva 35px; relógio sintético 123:45:56 reserva 56px,
  mantendo o alinhamento no cartão de 320px. Este teste modifica somente o
  texto da duração do widget, desativando seu relógio local temporariamente;
  não altera a duração do serviço nem envia comando de reprodução.
- Cartão mantém 175px de altura com capa. Preferência real da moldura permanece
  false, dimensões originais de capa preservadas. Cenários removidos ao final.
- Alpha.95 instalada; 17 arquivos/catálogos conferidos. Preferências idênticas,
  painel, estado dos serviços, posição/reprodução e monitores preservados.
  Checagem final em final-check-output.json e final-session.log.
- Backup: ~/.local/state/control-center/backups/20261022-124156-797052ac.
- Outras fontes/escalas e reprodutores reais não validados nesta rodada.

Evidências: verification/alpha95/{check.log,final-install.json,
native-player-layout.json,normal-player.png,compact-player.png,
long-duration-player.png,no-timing-player.png,framed-no-timing-player.png,
final-check-output.json,final-session.json,final-session.log}.

# Capa original por padrão e moldura opcional — alpha.94 (2026-10-22)

- Restaura o layout sem moldura da alpha.92: área de 88 × 64px, imagem inteira
  proporcional, sem fundo/padding ou arredondamento imposto. A moldura de
  64 × 64px permanece disponível somente pela nova opção square-media-artwork.
- Switch nativo em General → Appearance, com dependência de show-media e
  default false. Descrição “Square frame for media artwork”, traduzida para
  “Moldura quadrada para a capa da mídia”; tooltip e catálogos en/pt_BR/es
  completos e fallback pt gerado. Preferência vinculada pela API existente.
- Chave de atualização da capa inclui URL e modo. Troca aplica-se à mesma URL,
  recompõe a apresentação, libera textura/sinais e bloqueia retornos do modo
  anterior. Sem comando de transporte ou mudança no serviço de mídia.
- Mesma solicitação assíncrona nativa de 88px e altura natural em ambos os
  modos; somente os limites de apresentação mudam. Isso evita compartilhar
  solicitações de tamanhos diferentes no cache do Cinnamon, cuja chave das
  requisições pendentes não inclui as dimensões da imagem.
- npm run check aprovado: TypeScript, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Testes incluem formatos pequenos/grandes
  em ambos os modos, default false, mesma URL, descarte de resposta anterior,
  retorno ao tamanho original, dimensões de solicitação constantes e ausência
  de chamadas de transporte na alternância.
- Quatorze cenários no Cinnamon 6.6.9/X11: normal/compacto, sem capa, título
  longo, capas quadradas/horizontais/verticais nos dois modos, ausência de capa
  no modo com moldura e retorno ao padrão. Limites, proporção, centro, padding,
  raio e os quatro marcadores de canto conferidos. Cartões seguem com 175px
  de altura quando há capa. Preferência real permaneceu false durante a QA;
  opções de apresentação temporárias foram removidas ao final.
- Alpha.94 instalada; 17 arquivos/catálogos conferidos. Valores de preferências
  anteriores preservados; a primeira recarga acrescentou a nova preferência
  false ao arquivo do Cinnamon. Segunda recarga manteve os arquivos de
  preferências idênticos. Painel, serviços, reprodução e monitores preservados.
- Backup anterior à rodada (alpha.93):
  ~/.local/state/control-center/backups/20261022-115959-6f3c727c.
  Backup da recarga final:
  ~/.local/state/control-center/backups/20261022-120230-6c63dc35.
- Outras fontes/escalas e reprodutores reais não validados nesta rodada.

Evidências: verification/alpha94/{check.log,final-install.json,
first-install/final-install.json,native-player-layout.json,normal-player.png,
compact-player.png,framed-normal-player.png,restored-player.png,
final-check-output.json,final-session.json,final-session.log}.

# Moldura quadrada sem recorte — alpha.93 (2026-10-22)

- St.Bin de 64 × 64px com padding 4px, border-radius 8px e fundo neutro.
  Imagem inteira limitada à área interna de 56 × 56px, centralizada e com
  proporção preservada. A margem mantém os cantos da imagem dentro da moldura;
  somente o contorno do quadro é arredondado. O arquivo de origem não é editado.
- Carregamento St.TextureCache assíncrono mantido, incluindo placeholder,
  proteção contra resposta de uma capa antiga e limpeza de texturas/sinais.
  Não foram acrescentados carregadores próprios, filtros, shaders ou dependências.
  Nitidez continua limitada à resolução fornecida pelo player/cache nativo;
  o teste unitário limita ampliações às dimensões preferidas anunciadas pelo cache.
- npm run check aprovado: TypeScript, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, com três ignorados. Testes de arte cobrem proporção,
  dimensões, imagens pequenas, substituição e liberação de texturas.
- Dezessete cenários no renderer real do Cinnamon 6.6.9/X11: treze cenários
  da alpha.92 repetidos, mais capas sintéticas quadradas, horizontais, verticais
  e pequenas. Quadro quadrado, raio/padding, limites da imagem, centralização,
  proporção e cores nos quatro cantos verificados nas capturas. Os quatro
  marcadores permanecem visíveis em todos os formatos, comprovando ausência
  de recorte. Testes sintéticos usam SVGs locais, sem alterar o player real.
- Cartão mantém 430 × 175px / 320 × 175px. Título conserva até duas linhas,
  tempos ficam nas laterais da barra e controles permanecem centralizados.
- Alpha.93 instalada e recarregada: 17 arquivos/catálogos conferidos,
  preferências idênticas, painel, estado dos serviços e disposição de monitores
  preservados. Substituições temporárias removidas; reprodução pausada em 2s
  preservada. Checagem final em final-check-output.json / final-session.log.
- Backup: ~/.local/state/control-center/backups/20261022-114943-18ab3a9c.
- Outras fontes/escalas e outros reprodutores reais não validados nesta rodada.

Referência da API nativa de carregamento (Cinnamon 6.6.9):
https://github.com/linuxmint/cinnamon/blob/6.6.9/src/st/st-texture-cache.c.

Evidências: verification/alpha93/{check.log,final-install.json,
native-player-layout.json,normal-player.png,compact-player.png,square-player.png,
landscape-player.png,portrait-player.png,small-player.png,
final-check-output.json,final-session.json,final-session.log}.

# Player compacto com título estático — alpha.92 (2026-10-21)

- Cartão real de 430 × 175px e compacto de 320 × 175px, antes 208px de altura.
  Capa limitada a 88 × 64px, com proporção preservada; intervalo de 12px até
  título/artista. Largura externa alinhada aos demais controles, sem novo recuo.
- Tempo decorrido / slider / duração dividem uma linha, com centros verticais
  conferidos no renderer. Transporte centralizado, com 24px entre os botões
  (antes 8px), sem aumentar a altura/ícones dos botões.
- St.Label com WORD_CHAR, ellipsize END e limite de duas linhas, sem Clutter
  Timeline, cópia de texto ou observador de animações. Reserva explícita de
  altura baseada nas métricas da fonte: St.Label com ellipsize solicita uma
  linha mesmo com wrap habilitado. Medição de texto atualizada nas trocas de
  título, largura e tema; título curto usa uma linha. Texto de origem continua
  sujeito à limpeza e aos limites existentes do serviço.
- Treze cenários reais de renderização: larguras 320/360/430/520/800px;
  normal/compacto sem capa; compacto sem identificação, com nome de aplicativo
  longo e sem duração; títulos sintéticos longos com palavras, sem espaços e
  curtos. Duas linhas com reticências confirmadas para os títulos longos e uma
  para o curto. Sem animação/translação ou elementos fora dos limites.
  Cartão sem capa com título longo: 161px; sem duração: 156px.
- Capturas usam substituições temporárias de apresentação, desfeitas ao final,
  sem comandos de transporte ou escrita de preferências. Reprodução em curso
  continuou avançando durante as capturas. Sem mudanças nas APIs do serviço.
- npm run check aprovado: TypeScript, build, 32 arquivos de testes JavaScript,
  24 testes Python aprovados e três ignorados. Testes antigos de marquee
  removidos/ajustados; testes de quebra, limite e retorno a título curto, nova
  linha de tempo e arte menor incluídos nos arquivos existentes.
- Alpha.92 instalada e recarregada; 17 arquivos/catálogos conferidos, preferências
  idênticas, painel, estados dos serviços e disposição de telas preservados.
  Conferência final e log em final-check-output.json / final-session.log.
- Backup anterior à rodada (alpha.91):
  ~/.local/state/control-center/backups/20261021-212514-264c541f.
  Backup da recarga final:
  ~/.local/state/control-center/backups/20261021-212746-ad0fef38.
- Outras fontes, escalas de tela e reprodutores reais não validados nesta rodada.

Evidências: verification/alpha92/{check.log,final-install.json,
native-player-layout.json,normal-player.png,compact-player.png,
player-controls-native.png,long-title-player.png,unbroken-title-player.png,
final-check-output.json,final-session.json,final-session.log}.

# Cartão de mídia em quatro áreas — alpha.91 (2026-10-21)

- Cabeçalho com ícone/nome realmente anunciados e fechar à direita. Capa à
  esquerda com proporção preservada e título/artista empilhados à direita.
  Barra nativa seguida de relógios nas extremidades, transporte centralizado
  no rodapé. Ícone decorativo não duplica a leitura do nome do aplicativo.
- Removidos a sobreposição de fechar, a nota musical e o grupo de relógios
  separados por barra. A identificação deixa de depender da linha do tempo.
  Sem identidade anunciada, cabeçalho genérico; nenhum site inferido da URL.
  Nenhum indicador de transmissão, favorito ou comando extra acrescentado.
- npm run check aprovado: TypeScript, build, 32 arquivos de testes JavaScript,
  24 testes Python aprovados e três ignorados. Testes existentes ajustados para
  a hierarquia nova, capa à esquerda e identificação fora da linha do tempo.
- Dez cenários conferidos no renderer do Cinnamon 6.6.9/X11: 320/360/430/520/800px
  com capa; normal/compacto sem capa; compacto sem identificação, com nome longo
  e sem duração. Limites completos, alinhamento dos relógios e cabeçalho,
  transporte centralizado e altura da central dentro da área útil conferidos.
  Cartão normal/compacto: 208px de altura; sem capa: 162px; sem duração: 172px.
- Alpha.91 instalada, 17 arquivos e catálogos conferidos. Preferências idênticas,
  painel, serviços e disposição dos monitores preservados. Instalação conserva
  a duração já confirmada do mesmo dono/chave e metadados conforme roteiro da
  alpha.90, relendo a posição sem comandos de transporte. Capturas usam somente
  substituições temporárias de apresentação, removidas ao final de cada rodada.
- Na conferência posterior, somente brilho divergiu do retrato de instalação:
  30% antes/imediatamente depois, 55% ao terminar as capturas. Roteiro de layout
  não escreve brilho; leitura atual foi preservada e diferença registrada em
  post-validation-state-diff.json, sem tentar repor valores de hardware.
- Backup: ~/.local/state/control-center/backups/20261021-210910-1d1f3f11.
- Outras fontes, escalas e reprodutores reais não validados nesta rodada.

Evidências: verification/alpha91/{check.log,final-install.json,
timing-handoff.json,native-player-layout.json,normal-player.png,compact-player.png,
player-controls-native.png,final-check-output.json,final-session.json,final-session.log}.

# Linha de mídia simplificada — alpha.90 (2026-10-21)

- Uma linha com ícone audio-x-generic-symbolic, slider nativo, relógios juntos
  (decorrido / total) e ícone real do aplicativo. Removidos os espaços e
  acoplamentos à capa, mantendo mesma altura e centros verticais dos elementos.
  Ícone decorativo fora da navegação assistiva; nome acessível completo do slider
  e interação por teclado, roda e arraste preservados.
- No renderer real: cartão normal de 430 × 120px e compacto de 320 × 120px,
  antes 135px de altura. Capa, ícone e demais elementos dentro do cartão.
  O slider conserva min-width local de 48px; não volta ao mínimo de 15em do tema.
- Oito cenários: larguras 320/360/430/520/800px com capa, normal e compacto sem
  capa e compacto sem origem anunciada. Um só eixo vertical, ordem correta,
  relógios separados por barra e limites completos conferidos em todos.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Casos de mídia preservam troca de faixa,
  tempos pendentes, busca e ciclo de vida; teste da estrutura atualizado para
  a linha única, com/sem capa e em largura reduzida.
- Roteiro local de instalação preserva a duração já confirmada se a recarga
  encontra a mesma chave/dono e metadados completos (título, artista, arte e URL
  anunciada) e o provedor deixa de reenviar mpris:length. Posição é consultada
  novamente pelo serviço. Não há cache persistente novo no produto nem comando
  de reprodução. Parâmetros de avaliação são enviados por Gio, sem parsing de
  strings com aspas pelo gdbus. Preservação confirmada nesta instalação.
- Alpha.90 instalada; 17 arquivos/catálogos conferidos. Preferências, painel,
  estado dos serviços e layout de telas preservados. Sobrescritas temporárias
  de largura/capa/origem removidas; menu restaurado e sem JS ERROR/CRITICAL.
- Backup: ~/.local/state/control-center/backups/20261021-204145-d1754a6d.
- Outras fontes/escalas e toque não validados nesta rodada.

Evidências: verification/alpha90/{check.log,final-install.json,
timing-handoff.json,native-player-layout.json,normal-player.png,compact-player.png,
final-check-output.json,final-session.json,final-session.log}.

# Player em colunas e capa nas larguras compactas — alpha.89 (2026-10-21)

- Antes, o centro do transporte ficava 34px à esquerda do centro da barra e
  o tempo decorrido começava 15px depois do título. Agora título, artista,
  barra e tempo decorrido têm a mesma margem; transporte e barra usam o mesmo
  eixo. Relógios em uma linha abaixo, com duração e aplicativo divididos sob
  a capa. O cartão normal passou de 430 × 120px para 430 × 135px.
- Encontrado recorte real na largura de 320px: o tema cinnamon define min-width
  de 15em (200px) para .slider. Isso empurrava a capa 10px para fora do cartão.
  A regra local do slider de mídia permite reduzir a 48px, mantendo pintura,
  cores e interação nativas. A barra compacta passou a 180px, com capa inteira.
- Asserções no renderer real para 320, 360, 400, 430, 520 e 800px: capa visível
  e inteiramente contida no cartão; alinhamento dos textos, barra, botões,
  relógios, duração/ícone sob a capa, margens e intervalo entre botões. Erro
  máximo medido nos eixos menor que 1px. Dois cenários sem capa são simulações
  somente da interface; não significam ocultação por largura.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Casos existentes de mídia cobrem ausência
  de arte, largura estreita, atualização de metadados e ciclo de vida dos atores.
- Na segunda recarga, o Firefox omitiu mpris:length. Preservada somente a
  duração de 881s já confirmada antes da recarga, conferindo mesmo dono/key,
  título e artista; Position foi novamente lida do serviço e retornou 0,
  igual à leitura anterior. Nenhum comando de reprodução ou posição enviado.
  Essa preservação foi uma etapa local de verificação, sem cache persistente
  novo no produto ou alteração dos dados do provedor.
- Alpha.89 instalada; 17 arquivos/catálogos, estado dos serviços, preferências,
  painel e layout das telas conferidos. Alterações temporárias de largura e
  ausência de capa removidas; menu restaurado fechado, sem JS ERROR/CRITICAL.
- Backup anterior à mudança:
  ~/.local/state/control-center/backups/20261021-202349-6f9ea9f5.
  Backup da revisão final:
  ~/.local/state/control-center/backups/20261021-202700-bfae8edc.
- Outras fontes/escalas e múltiplos players reais não validados nesta rodada.

Evidências: verification/alpha89/{check.log,before-layout.json,
first-player-layout.json,compact-cropped-before.png,native-player-layout.json,
normal-player.png,compact-player.png,known-timing-handoff.json,
final-install.json,final-check-output.json,final-session.json,final-session.log}.

# Proporção dos sliders e alinhamento dos tempos — alpha.88 (2026-10-21)

- Sliders verticais com trilha de 9px e puxador de raio 9px (diâmetro 18px),
  intermediários entre as duas apresentações anteriores. No renderer real,
  som, entrada e brilho confirmam essas medidas e a área de interação original
  de 42 × 128px. Sliders horizontais não receberam alteração de espessura.
- Tempo decorrido e duração em espaços de 52px com capa lateral e ícone de
  origem, centralizados. O início da barra fica a 8px do espaço do tempo;
  a barra termina a 8px da capa. Espaços voltam ao tamanho natural na disposição
  estreita ou sem capa lateral. Centros verticais dos textos, ícone e barra
  diferem no máximo 1px, por arredondamento do renderer.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Caso de mídia cobre os espaços iguais com
  capa e sua retirada em largura reduzida ou sem arte, sem mudar reprodução.
- Alpha.88 instalada, 17 arquivos e catálogos conferidos. Preferências, painel,
  estado dos serviços e layout das telas preservados; mídia real pausada em 7s,
  sem comandos de reprodução. Menu restaurado e nenhuma JS ERROR/CRITICAL.
- Backup: ~/.local/state/control-center/backups/20261021-201547-001d5b62.
- Outros temas/escalas e toque não validados nesta rodada.

Evidências: verification/alpha88/{check.log,final-install.json,
native-layout.json,media-native.png,player-controls-native.png,
final-check-output.json,final-session.json,final-session.log}.

# Continuidade da mídia e dos controles — alpha.87 (2026-10-21)

- DDC descoberto na inicialização, quando o módulo está habilitado, e em mudanças
  de telas. Sem consulta periódica. A releitura conserva a última capacidade
  confirmada para o mesmo barramento/modelo, sem permitir gravação durante a
  descoberta. Falhas retiram o estado pronto; novos monitores exigem confirmação.
- No Cinnamon real, DDC já confirmado antes de abrir; o seletor ficou visível
  imediatamente nas três reaberturas. Teste com getvcp atrasado verifica que a
  legenda não desaparece durante a leitura e que falha retira a capacidade.
- Trilha vertical de 7px com puxador de raio 7px (diâmetro 14px), antes raio 10px.
  Área de interação 42 × 128px preservada. Horizontal permanece com raio 10px.
- MPRIS usa o ID válido da faixa como identidade; alteração de título/artista
  mantém o tempo confirmado. Estados intermediários de parada, metadados vazios
  e nova identidade sem duração são agrupados por até 400ms. Durante isso,
  saltos e respostas antigas são rejeitados; uma parada persistente é aplicada.
- A espera por nova posição mantém a linha do tempo presente. Não há comandos
  sobre duração/posição antigas; tempos desconhecidos usam marcador de espera.
  Metadados sem duração, após estabilização, retiram a função indisponível.
  As esperas são limitadas às leituras e aos temporizadores pontuais, sem polling.
- Área da capa anunciada reservada com ícone simbólico até a imagem carregar;
  cargas antigas não substituem outra faixa. Escala e descarte de atores/sinais
  conferidos. A linha sob a capa divide duração e origem em duas áreas de 52px,
  centralizadas. Barra termina 8px antes da capa no renderer real.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. 25 casos de mídia e 21 de controles,
  incluindo transições em etapas, leitura lenta, respostas/sinais antigos,
  perda do dono do serviço, ausência real de duração e descarte de recursos.
- Emissor MPRIS temporário no D-Bus: seis trocas Next/Previous e um SetPosition,
  somente no emissor, sem áudio ou controle de players reais. 96 amostras confirmam
  cartão e linha do tempo sempre visíveis, com altura estável. Emissor encerrado.
- Conferência com Firefox real por leitura: player pausado em 7s preservado;
  duração e ícone centralizados nas duas metades sob a capa. Nenhum comando
  enviado ao player real. Arquivos instalados, estado dos serviços, layout de
  telas e preferências preservados; menu restaurado, sem JS ERROR/CRITICAL.
- Backup anterior à alpha.87:
  ~/.local/state/control-center/backups/20261021-195609-3f21e2e2.
  Backup da revisão final:
  ~/.local/state/control-center/backups/20261021-200109-cf8f1a76.
- Outros players reais, temas, escalas e vários monitores físicos não validados
  nesta rodada. Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha87/{check.log,final-install.json,
native-verification.json,transition-samples.json,native-layout.json,
media-native.png,player-controls-native.png,final-session.json,final-session.log}.

# Espessura dos sliders verticais — alpha.86 (2026-10-21)

- Retirada a espessura específica de 12px: os controles verticais herdam os
  mesmos 7px dos horizontais. Altura e área de interação (42 × 128px), puxador
  (raio 10px), cores e desenho nativo preservados. Regra compartilhada para
  saída, entrada, brilho nativo e DDC, sem mudança de lógica ou serviços.
- Conferidos tema e dimensões no renderer real antes/depois, com capturas.
  Os quatro controles passaram de 12px para 7px; subpágina de um DDC mantém
  formato horizontal e trilha de 7px. A área de controles continua 430 × 262px.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript, 24 testes
  Python aprovados e três ignorados. Nenhum teste novo para a mudança de CSS.
- Alpha.86 instalada, 17 arquivos e catálogos conferidos; preferências,
  estado, painel e layout de telas preservados. Menu restaurado, sem erros
  novos na sessão. Backup: ~/.local/state/control-center/backups/20261021-194040-c7f43715.
- Outros temas/escalas e uso por toque não validados nesta rodada.

Evidências: verification/alpha86/{check.log,final-install.json,
before-thickness.json,after-thickness.json,before-panel.png,after-panel.png,
final-session.json,final-session.log}.

# Indicadores de subpáginas e tema — alpha.85 (2026-10-21)

- Saída, microfone e monitores externos usam go-next-symbolic em vez da seta
  de expansão. Removido o estado antigo de lista aberta; nomes acessíveis e
  navegação permanecem. O componente usa St.Icon simbólico do tema de ícones.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript, 24 testes
  Python aprovados e três ignorados. Asserção de seta nos três controles junto
  dos casos existentes; testes de atualização do tema e superfícies neutras passam.
- Conferência no Cinnamon real: tema cinnamon, ícones Papirus-Dark, fonte Ubuntu
  e cor de texto herdadas; os três seletores abrem a subpágina correta e voltam.
  Captura visual conferida, sem JS ERROR/CRITICAL e menu restaurado fechado.
- O tema ativo tem destaque neutro: o applet usa a alternativa configurada
  rgb(53,132,228), como antes. A geometria e os fundos neutros são próprios;
  nenhuma alteração de fonte, cores, tema ou preferências nesta correção.
- Alpha.85 instalada, 17 arquivos e catálogos conferidos, estado, painel,
  layout das telas e preferências preservados. Backup:
  ~/.local/state/control-center/backups/20261021-193437-bec775cd.
- Outros temas/fontes/escalas não validados nesta rodada. Nenhum pacote,
  driver ou serviço instalado/atualizado.

Evidências: verification/alpha85/{check.log,final-install.json,
native-navigation.json,home-native.png,native-session.log,final-session.json}.

# Controles isolados e paginação responsiva — alpha.84 (2026-10-21)

- Controle isolado horizontal com ícone estático junto do título, seletor ou
  legenda acima à direita e porcentagem no fim da barra. Conferidos os limites
  reais dos atores: valor depois do slider e na mesma linha, sem rodapé vazio.
  A área da subpágina de um DDC passou de 430 × 142px para 430 × 112px;
  o popup real passou de 484 × 795px para 484 × 765px.
- A largura de 320px com som + microfone + dois DDC forma duas páginas, ambas
  com dois sliders verticais. Nenhum grupo vira pilha de barras horizontais.
  Quatro DDC usam páginas de dois; largura muito pequena reduz a quantidade
  por página. Áudio compartilha uma página com brilho somente quando cabe.
- Bolinhas e setas usam os estilos da grade; nenhum contador textual 1/2.
  Seleção de página por clique e teclado conferida no renderer real, inclusive
  foco no ponto selecionado e ausência de destaque de foco retido pelo mouse.
- Microfone em 0%, sem mute, usa ícone de nível silencioso e texto Volume: 0%.
  O botão permanece ligado à flag real de mute do Cvc. Testes cobrem 0%, níveis
  baixo/médio/alto e estado mutado, sem gravação automática de mute.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript, 24 testes
  Python aprovados e três ignorados. Os controles têm 20 casos, incluindo as
  16 combinações de capacidades, mudanças de orientação e paginação estreita.
- 25 cenários capturados no Cinnamon com dados temporários só na interface:
  controles isolados, ausentes, nativo/DDC, pares, quatro DDC, subpágina única
  e as duas páginas em largura compacta. Todos passaram sem JS ERROR/CRITICAL,
  sem alterar níveis físicos, áudio, rede ou preferências; dados temporários
  removidos e menu/ponteiro restaurados. Vários DDC foram simulados.
- Alpha.84 instalada e conferida em 17 arquivos e catálogos. Estado, painel,
  instâncias, layout das telas e preferências preservados. Player pausado
  preservado; nenhum comando de mídia necessário. Backup:
  ~/.local/state/control-center/backups/20261021-181719-0baef8a9.
- Outros temas/fontes/escalas, Orca e vários monitores físicos não validados.
  Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha84/{check.log,final-install.json,
native-layout.json,native-layout.log,case-1-native.png,external-native.png,
final-check-output.json,result.json}; verification/visual-scenarios-alpha84/{scenarios.json,
result.json,session.log,capturas-corrigidas-alpha84.zip}.

# Subpágina de brilho externo — alpha.83 (2026-10-21)

- O seletor sob o brilho nativo abre uma subpágina com título Monitores externos
  e Voltar no alto, compartilhando a navegação dos seletores de som/microfone.
  A subpágina dedica a largura aos DDC e retira a seta de retorno do rodapé.
  Sem brilho nativo, os controles externos continuam diretamente na principal.
- No Cinnamon real, com um T23i-30 DDC: popup 484 × 795px, área de controles
  430 × 142px, áudio/nativo ocultos e monitor identificado sob seu controle.
  Voltar pelo mouse limpa hover/foco antigo; Return/Escape pelo teclado restaura
  foco visível ao seletor de brilho. Alinhamento com as demais seções preservado.
- Simulação cobre quatro DDC em duas páginas, perda do grupo, tentativa de abrir
  uma subpágina cuja capacidade desapareceu, retorno e preservação dos comandos
  por monitor. Os 17 casos de controles incluem as 16 combinações de capacidades.
  Essas combinações e a largura compacta também passaram no renderer real,
  alterando somente visibilidade temporária da interface, sem mudar os serviços.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript e 24 testes
  Python aprovados, três ignorados. Conferidos 17 arquivos instalados e catálogos,
  preferências idênticas, estado, painel, instâncias e layout das telas preservados.
  Backup final: ~/.local/state/control-center/backups/20261021-173935-6f082b20.
- A primeira comparação encontrou cache de brilho diferente da nova leitura.
  O roteiro passou a atualizar essa leitura antes de comparar estados. Recarga
  monitorada confirmou três GetPercentage, nenhum SetPercentage/StepUp/StepDown
  e brilho físico idêntico antes/depois, conferido somente por leitura de sysfs.
  Não houve restauração por escrita nem alteração do backend de brilho.
- Validação final sem JS ERROR/CRITICAL; probes removidos e menu fechado.
  Player preservado pausado em 7s; nenhum comando real de volume, brilho ou mídia.
  Vários monitores físicos, Orca e outros temas/escalas não validados. Nenhum
  pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha83/{check.log,final-install.json,
first-final-install.json,brightness-reload.json,brightness-writes-monitor.log,
native-layout.json,native-layout.log,home-native.png,external-native.png,
output-native.png,input-native.png,narrow-native.png,final-session.json,result.json}.

# Cartões, paginação e alinhamento — alpha.82 (2026-10-21)

- Som e microfone no mesmo cartão; faixa alinhada ao player, cabeçalho e
  impressoras. Retirado recuo extra de 14px por lado. No Cinnamon real, largura
  de conteúdo 430px: áudio 279px, intervalo 12px, brilho 139px. Ícones alinhados.
- Paginação de quatro DDC em pares validada em simulação, sem misturar o grupo
  nativo. Altura restrita permite rolagem vertical apenas no brilho; nenhuma
  rolagem horizontal. O Power.Screen real só anuncia um percentual compartilhado.
- Validadas 16 combinações de capacidades em testes e visibilidade no Cinnamon.
  Som/microfone isolados: área de 430 × 108px. Só brilho nativo: 430 × 78px.
  Nenhum controle: área oculta. Largura compacta: conteúdo 320px, popup 374px.
- Cliques reais de entrada/saída e Voltar deixam hover=false e sem :focus;
  Return/Escape pelo teclado restaura o seletor com foco visível. A modalidade
  usa captura no palco, restrita aos eventos da central aberta.
- npm run check aprovado: typecheck, build, 32 arquivos JavaScript, 24 testes
  Python aprovados e três ignorados. Instalação conferida em 17 arquivos e
  catálogos; preferências byte a byte, estado, painel e DisplayConfig preservados.
  Backup final: ~/.local/state/control-center/backups/20261021-135207-d6ed6e89.
- Conferência final sem JS ERROR/CRITICAL, probes removidos e menu fechado.
  Um monitor DDC físico disponível; vários monitores, Orca e outros temas/escalas
  não testados fisicamente. Sem comandos reais de volume, brilho ou mídia no QA.
  Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha82/{check.log,final-install.json,
native-layout.json,native-layout.log,home-native.png,external-native.png,
case-0-native.png,case-1-native.png,case-2-native.png,case-3-native.png,
case-4-native.png,case-8-native.png,narrow-native.png,final-session.json,result.json}.

# Faixa de áudio e brilho — alpha.81 (2026-10-21)

- Som, microfone e brilho nativo em uma faixa de três cartões com seletores
  sob os ícones. Ajustes de entrada usam o Cvc existente e preservam mute;
  teste confirma que o nível do microfone não muda o volume da saída.
- Acesso aos monitores DDC sob o brilho nativo. Sem esse controle visível,
  faders DDC prontos aparecem diretamente, com modelo em legenda passiva;
  nomes duplicados recebem ordinais sem associação física inventada.
- Painéis de entrada/saída substituem a faixa com listas compactas e voltar.
  No Cinnamon real, quatro saídas e duas entradas disponíveis. Abrir qualquer
  lista preserva o popup de 484 × 915px e a área de controles de 430 × 262px.
  O painel externo mede 484 × 949px; cabeçalho e rodapé dentro de 1920 × 1036.
- Sliders de 42 × 128px com ícones alinhados; três cartões de 126px. Volume
  isolado centralizado em cartão de 136px. Modo DDC direto validado ocultando
  apenas o controle nativo na interface; serviço/capacidade não foram alterados.
  Sem comandos de volume, microfone, brilho ou gravação de preferências no QA.
- Largura compacta de 320px com três cartões de 96px, sem barra desnecessária.
  Viewport temporariamente limitado a 240px testa rolagem real: foco no brilho
  desloca o ajuste horizontal em 45px e revela o slider. Vários monitores
  (cinco DDC) cobertos por simulação. A política considera a largura alocada
  pelo St, que pode exceder a solicitada durante o ajuste do popup.
- Duração depois da barra e ícone do aplicativo na borda direita, alinhado
  à borda da capa. Preservada lógica MPRIS da alpha.80; nenhum comando de
  reprodução foi necessário nesta verificação final.
- npm run check aprovado: typecheck, build, 32 arquivos de testes JavaScript,
  24 testes Python aprovados e três ignorados. Onze casos de controles verticais
  incluem entrada silenciada, perdas de capacidade, foco e limites da rolagem;
  21 casos de mídia e regressões de navegação/fechamento continuam aprovados.
- Alpha.81 instalada/conferida com 17 arquivos e catálogos, preferências
  idênticas byte a byte, estado, painel, instâncias e DisplayConfig preservados.
  Backup antes da funcionalidade:
  ~/.local/state/control-center/backups/20261021-125730-25bda397.
  Backup antes do último ajuste da rolagem:
  ~/.local/state/control-center/backups/20261021-130511-f52a929c.
- A primeira inspeção gerou St-CRITICAL ao medir o botão desconectado de uma
  legenda passiva. Corrigido somente o roteiro para medir atores no palco;
  não era um acesso do applet. Verificação final sem JS ERROR/CRITICAL.
- Outros temas/fontes/escalas, Orca, vários monitores físicos e uso prolongado
  não validados. Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha81/{check.log,final-install.json,
native-layout.json,native-layout.log,native-layout-first-pass.log,scroll-probe.json,
home-native.png,player-levels-native.png,output-native.png,input-native.png,
external-native.png,ddc-only-native.png,volume-only-native.png,narrow-native.png,
final-session.json,result.json}.

# Alinhamento e continuidade da mídia — alpha.80 (2026-10-21)

- Reproduzida a causa adicional no Firefox real: após SetPosition, a mesma
  faixa emite Metadata sem mpris:length e Get(Position) devolve zero. A duração
  anunciada anteriormente era 881 segundos. A alpha.79 descartava esse dado.
- A alpha.80 preserva duração/posição válidas para a mesma identidade e usa
  GET_INVALIDATED_PROPERTIES do GIO. Troca de faixa/dono descarta o histórico;
  não há duração fabricada nem consultas periódicas ao player.
- Cliques XTest no slider real, com a mídia pausada: avanço de aproximadamente
  720,25s para 749,26s e retorno a 717,50s. O Firefox omitiu a duração após ambos;
  timeline, visibilidade e permissão de seek permaneceram disponíveis, sem erro.
  O teste restaurou a posição inicial dele e o ponteiro. Ao encerrar toda a
  investigação, restaurada também a posição original de 750s, mantendo pausa.
  Uma retomada de meio segundo foi usada antes para recuperar timing anunciado.
- Tempos separados: decorrido à esquerda, duração sob a capa com o ícone
  firefox obtido da DesktopEntry anunciada; nome acessível Mozilla firefox.
  Coluna da duração e capa de 104px, centros coincidentes dentro de 1px;
  barra termina antes da capa. Sem descoberta de sites/favicons.
- Cartões de 136 × 262px, fundo discreto, sliders de 42 × 128px. Ícones de
  volume/brilho no mesmo y; seletor abaixo do volume, sem deslocar o brilho.
  Título longo mantém a altura e o nome acessível completo. Volume isolado
  centraliza em um único cartão, sem reservar outro. Ausência de brilho nessa
  conferência foi simulada somente na interface; capacidades não foram alteradas.
- Cinnamon 6.6.9/X11: popup de 484 × 959px fechado nos menus internos, e
  484 × 1028px com lista de saídas ou DDC aberta. Menus com largura de 430px,
  rolagem e rodapé dentro da área útil de 1920 × 1036. Capturas finais de
  início, menus e volume isolado inspecionadas. Handler vertical isolado confirma
  topo=1, base=0, meio=0,5, seta=0,55 e roda=0,60, sem comandos de hardware.
- npm run check aprovado no código final: typecheck, build, 32 arquivos de
  testes JavaScript, 24 testes Python aprovados e três ignorados. Inclui 21
  casos de mídia, sete dos controles verticais e regressões dos detalhes.
- Instalada/conferida alpha.80: 17 arquivos e catálogos, preferências idênticas
  byte a byte, estado, painel, instâncias e DisplayConfig preservados. Sem novos
  JS ERROR/CRITICAL. Backup anterior à funcionalidade:
  ~/.local/state/control-center/backups/20261021-123247-16e46c2c.
  Backup anterior ao último ajuste de texto:
  ~/.local/state/control-center/backups/20261021-123750-576fb846.
- Outros players, temas/fontes/escalas, Orca e uso prolongado não validados
  fisicamente. Telas estreitas cobertas por simulação. Sem pacotes, drivers ou
  serviços instalados/atualizados; somente o applet e seus catálogos.

Evidências: verification/alpha80/{check.log,seek-trace-before-fix.json,
live-mpris.json,timing-recovery.json,native-click-trace-after-fix.json,
original-position-restored.json,final-install.json,native-layout.json,
native-layout.log,home-native.png,player-levels-native.png,outputs-native.png,
external-native.png,volume-only-native.png,result.json}.

# Player e controles verticais — alpha.79 (2026-10-21)

- Tempos decorrido e total agrupados junto da barra na coluna de controles do
  player, sem duração isolada abaixo da capa. Preservada proporção da imagem
  e lógica MPRIS, incluindo a correção da ocultação após falhas temporárias.
- Volume e brilho integrado usam sliders verticais na página inicial; detalhes
  e DDC continuam horizontais. Porcentagem sempre visível, dispositivo em linha
  própria e foco transferido antes de ocultar um controle indisponível.
- Um único cartão centraliza sem reservar outro; larguras abaixo de 200px
  empilham os cartões. Menus de saída e DDC ficam abaixo do conjunto, na largura
  completa, com rolagem limitada ao conteúdo disponível e rodapé acessível.
- Slider reaproveita pintura/tema e ciclo de arraste do Cinnamon. Ponteiro usa
  transformação de coordenadas para o eixo vertical; teclado/roda de brilho
  mantêm passos nativos. Papel, nome e estado vertical acessíveis preservados;
  Atk.Value continua condicionado à fábrica oferecida pela plataforma.
- `npm run check` aprovado no código final: typecheck, build, 32 arquivos de
  testes JavaScript e 24 testes Python aprovados; três testes ignorados.
  Sete casos novos cobrem capacidades isoladas, ocultação/foco, menus, limites
  do ponteiro, teclado/roda, pintura delegada e nomes longos. Os 19 casos de
  mídia e regressões das páginas horizontais continuam aprovados.
- Cinnamon 6.6.9/X11: sliders 42 × 72px com mesmo y, ícones centralizados e
  porcentagens dentro dos cartões. Menu de saída com 430px; largura do popup
  estável em 484px ao abrir saída ou DDC. Cabeçalho, controles e rodapé ficam
  na área útil de 1920 × 1036. Capturas de início, saída, DDC e apenas volume
  inspecionadas. Caso sem brilho simulado somente na visibilidade da interface,
  sem alterar capacidades do serviço ou preferências.
- No receptor isolado dos handlers reais: topo=1, base=0, meio=0,5, seta para
  cima=0,55 e roda para cima=0,60. Nenhuma operação enviada aos serviços de
  áudio/energia/reprodução. Sem novos JS ERROR/CRITICAL.
- Instalados/conferidos os 17 arquivos e catálogos. Preferências idênticas byte
  a byte, estado, painel, instâncias e DisplayConfig preservados. Backup antes
  da funcionalidade: ~/.local/state/control-center/backups/20261021-115426-de40c1e7.
  Backup antes do ajuste final: ~/.local/state/control-center/backups/20261021-115929-9dc57b1f.
- Não exercitados arraste físico contínuo, Orca, outros temas/fontes/escalas ou
  telas pequenas reais; a disposição estreita permanece coberta por simulação.
  Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha79/{check.log,vertical-tests.log,
final-install.json,native-layout.json,native-layout.log,home-native.png,
player-levels-native.png,outputs-native.png,external-native.png,
volume-only-native.png,result.json}.

# Duração alinhada à capa — alpha.78 (2026-10-20)

- Duração centralizada em uma coluna de 104px abaixo da capa, com barra
  terminando antes dessa coluna e mantendo o espaçamento normal de 8px.
  Sem capa pronta ou em disposição vertical compacta, a duração usa largura
  natural. Sem mudanças no serviço MPRIS ou no comportamento da entrada.
- `npm run check` aprovado: typecheck, build, 31 arquivos de testes JavaScript,
  24 testes Python aprovados e três ignorados. Os 19 casos de mídia incluem
  carregamento/remoção de capa e transições entre largura compacta e normal;
  continuam aprovados os casos da ocultação transitória, foco e navegação.
- Cinnamon 6.6.9/X11: capa e coluna de duração no mesmo x, com 104px. Centro
  do texto da duração coincidente com o da capa dentro de 1px; barra termina
  8px antes da imagem. Duração abaixo da área de 80px da capa. Captura apenas
  do cartão de 430 × 119px, conferida com popup mapeado antes/depois e
  inspecionada visualmente. Sem novos JS ERROR/CRITICAL.
- Instalada alpha.78 com 17 arquivos e catálogos conferidos. Preferências
  idênticas byte a byte, estado, painel, instâncias e DisplayConfig preservados.
  Backup: ~/.local/state/control-center/backups/20261020-194105-f9b7f210.
- Reprodução real preservada. Disposição estreita e ausência de capa cobertas
  por simulação; outros temas, fontes, escalas e Orca sem validação física.
  Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha78/{check.log,final-install.json,
native-layout.json,native-layout.log,media-native.png,result.json}.

# Continuidade da barra de mídia — alpha.77 (2026-10-20)

- Reproduzido em teste um caminho para a ocultação: erro na leitura após
  SetPosition apagava a posição conhecida, embora faixa, duração e capacidades
  continuassem disponíveis. Eventos Seeked inválidos tinham o mesmo efeito.
- A posição válida da mesma identidade agora é preservada. Uma única nova
  leitura após 250ms recupera a sincronização, quando possível; revisões mais
  novas cancelam a tentativa. Sem consultas contínuas ou confirmação presumida
  da posição pedida. Faixa nova e dados inicialmente ausentes mantêm validação.
- `npm run check` aprovado: typecheck, build, 31 arquivos JavaScript e 24 testes
  Python aprovados; três testes de interface ignorados. Dezoito casos de mídia,
  incluindo falha transitória após seek, eventos negativos/nulos/NaN, foco
  preservado, recuperação sem Seeked e limite de uma repetição da leitura.
- Cinnamon 6.6.9/X11: amostras inválidas descartadas pela função em execução,
  preservando posição, timestamp e revisão do player Firefox. Barra disponível
  antes/depois, visível e habilitada com popup aberto. Barra/corpo com mesmo
  x e 410px, abaixo das colunas. Sem novos JS ERROR/CRITICAL.
- Instalada alpha.77, com 17 arquivos e catálogos conferidos. Preferências
  idênticas byte a byte, estado, painel, instâncias e DisplayConfig preservados.
  Backup: ~/.local/state/control-center/backups/20261020-193616-369af3c3.
- A sequência de falha/repetição foi exercitada na suíte; no Cinnamon foi
  conferido o descarte de dados inválidos sem comandos de reprodução.
  Não reposicionada a mídia real nesta validação nem testados outros players,
  Orca ou uso prolongado. Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha77/{check.log,media-tests.log,
final-install.json,native-retention.json,native-retention.log,result.json}.

# Largura da barra de mídia — alpha.76 (2026-10-20)

- Barra movida para uma linha abaixo do texto, controles e capa, compartilhando
  os recuos do cartão. Proporção da imagem, ordem compacta e fechamento mantidos.
- `npm run check` aprovado: typecheck, build, 31 arquivos JavaScript e 24 testes
  Python aprovados; três testes de interface ignorados. Asserção estrutural
  confirma que a barra é irmã das duas colunas, com expansão horizontal.
- Cinnamon real: barra e corpo com 410px e mesmo x, barra abaixo dos 80px do
  corpo. Antes, a barra tinha 290px na coluna de texto. A captura coincidiu
  com fechamento externo do popup e não serve como evidência visual do cartão.
  Navegação e teclado isolado sem novos JS ERROR/CRITICAL.
- Instalados/conferidos os 17 arquivos; preferências byte a byte, estado,
  painel, instâncias e DisplayConfig preservados. Backup:
  ~/.local/state/control-center/backups/20261020-193202-42a4aa07.
- Não reposicionada a mídia real nesta conferência. Posteriormente o usuário
  reportou ocultação ao navegar, tratada separadamente na alpha.77.

Evidências: verification/alpha76/{check.log,final-install.json,native-ui.json,
native-ui.log,media-native.png,result.json,position-diagnosis.json,
seek-regression-before-fix.log}.

# Posição da mídia — alpha.75 (2026-10-20)

- Barra nativa com posição, duração e navegação condicionada a CanControl,
  CanSeek e TrackId válido. Sem dados válidos, oculta; sem permissão, informativa.
- Position lida de forma assíncrona pelo dono único. Seeked, metadados, estado
  e velocidade sincronizam o relógio monotônico, sem consultas periódicas.
  SetPosition recebe TrackId e microssegundos; a leitura posterior confere o
  estado real. Respostas antigas e comandos de faixa/player anterior descartados.
- Prévia local durante arraste; operação ao soltar; teclado/roda agrupados.
  Player lento mantém foco e último ajuste. Trocas e fechamento cancelam entrada
  pendente e liberam grab. Perda de suporte move foco antes de desativar a barra.
- `npm run check` aprovado: typecheck, build, 31 arquivos de testes JavaScript,
  24 testes Python aprovados e três ignorados. Dezesseis casos novos cobrem
  capacidades, dados inválidos, velocidade/pausa, múltiplos players, respostas
  tardias, falhas, foco, teclado, arraste, navegação e limpeza de recursos.
- Conferência real no Cinnamon 6.6.9/X11 com Firefox pausado: posição 0:12,
  duração 8:27, barra habilitada conforme CanSeek. Captura inspecionada.
  Tecla direita no slider nativo com serviço isolado resultou em uma operação
  de 50% para 60%. Timer ausente em pausa, página de detalhe e após fechamento.
  Sem reposicionar a mídia real ou alterar seu estado de reprodução.
- Instalados e conferidos 17 arquivos e catálogos. Preferências idênticas byte
  a byte, estado, painel, instâncias e DisplayConfig preservados. Sem novos
  JS ERROR/CRITICAL na instalação ou na navegação.
- Backup anterior à funcionalidade:
  ~/.local/state/control-center/backups/20261020-192715-e2903d06.
  Backup anterior ao ajuste final de foco:
  ~/.local/state/control-center/backups/20261020-192943-2f1e52a1.
- Não testados reposicionamento de mídia real, outros players físicos, Orca ou
  uso prolongado. Nenhum pacote, serviço ou driver instalado/atualizado.

Evidências: verification/alpha75/{check.log,final-install.json,native-ui.json,
native-ui.log,media-native.png,result.json}. Contrato:
https://specifications.freedesktop.org/mpris/latest/Player_Interface.html.

# Organização da página Monitores — alpha.74 (2026-10-20)

- Removido o botão de configurações dos atalhos de teclado. A página mostra
  somente a combinação existente do sistema, Super+P nesta sessão, ao lado
  do título dos modos. Nenhum atalho novo é registrado ou interceptado.
- Modos ordenados como somente integrada, somente externas, estender e
  espelhar. Removidos os parágrafos explicativos da página; a ajuda contextual
  também deixa de vazar para páginas que não a utilizam.
- Informações físicas passam a identificar Escala 100%, conector e tela
  principal, com quebra de linha. A escala não representa brilho. Telas
  inativas são identificadas como tal; um grupo espelhado não marca duas
  telas físicas como principais. Ordenação: principal, ativa, integrada,
  conector. Frequências fracionárias e escala 125% cobertas por simulação.
- Atualizar fica no cabeçalho de telas conectadas, usando o componente comum.
  O feedback espera tanto a consulta nativa quanto DDC/CI, impede consultas
  manuais duplicadas e preserva erros de qualquer integração. O rodapé contém
  somente o acesso às configurações de monitores.
- `npm run check` aprovado no código final: typecheck, build, 30 arquivos de
  testes JavaScript e 24 testes Python; três testes de interface ignorados.
  Os 16 casos de monitores incluem ordem, identificação, atalhos, cabeçalho,
  atualização conjunta, falhas, perda do serviço e ajuda contextual.
- Conferência real no Cinnamon 6.6.9/X11: HDMI-1 principal e eDP-1, ambas
  1920 × 1080, 60 Hz, escala 100%. Captura inspecionada: modos na ordem
  prevista, Super+P compacto, informações legíveis, atualização no cabeçalho
  e ausência do botão de configurações dos atalhos.
- Atualização real acompanhada de running para done e de volta ao ícone
  view-refresh-symbolic. Popup permaneceu aberto durante a consulta. Sem
  novos JS ERROR/CRITICAL na instalação ou na navegação e atualização.
- Instalados e conferidos os 17 arquivos do pacote alpha.74. Preferências
  idênticas byte a byte, painel, instâncias e estado preservados. O estado
  completo DisplayConfig antes/depois ficou idêntico tanto na instalação
  quanto na conferência da página.
- Backup anterior à instalação final:
  ~/.local/state/control-center/backups/20261020-190615-2f19cee2.
- Nenhuma troca real de modo ou ajuste de brilho acionado. Não testados
  fisicamente hotplug, tampa fechada, Wayland, outras GPUs ou Orca.
  Nenhum pacote, driver ou serviço instalado/atualizado.

Evidências: verification/alpha74/{check.log,final-install.json,
native-ui.json,native-ui.log,displays-native.png,result.json}.

# Monitores e projeção — alpha.73 (2026-10-20)

- Novo botão Monitores na grade e no editor de ordem/visibilidade, com preferência
  independente do brilho DDC/CI. As preferências antigas mantêm seus valores;
  o novo controle é acrescentado ao final da ordem existente sem regravá-la.
- Modos rápidos: somente tela integrada, espelhar, estender e somente telas
  externas, filtrados por enum, política can_switch_config, presença de telas
  internas/externas e resolução comum. O backend mantém a validação final.
- Ações usam MonitorManager.switch_config e conferem get_switch_config; nenhuma
  geração de layout, escrita em arquivos de monitores ou comando xrandr.
  São mudanças temporárias do compositor, sem confirmação de persistência.
  Posicionamento personalizado e confirmação de ajustes persistentes continuam
  em cinnamon-settings display. O atalho de teclado do sistema é apenas lido.
- GetCurrentState é consultado de forma assíncrona, pelo dono D-Bus verificado,
  em inicialização e eventos. Respostas antigas são descartadas; indisponibilidade
  oculta modos e mantém acesso às configurações. Não depende de DDC/CI.
- `npm run check` aprovado no código final: typecheck, build, 30 arquivos de
  testes JavaScript e 24 testes Python; três testes de interface ignorados.
  Os dez casos novos cobrem capacidades ausentes, falta de resolução comum,
  política do compositor, seleção pelo enum nativo, hotplug, respostas tardias,
  falha sem fallback, layouts parciais/mistos, atalhos e destruição dos sinais.
- Leitura real no Cinnamon 6.6.9/X11: HDMI-1 e eDP-1, ambas em 1920 × 1080,
  60 Hz, escala 100%, modo Estender. Os quatro modos têm requisitos anunciados
  neste conjunto. Atalho lido: Super+P / Display, sem novo registro de hotkey.
- Instalados 17 arquivos e catálogos conferidos. Painel, instâncias, layout e
  valores das preferências anteriores preservados. Inspecionadas capturas da
  grade e página Monitores, com modos separados das informações das telas.
  Recarga e navegação finais sem novos JS ERROR/CRITICAL.
- As leituras em cache do brilho variaram entre snapshots de recarga; o campo
  genérico state_preserved do instalador não certifica esse estado físico.
  Verificação adicional com dbus-monitor observou somente GetPercentage e
  GetCurrentState, sem SetPercentage, StepUp/StepDown ou ApplyConfiguration.
  O estado completo DisplayConfig antes/depois permaneceu idêntico.
- Backup anterior à funcionalidade:
  ~/.local/state/control-center/backups/20261020-183728-05d33c22.
  Backup anterior ao ajuste visual final:
  ~/.local/state/control-center/backups/20261020-184003-94008f74.
- Nenhuma troca real de modo foi acionada. Não foram testados fisicamente
  desconexão, tampa fechada, três telas, Wayland ou combinações de GPU/driver.
  Nenhum pacote, serviço ou driver instalado/atualizado.

Evidências: verification/alpha73/{check.log,native-service.json,
final-install.json,install-session.log,native-captures.json,displays-native.png,
home-native.png,read-only-reload.json,reload-dbus.log,before-display-state.txt,
after-display-state.txt,result.json}.

Contratos conferidos no GIR/API em execução e fontes primárias do Cinnamon/Muffin:
- https://github.com/linuxmint/muffin/blob/6.6.3/src/backends/meta-monitor-manager.c
- https://github.com/linuxmint/muffin/blob/master/src/org.cinnamon.Muffin.DisplayConfig.xml
- https://github.com/linuxmint/cinnamon/blob/6.6.9/js/ui/windowManager.js
- cs_display.py, cs_keyboard.py e o parser de argumentos instalados do cinnamon-settings.

# Integração das auditorias — alpha.72 (2026-10-20)

Os oito achados confirmados na revisão da alpha.71 foram tratados nos fontes.
As melhorias válidas da auditoria agora fazem parte do pacote completo instalado.

| Ponto | Resultado |
| --- | --- |
| Dispositivos removíveis | Restaurado Gtk.MountOperation para montagem/ejeção/desmontagem. O popup libera o grab antes da operação. Identidade, cancelamento e ausência de remoção forçada preservados; erros continuam disponíveis ao reabrir a central. |
| Descoberta DDC vazia | O contador termina também com zero monitores. Testado novo refresh após resultado vazio, seguido de descoberta de monitor conectado. |
| Foco das listas | Linhas sem mudança ficam anexadas. Reordenação só ocorre quando a posição muda; foco preservado em atualização e reordenação no St real. |
| Alinhamento | St.Button/St.Bin usam St.Align.MIDDLE e os preenchimentos adequados. Outros atores mantêm seus enums próprios. |
| Ícone do cabeçalho | Verificação pelo tema GTK3 e fallback para start-here-symbolic quando o nome não existe; caminhos de arquivo continuam validados. |
| Acessibilidade dos sliders | Removidos atributos JS sem efeito. Valor e estado atualizam o nome acessível também durante interação. Fábrica St.GenericAccessible usada somente quando disponível, com faixa e alterações pela ação existente. No Cinnamon 6.6.9 ela está ausente: mantidos slider nativo, papel, nome e teclado; não há promessa de Atk.Value nessa versão. |
| Capas de mídia | Escopo da capa anterior encerrado antes de substituí-la. Trinta trocas simuladas não aumentam os disposers do popup; sinais antigos liberados. |
| Players cancelados | Destruir a criação pendente também remove o vínculo no escopo pai. Vinte cancelamentos, inclusive callbacks tardios, não acumulam disposers nem players. |

- `npm run check` aprovado no pacote final: typecheck, build, 29 arquivos de
  testes JavaScript e 24 testes Python; três testes de interface ignorados.
  Testes de paginação passaram a conferir pseudo classes e CSS do tema.
- Conferidos widgets reais temporários no Cinnamon: ator acessível vinculado ao
  slider, papel SLIDER, nome de 43% passando a 53% pela seta nativa do teclado,
  preservando o estado Muted. Sem alterações de áudio/hardware. Foco preservado
  em listas inalteradas e reordenadas. Sem novos JS ERROR/CRITICAL nesse teste.
- A tentativa inicial de associação manual ATK apresentou avisos críticos na
  recarga e foi retirada; a alpha.71 foi restaurada durante a correção. O código
  final usa apenas capacidades nativas disponíveis, sem tipos acessíveis próprios.
  A fábrica opcional foi exercitada em simulação, pois não existe nesta sessão.
- Instalada e recarregada a alpha.72 completa: 17 arquivos e catálogos conferidos,
  preferências byte a byte, painel, instâncias e estados de rede/áudio/energia
  preservados. Recarga final e navegação nas páginas Wi-Fi, Energia e início
  sem novos JS ERROR/CRITICAL. Capturas inspecionadas visualmente.
- Backup da instalação final:
  ~/.local/state/control-center/backups/20261020-181647-68d53be9.
- Bateria real em 32% com ícone visível no painel e cabeçalho. Função conferida
  novamente com 94/95/99/100 e estados de carregamento/carga completa/descarga,
  sem escrever no proxy ou hardware. A cobertura de 0–100% e oito temas da
  alpha.71 continua válida: a função não mudou. UPower mantido em 1.90.9 e ação
  de limite de carga indisponível/oculta neste equipamento.
- Nenhum pacote, driver ou serviço instalado/atualizado. Não foram acionados
  volumes criptografados ou remoções físicas; Orca e uso prolongado continuam sem
  validação real. Wi-Fi estava desligado e permaneceu assim; conexões e ordenação
  permanecem cobertas pela suíte simulada, sem conexão real nesta verificação.

Evidências finais: verification/alpha72/{check.log,native-validation.json,
native-validation.log,final-install.json,install-session.log,native-battery.json,
native-captures.json,home-native.png,power-native.png,wifi-native.png}.
O registro first-install-failed documenta a tentativa retirada, não o pacote final.

Fontes de contrato:
- https://docs.gtk.org/gio/method.Volume.mount.html
- https://docs.gtk.org/atk/iface.Value.html
- https://gnome.pages.gitlab.gnome.org/gnome-shell/st/class.GenericAccessible.html
- GIR e slider.js instalados do Cinnamon 6.6.9.

# Ícones de bateria e revisão das auditorias — alpha.71 (2026-10-20)

- Falha identificada: a função gerava battery-level-100-charging-symbolic de 95%
  a 100% durante carregamento; o nome não existe nos oito temas conferidos.
  Substituído por battery-full-charging-symbolic, preservando estado Charging.
- Validada a função para 1.414 combinações de porcentagem 0–100, estado 0–6 e
  flag de limite. Bateria secundária, UPS e níveis aproximados também cobertos.
  Conferidos e decodificados 29 nomes de ícone nos temas Papirus-Dark (ativo),
  Papirus, Papirus-Light, Mint-Y, Mint-X, Mint-L, Adwaita e HighContrast, tamanhos
  16/24/32 e escalas 1/2: 1.392 decodificações com conteúdo visível.
- Alpha.71 aplicada em pacote isolado a partir da versão em uso. Conferência por
  bytes garante que somente batteryIcon, VERSION e metadata.version mudaram.
  A suíte desse pacote passou: 28 arquivos JavaScript e 24 testes Python; três
  testes de interface ignorados. Os demais arquivos e catálogos permaneceram iguais.
- Conferida a sessão real: painel e cabeçalho com textura/ícone resolvido. Valores
  sintéticos 94/95/99/100 com estados Charging/Fully charged/On battery foram
  passados à função sem alterar o proxy ou a carga real do UPower. O serviço ficou
  em 1.90.9; política de limite indisponível mantida. Sem novos JS ERROR/CRITICAL.
- Preferências byte a byte, painel, instâncias e estados de rede/áudio/energia
  preservados. Backup: ~/.local/state/control-center/backups/20261020-174719-4dfd2061.
- Não houve instalação de pacotes ou alteração de hardware. Outros níveis reais
  da bateria, Orca e volumes criptografados não foram acionados fisicamente.

## Verificação das correções enviadas nas três auditorias

Comparação com a alpha.70 instalada, incluindo fluxos chamados e testes. Cenário:
uma sessão desktop contínua do Cinnamon 6.6.9 com possíveis múltiplas instâncias.
Na alpha.71, as alterações da auditoria foram preservadas no repositório e não aplicadas à sessão.
Typecheck/build dos fontes atuais passaram; a suíte JavaScript falhou em quatro
arquivos. Bateria/alinhamento, ícone do cabeçalho e montagem apontam regressões;
a expectativa de estilo inline na paginação precisa acompanhar a mudança para CSS.

| Nº | Estado | Ponto | Caso confirmado | Ajuste necessário |
| --- | --- | --- | --- | --- |
| 1 | Corrigir antes de aplicar | `services/drives.ts:64` — Montagem perde interação do sistema | As duas operações passaram a receber null no lugar de Gtk.MountOperation. Volumes que pedem senha e remoções que precisam perguntar sobre processos abertos perdem esse caminho de interação. | Restaurar a operação nativa e liberar o grab do popup durante os diálogos. |
| 2 | Corrigir antes de aplicar | `services/optional-commands.ts:182` — Descoberta DDC fica presa sem monitores | Com zero resultados, done() decrementa pending de 0 para -1 e retorna antes de finalizar. scanning permanece true, a animação não termina e nova detecção é ignorada. | Preservar o caso zero antes do decremento, como no contador anterior. |
| 3 | Corrigir antes de aplicar | `ui/widgets.ts:835` — Atualização da lista perde foco | KeyedList remove e recoloca todas as linhas, mesmo sem mudança de ordem. No St real, essa remoção limpa o foco de teclado; o código não o restaura. | Não desanexar linhas sem mudança e preservar/restaurar foco quando houver movimento real. |
| 4 | Corrigir antes de aplicar | `ui/control-center.ts:164` — Enum incorreto no alinhamento | A propriedade y-align de St.Button é StAlign. Clutter.ActorAlign.CENTER vale 2, o mesmo valor de St.Align.END; St.Align.MIDDLE vale 1. A mudança desloca bateria e capa em vez de centralizar. | Usar o enum do tipo real da propriedade e preservar x_fill/y_fill quando aplicáveis. |
| 5 | Corrigir antes de aplicar | `ui/control-center.ts:1006` — Ícone inválido não chega ao fallback | Definir icon_name não lança exceção quando o nome é inexistente. Após retirar has_icon(), o catch não seleciona start-here-symbolic para nomes como does-not-exist. | Restaurar a verificação funcional no GTK3 disponível ou oferecer nomes alternativos no GIcon. |
| 6 | Correção incompleta | `ui/widgets.ts:612` — Propriedades de valor acessível não existem | accessible_value_now/min/max são atributos JavaScript, não propriedades nativas deste ator. O St.DrawingArea do slider não implementa Atk.Value nesta sessão; o valor não passa a ser exposto por essa interface. | Remover atributos sem efeito e usar uma implementação real da interface de valor acessível, preservando o nome acessível já existente. |
| 7 | Correção incompleta | `ui/control-center.ts:970` — Capas antigas ficam retidas pelo escopo do popup | Cada capa registra uma nova conexão no escopo que dura toda a vida da central. Destruir a textura anterior não remove o disposer que ainda a referencia. Trinta capas aumentaram a lista em trinta registros. | Vincular a conexão ao tempo de vida da capa e liberar a anterior quando a URL mudar. |
| 8 | Correção incompleta | `services/media.ts:68` — Players cancelados mantêm escopos no pai | drop() destrói o escopo e apaga pendingNames, mas não remove o disposer registrado em add(). O callback cancelado só chama detach() se o registro ainda existir. Vinte cancelamentos deixaram vinte registros no pai. | Executar detach também no cancelamento/drop e nas respostas descartadas. |

Verificações nativas adicionais: y-align de St.Button é StAlign; CENTER do
Clutter tem valor 2 (END do St), e MIDDLE do St é 1. Remover/recolocar um botão
focado perde o foco real. O slider legado usa St.DrawingArea/St_WidgetAccessible:
accessible-value-now não é propriedade nativa e o acessível não implementa
Atk.Value; atribuição JS não altera esse contrato. GTK3 e Gtk.MountOperation
estão disponíveis no Cinnamon testado. A documentação GIO define mount_operation
nulo como ausência de interação, portanto não substitui o fluxo de autenticação.

Exemplos válidos/aceitáveis: nomes e papéis acessíveis dos botões, enable() nos
controles DDC, propagação do erro de impressão, guardas de callback, cache do ícone
do tile e CSS para hover. O teste de paginação deve conferir pseudo classes/CSS,
sem exigir a string de estilo inline antiga.

Exemplos de alertas não comprovados: o fall-through network→wifi compartilha ações
intencionalmente; não as duplica. commandAsync já verifica scope.alive, teclado já
possui destruição explícita, keyOwners só recebe a instância após registrar com
sucesso, e a alegação de snapshot baseada em !resuming || !prior contém uma
avaliação booleana incorreta. Hipótese futura de GTK4 não prova incompatibilidade
no Cinnamon 6.6.9/GTK3 nem justifica remover as APIs de interação existentes.

Fontes primárias:
- https://docs.gtk.org/gio/method.Volume.mount.html
- https://docs.gtk.org/gtk3/class.MountOperation.html

Evidências: verification/alpha71/{check.log,isolated-tests.log,
root-python-tests.log,theme-icon-validation.json,native-battery.json,
audit-review.json,audit-ddc-empty.json,audit-native-api.json,
audit-native-focus-atk.json,audit-media-art-retention.json,
audit-media-pending-retention.json,package-scope.json,result.json}.

# Capacidade antes de mostrar a ação — alpha.70 (2026-10-20)

- Orientação do usuário aplicada: nenhum pacote, dependência ou serviço instalado
  ou atualizado. Proposta de atualização do UPower cancelada; pacotes preparados
  removidos. Atualizados somente os arquivos do applet já existente e recarregadas
  suas instâncias. UPower preservado na versão 1.90.9 e no mesmo dono D-Bus.
- A ação de limite de carga exige ChargeThresholdSupported=true e uma máscara
  uint32 válida de ChargeThresholdSettingsSupported com operações reconhecidas
  (início, fim ou modo de firmware). Campo ausente, inválido, vazio ou só com
  bits desconhecidos deixa informações da bateria disponíveis sem ação.
  O booleano da API antiga, sozinho, não habilita gravações; não há suposição de
  fabricante/versão, instalação de backend ou escrita para descobrir suporte.
- Estado de limite já ativo continua legível mesmo quando a alteração não está
  disponível. Sinais de capacidade/invalidação atualizam a ação; a proteção
  após falhas confirmadas do backend continua ativa na implementação existente.
- Typecheck/build e 28 arquivos de testes JavaScript aprovados; 24 testes Python
  passaram e três testes de interface foram ignorados. Os 19 casos de energia
  cobrem capacidades ausentes/inválidas/conhecidas, chegada/invalidação,
  recriação do applet, guarda na chamada direta e estado ativo somente de leitura.
- Conferida a alpha.70 em execução no Cinnamon 6.6.9: bateria e estado de carga
  visíveis, ação oculta e desabilitada, sem aviso de erro desde a primeira abertura
  e ao reabrir. UPower tem flag geral=true, mas não anuncia a propriedade detalhada.
  Captura da página Energia conferida visualmente. Nenhum botão de carga acionado.
- Modo e limiares lidos do driver preservados: [Trickle] e 50/80 antes/depois.
  Conferidos 17 arquivos do applet; preferências idênticas byte a byte, painel,
  instâncias e estados de rede/áudio/energia preservados. Sem novos JS ERROR
  ou CRITICAL. A validação não alterou propriedades do serviço nem firmware.
- Limitação deliberada: serviços antigos sem a descrição detalhada não oferecem
  alteração de limites, inclusive em equipamentos nos quais o booleano antigo
  era suficiente. Não se afirma que o hardware físico não possui o recurso;
  falta o contrato de capacidade exigido pela integração atual da central.
- Outros hardwares não foram testados fisicamente; casos positivos usam simulação.
- Backup: ~/.local/state/control-center/backups/20261020-124118-c49175ce.
- Evidências: verification/alpha70/{check.log,final-install.json,
  native-availability.json,energy-without-unsupported-action.png,result.json}.

# Disponibilidade do limite de carga — alpha.69 (2026-10-20)

- Alpha.69 instalada e recarregada no Cinnamon 6.6.9. Conferidos 17 arquivos,
  preferências idênticas byte a byte, painel, instâncias e estados de rede,
  áudio e energia preservados; sem novos JS ERROR ou CRITICAL.
- Baterias sem suporte anunciado não têm ação. Falta de suporte, método ausente
  e falha de gravação confirmada retiram a ação; não há repetição automática.
  A capacidade retorna com mudança explícita de ChargeThresholdSupported ou
  redetecção do dispositivo/serviço. Propriedades comuns, limpeza do aviso,
  permissão negada e timeout não são tratadas como mudança de capacidade.
- Typecheck/build e 28 arquivos de testes JavaScript aprovados; 24 testes Python
  passaram e três testes de interface foram ignorados. Os 18 casos de energia
  incluem botão real da UI em simulação, ausência de suporte, erro nativo de
  gravação, retirada da ação, mudança de capacidade, troca de dono do daemon,
  confirmação e distinção entre falha do backend e falhas transitórias.
- Investigação somente de leitura: Dell Latitude 3440, UPower 1.90.9, driver
  anuncia [Trickle] Fast Standard Adaptive Custom, limites atuais 50/80.
  A versão 1.90.9 não seleciona Custom ao ativar a função; a implementação foi
  acrescentada no 1.90.10. A diferença foi conferida no código-fonte upstream
  distribuído pelo arquivo oficial Debian. Isso identifica uma incompatibilidade,
  mas não comprova que atualizar o serviço elimine toda rejeição do firmware.
- Preparada atualização pontual de upower, libupower-glib3 e
  gir1.2-upowerglib-1.0 para 1.90.10-1. Índice assinado validado com chaveiro
  Debian, SHA-256 dos três pacotes conferido e simulação aprovada: três
  atualizações, nenhuma dependência adicional ou remoção. Pacotes 1.90.9-1
  baixados para reversão. Nenhuma fonte APT ou pin adicionado ao sistema.
- PROPOSTA DE ATUALIZAÇÃO CANCELADA pelo usuário na alpha.70. Nenhum pacote
  foi instalado; os downloads preparados foram removidos. Na alpha.69, a
  proposta ainda aguardava autorização administrativa por alterar um serviço
  fora dos repositórios atuais do LMDE. O serviço real permanece 1.90.9 e limited=false.
  Não foi repetida a chamada de gravação já conhecida como falha nesta revisão.
  Ativação, desativação e imposição física do limite continuam não validadas.
- Script de validação nativa preparado exige UPower 1.90.10 antes de acionar
  os botões. Confere flag D-Bus, modo Custom/normal e limites lidos do driver,
  sem escrita direta em sysfs. Ainda não executado, pois depende da autorização.
- Backup anterior à atualização final do applet:
  ~/.local/state/control-center/backups/20261020-123354-64d5f9fd.
- Evidências: verification/alpha69/{check.log,final-install.json,
  hardware-diagnosis.json,result.json,verify-charge-native.py,upower-update/PLAN.md}.

# Limite de carga — falha do serviço/driver — alpha.68 (2026-10-20)

- Investigada a falha reportada pelo usuário no caminho Power mode > Energy.
  O botão chama o método existente EnableChargeThreshold do UPower. Suporte é
  anunciado, mas a chamada retorna org.freedesktop.UPower.GeneralError com
  falha de gravação e erro de entrada/saída em charge_control_start_threshold.
- Diagnóstico real no Cinnamon 6.6.9 / UPower 1.90.9 / kernel 7.2.9+deb13-amd64.
  UPower anuncia início/fim 75/80 e flag desativada; leitura de sysfs mostra
  50/80 antes e depois das tentativas. Isso não certifica que o firmware imponha
  esses limiares fisicamente. O applet continua consumindo a API do UPower;
  as leituras de sysfs pertencem somente à investigação, sem gravações diretas.
- A primeira reprodução ocorreu sem carregador; o usuário confirmou a mesma
  falha com carregador. A verificação após instalação também exibiu Charging
  no UPower e repetiu a rejeição, com os limiares existentes preservados.
- Mensagem específica e traduzida para a falha conhecida de gravação, sem expor
  caminhos recebidos do serviço. A classificação restringe-se a GeneralError
  do UPower com o prefixo de escrita conhecido; outros erros mantêm seu tratamento.
  A API não fornece erro tipado mais específico; mudança de texto cai no aviso
  genérico. O estado desativado deixa de prometer carga completa.
- O teste usa o botão da interface, sem chamada direta redundante ao serviço.
  Simula erro nativo código 36, estado preservado, aviso, retry explícito e
  limpeza do erro após sucesso simulado. Permissões, readback, remoção e
  propriedade alterada por outro cliente continuam cobertos pelos casos existentes.
- Verificação completa aprovada: typecheck/build, 28 arquivos JavaScript;
  24 testes Python passaram e três testes de interface foram ignorados pelo ambiente.
  O arquivo de melhorias de energia contém 17 casos. Catálogos en/pt_BR/es
  e template POT incluem as duas mensagens novas.
- Alpha.68 instalada/recarregada; conferidos 17 arquivos, preferências idênticas
  byte a byte, painel, instância e estados de rede/áudio/energia preservados.
  Tentativa real pelo botão mostrou a mensagem correta, manteve limited=false,
  botão de nova tentativa disponível e limiares 50/80. Captura conferida;
  sem novos JS ERROR ou CRITICAL.
- Backup: ~/.local/state/control-center/backups/20261020-121229-d8f77fd0.
- A ATIVAÇÃO REAL CONTINUA NÃO RESOLVIDA. Esta revisão corrige o diagnóstico e
  a cobertura, sem alterar kernel, driver, firmware, permissões ou limiares por
  outro caminho. Não há fallback de controlador ou repetição automática.
  Não foram validados carga física completa, ciclos prolongados de suspensão,
  reinício do UPower ou outros hardwares nesta revisão.
- Evidências: verification/alpha68/{check.log,final-install.json,
  hardware-diagnosis.json,native-charge.json,charge-result-native.png,result.json}.

# Abertura unificada da central — alpha.67 (2026-10-20)

- Página inicial, estados em cache, tema e dimensões são preparados antes de
  abrir o menu nativo. A abertura usa somente opacidade por 120 ms no popup
  inteiro, respeitando animações e efeitos de menus do Cinnamon.
- O ajuste de tamanho não invalida a grade quando colunas e controles continuam
  iguais. Mudanças reais de colunas/controles continuam refazendo a distribuição.
- Reabertura rápida cancela transições anteriores e remove dimensões fixadas
  pelo fechamento nativo. Fechamento, menu stack/grab, atalhos e leituras
  assíncronas de dispositivos continuam sob as APIs existentes.
- Reproduzido no Cinnamon 6.6.9 antes da correção: primeiro quadro com o menu
  deslocado cerca de 362 px da posição final e cinco eventos de mapeamento na
  grade durante a abertura, incluindo desmontagens/remontagens.
- Alpha.67 instalada/recarregada e abertura observada após uma página de detalhes.
  Nos 14 quadros capturados, geometria de popup, cabeçalho, grade, volume, brilho
  e rodapé permaneceu estável, com todos os grupos disponíveis já mapeados no
  primeiro quadro. Sem transição de posição e com um único evento de mapeamento
  na grade. Observação registra geometria/opacity em paint; não é um vídeo.
- Verificação completa aprovada: typecheck/build, 28 arquivos JavaScript;
  24 testes Python passaram e três testes de interface foram ignorados pelo ambiente.
  O arquivo de abertura/fechamento contém oito casos: preparação antes da exibição,
  grade estável, mudança de colunas, efeitos desativados, reabertura rápida e
  preservação de páginas/seletores durante o fechamento.
- Verificados 17 arquivos instalados. Preferências idênticas byte a byte, painel,
  instâncias e estados de rede/áudio/energia preservados. Sem novos JS ERROR ou
  CRITICAL durante instalação e observação. Nenhum controle de dispositivo foi
  acionado pela validação da abertura.
- Backup: ~/.local/state/control-center/backups/20261020-115823-21e737ea.
- Não foram testados Orca real, outras versões do Cinnamon ou outras composições
  de monitores/painéis físicos. Dados ainda não fornecidos pelos serviços continuam
  chegando por eventos; a abertura não espera por consultas de hardware.
- Evidências: verification/alpha67/{check.log,final-install.json,
  before-opening.json,after-opening.json,opening-comparison.json,result.json}.

# Transições suaves da atualização — alpha.66 (2026-10-19)

- Trocas entre seta, confirmação e aviso usam Actor.ease do Cinnamon: 100 ms
  para desaparecer e 150 ms para reaparecer. O desenho e a rotação são trocados
  em opacidade zero, evitando o salto da seta para a posição inicial.
- Atualizações do mesmo estado não reiniciam a transição. Nova tentativa
  cancela a anterior; fechar o popup ou desativar animações encerra o efeito
  e restaura opacidade plena. Destruição limpa transições e temporizadores.
- Verificação completa aprovada: typecheck/build, 28 arquivos JavaScript;
  24 testes Python passaram e três testes de interface foram ignorados pelo ambiente.
  O arquivo de feedback contém 20 casos, incluindo ambas as trocas, cliques
  durante o efeito, animações reduzidas, ocultação e destruição do componente.
- Alpha.66 instalada e recarregada no Cinnamon 6.6.9. Validado o componente
  instalado em um ator nativo transparente e sem interação: giro, fade de
  saída/entrada, confirmação breve e retorno à seta. Amostras registraram
  opacidades intermediárias reais nos dois ícones. A seta manteve sua rotação
  durante a saída e o componente oculto ficou sem transições ativas.
- O teste isolado não consultou dispositivos e preservou a página e a abertura
  do menu. O ator de teste foi destruído. Sem novos JS ERROR ou CRITICAL.
- Conferidos 17 arquivos; preferências idênticas byte a byte, painel, instância
  e estados de rede/áudio preservados. O brilho reportado variou de 75% para 30%
  nas leituras da instalação; causa não determinada e nenhum ajuste foi solicitado
  nesta validação. Não foram testados Orca real nem outras versões do Cinnamon.
- Backup: ~/.local/state/control-center/backups/20261020-025435-acf5aadc.
- Evidências: verification/alpha66/{check.log,final-install.json,
  native-transition.json,result.json}.

# Confirmação breve da atualização — alpha.65 (2026-10-19)

- Após sucesso, o botão mostra confirmação durante 1,2 segundo e volta à seta
  circular. Falhas mantêm o aviso. O resultado do serviço permanece intacto.
- O temporizador pertence ao widget e é cancelado ao iniciar outra operação
  ou destruir o botão. Atualizações de outros dados não reiniciam a espera nem
  fazem a confirmação reaparecer após expirar.
- Verificação completa aprovada: typecheck/build, 28 arquivos JavaScript;
  24 testes Python passaram e três testes de interface foram ignorados pelo ambiente.
  Regressões cobrem retorno à seta, cancelamento, falhas, animações reduzidas,
  acessibilidade e limpeza do temporizador.
- Alpha.65 instalada/recarregada no Cinnamon 6.6.9. Consulta real GetDevices
  confirmou seta com animação ativa, confirmação com animação parada e retorno
  à seta. Repetir refresh da interface não reiniciou o prazo. Capturas conferidas.
- Verificados 17 arquivos instalados; preferências idênticas byte a byte,
  painel, instâncias e estados de rede/áudio preservados. Na comparação de energia,
  o brilho reportado variou de 75% para 30% entre as leituras; a causa não foi
  determinada e esta validação não solicitou ajuste de brilho. Sem novos
  JS ERROR ou CRITICAL na instalação ou na conferência do ciclo.
- Backup: ~/.local/state/control-center/backups/20261020-024550-82e1cc49.
- Não foram testados Orca real nem outras versões do Cinnamon.
- Evidências: verification/alpha65/{check.log,final-install.json,
  native-feedback.json,result.json,success-native.png,ready-native.png}.

# Atualização somente por ícones — alpha.64 (2026-10-19)

- Removidos os rótulos visíveis dos botões de atualização de Wi-Fi, interfaces,
  Bluetooth, impressão e monitores. Ícones mantêm rotação, confirmação e falha;
  nome acessível, estado BUSY e detalhes de falha na dica nativa foram preservados.
- Verificação completa aprovada: typecheck/build, 28 arquivos JavaScript;
  24 testes Python passaram e três testes de interface foram ignorados pelo ambiente.
  Regressões verificam ausência de rótulo, foco/ação disponíveis, animações
  reduzidas, detalhes de erro e tamanho compacto após ajuste do layout.
- Conferidas as cinco páginas no Cinnamon 6.6.9: cada botão contém um único
  St.Icon, com largura de 26 px (Wi-Fi) ou 30 px (demais páginas), sem rótulo.
- A primeira tentativa detectou que a propriedade x_align de St.Bin usa St.Align;
  a instalação restaurou a alpha.63. A versão final usa set_x_align do ator,
  conferido na API nativa, e foi instalada/recarregada com sucesso como alpha.64.
- Conferidos 17 arquivos instalados; preferências idênticas byte a byte, painel,
  instância e estados de rede/áudio/energia preservados. Sem novos JS ERROR ou
  CRITICAL na instalação final ou na conferência das páginas.
- Backup anterior à instalação final: ~/.local/state/control-center/backups/20261020-024022-7be10107.
- Não foram testados Orca real, outras versões do Cinnamon ou novo hardware.
  Esta revisão altera apenas a apresentação dos controles existentes.
- Evidências: verification/alpha64/{check.log,final-install.json,
  native-captures.json,result.json,*-native.png}.

# Recuperação e contratos Cinnamon — alpha.63 (2026-10-19)

- Aplicadas as sete correções da revisão: recuperação de Autoconnect após recarga,
  VPNs ativas sem perfil legível, bloqueios de escrita de GSettings, atalhos nativos
  por xlet, escolha de endpoint Power Profiles, CUPS Python sem lpstat e isolamento
  das APIs internas opcionais do agente/popup.
- Registro de execução é gravado antes da proteção de Autoconnect. Guarda somente
  dono único do NM, caminhos de dispositivos e valores anteriores. Após recarga,
  Properties.Get precisa confirmar NetworkingEnabled=false antes de recuperar.
  Não emite Enable, ativações de perfil, comandos de rádio ou restauração de VPN.
  Outro dono, dispositivos removidos, dados inválidos, falha de escrita, negação,
  rede já ligada e restaurações concorrentes têm regressões específicas.
- Registros de outra instância do NM são descartados; falha de recuperação mantém
  o registro e aguarda tentativa explícita. Uma restauração seletiva concluída
  limpa o registro e mantém as interfaces não escolhidas intencionalmente desligadas.
- VPN privada e WireGuard ativos aparecem sem perfil legível e desconectam pelo
  objeto ativo. Linhas antigas não permitem inventar ou reativar um perfil.
- Cartão e detalhe respeitam is_writable e writable-changed, exibindo indicação
  de política do sistema sem tentar escrever em chave bloqueada.
- Atalhos usam a API de xlets quando disponível, agrupando instâncias pelo
  Cinnamon. Conflitos são informados e mudanças de outras preferências não
  refazem o registro. A alternativa antiga continua coberta.
- GetAll valida Profiles/ActiveProfile dos endpoints de energia. Negação/timeout
  não permitem fallback; respostas antigas não substituem o contrato atual.
  Escritas usam o dono único consultado. CUPS --capabilities verifica somente
  software instalado, sem conexão ao servidor, inclusive sem lpstat.
- Verificação completa aprovada: typecheck/build, 28 arquivos de testes JavaScript;
  24 testes Python passaram e três de interface foram ignorados pelo ambiente.
  O arquivo novo contém 21 casos, além dos dois novos testes Python de capacidade.
- Alpha.63 instalada e recarregada no Cinnamon real. Conferidos 17 arquivos;
  preferências idênticas byte a byte, painel, IDs e estados de dispositivos
  preservados, incluindo Autoconnect. Sem novos JS ERROR ou CRITICAL na instalação.
  Backup: ~/.local/state/control-center/backups/20261020-022653-4c3307cb.
- Leituras nativas confirmaram dono único do NM, ausência de recuperação pendente,
  permissões das configurações, endpoint moderno de energia e cliente CUPS.
  API xlet disponível: registro temporário confirmado e removido no ciclo de idle
  nativo, sem acionar teclas ou alterar preferências. O usuário não tinha atalho
  configurado para a central. Gtk.MountOperation também permaneceu válido.
- Não foram desligadas redes ou rádios, nem reiniciados serviços do sistema para
  validar esta revisão. Falhas/recargas durante alterações e políticas bloqueadas
  foram simuladas. Outras versões do Cinnamon, hardware adicional e Wayland
  não foram certificados. O registro recupera os bloqueios temporários de
  Autoconnect; não preserva a reprodução completa dos perfis após recarga.
- Evidências: verification/alpha63/{check.log,final-install.json,
  native-shortcut.json,before-install-session.json,after-install-session.json,result.json}.

# Contratos de escrita e compatibilidade — alpha.62 (2026-10-19)

- Revisados os limites de integração de NetworkManager, BlueZ/Blueman, Cvc,
  Cinnamon Power, UPower, Power Profiles, GIO e ferramentas opcionais. A matriz
  em ARCHITECTURE.md registra quem fornece capacidades e quem realiza alterações.
- Wi-Fi usa template de segurança completado pelo NetworkManager conforme AP e
  adaptador; preserva AGENT_OWNED e perfis existentes. Casos PSK, SAE, transição,
  OWE e WEP exercitados em simulação. Conexão corporativa ativa sem perfil legível
  pode ser desconectada sem abrir desnecessariamente a configuração 802.1X.
- Ethernet sem CARRIER_DETECT permanece disponível, sem falso aviso de cabo.
  Adaptadores que anunciam sensor continuam respeitando carrier.
- Falha parcial ao preparar Autoconnect desfaz as gravações confirmadas.
  Restauração completa devolve também o valor dos dispositivos adicionados
  durante offline. Negação de Enable não deixa esses dispositivos bloqueados.
  Nenhum perfil salvo é alterado pela proteção de execução.
- Bluetooth: UnknownMethod/UnknownInterface permitem fallback de capacidade;
  negação ou timeout não. Recuperação por PluginsChanged coberta. Ausência de
  PowerState não dispara rfkill, e restauração direta seletiva não o usa globalmente.
- Montagem/ejeção fornecem Gtk.MountOperation para interação do sistema. Popup
  libera o grab; ações antigas são rejeitadas quando volume ou montagem mudam,
  mesmo que o identificador textual seja reutilizado. Cancelamento fica sem erro.
- Áudio e DDC rejeitam NaN/infinito; descoberta DDC bloqueia controles e gravações
  até terminar. Isso evita usar a lista anterior de barramentos durante a descoberta.
- Onze novas regressões passaram, além da ampliação de segurança Wi-Fi.
  Verificação completa: typecheck/build e 27 arquivos JavaScript aprovados;
  22 testes Python passaram, três de interface ignorados pelo ambiente.
- Instalada e recarregada no Cinnamon real: alpha.62, 17 arquivos conferidos,
  preferências idênticas byte a byte, painel, instâncias e estados de rede,
  Bluetooth, áudio, brilho e perfil de energia preservados. Sem novos JS ERROR
  ou CRITICAL. Construção de Gtk.MountOperation como Gio.MountOperation confirmada
  dentro da sessão, sem iniciar operação sobre uma unidade.
  Backup: ~/.local/state/control-center/backups/20261020-014434-36d1d5cb.
- Não houve troca/desconexão de redes, desbloqueio de rádio, montagem/ejeção real
  ou gravação de brilho durante a validação desta revisão. Diálogos com senha,
  hardware sem sensor e novos fluxos de falha foram validados por simulação;
  não equivalem a certificação física de todos os equipamentos. Restauração
  offline continua pertencendo à sessão: não recarregar durante esse fluxo.
- Evidências: verification/alpha62/{check.log,final-install.json,
  before-install-session.json,after-install-session.json,result.json}.

# Capacidades e estados reais — alpha.61 (2026-10-19)

- Rede distingue NONE, PORTAL, LIMITED e FULL, respeitando a verificação
  desativada ou estado desconhecido do NetworkManager. Autenticação abre a URI
  HTTP(S) configurada no navegador padrão; sem URI válida, abre os ajustes nativos.
  Modem e outras interfaces gerenciadas passam a compor o estado e a página.
  Wi-Fi Direct inativo não ocupa a lista; aviso de cabo só se aplica a Ethernet.
- UPower enumera e valida iluminações, com alternativa apenas para API antiga.
  Dispositivos têm seleção e último nível por caminho. Opções discretas até 20
  níveis; ajuste quantizado e agrupado no detalhe para escalas longas. Valor aceso
  inferior ao arredondamento de 1% aparece como <1%. Erros do teclado são limpos
  após recuperação, preservando falhas independentes de energia/tela.
- Gravação de iluminação tem leitura de confirmação e até quatro releituras
  espaçadas em 150 ms para firmware que retorna um valor anterior. Nenhuma
  gravação é repetida nessa confirmação; falha persistente continua sendo exibida.
- Bluetooth usa o adaptador de cada periférico e observa sua disponibilidade,
  ícone e Battery1, inclusive 0%. Serviços de rede/serial/transferência reconhecidos
  são encaminhados ao Blueman, preservando seus agentes e plugins.
- CUPS: helper de leitura via python3-cups já instalado, com alternativa lpstat.
  Total integral separado de até 50 trabalhos e 64 impressoras; transporte
  limitado sem falsificar totais. Estados, padrão, avisos e filas específicas.
  Notificador local agrupa consultas e recupera evento recebido durante leitura.
- Regressões cobrem os problemas reportados, enumeração moderna/vazia/legada,
  múltiplos adaptadores, níveis longos, leituras atrasadas, erros independentes,
  contagem 75/50, dados inválidos, leitura negada, eventos e limpeza de recursos.
  Verificação completa aprovada: typecheck/build, 26 arquivos JavaScript;
  22 testes Python passaram e três de interface foram ignorados pelo ambiente.
- No Cinnamon 6.6.9 real, versão alpha.61 carregada, teclado com três níveis
  detectado pela alternativa legada; clique confirmou 0 → 1 → 0 e restaurou 0.
  CUPS real respondeu com zero impressoras e zero trabalhos, sem erro de consulta.
  Páginas de rede, teclado, Bluetooth, impressão e início foram capturadas.
- Instalação conferiu 17 arquivos contra o manifesto. Preferências idênticas
  byte a byte, estados de dispositivos, painel e instâncias preservados.
  Backup final: ~/.local/state/control-center/backups/20261019-211332-1c94ec99.
- Modem, portal cativo, iluminação moderna/múltipla, vários rádios Bluetooth,
  periféricos com bateria e impressão com trabalhos foram exercitados por
  simulação. Não houve envio/cancelamento de impressão, troca de conexão ou perfil.
  Orca e RGB não foram exercitados. Servidores CUPS sem notificador local mantêm
  atualização manual; detalhes completos dependem de python3-cups instalado.
- Evidências: verification/alpha61/{check.log,final-install.json,
  native-keyboard.json,native-captures.json,result.json}.
- Uma consulta adicional à sessão não foi executada: a revisão automática falhou
  por falta de créditos no workspace. Instalação e validações acima já estavam
  concluídas; o relatório agrega essas evidências, sem nova consulta à sessão.

# Modo avião offline e restauração seletiva — alpha.60 (2026-10-19)

- Enable(false) do NetworkManager passa a cortar Ethernet, Wi-Fi, VPN e demais
  conexões controladas; Bluetooth é desligado pela integração existente.
- Sair pelo botão restaura os perfis e rádios anteriores; as conexões base são
  confirmadas antes de restaurar a VPN. Sair pelo Wi-Fi ou uma interface Ethernet
  liga somente a interface escolhida, sem reproduzir a restauração anterior.
- Antes de Enable(true), Autoconnect temporário é bloqueado nas interfaces para
  impedir que Ethernet ou dados móveis voltem automaticamente na saída seletiva.
  Saída completa restaura os valores anteriores; seletiva devolve somente os das
  interfaces escolhidas. Perfis salvos e credenciais permanecem intactos.
- Controles continuam disponíveis para sair do modo avião com rede global off.
  Modo offline também aparece em computadores apenas com Ethernet; loopback não
  entra na captura/restauração, e interfaces virtuais usam seus perfis para recriação.
- Quinze novos casos cobrem múltiplas interfaces, VPN manual, saída seletiva,
  perfil original, filas rápidas, autenticação sem timeout durante senha, falhas de
  permissão, serviço ausente, remoção e limpeza de recursos. Relógio da simulação
  passa a respeitar ordem temporal e respostas entre temporizadores.
- Typecheck/build e os 356 casos JavaScript em 25 arquivos passaram; 18 Python
  passaram e três foram ignorados pelo ambiente. Correções paralelas de teclado
  e tooltip da alpha.59 foram preservadas.
- Alpha.60 instalada e recarregada; os 16 arquivos conferem com o manifesto.
  Preferências idênticas byte a byte, estados de rede/áudio/energia e geometria
  do painel preservados. Sem novos JS ERROR ou CRITICAL. Snapshot nativo leu duas
  conexões, excluindo loopback, e confirmou as APIs de Autoconnect por dispositivo.
  Backup: ~/.local/state/control-center/backups/20261019-204430-37627a00.
  Evidências: verification/alpha60/final-install.json, native-result.json,
  tests-js.log, tests-py.log e final-session.log.
- APIs nativas conferidas por consultas de leitura. Conexões reais não foram
  derrubadas; os fluxos offline/restauração/VPN foram validados por simulação.
  Conexões gerenciadas fora do NetworkManager não fazem parte desta integração.

# Iluminação do teclado e tooltip nativo — alpha.59 (2026-10-19)

- Slider do teclado substituído por cartão com botão e seleção dos inteiros
  reportados pelo UPower. No equipamento real, GetMaxBrightness retornou 2:
  níveis 0, 1 e 2 correspondem a 0%, 50% e 100%.
- Botão e seleção compartilham SetBrightness, seguido de GetBrightness. Teste
  real do clique na sessão confirmou 0 → 1 → 0, estado visual atualizado e
  restauração do nível original 0. Sem novos JS ERROR/CRITICAL.
- Testes cobrem escalas 1/2/3/7/20/255/65535, primeiro acionamento com teclado
  apagado, restauração do último nível confirmado, mudanças externas, valores
  inválidos, permissão negada, serviço ausente/reiniciado e respostas atrasadas.
  Bateria de periférico RGB sem interface de iluminação não habilita o controle.
- Tooltip preserva Tooltips.Tooltip, tema, temporização e posição do ponteiro.
  Sem ancoragem ao botão, estilo próprio ou quebra de linha forçada. Contenção
  leva em conta margens do tema nos dois eixos, sem modificar tooltips globais.
  Em 1920 × 1080, medição após alocação: x=1607, y=1034, 309 × 42 px no canto
  inferior direito; texto longo ficou em x=4, y=28, 1912 × 42 px, com elipse nativa.
  Imagens inspecionadas. Monitores com origem negativa/positiva e escala 1/2
  também cobertos por simulação; só um monitor físico validado nesta sessão.
- Verificação completa: typecheck/build e 25 arquivos de testes JavaScript
  aprovados; 18 testes Python aprovados e três ignorados pelo ambiente.
- Alpha.59 instalada no Cinnamon 6.6.9, 16 arquivos conferidos com o manifesto,
  sem novos erros JavaScript. Reinstalação final preservou preferências byte a
  byte, estados de dispositivos, painel e instâncias. Backup final:
  ~/.local/state/control-center/backups/20261019-204055-9eb5eafd.
  A instalação inicial da revisão adicionou show-keyboard e o atalho padrão,
  preservando os valores anteriores e a ordem personalizada.
- Não foram exercitados outros teclados/periféricos, RGB, múltiplos monitores
  físicos ou Orca. A integração só gerencia a capacidade de iluminação exposta
  pelo serviço instalado; não há driver ou interface RGB inventada.
- Evidências: verification/alpha59/{check.log,final-install.json,
  native-keyboard.json,native-tooltip.json}.

# Retorno das atualizações, sem varredura periódica — alpha.58 (2026-10-19)

- Mantida a atualização de APs, intensidade e interfaces por eventos do
  NetworkManager, com busca na abertura quando os resultados estão antigos e
  botão manual. O applet nativo instalado usa esse mesmo modelo. Não foi mantido
  o temporizador adicional proposto inicialmente; não há polling de Wi-Fi.
- Botão compartilhado mostra Atualizando..., confirmação ou falha; animação só
  enquanto mapeado e com animações do sistema ativas. Estado BUSY acessível e dica
  de ferramenta com detalhe de erro. Atualização não integra busy de conexões e
  não desativa controles de rádio, interfaces ou navegação.
- Busca de Wi-Fi só conclui quando last-scan avança, não no callback de aceitação.
  CLOCK_BOOTTIME usado para evitar repetir uma busca recente. API antiga informa
  Busca solicitada. Rejeição, timeout, rádio desligado e remoção limpam os próprios
  observadores; múltiplos rádios e instâncias não duplicam pedidos pendentes.
- Ethernet e Bluetooth pareado têm consultas manuais de leitura GetDevices e
  GetManagedObjects. Não ativam conexões nem iniciam descoberta/pareamento.
  Impressoras e monitores compartilham o retorno; DDC aguarda a leitura dos níveis.
  Nova detecção durante gravação informa que é necessário aguardar.
- Incluídos 17 testes de regressão; verificação completa: typecheck/build,
  327 casos JavaScript e 18 Python passaram. Três Python ignorados pelo ambiente.
- APIs nativas conferidas com widget temporário oculto: BUSY, ícones, tooltip,
  last-scan e relógio libnm. Botões instalados: Ethernet recebeu progresso e
  confirmou a resposta real; Wi-Fi iniciou e concluiu uma busca real com zero
  observadores temporários restantes e sem timer periódico.
- Progresso e falha também simulados em widget visível nativo: giro ativo,
  aviso e detalhes, mantendo o botão habilitado. Quatro estados mantiveram a
  largura de 458 px da central e o botão de ação de 426 × 36 px na página Ethernet.
  Impressoras e monitores concluíram as consultas acionadas na abertura.
- Alpha.58 instalada no Cinnamon 6.6.9. Backup:
  ~/.local/state/control-center/backups/20261019-200850-aad28163.
  Preferências idênticas byte a byte, estados dos dispositivos e painel preservados.
  Os 16 arquivos conferem com o manifesto. Sem novos JS ERROR ou CRITICAL.
- Comparação com o snapshot anterior confirmou fontes de energia, perfis de
  energia, avião, áudio, modelos, applet e schema sem alterações desta rodada;
  correções da alpha.57 preservadas. A versão instalada substitui a alpha.57.
- Evidências: verification/alpha58/native-api.json, native-result.json,
  native-layout.json, final-install.json, tests-js.log, tests-py.log e final-session.log.

Bluetooth físico indisponível nesta sessão: consulta/lista e falhas foram testadas
em simulação. Não foram trocadas conexões nem alterados brilho, energia ou áudio.
Na última verificação, o microfone já estava não silenciado antes do teste e
permaneceu assim. O usuário confirmou que o ativou manualmente para uma ligação;
essa mudança não foi atribuída ao applet.

---

# Energia e baterias — alpha.57 (2026-10-19)

- Implementadas reconciliação do brilho, passos nativos para roda/setas,
  iluminação do teclado, estados de carga, estimativas, página Energia,
  baterias/periféricos, informações dos perfis e limite de carga compatível.
- `npm run check` passou: 22 arquivos de testes JavaScript; Python teve 18 testes
  aprovados e três ignorados pelo ambiente. O novo arquivo inclui 16 casos sobre
  respostas atrasadas, serialização, reconexão/remoção do UPower, níveis aproximados,
  confirmação de limite de carga, permissões e descrições/solicitações de perfis.
- Conferida a introspecção real de Screen/Keyboard. A bateria deste equipamento
  declara suporte a limite de carga. Nenhum ajuste real de brilho, perfil ou
  limite foi acionado durante a validação; os fluxos de gravação usam simulação.
- Alpha.57 instalada e carregada no Cinnamon 6.6.9, com backup verificado:
  `~/.local/state/control-center/backups/20261019-192813-26eb74ee`.
  Preferências byte a byte, painel e IDs preservados; 16 arquivos instalados e
  catálogos conferem com o build. Nenhum novo JS ERROR/CRITICAL.
- A primeira comparação registrou brilho em cache de 70% na alpha.56 e 30% na
  alpha.57. O daemon confirmou 30%. Uma nova recarga comparou também os valores
  reais antes/depois: tela 30%, teclado 0%, ambos preservados, assim como todos os
  demais estados, painel e instâncias. O registro original mantém a diferença;
  não foi tratado como prova de preservação do hardware na primeira recarga.
- Conferência nativa de Energia: duas linhas (resumo e bateria física), botão de
  limite disponível apenas na bateria compatível, link às configurações nativas,
  estimativa no tooltip/descrição acessível e texto com quebra de linha.
- Três perfis reais com descrições. Teclado detectado, visível e em 0%, com slider
  próprio. Nenhum controle de gravação foi acionado.
- Inspeção visual das páginas principal, Energia e Perfis: rótulos, sliders,
  percentuais, descrições e botão de limite legíveis. Capturas limitadas à área do
  applet; o popup foi fechado ao terminar. Sem novos erros no log.
- Evidências em `verification/alpha57`: `check.log`, `native-capabilities.json`,
  `final-install.json`, `native-energy.json`, `native-reload.json` e capturas nativas.

Múltiplas baterias, nobreak, periféricos e gravações de limite/brilho tiveram
cobertura simulada. A confirmação da gravação física nesses equipamentos ainda
requer validação específica. As sugestões anteriores sobre privacidade do
microfone, identificação Bluetooth e submenus locais permanecem fora desta revisão.

---

# Ordenação por intensidade de sinal — alpha.56 (2026-10-19)

- Confirmado na alpha.55 instalada: redes de sinal forte apareciam depois de
  redes fracas. O modelo e a ordem dos atores coincidiam; a causa estava no
  comparador, que misturava nome para Ethernet com intensidade para Wi-Fi,
  produzindo comparações inconsistentes entre três ou mais itens.
- Comparação por tipo antes da intensidade mantém a ordenação consistente.
  Rede conectada primeiro, tentativa em andamento em seguida, demais redes por
  sinal decrescente e empates estáveis por nome/identificador. Entre perfis da
  mesma rede, o perfil ativo precede os demais, mesmo que outro seja mais recente.
- Duas regressões reproduziram os defeitos antes da correção: mistura com Ethernet
  inativa e perfil ativo mais antigo. Conferida também a atualização dos atores
  da lista quando a intensidade muda. `npm run check` passou; Python teve três
  casos ignorados pelo ambiente, como na revisão anterior.
- Alpha.56 instalada e recarregada no Cinnamon 6.6.9. Backup verificado:
  `~/.local/state/control-center/backups/20261019-185435-95b57c91`.
  Preferências byte a byte, painel, IDs e estados dos dispositivos preservados;
  16 arquivos conferem com o manifesto. Nenhum novo JS ERROR/CRITICAL.
- Conferência nativa por leitura: rede conectada primeiro, sinais restantes
  decrescentes e atores na mesma ordem do modelo. A página temporária foi
  restaurada sem abrir o menu ou acionar conexões, rádio ou varredura.
- A primeira tentativa de instalação restaurou automaticamente a alpha.55
  porque a conferência leu o cliente NM antes de sua inicialização. A espera foi
  ajustada para tolerar esse intervalo; a instalação seguinte terminou normalmente.
- Evidências em `verification/alpha56`: regressões anteriores, `check.log`,
  `native-order-before55.json`, `native-order.json` e `final-install.json`.

Não foi realizado clique físico nem troca de rede durante a validação.

---

# Fechamento direto sem retorno visível à principal — alpha.54 (2026-10-19)

- Reproduzido na alpha.53 instalada: PopupMenuManager recebeu BUTTON_PRESS fora
  da central e consumiu o evento. isOpen ficou false, mas o ator ainda visível e
  animating=true já mostrava home. Causa: o callback open-state-changed(false)
  chamava show(home) e recolhia as listas antes de terminar a animação nativa.
- Limpeza da navegação transferida para a próxima abertura. Fechar conserva a
  página, paginação e listas durante o fade. Scans, passEvents e movimento do
  título da mídia são encerrados imediatamente. Não se substituiu o tratamento
  de eventos nem a animação do Cinnamon. Voltar/Escape preservam sua navegação.
- Dois testes reproduziram o defeito antes da correção e passaram depois. Quatro
  testes de regressão cobrem 12 páginas, listas de áudio e brilho, paginação,
  reabertura rápida e parada imediata da animação do título. Harness agora mantém
  o ator visível enquanto um fechamento animado está pendente.
- Typecheck/build e 280 casos JavaScript passaram. Python: 18 passaram e três
  ignorados pelo sandbox. Nenhuma alteração na configuração ou política do áudio.
- Alpha.54 instalada com backup:
  ~/.local/state/control-center/backups/20261019-182422-f1ebfca8.
  Preferências idênticas byte a byte, painel e estado dos dispositivos preservados.
  Os 16 arquivos instalados conferem com o manifesto.
- Nova conferência no Cinnamon 6.6.9 com animações ativas e o mesmo evento externo
  simulado: isOpen=false, página network preservada, home oculta e ator visível
  durante o fade; depois ator oculto. Próxima abertura em home, primeira página e
  listas recolhidas. Microfone silenciado antes/depois. Sem novos JS ERROR/CRITICAL.
- Evidências em verification/alpha54: before-native-close.json,
  after-native-close.json, regressions-before.log, tests-js.log, tests-py.log,
  final-install.json e final-session.log.

A conferência nativa chamou o capturador de eventos do PopupMenuManager com um
clique externo simulado. Não foi usado um clique físico nem alterado o painel.

---

# Investigação do microfone após reinício — alpha.53 (2026-10-19)

Solicitação: microfone silenciado volta a aparecer disponível, inclusive após reboot.
Investigação realizada sem mudar silêncio, nível, dispositivo, configuração do áudio
ou aplicativos de inicialização. Não houve captura/gravação de áudio nem reinício.

Achados:

- A inicialização de AudioService abre o cliente Cvc, observa o servidor e consulta
  a fonte padrão. Não grava silêncio ou volume. A única alteração de silêncio de
  entrada no código é toggleMute(true), chamado pelos botões do microfone.
  Ajustar o nível de entrada também não desfaz silêncio.
- Applet, cliente Cvc isolado e pactl concordaram: a fonte interna padrão estava
  não silenciada. Abrir/encerrar o cliente isolado não alterou o estado real.
- PipeWire, pipewire-pulse e WirePlumber ativos. device.restore-routes=true.
  O arquivo de rotas do WirePlumber contém mute=false para a entrada interna e
  mute=true em registros de entrada USB. Esses registros são por dispositivo/rota;
  os registros USB podem ser históricos e não comprovam uma troca neste incidente.
- Os scripts instalados device/state-routes.lua e device/apply-routes.lua salvam
  e restauram mute por rota. Uma fonte nova/padrão diferente pode ter estado
  diferente da anterior. Isso explica um cenário possível, não prova a causa do
  reboot relatado nem identifica o processo que mudou um estado anterior.
- Nenhum fluxo de captura ativo foi encontrado no snapshot; entradas SUSPENDED.
  Disponível/não silenciado não significa que algum aplicativo está gravando.
- Nenhuma chamada de reativação encontrada no código JS empacotado do Eloquent,
  que inicia na sessão. Isso não exclui ações em dependências ou outros processos.
- Acrescentados três testes em tests/microphone-state.test.cjs: microfone já
  silenciado atravessa inicialização/redesenho/recarga sem escritas; troca de fonte
  reflete o estado próprio sem reativar a anterior; reconexão/notificações externas
  são observadas sem gravar silêncio. Os três passaram.

Conclusão: não foi identificada reativação espontânea provocada pelo applet nos
fluxos analisados. A configuração atualmente salva permite restaurar a entrada
interna não silenciada. Para atribuir a causa do incidente é necessário comparar
fonte e silêncio antes/depois de um reboot ou observar uma mudança espontânea.
Não foi aplicada uma política de silêncio global/persistente sem essa confirmação.
A versão instalada permanece alpha.53, sem mudanças no comportamento do áudio.

Evidência sem áudio e sem identificadores dos dispositivos:
verification/microphone53/read-only-session.json.

---

# Correções de rede, Bluetooth e acessibilidade — alpha.55 (2026-10-19)

- `npm run check` passou: TypeScript, build, traduções en/pt_BR/es e os 21
  arquivos de testes JavaScript. Python: 18 casos passaram e três foram ignorados
  por exigirem recursos ausentes no sandbox.
- Doze novas regressões em `tests/control-fixes.test.cjs`: escolha e último uso
  de perfis Ethernet/Wi-Fi, troca de perfil ativo, perfil privado inacessível,
  perfil removido, estados de interface, notificações fora do popup, falha local
  sem aviso duplicado, espera/cancelamento de autenticação VPN, ícones de conexão,
  Bluetooth independente/cancelável, estados acessíveis e movimento reduzido.
- Os defeitos foram reproduzidos antes da implementação. O harness agora inclui
  os estados nativos de dispositivos/VPN, estados acessíveis e St.Settings.
- Perfis salvos não são regravados. Nenhum comando de rede ou rádio real foi
  executado: os testes usam interfaces simuladas. As alterações da alpha.54 de
  fechamento direto e preservação do estado do microfone continuam cobertas.
- Fonte e pacote em `dist/control-center@cinnamon-dev` atualizados.
- Instalação posterior autorizada pelo usuário, com backup verificado em
  `~/.local/state/control-center/backups/20261019-184728-0dc8960c`.
  Recarga nativa somente do Control Center, mantendo a instância 16 no Cinnamon
  6.6.9. Alpha.55 confirmada em execução; os 16 arquivos e quatro catálogos
  externos conferem com o pacote. Preferências idênticas byte a byte, estado
  dos dispositivos, IDs e configuração do painel preservados. Nenhum novo
  JS ERROR/CRITICAL no trecho da instalação.
- Evidências da instalação em `verification/alpha55/final-install.json`,
  `before-install-session.json`, `after-install-session.json` e `install-session.log`.

Não houve validação visual nativa, autenticação real, uso de dispositivos Bluetooth
reais ou leitura com Orca nesta rodada. A notificação de falha pode também ser
emitida pelo applet de rede nativo se ambos estiverem presentes.

---

# Redes sem bloqueio global — alpha.52 e alpha.53 (2026-10-19)

- A causa original era o uso de Service.busy para desativar toda a seção durante
  uma ativação. Há agora acompanhamento por dispositivo/perfil, watchdog por
  tentativa e descarte de callbacks antigos. NEED_AUTH suspende o watchdog.
- Cancelamento usa disconnect/deactivate explícito no daemon. Um cancelamento ou
  troca não depende da conclusão da autenticação e não encerra outros dispositivos.
- O agente existente do Cinnamon atende pedidos de senha; a central cede seu grab
  e só reabre um diálogo CLOSED que não conseguiu abrir. Nunca manipula senhas.
  Perfis novos definem key-mgmt válido e flags AGENT_OWNED; perfis existentes não
  têm suas senhas, prioridades ou propriedades regravadas pela central.
- A alpha.53 também preserva cliques de rádio/rede enquanto o comando anterior
  está pendente, aceita seleção durante ligar Wi-Fi e nova conexão durante uma
  desconexão. VPN pode ser cancelada antes da resposta inicial. Operação pendente
  não desativa botões de rede; hardware ausente, bloqueio físico, serviço ausente
  e rede global desligada mantêm seus estados reais de disponibilidade.
- Regressão explícita: iniciar Wi-Fi, desligar rádio e iniciar Ethernet antes da
  resposta ao desligamento. Ethernet foi enviada sem aguardar o callback do rádio.
  Também cobertos dois rádios, remoção de dispositivo, troca/cancelamento, respostas
  atrasadas, timeout fora de NEED_AUTH, falhas de senha, IP, SSID e perda de link.
- Modo avião usa WirelessEnabled e Bluetooth, sem desligar a rede global/Ethernet.
  Escolher uma interface sai do modo avião sem restaurar outros rádios. Desligar
  o próprio modo restaura só os rádios previamente ligados.
- Typecheck/build e 273 casos JavaScript passaram. Python: 18 passaram e três
  ignorados no sandbox. Traduções pt_BR/en/es validadas e compiladas.
- libnm 1.52.1 da sessão verificou offline perfis normalizados WPA-PSK, SAE, OWE
  e WEP, com os flags esperados. Agente nativo e State.CLOSED presentes.
- Alpha.53 instalada no Cinnamon 6.6.9, usuário myke. Backup:
  ~/.local/state/control-center/backups/20261019-180709-a3b26c6e.
  Preferências idênticas byte a byte; estado de rede, áudio, Bluetooth, energia,
  entradas e geometria do painel preservados. Os 16 arquivos conferem com o manifesto.
- Nove verificações na sessão nativa, com serviço isolado e interfaces falsas:
  independência, perfis nativos, autenticação, troca, callbacks atrasados,
  cancelamento, modo avião e retomada. Escritas de rádio totalmente interceptadas;
  nenhuma conexão real foi alterada pelo teste. Sem novos CRITICAL ou JS ERROR
  no trecho após a instalação final.
- Evidências em verification/alpha52 (API libnm) e
  verification/alpha53 (native-network.json, final-install.json,
  tests-js.log, tests-py.log e final-session.log).

Não foi provocado erro de senha em um ponto de acesso real. Repetição e foco dos
pedidos de senha foram simulados; autenticação real, armazenamento pelo agente e
respostas específicas de roteadores ainda precisam de validação em uso.

---

# Hover das setas nos limites da paginação — alpha.51 (2026-10-19)

- Causa reproduzida na versão anterior: seta seguinte após chegar à última página
  mantinha hover=true, reactive=false e fundo com alpha 40. Limpeza anterior só
  dependia de notify::hover, que pode não ocorrer após a desativação do botão.
- O tratamento compartilhado do paginador observa notify::reactive, limpa o hover
  ao desativar e condiciona o fundo à reatividade. Foco de teclado transferido para
  a seta habilitada continua destacado. Não se alterou enable() dos demais controles.
- Duas regressões adicionadas falharam na versão anterior (hover true em seta
  desativada) e passaram após a correção. Não emitem saída do ponteiro na seta
  que atingiu o limite. Harness agora reproduz a notificação nativa de reatividade.
- Typecheck/build, 255 casos JavaScript e 18 Python passaram; 3 Python ignorados
  no sandbox. Regressões anteriores de mouse, teclado, dots e paginação preservadas.
- Instalada no Cinnamon 6.6.9, usuário myke. Backup:
  ~/.local/state/control-center/backups/20261019-124223-2372a16c.
- Oito verificações nativas com eventos/estados simulados: duas quantidades por
  página, dois sentidos e mouse/teclado. Setas desativadas terminaram com hover
  falso e alpha 0 sem receber leave. Foco habilitado com alpha positivo por teclado
  e zero por mouse. Menu permaneceu aberto durante a navegação.
- Tentativas de entrada pelo ponteiro virtual não percorreram o fluxo completo
  de clique de modo confiável; não foram consideradas validação de cliques físicos.
  A reprodução e a conferência final usam o mesmo estado de hover cacheado no St
  e sinais clicked/foco na sessão real, explicitamente simulados.
- Preferências idênticas byte a byte, estado dos dispositivos e geometria do painel
  preservados na instalação. Os 16 arquivos conferem com o manifesto. Nenhum novo
  CRITICAL ou JS ERROR no trecho da verificação final. Página, foco e preferências
  temporárias em memória restaurados após os testes.
- Evidências em verification/alpha51: before-cached-hover.json,
  regression-before.log, native-result.json, final-install.json e final-session.log.

O teste final não substitui a conferência do clique físico pelo usuário.

---

# Distância personalizável do painel — alpha.50 (2026-10-19)

- Tamanho → Dimensões e espaçamento → Distância do painel: 0–32 px lógicos,
  padrão 2 px. Novo valor por instância, incluído na restauração dos tamanhos.
  Traduções pt_BR/en/es compiladas e validadas.
- Cálculo desconta margens físicas do tema e limita a borda visível ao longo
  do eixo de abertura. Valor 0 realmente toca o painel, inclusive quando a área
  de trabalho termina na borda dele; não há margem mínima oculta de 2 px.
- Orçamento de altura das listas/largura reserva o afastamento adicional na
  orientação correspondente. Âncora ao longo do painel preservada.
- Typecheck/build, 253 casos JavaScript e 18 Python passaram; 3 Python ignorados
  no sandbox. Regressões com quatro lados, temas de margens distintas, escala
  1/2, limites, valores inválidos, aplicação imediata, instâncias e restauração.
- Instalada no Cinnamon 6.6.9, usuário myke. Backup anterior à nova preferência:
  ~/.local/state/control-center/backups/20261019-120956-8187e0f3.
  Backup da recarga final:
  ~/.local/state/control-center/backups/20261019-121154-d34058ac.
- Preferências existentes mantiveram todos os valores; somente popup-gap foi
  adicionado a 16.json com valor 2. Arquivos legados/marcador não foram alterados.
  Entrada no painel, estado dos dispositivos e geometria preservados na instalação.
- Trinta quadros renderizados na sessão confirmaram distâncias 0/2/8/32 px.
  Valores do teste alterados só em memória e restaurados; arquivos de preferências
  idênticos antes/depois do teste. Largura e alinhamento horizontal estáveis.
- Campo JSONSettingsSpinButton nativo do Cinnamon instanciado sem exibir janela.
  Limites 0/32, padrão 2 e tooltip conferidos. Alterações 0/12/32 gravaram corretamente
  somente no JSON temporário. Campo presente na página de tamanho do schema.
- Os 16 arquivos instalados conferem com o manifesto. Nenhum novo CRITICAL ou
  JS ERROR no trecho após a instalação. Evidências em verification/alpha50:
  final-install.json, native-result.json, settings-widget.json e final-session.log.

Orientações e escala alternativas foram simuladas, sem mover o painel físico
nem alterar a escala ou as configurações dos dispositivos na sessão.

---

# Proximidade do painel e painéis flutuantes — alpha.49 (2026-10-19)

- Situação medida antes: painel flutuante em y1030, altura 44, afastamento de 6 px
  da borda inferior. Popup terminava em y1022: folga visual de 8 px. A sessão usa
  Adaptive Panel, cujo adaptador já corrigia a referência do popup para esse painel.
- Margem visual reduzida para 4 px lógicos. Subclasse local de AppletPopupMenu
  considera o retângulo transformado do painel proprietário e a área de trabalho.
  Posicionamento nativo ao longo do painel preservado; sem alterações globais
  nos protótipos do Cinnamon ou nas configurações de outras extensões.
- Typecheck/build, 249 casos JavaScript e 18 Python passaram; 3 Python ignorados
  no sandbox. Regressões nas quatro orientações, offsets, inversão de lado,
  segundo monitor, coordenadas negativas, escala e atores fora do stage.
- Instalada e ativa no Cinnamon 6.6.9, usuário myke. Backup:
  ~/.local/state/control-center/backups/20261019-115947-3f1dbaf7.
- Na sessão real, quadros abertos sem animação confirmaram popup terminando em
  y1026 com painel em y1030: folga de 4 px. Medições de abertura transitória e
  fechamento animado foram separadas dos quadros efetivamente abertos.
- Doze cálculos adicionais usaram menus St nativos ocultos e retângulos de painel
  simulados em memória: quatro lados e afastamentos de 48/120/240 px. Nenhum
  painel real foi movido para esses testes; os widgets temporários foram destruídos.
- Na instalação, preferências idênticas byte a byte, estados dos dispositivos,
  entradas e geometria do painel preservados. Os 16 arquivos instalados conferem
  com o manifesto. Sem novos CRITICAL ou JS ERROR no trecho após a instalação.
- Evidências em verification/alpha49: before.json, native-result.json,
  final-install.json e final-session.log.

Orientações verticais e outros afastamentos foram simulados; não houve mudança
física de orientação do painel, teste de outro monitor ou alteração da escala real.

---

# Posição entre aberturas e proximidade dos indicadores — alpha.48 (2026-10-16)

- Âncora retida durante a vida de cada instância, inclusive com alterações de
  estado enquanto fechada. Na abertura, permanece limitada à área real dos
  indicadores, evitando distância após grandes reduções ou deslocamentos.
- Mudanças reais de monitor, orientação, tamanho e inserção/reposicionamento
  no painel invalidam a referência mesmo com o popup fechado. Não se gravam
  coordenadas de tela nas preferências. Altura flexível preservada.
- Typecheck/build, 246 casos JavaScript e 18 Python passaram; 3 Python ignorados
  no sandbox. Regressões nas quatro orientações, mudanças enquanto fechado,
  limites do grupo nas duas direções e isolamento entre instâncias.
- Instalada no Cinnamon 6.6.9, usuário myke. Backup anterior à alpha.48:
  ~/.local/state/control-center/backups/20261017-011817-4a93d83e.
  Backup anterior à recarga final com proteção de proximidade:
  ~/.local/state/control-center/backups/20261017-012005-29c111d2.
- Cinco aberturas reais com estados simulados de microfone e perfil de energia.
  Largura do applet variou 150/172/194/172/150 px; popup permaneceu em x1425/y359,
  com largura/altura estáveis. Âncora dentro do grupo em todas as amostras,
  centro horizontal do menu alinhado à referência e margem de 8 px do painel.
- Não houve operações reais nos dispositivos. Preferências idênticas byte a
  byte, entradas e estado do sistema preservados. Os 16 arquivos instalados
  conferem com o manifesto. Nenhum novo CRITICAL ou JS ERROR no trecho do teste.
- Evidências em verification/alpha48: final-install.json,
  reopening-native.json e final-session.log.

Deslocamentos físicos do painel e outros monitores não foram usados neste teste;
orientações, limites e renovação da referência têm cobertura simulada.

---

# Âncora estável ao atualizar indicadores — alpha.47 (2026-10-16)

- Causa nativa: o popup usa por padrão o centro atual do applet como âncora.
  Indicadores inteligentes alteram a largura do applet e recentralizam o popup.
  Antes da correção, simulações de microfone e perfis de energia produziram
  posições horizontais 1425, 1414 e 1403, com o mesmo conteúdo e largura interna.
  A barra do Cinnamon manteve sua posição e altura de 44 px.
- A central captura a âncora na abertura, preservando-a durante mudanças de
  estado, página, tema e tamanho configurado. Reabertura e mudanças reais de
  monitor, orientação e tamanho do painel recalculam essa referência.
- Typecheck/build, 244 casos JavaScript e 18 Python passaram; 3 Python ignorados
  no sandbox. Regressões nas quatro orientações e isolamento entre instâncias.
- Instalada e ativa no Cinnamon 6.6.9, usuário myke. Backup:
  ~/.local/state/control-center/backups/20261017-011114-3606e2af.
- Teste nativo com estados simulados de microfone/perfil de energia, sem ações
  reais nos dispositivos. Quinze quadros desenhados (after-paint) mantiveram
  popup em x1425/y359 e dimensões 484×669; root e grade também permaneceram
  estáveis. Indicadores continuaram adaptando a largura ocupada no painel.
- Arquivos de preferências idênticos byte a byte; entradas e estado do sistema
  preservados. Manifesto dos 16 arquivos instalados conferido. Nenhum novo
  CRITICAL ou JS ERROR no trecho de log após a instalação.
- Evidências em verification/alpha47: before-popup-original.json,
  after-popup-rendered.json, final-install.json e final-session.log.

Painéis verticais físicos e outros monitores não foram alterados para este teste;
as quatro orientações e renovação da âncora têm cobertura simulada.

---

# Múltiplas instâncias e painéis — alpha.46 (2026-10-16)

- Instalada e ativa no Cinnamon, usuário myke. Backup anterior à migração:
  ~/.local/state/control-center/backups/20261017-005401-9ce959a1.
  Backup anterior à recarga final: ~/.local/state/control-center/backups/20261017-010101-cc850686.
- Typecheck/build, 242 casos JavaScript e 18 Python executados passaram;
  3 Python ignorados no sandbox. Nove novas regressões cobrem migração, IDs
  textuais/números, isolamento visual, configurações, atalhos, operação de modo
  avião, varredura Wi-Fi, descarte, falha parcial e inicialização fora do stage.
- Migração nativa de UUID.json para 16.json conferida byte a byte. Arquivo antigo
  mantido e marcador gravado. Destinos existentes não são substituídos. Novas
  instâncias recebem padrões, incluindo atalho de teclado vazio.
- Duas instâncias reais simultâneas, registradas pelo gerenciador nativo no mesmo
  painel. A segunda foi ocultada imediatamente e nenhum menu foi aberto.
- Preferências da segunda alteradas para largura 360 e título próprio; primeira
  continuou com largura 430 e sua personalização. Arquivos e objetos de preferências
  distintos, com o mesmo grafo de serviços de sistema.
- Paleta distinta aplicada somente em memória à instância oculta; subtítulos e
  estilos da primeira permaneceram iguais. Widget oculto pode reter cores de tema
  até ser materializado; o teste de isolamento usou valores de paleta explícitos.
- Instância oculta alternada entre orientação esquerda/direita/superior: indicadores
  mudaram de direção sem alterar a orientação da instância original ou do painel.
- Segunda removida: preferências temporárias apagadas pelo Cinnamon, serviços
  continuaram ativos para a primeira. Entradas originais do painel, configurações
  e estado do sistema preservados. Somente a instância original permaneceu.
- Revisão de logs encontrou medições prematuras de atores fora do stage e uso
  inválido de gicon nulo. Após correção e repetição da instalação/teste de duas
  instâncias, nenhum novo CRITICAL ou JS ERROR. Evidência em final-session.log.
- Manifesto dos 16 arquivos instalados conferido. Registros em
  verification/alpha46/install.json, final-install.json e multi-native.json.
- Recusa/instruções do instalador agora orientam encerrar a sessão, preservando
  entradas/arquivos por instância, pois remover pelo gerenciador exclui ID.json.

Não houve validação visual com painéis verticais reais ou múltiplos monitores
físicos. Orientações e seleção do monitor proprietário têm cobertura simulada;
o teste nativo de isolamento usou duas instâncias no mesmo painel existente.

---

# Ações rápidas e contraste de ícones — alpha.45 (2026-10-16)

- Instalada e ativa no Cinnamon, usuário myke. Backup: ~/.local/state/control-center/backups/20261017-003750-c600b750.
- Typecheck/build, 233 casos JavaScript e 17 Python executados passaram;
  3 Python ignorados no sandbox. Regressões cobrem tamanho e alinhamento dos
  quatro ícones nas larguras 320/420/800 e alturas de botão 56/64/104, sem executar
  ações de sessão. SVG e sua inclusão no pacote/manifesto conferidos.
- Causa do contraste: configure_toolbars do Papirus-Dark possui ColorScheme-Text
  fixo #dfdfdf. Novo SVG simbólico com formas preenchidas segue o foreground.
- Quatro verificações nativas com temas locais do widget: Cinnamon, Mint-Y-Blue,
  Mint-Y-Dark-Blue e Mint-X. Sem trocar o tema global ou mover a âncora do menu.
- Ícones do rodapé medidos em 24×24 px, centralizados, separados dos textos e
  contidos nos botões. Ícone de personalização permanece em 16×16 px, com botão
  de 30 px no cabeçalho. Separação de 8 px do painel preservada.
- Conferência dos pixels do ícone nas capturas: pelo menos 84 pixels por tema
  próximos ao foreground esperado. Em Mint-Y-Blue, #303030; no escuro, #e1e1e1.
  Capturas claras/escuras inspecionadas em verification/alpha45.
- Tema local removido em finally, menu fechado, tema global cinnamon inalterado.
  Preferências idênticas byte a byte, posição no painel e estados preservados.
- Manifesto dos 16 arquivos instalados conferido, incluindo o SVG. Evidência:
  verification/alpha45/result.json.

Outros temas de terceiros e escalas físicas de exibição não foram verificados.

---

# Geometria e distância do painel entre temas — alpha.44 (2026-10-16)

- Instalada e ativa no Cinnamon, usuário myke. Backup: ~/.local/state/control-center/backups/20261017-002833-831044ed.
- Typecheck/build, 232 casos JavaScript e 16 Python executados passaram;
  3 Python ignorados no sandbox. Regressões cobrem métricas variáveis do tema,
  escala 2, limite personalizado, atualização tardia dos estilos e descarte.
- Matriz nativa de 32 cenários: Cinnamon, Mint-Y-Blue, Mint-Y-Dark-Blue, Mint-Y,
  Mint-L, Mint-L-Dark, Mint-X e Mint-X-Blue. Em cada tema: home, Ethernet, Wi-Fi
  com 40 itens e altura personalizada de 1000 px.
- Em todos os cenários, separação do painel de 8 px e limites da área útil
  respeitados. Páginas curtas encolhem; largura permanece igual entre páginas.
  Wi-Fi longo manteve rolagem local e acesso aos ajustes fora da lista.
- Troca de temas com a central aberta verificada após estabilização das transições
  nativas. Mudanças de preenchimento/borda alteraram o orçamento de altura.
- Capturas Mint-Y-Blue-home.png, Mint-Y-Dark-Blue-home.png, Mint-X-home.png e
  Mint-Y-Blue-wifi40.png inspecionadas. Resultados em verification/alpha44/result.json.
- Durante verificações adicionais foram usados atores temporários para simular
  as quatro orientações, movimentando visualmente o menu. Âncora e orientação
  originais restauradas e menu fechado; confirmação em restored.json.
- Tema original cinnamon restaurado; preferências idênticas byte a byte, posição
  no painel e estados do sistema preservados. Manifesto dos 15 arquivos conferido.

Temas de terceiros não instalados e renderização em outras escalas físicas não
foram verificados. Fontes/espaçamentos arbitrários não têm garantia universal.

---

# Tamanho personalizado do ícone do cabeçalho — alpha.43 (2026-10-16)

- Instalada e ativa no Cinnamon, usuário myke. Backup: ~/.local/state/control-center/backups/20261017-001837-72648cb4.
- Typecheck/build, 230 casos JavaScript e 16 Python executados passaram;
  3 Python ignorados no sandbox. Novas regressões cobrem limites, valores inválidos,
  cache de arquivo, modos automático/personalizado e orçamento do título.
- Seis cenários nativos: tamanhos 16/24/48 e valor 999999, ícone do tema e SVG
  de 4000×800, texto de 160 caracteres, larguras 320/420/800. Ícone limitado a 48 px,
  título abreviado sem sobreposição, bateria e ajustes dentro do cabeçalho.
- Captura header-max-narrow.png inspecionada. Medidas Clutter verificadas com
  tolerância subpixel. Evidência em verification/alpha43/result.json.
- Preferências anteriores preservadas, nova opção inicializada em 24 px;
  cenários temporários somente em memória e restaurados em finally. Testes não
  alteraram o arquivo de preferências, posição no painel ou estados do sistema.
- Manifesto dos 15 arquivos instalados conferido.

Outros temas e escalas de exibição não foram verificados.

---

# Foco e hover das setas de paginação — alpha.42 (2026-10-16)

- Instalada e ativa no Cinnamon do notebook, usuário myke. Backup:
  ~/.local/state/control-center/backups/20261017-001534-1a8ede66.
- Typecheck/build, 228 casos JavaScript e 16 Python executados passaram;
  3 Python ignorados no sandbox. Duas novas regressões cobrem ambas as setas,
  extremos de paginação e alternância entre mouse e teclado.
- Causa: CSS de :focus nas setas mantinha o fundo após clicar. Setas agora usam
  o tratamento de modalidade/hover já utilizado pelas bolinhas, compartilhado.
- Verificação com atores reais St no Cinnamon: clique e saída do ponteiro deixaram
  fundo transparente nas duas setas, inclusive ao transferir foco na primeira e
  última página. Teclado manteve fundo visível (alpha 40/255), alternar para mouse
  removeu o destaque e retornar ao teclado o restaurou. Sair do foco limpou o fundo.
- Preferência de quantidade por página substituída apenas em memória, restaurada
  em finally. Nenhuma ação de hardware executada. Preferências idênticas byte a
  byte, posição no painel e estados de rede, Bluetooth, áudio e energia preservados.
- Manifesto dos 15 arquivos instalados conferido. Evidência nativa em
  verification/alpha42/result.json.

Outros temas e interação física por touchpad não foram verificados.

---

# Ordenação Wi-Fi e rolagem local — alpha.41 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9, usuário myke. Backup anterior à instalação:
  ~/.local/state/control-center/backups/20261016-225759-832a2667.
- Typecheck/build, 226 casos JavaScript e 16 Python executados passaram;
  3 Python ignorados no sandbox. Novas regressões cobrem múltiplos adaptadores,
  intensidade, duplicatas, empate, limite local, foco e eventos de arraste.
- Causas: ordenação final alfabética desfazia a intensidade; coleções não tinham
  viewport de rolagem. Correção compartilhada entre seis áreas de listas.
- Renderer nativo com 40 itens por coleção: Wi-Fi, Ethernet, Bluetooth, VPN,
  saída/entrada de áudio, impressoras, monitores, seletor inline de áudio e expansão
  de monitores. Popup manteve largura de 484 px e altura de aproximadamente 986 px,
  dentro da área útil de 1030 px. Altura dos viewports acompanhou os demais controles.
- Wi-Fi: 1996 px de conteúdo em viewport de 732 px. Evento Clutter de roda para
  baixo alterou o ajuste; foco no item 40 rolou até deixá-lo visível. Navegação e
  Network settings permaneceram fora da lista e na tela. Arraste alternou
  passEvents corretamente. Refresh preservou a posição.
- Reduzir para duas redes removeu a barra e restaurou a altura natural. Capturas
  wifi-long.png, wifi-last-row.png e wifi-short.png inspecionadas.
- Cenários de hardware e listas simulados somente em memória; ações de conexão,
  rádio e seleção foram bloqueadas no cenário nativo. Nenhuma rede foi ativada,
  desativada ou conectada pelo teste. Descritores restaurados em finally.
- Preferências idênticas byte a byte e estados do sistema preservados. Sem novos
  erros/avisos de serviço; manifesto dos 15 arquivos instalados conferido.
  Evidências em verification/alpha41/result.json.

Outras escalas/temas e gesto físico de touchpad não foram verificados; roda nativa,
barra e foco por teclado foram exercitados na sessão atual.

---

# Bateria fiel ao nível/estado e acesso à energia — alpha.40 (2026-10-16)

- Instalada e ativa no Latitude 3450 / Cinnamon 6.6.9, perfil myke. Backup anterior
  à recarga final: ~/.local/state/control-center/backups/20261016-200641-2775b421.
- Typecheck/build e suíte com 222 casos JavaScript e 16 Python executados passaram;
  3 Python ignorados no sandbox. O ajuste final de centralização repetiu typecheck,
  build, os três testes de bateria e a verificação nativa.
- Causa observada: UPower entregava IconName battery-full-symbolic em 75% e depois
  em 73%/72%, descarregando. A porcentagem estava correta; o nome do ícone era uma
  classificação genérica. Ícones agora calculados em etapas de 10% pelo nível real.
- Verificação final real: UPower 72%, State=2; sysfs BAT0 capacity=72, Discharging.
  Cabeçalho e painel usaram battery-level-70-symbolic e mostraram 72%, iguais entre si.
  Arquivos do tema Papirus-Dark para os níveis foram conferidos como distintos.
- Propriedades simuladas repetiram 75% descarregando, 41% carregando, 100% ainda
  carregando, 100% totalmente carregada e 22% com carga suspensa. Variações corretas
  em ambos os ícones e rótulos, independentemente do IconName genérico do UPower.
- Painel real: áudio → brilho → bateria → porcentagem. Ocultar brilho não removeu
  a bateria. Configuração de porcentagem e modo compacto permanecem preservados.
- Botão do cabeçalho e ajustes medidos em 30 px, com mesmas bordas e conteúdo
  centralizado; largura mínima de 320 px conferida. O sinal de clique por teclado
  fechou a central e encaminhou power ao lançador de configurações (substituído
  temporariamente por coletor durante a verificação nativa). Teste unitário também
  conferiu o comando exato cinnamon-settings power, sem mudança de estado de energia.
- Propriedades/preferências restauradas em finally. Arquivo de preferências idêntico
  byte a byte, estados do sistema preservados, sem novos erros/avisos de serviço.
  Manifesto dos 15 arquivos instalados conferido. Resultados e capturas inspecionadas
  em verification/alpha40, incluindo header-real.png e panel-41-1.png.

Carregamento físico/remoção do carregador não foram exercitados; estados de carga
foram simulados. A leitura real em descarga foi comparada com o kernel.

---

# Cabeçalho personalizável no Latitude — alpha.39 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9 do notebook Dell Latitude 3450 informado pelo
  usuário. Perfil atual myke; backup anterior à instalação:
  ~/.local/state/control-center/backups/20261016-174710-0b3cec89.
- Typecheck, build, 219 casos JavaScript e 16 Python executados passaram;
  3 Python ignorados no sandbox. Node usado pelo caminho do runtime do Codex,
  pois Node/npm não estavam no PATH do novo computador. Sem instalação de dependências.
- Código executável, pacote e ferramentas conferidos sem caminhos ~.
  Diretórios ativos derivados da home atual; registros de versões anteriores
  preservam os caminhos históricos de onde aquelas verificações ocorreram.
- Ícone automático linuxmint-logo-ring-symbolic igual ao menu nativo do mesmo
  painel. Texto principal vazio por padrão; páginas internas mantêm Voltar/título.
- Renderer real: cabeçalho com ícone de 24×24 px; bateria e ajustes com 30 px de
  altura e mesmas bordas. Texto personalizado, texto longo em largura mínima
  de 320 px, texto vazio e arquivo SVG de 2000×1000 px não causaram sobreposição
  ou crescimento horizontal. Largura externa padrão permaneceu em 484 px;
  largura mínima configurada resultou em 374 px, incluindo as margens do tema.
- Bateria real detectada em 100%, brilho nativo em 55%, saída e entrada de áudio
  disponíveis. Sliders/bateria visíveis durante a validação, sem comandos de
  brilho, áudio, rede ou energia. Nenhuma medição física de consumo foi realizada.
- Preferências idênticas byte a byte após a simulação. Descritores temporários
  restaurados em finally; estados do sistema preservados. Sem novos erros/avisos
  do applet. Manifesto dos 15 arquivos instalados conferido.
- Evidências em verification/alpha39/result.json; capturas automatic.png,
  custom.png, narrow-long-text.png e custom-file.png inspecionadas.

Outros temas/escalas e menus de terceiros não foram validados na sessão real;
sem menu nativo, o reconhecimento usa o ícone da distribuição.

---

# Capacidades ausentes e saída de áudio fictícia — alpha.38 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior à instalação:
  ~/.local/state/control-center/backups/20261016-125016-b6a7b26e.
- npm run check passou: 214 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Novas regressões conferem luz noturna sem chave suportada,
  perfis de energia vazios, saída ausente, seletor fechado, microfone independente,
  saída automática auto_null e monitor, retorno e roteamentos legítimos.
- Renderer nativo: saída padrão ausente e auto_null simulados ocultaram volume,
  seletor e indicador. Auto_null também desapareceu da lista de saídas. Retornar
  à saída original restaurou volume e indicador, sem selecionar outro dispositivo.
- Configuração de luz noturna ausente e lista de perfis vazia ocultaram seus
  atalhos e indicadores. Recuperação restaurou a disponibilidade anterior.
- Preservado o fallback existente de luz noturna por configuração quando o daemon
  não fornece propriedades de estado. Sem novas exigências de API para esse caso.
- Simulação somente em propriedades/métodos JavaScript, sem comandos reais de
  áudio, rede ou energia. Preferências idênticas byte a byte, estados dos serviços
  preservados e descritores restaurados em finally. Sem novos erros/avisos de serviço.
- Manifesto dos 15 arquivos instalados conferido; resultados em
  verification/alpha38/result.json.

Reconexão física de áudio e versões anteriores do Cinnamon não foram verificadas.
A disponibilidade reflete o servidor de áudio; conexão física de alto-falante
analógico nem sempre pode ser identificada pelo software.

---

# Disponibilidade de hardware e compatibilidade — alpha.37 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior à instalação:
  ~/.local/state/control-center/backups/20261016-124124-98154f16.
- npm run check passou com 210 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Um teste adicional de restauração após remoção do último
  rádio também passou, totalizando 211 casos JavaScript na árvore final.
- Novos cenários: nenhum adaptador, apenas Ethernet, apenas Wi-Fi, ambas as
  interfaces, rádio desligado/bloqueado, cabo desconectado, Blueman sem adaptador,
  BlueZ/NetworkManager encerrados e reiniciados, hotplug e visibilidade salva.
- Bluetooth limpa dispositivos antigos quando não há adaptador ou dono do serviço.
  Modo avião fica oculto sem rádio; com apenas Bluetooth, alterna sem modificar
  Ethernet/NetworkManager. Se já ativo e o último rádio for removido, o atalho
  continua acessível até restaurar o estado anterior.
- Ausência das bibliotecas opcionais NM/Cvc não impede a abertura do applet;
  seus controles ficam ocultos. Áudio desaparece/retorna com o estado do mixer.
  Testes existentes de perfis de energia moderno/legado, BlueZ direto sem Blueman,
  áudio sem eventos de dispositivos e brilho com leituras atrasadas passaram.
- Renderer nativo repetiu seis cenários por propriedades temporárias em memória:
  nenhum hardware de rede, Ethernet offline, Wi-Fi desativado, ambas desativadas,
  Bluetooth desligado sem NetworkManager e serviços ausentes com objetos antigos.
  A presença dos controles e o indicador de rede offline corresponderam às interfaces.
- Nenhum comando real de rede, Bluetooth, áudio ou energia foi enviado durante
  essa simulação. Preferências idênticas byte a byte e estados dos serviços
  preservados; descritores restaurados em finally. Sem novos erros/avisos de serviço.
- Manifesto dos 15 arquivos instalados conferido; resultados em
  verification/alpha37/result.json.

Retrocompatibilidade coberta por testes dos caminhos alternativos existentes;
versões anteriores do Cinnamon e remoção física de adaptadores não foram testadas.

---

# Controle sozinho sem esticamento — alpha.36 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior à instalação final:
  ~/.local/state/control-center/backups/20261016-123628-131ebc17.
- npm run check passou: 202 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Regressão cobre um controle por página, linha ímpar,
  reserva da segunda coluna sem interação e retorno entre uma/duas colunas.
- Renderer nativo mediu controles com 211 px tanto na grade completa quanto na
  página com um único controle. O alinhamento à esquerda e os 8 px entre colunas
  foram preservados; popup manteve largura de 484 px e a mesma coordenada horizontal.
- Linha com três controles manteve duas células na primeira linha e uma na segunda.
  Largura menor repetiu a medida proporcional das duas colunas. Área útil de 300 px
  simulada em memória produziu uma coluna, com o botão preenchendo sua largura.
- Capturas single-control.png e odd-row.png inspecionadas. A célula vazia não tem
  conteúdo, interação ou foco e é destruída junto com os demais filhos da grade.
- Preferências idênticas byte a byte após verificação; estados de rede, áudio,
  Bluetooth e energia preservados. Simulação de área útil restaurada em finally.
  Sem novos erros/avisos de serviço; manifesto dos 15 arquivos instalados conferido.
- Evidências e medidas em verification/alpha36/result.json.

Outros temas e escalas não foram verificados na sessão real.

---

# Ordem personalizada dos indicadores — alpha.35 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior à instalação final:
  ~/.local/state/control-center/backups/20261016-122612-b5669141.
- npm run check passou: 201 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Regressões conferem reordenação imediata, posição de
  notificações/modo noturno, rede agregada com uma ou duas interfaces e ocultação,
  bateria primeiro, áudio antes de brilho e impressoras/player condicionais.
- Renderer nativo: estados temporários de todos os indicadores permitiram conferir
  ordem padrão e ordem invertida de atalhos. Bateria e porcentagem permaneceram
  primeiro; som, brilho, impressoras e mídia permaneceram no final nessa sequência.
  Capturas panel-default.png e panel-custom.png inspecionadas.
- Ocultar Bluetooth, pausar mídia e esvaziar a fila simulada removeu seus indicadores;
  reativar os estados restaurou suas posições. Bateria em 42%, 43% e 100%, opção de
  porcentagem, ausência de bateria e modo compacto também conferidos. Porcentagem
  de 100% reservou os 36 px medidos pela fonte, sem cortar os dígitos.
- Simulação somente em propriedades JavaScript, sem comandos reais de rede,
  Bluetooth, perfil de energia, áudio, impressão ou transporte de mídia.
  Propriedades restauradas em finally e arquivo de preferências idêntico byte
  a byte; estados dos serviços preservados. Sem novos erros/avisos de serviço.
- Manifesto dos 15 arquivos instalados conferido; evidências em
  verification/alpha35/result.json. Uma tentativa anterior detectou divergência
  de tamanho nas preferências e restaurou seu backup; a instalação final preservou
  todos os valores atuais, sem escrever a altura personalizada.

Fila de impressão continua consultada sob demanda; seu indicador reflete a última
consulta. Bateria física e outros temas/escalas permanecem sem validação.

---

# Altura flexível e bateria no painel — alpha.34 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior à instalação final:
  ~/.local/state/control-center/backups/20261016-122201-d1071e17.
- npm run check passou: 198 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Regressões cobrem altura flexível padrão, mínimo opcional,
  expansão sem corte, restauração dos tamanhos, ordem e porcentagem da bateria.
- Renderer nativo: página principal com seis atalhos mediu aproximadamente 629 px;
  última página curta, 493 px; Ethernet, 237 px. Largura de 484 px e coordenada
  horizontal permaneceram constantes, sem espaço expandido no corpo no modo flexível.
- Modo personalizado ampliou a página curta para 638 px; com mínimo de 360 px,
  o conteúdo cresceu até seus 493 px necessários. Voltar ao modo flexível removeu
  o mínimo. Altura personalizada anterior do usuário (550 px) preservada.
- Bateria simulada em memória com 42%, 43% e 100%; ícone sempre por último, seguido
  apenas de sua porcentagem. Texto de 100% teve 36 px reservados, iguais à largura
  medida pela fonte. Opção desativada removeu só o texto; ausência de bateria e modo
  compacto removeram o texto adicional. Valor padrão da opção conferido como ativo.
- Preferências idênticas byte a byte após a verificação, propriedades temporárias
  restauradas em finally e estados de rede, áudio, Bluetooth e energia preservados.
  Sem novos erros/avisos de serviço; manifesto dos 15 arquivos instalados conferido.
- Evidências em verification/alpha34/result.json e capturas no mesmo diretório.
  A sessão escurecida limita a avaliação das cores nas capturas; geometria e largura
  de texto foram verificadas diretamente no renderer.

Bateria validada por simulação na sessão; notebook físico e outros temas/escalas
permanecem sem validação.

---

# Altura das páginas e rede offline — alpha.33 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior à instalação final:
  ~/.local/state/control-center/backups/20261016-115959-6001ebf3.
- npm run check passou: 196 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Regressões conferem altura de referência só na página
  principal, largura constante, rede offline com uma/duas interfaces, conexão
  primária antiga, rede global desligada, ausência de hardware e ordem dos ícones.
- Medidas no renderer real: principal aproximadamente 629 px; Ethernet 237 px,
  Wi-Fi 212 px, modo de energia 329 px e Bluetooth 222 px. Largura e coordenada
  horizontal permaneceram constantes. Retornar à principal restaurou sua altura.
- Quatro interfaces apenas simuladas em memória fizeram Ethernet crescer para
  aproximadamente 399 px. Capturas network.png e network-more-interfaces.png
  inspecionadas; página sem o espaço vazio da altura de referência.
- Ícone offline e perfil de energia antes da rede conferidos no painel com
  Ethernet, Wi-Fi ou ambas simuladas. Preferências de visibilidade preservadas.
  Nenhum desligamento de interface ou mudança real de perfil executado.
- Instalação preservou os valores das preferências; atualizou apenas o texto
  explicativo da altura e suas traduções. Durante a verificação, arquivo de
  preferências permaneceu idêntico byte a byte e todos os descritores temporários
  foram restaurados em finally. Estados de rede, áudio, Bluetooth e energia iguais
  aos anteriores. Sem novos erros/avisos de serviço; 15 arquivos instalados conferidos.
- Evidências e medidas em verification/alpha33/result.json.

Desconexões foram simuladas, sem interromper a rede do usuário. Outros temas e
escalas permanecem sem validação na sessão real.

---

# Paginação e indicadores inteligentes — alpha.32 (2026-10-16)

- Instalada e ativa no Cinnamon 6.6.9. Backup da alpha.31 antes da atualização:
  ~/.local/state/control-center/backups/20261015-194413-7aee897a.
  Snapshot da instalação final: 20261016-114705-9c4051df no mesmo diretório.
- npm run check passou: 194 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Regressões incluem recriação da faixa de bolinhas com
  sinais de foco reais simulados e Tab chegando sob um ponteiro estacionário.
- Renderer nativo: após clique de mouse e saída do ponteiro, a bolinha manteve
  foco/seleção e fundo #00000000; foco por teclado exibiu #7f7f7f28. Emitidos eventos
  Clutter nativos de captura para conferir a modalidade. Repetido com 20 controles
  personalizados inertes, recriando a faixa de sete bolinhas sem fundo preso.
- Indicadores simulados apenas em memória: brilho antes de volume, Bluetooth
  ligado/sem conexão/conectado/desligado, desempenho/economia/balanceado, modo
  noturno ativo, ocultação dos controles e modo compacto com um único ícone.
- Descritores temporários restaurados em finally. Arquivo de preferências idêntico
  byte a byte; rede, Bluetooth, perfil de energia, volume, mute e entrada/saída
  preservados. Nenhum comando real de hardware ou de botão personalizado executado.
- Sem novos erros/avisos de serviço. Manifesto instalado de 15 arquivos conferido.
  Resultados em verification/alpha32/result.json; capturas panel-active.png,
  pager-after-mouse.png, pager-keyboard.png e pager-many-pages.png inspecionadas.

Outros temas/escalas não foram verificados. Os demais achados de UX aguardam
comando do usuário e não foram implementados nesta revisão.

---

# Player acima do volume e título contínuo — alpha.31 (2026-10-15)

- Instalada e ativa no Cinnamon 6.6.9. Backup da alpha.30 anterior ao trabalho:
  ~/.local/state/control-center/backups/20261015-192535-f4b40917.
  Snapshot da recarga final: 20261015-193233-407f633a no mesmo diretório.
- npm run check passou: 189 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox. Regressões cobrem pausa inicial, movimento, próxima cópia,
  ausência de parada no final, pausa da mídia, retomada, ocultação e destruição.
- Na primeira abertura após recarga, título longo medido com Pango e animação
  iniciada no renderer real. Player acima do volume e espaço título/artista de
  4 px; pelo menos 16 px entre a área recortada do texto e a capa, inclusive em
  largura mínima de 320 px. Largura externa permaneceu constante durante o movimento.
- Conferidos pausa inicial de leitura, deslocamento à esquerda, cópia seguinte
  aproximando-se continuamente do início e repetição. Linha do tempo nativa
  avançada temporariamente para observar o final sem aguardar o título inteiro.
- Pausar a propriedade simulada de reprodução zerou deslocamento e tempo;
  retomar repetiu a pausa inicial. Título curto ficou estático; fechar a central
  ou abrir outra página interrompeu e reiniciou o movimento.
- Somente metadados/estado JS simulados, sem comandos de transporte reais.
  Descritores e preferências restaurados em finally; áudio, rede, configuração,
  posição no painel e demais applets preservados. Sem novos erros/avisos de serviço.
- Manifesto instalado de 15 arquivos conferido. Resultados em
  verification/alpha31/result.json. Capturas start.png, end.png e narrow.png
  inspecionadas no mesmo diretório.

Outros temas, escalas e tecnologias assistivas não foram verificados na sessão real.

---

# Altura do indicador de bateria — alpha.30 (2026-10-15)

- Instalada e ativa no Cinnamon 6.6.9; backup anterior:
  ~/.local/state/control-center/backups/20261015-191522-965069b6.
- Indicador de bateria aumentado de 24 para 30 px na sessão real, sem mudar
  o botão de ajustes (30 px). Bordas superiores e inferiores iguais nas larguras
  padrão e mínima de 320 px, com conteúdo centralizado.
- Simulação de notebook repetiu estados de bateria, brilho nativo e navegação;
  preferências e propriedades restauradas, sem comandos de hardware. Medições
  realizadas após a realocação do Cinnamon. Sem novos erros ou avisos de serviço.
- npm run check passou (187 casos JavaScript, 16 Python; 3 Python ignorados).
  Manifesto instalado conferido. Captura notebook.png inspecionada e resultados
  em verification/alpha30/result.json.

Validação física em notebook e outros temas/escalas permanecem pendentes.

---

# Brilho nativo e bateria — alpha.29 (2026-10-15)

- Instalada e ativa no Cinnamon 6.6.9. Backup anterior da alpha.28:
  ~/.local/state/control-center/backups/20261015-191032-78238936.
  Snapshot da instalação final: 20261015-191135-431780bd no mesmo diretório.
- npm run check aprovado: 187 casos JavaScript e 16 Python executados, 3 Python
  ignorados no sandbox. Regressão de notebook verifica slider nativo, API
  SetPercentage, piso de 1%, cabeçalho e ausência de seletor ou dependência DDC.
- Propriedades de notebook simuladas temporariamente no renderer Cinnamon real:
  brilho de 60%, bateria de 42%, 100% carregada e 9%, sem monitores DDC na vista.
  Nenhum comando de brilho, áudio, rede ou energia enviado ao hardware.
- Ícones e títulos de brilho/volume com margens alinhadas; slider sempre visível,
  inclusive ao expandir saídas de áudio. Indicador de bateria com ícone/texto
  centralizados, sem invadir título ou configurações na largura mínima de 320 px.
- Estados de nível/carregamento e nome acessível conferidos; indicador oculto nas
  páginas de detalhe. Descritores JS e preferências temporárias restaurados em
  finally; configurações e estados do sistema iguais aos anteriores.
- Nenhum novo erro/aviso de serviço; manifesto instalado de 15 arquivos conferido.
  Resultados em verification/alpha29/result.json; capturas notebook.png e
  notebook-narrow-charged.png inspecionadas no mesmo diretório.

Teste físico de brilho e bateria em notebook, outros temas e escalas pendentes.

---

# Interação do volume e área de impressoras — alpha.28 (2026-10-15)

- Instalada e ativa no Cinnamon 6.6.9. Backup da alpha.27 antes da atualização:
  ~/.local/state/control-center/backups/20261015-190231-1a499e6b.
  Snapshot da recarga final: 20261015-190628-24a1cca7 no mesmo diretório.
- Cabeçalho de volume validado como um único botão contendo ícone, título, saída
  e seta. Ícone superior fixo; slider sempre visível. Listas de saída e brilho
  continuam mutuamente exclusivas, sem enviar comandos reais de áudio.
- Coordenadas conferidas no renderer real: ícones/títulos de volume, brilho e
  impressoras alinhados; dispositivo e seta à direita. Nomes longos e largura
  mínima de 320 px preservaram os limites e a largura da central.
- Impressoras mediram 36 px de altura nas duas alturas de popup. Distância até
  as ações de sessão permaneceu em aproximadamente 23 px, inclusive com altura
  de referência de 900 px. Espaço excedente fica acima do grupo inferior.
- Ocultar impressoras com dispositivos removíveis ocultos eliminou ambos os
  divisores opcionais e preservou as ações de sessão. Regressões também cobrem
  dispositivos removíveis visíveis e navegação entre páginas.
- Preferências temporárias restauradas em finally. Configurações, áudio, rede,
  posição no painel e demais applets preservados; nenhum novo aviso/erro de
  serviço. Manifesto instalado de 15 arquivos conferido.
- npm run check aprovado: 187 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox (GTK sem display e runner root). Evidências em
  verification/alpha28/result.json. Capturas home.png, tall-printers.png e
  printers-hidden.png inspecionadas no mesmo diretório.

Outros temas e escalas, e ações reais de impressão, não foram verificados.

---

# Volume e alinhamento das seções — alpha.27 (2026-10-15)

- Instalada e ativa na sessão Cinnamon 6.6.9. Backup anterior à atualização:
  ~/.local/state/control-center/backups/20261015-184909-adf46876.
- Cabeçalho de volume reutiliza a superfície/margens do brilho, com ícone de 16 px,
  título e fonte de texto compatíveis; saída atual à direita e seta de 13 px.
- Asserções no renderer real conferiram coordenadas horizontais de ícones e títulos
  de volume, brilho e impressoras (diferença menor que 1 px), centralização vertical
  do cabeçalho e bordas direitas dos nomes/setas de áudio e brilho.
- Nomes de saída temporários longos não sobrepuseram título ou seta; largura do
  popup permaneceu estável. Repetido na largura configurável mínima de 320 px.
- Slider ficou sempre visível durante expansão das saídas e dos monitores; as
  duas listas continuaram mutuamente exclusivas. Sem alteração de saída real,
  volume ou mute. Nome temporário e largura restaurados em finally.
- Preferências, rede, posição no painel e demais applets preservados. Nenhum novo
  aviso ou erro de serviço. Manifesto instalado de 15 arquivos conferido.
- npm run check aprovado: 186 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox (GTK sem display e runner root). Verificação CSS adicional
  passou após ajustar a especificidade das margens. Capturas home.png e
  narrow-long-name.png inspecionadas em verification/alpha27; resultados
  em result.json no mesmo diretório.

Outros temas e escalas não foram verificados no display real; dispositivos
removíveis ausentes compartilham o mesmo estilo validado na linha de impressoras.

---

# Player compacto, centralização e X — alpha.26 (2026-10-15)

- Instalada e ativa na sessão Cinnamon 6.6.9. Snapshot antes da recarga final:
  ~/.local/state/control-center/backups/20261015-184237-d7c679ed.
  Backup da alpha.25 anterior ao trabalho:
  ~/.local/state/control-center/backups/20261015-182034-5dafacaa.
- Cartão medido em aproximadamente 410 × 100 px, antes 130 px. A thumbnail real
  mede 104 × 58 px; a área fixa de 104 × 80 px permaneceu na posição anterior
  à direita, com conteúdo centralizado vertical e horizontalmente dentro dela.
- Ensaios no renderer real com SVGs locais de 2000 × 2000, 1200 × 2400 e
  3200 × 1800 px: renderizados em 64 × 64, 32 × 64 e 104 × 58 px, respectivamente.
  Todos centralizados e sem extravasar a área, sobrepor o glifo do X ou alterar
  dimensões do cartão. A capa real foi restaurada ao término.
- Corrigido o contrato de Clutter: atores CONTENT_SIZE ignoram dimensões explícitas;
  o ator da imagem passa a HEIGHT_FOR_WIDTH antes de receber seu tamanho limitado.
  A área também limita o desenho com clip_to_allocation.
- X sem coluna exclusiva ou deslocamento da capa. Hover ativado pela API nativa:
  glifo mudou de opacidade 175 para 255; fundo permaneceu #00000000. Transportes
  mantiveram os estados visuais normal, hover, foco e pressão.
- X acionado: ocultou sem comando de transporte e permaneceu oculto ao reabrir
  a central. Transição pausado→tocando simulada apenas na instância JS restaurou
  o cartão; propriedades originais restauradas em finally. Nenhum comando real
  de pausar/reproduzir/próxima foi enviado.
- Na largura mínima configurável de 320 px, os elementos permaneceram dentro do
  cartão. Largura anterior e todos os metadados temporários restaurados; valores de
  preferências, volume, mute, rede, painel e demais applets preservados. Sem novos
  avisos ou erros de serviço; manifesto instalado conferido.
- npm run check aprovado: 186 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox (GTK sem display e runner root). Regressões cobrem imagens
  grandes, proporção, troca durante carga, fechar/retomar, novas faixas, foco e
  área estreita. Resultados em verification/alpha26/result.json.

Outros temas e escalas não foram verificados no display real. O retorno depende
dos estados/identificadores MPRIS publicados pelo reprodutor.

---

# Capa e thumbnail — alpha.25 (2026-10-15)

- Instalada e ativa na sessão Cinnamon 6.6.9. Backup anterior ao payload final:
  ~/.local/state/control-center/backups/20261015-181325-f91769a9.
- Thumbnail real do player exibida à direita, com imagem de aproximadamente
  64 × 35 px preservando a proporção dentro de uma área de 64 × 64 px. Texto e
  imagem centralizados verticalmente, controles abaixo e largura do popup estável.
  Cartão medido em aproximadamente 410 × 130 px na configuração atual.
- Arquivo local fornecido pelo MPRIS e carregamento HTTP por servidor temporário
  restrito a localhost aprovados. O servidor foi encerrado e a capa real restaurada.
- npm run check aprovado: 182 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox (GTK sem display e runner root). Regressões cobrem URLs
  inválidas, ausência/falha, proporção de imagem vertical, troca durante carga,
  remoção e ausência de recargas em atualizações sem mudança de imagem.
- Preferências, volume/mute, rede, posição no painel e demais applets preservados.
  Nenhum erro de serviço ou novo aviso do applet; manifesto instalado conferido.
  Captura inspecionada: verification/alpha25/player.png. Medições e resultados
  em verification/alpha25/result.json.

Outros temas/escalas e HTTPS externo não foram verificados na sessão real. Imagens
precisam ser fornecidas pelo reprodutor como arquivo local ou URL HTTP/HTTPS; não há
busca de capas por título. Falhas de carregamento deixam o texto em largura completa.

---

# Player de mídia — alpha.24 (2026-10-15)

- Instalada e ativa na sessão Cinnamon 6.6.9. Backup anterior à atualização:
  ~/.local/state/control-center/backups/20261015-180528-c3d35b3d.
- Captura nativa inspecionada em verification/alpha24/player.png: título
  e artista acima, anterior/reproduzir/próxima centralizados abaixo. O cartão
  mediu aproximadamente 410 × 98 px na largura personalizada atual; texto com
  392 px disponíveis e controle reproduzir/pausar de 40 × 40 px.
- Asserções na sessão real conferiram controles abaixo das duas linhas de texto,
  centralização, largura constante do popup (~464 px) ao expandir saídas de áudio,
  volume visível e ausência de rolagem. Rodapé dentro dos limites do popup.
- Preferências, volume/mute, rádio Wi-Fi, interfaces de rede, posição no painel
  e demais applets preservados; nenhum erro de serviço ou novo aviso do applet.
  Manifesto instalado conferido. Medições em verification/alpha24/result.json.
- npm run check aprovado: 180 casos JavaScript e 16 Python executados; 3 Python
  ignorados no sandbox (GTK sem display e runner root). Regressões existentes
  verificam comandos e capacidades MPRIS; transporte reproduzir/pausar não foi
  acionado na sessão real para preservar a reprodução atual.

Outros temas/escalas não foram verificados no display real. Títulos muito longos
continuam usando reticências, agora com mais espaço horizontal disponível.

---

# Expansão, paginação e volume — alpha.23 (2026-10-15)

- Instalada e ativa na sessão Cinnamon 6.6.9. Backup anterior à atualização final:
  ~/.local/state/control-center/backups/20261015-175936-d3be2185.
- Removido o viewport de rolagem. Com referência temporária de 360 px, o popup
  cresceu de aproximadamente 693 px fechado para 955 px com saídas de áudio e
  835 px com brilho de dois monitores; largura constante em aproximadamente 464 px
  (largura personalizada de conteúdo 410 px). Cabeçalho, rodapé e atalhos dentro
  dos limites do popup nos três estados; slider e mudo do volume sempre visíveis.
- Abrir saídas fecha os níveis de brilho; abrir brilho fecha a lista de saídas.
  Abertura não altera volume, mute ou brilho real dos dispositivos.
- Seis atalhos por página por padrão. Travessia completa preservou a ordem e
  alcançou todos os controles; bolinhas clicáveis com apenas uma página marcada.
  Configuração nativa de quatro botões aplicada imediatamente e restaurada.
- Preferências anteriores comparadas após o ensaio; posição e outros applets,
  rede global, rádio Wi-Fi, estados das interfaces e áudio preservados.
- Nenhum serviço com erro ou novo aviso do applet. Manifesto de 15 arquivos
  instalado e conferido. Evidências em verification/alpha23/result.json,
  page2.png, brightness-expanded.png e size-settings.png. Capturas iniciais
  sobrepostas por outra superfície da sessão foram descartadas.
- npm run check aprovado: 180 casos JavaScript e 16 Python executados; outros
  3 Python ignorados no sandbox (editores GTK sem display e runner root).
  A janela de configurações e o applet foram verificados separadamente no display
  real. Regressões incluem paginação com muitos botões, até sete bolinhas visíveis,
  foco, ordem, contagem configurável, largura fixa e volume sempre visível.

Outros temas e escalas não foram verificados no display real. Listas de detalhes
excepcionalmente longas ainda podem ultrapassar a tela física; a paginação limita
os botões de atalhos. Não foram acionados bloqueio/logout ou controles de rede/energia.

---

# Botões personalizados — alpha.22 (2026-10-15)

- Instalada e ativa com posição no painel, ordem e preferências preservadas.
  Backup anterior: ~/.local/state/control-center/backups/20261015-143059-35aafdb2.
- Editor GTK nativo testado com preferências temporárias: criar dois botões, editar
  mantendo ID, ativar/desativar com persistência real, reordenar e remover.
- Janela instalada xlet-settings criou um botão de teste com nome e SVG locais,
  persistindo o comando sem executá-lo. Desativar/reexibir atualizou a grade.
- Clique real do St.Button executou /usr/bin/touch com argumento contendo espaços,
  criando apenas um arquivo temporário. Antes do clique o arquivo não existia.
- Gio.FileIcon reconhecido; volume e rodapé permaneceram disponíveis. Janela
  de preferências continuou com largura 800 px e a central manteve sua geometria.
- Botão de teste removido, arquivos temporários descartados e todos os valores de
  preferências restaurados/comparados. Rede, dispositivos e áudio não alterados;
  nenhum erro ou aviso novo do applet após o ensaio final.
- npm run check aprovado: 176 casos JavaScript e 16 Python; 3 Python ignorados
  no sandbox (dois editores GTK sem display e runner root). O novo editor GTK
  passou separadamente com display real; integração instalada também aprovada.
- Regressões cobrem execução somente no clique, argumentos sem shell, alterações
  de comando, callbacks antigos, foco, ícones de arquivo, IDs/linhas inválidos,
  dados duplicados, falhas de parser/lançamento, remoção e controles fixos.
- Evidências em verification/alpha22/result.json e custom-buttons.png.
  A captura mostra um botão temporário de demonstração; ele não ficou configurado.

Não foram acionados mute real, RGB, bloqueio/logout ou controles de rede/energia.
Botões personalizados são disparadores: estado e término de programas externos não
são monitorados; intercalar sua ordem com controles do sistema ainda não é suportado.

---

# Dimensões e rodapé — alpha.21 (2026-10-15)

- Instalada e ativa, com posição no painel, ordem personalizada e demais valores
  preservados. Backup anterior à atualização:
  ~/.local/state/control-center/backups/20261015-140550-83ed1120.
- Botões do rodapé medidos em 64 px de altura, antes 49 px. Conteúdos centrados;
  cartões com altura natural de 60 px no modo automático, sem esticar pelo viewport.
- Novo padrão medido em 474 × 690 px no tema atual. Ethernet, Wi-Fi, energia,
  Bluetooth, modo noturno, notificações, impressoras e início mantiveram tamanho
  e posição idênticos (tolerância menor que 1 px), com popup aberto ao navegar.
- Janela nativa de configurações reconheceu as quatro abas e carregou a aba Tamanho
  em português. Capturas das quatro abas inspecionadas; idioma da sessão preservado.
- Preferências reais temporárias de 520 × 720 e rodapé 80 geraram popup de
  574 × 770 px e quatro botões de 80 px, sem esticar cartões. Todas as páginas
  testadas mantiveram tamanho/posição também nessa configuração.
- Altura configurada de 360 confirmou rolagem: conteúdo 460 px e viewport 197 px;
  o rodapé permaneceu fora da área rolável.
- Botão Restaurar tamanhos padrão acionado pela janela nativa, via callback
  D-Bus resetPopupSize. Dimensões e densidade restauradas; ordem preservada.
- Valores anteriores ao teste restaurados em finally e conferidos. Estados de rede,
  dispositivos e áudio preservados; nenhum serviço com erro ou novo aviso do applet.
- npm run check aprovado: 169 casos JavaScript e 16 Python; 2 Python ignorados
  no sandbox (GTK sem display e runner root). Integração da janela GTK verificada
  na sessão real. Testes simulam monitor estreito, escala 2, dimensões inválidas,
  aplicação imediata, navegação estável e restauração sem acionar serviços.
- Payload instalado conferido com o manifesto final. Evidências em
  verification/alpha21/result.json, measure.json, home.png e size.png.

Não foram acionados bloqueio, logout, desligamento, rede ou energia. Outros temas
não testados; escala 2 e monitores menores foram verificados por simulação.

---

# Interface das preferências — alpha.20 (2026-10-15)

- Instalada e ativa no Cinnamon 6.6.9, na mesma posição do painel. Backup anterior:
  ~/.local/state/control-center/backups/20261015-135516-e6cfc016.
- Preferências nativas divididas em Geral, Atalhos e Mais controles. Editor usa
  Gtk.ListBox com números, ícones, visibilidade e setas por linha; dispensa seleção
  prévia. Cor personalizada aparece conforme a escolha de cor de destaque.
- Capturas das três abas inspecionadas com o tema real, em janela de 800 × 630 px.
  Medições confirmaram todas as nove linhas e o botão Restaurar dentro da janela.
- Janela nativa carregada pelo xlet-settings real; nomes das três abas e editor
  conferidos em português. O idioma da sessão não foi modificado.
- Botão de mover alterou a grade do applet imediatamente, salvou a nova ordem e
  manteve o foco em um controle da mesma linha. Restaurar ordem padrão conferido.
- Interruptor de visibilidade Wi-Fi ocultou/reexibiu o atalho sem mudar rede global,
  rádio Wi-Fi ou dispositivos. Ordem personalizada e todos os valores de preferências
  anteriores ao teste foram restaurados em finally e comparados ao terminar.
- Nenhum serviço com erro ou novo aviso do applet. Janela e popup de teste fechados.
- npm run check aprovado: 165 casos JavaScript e 16 Python, com 2 Python ignorados
  no sandbox (display GTK e runner root). Teste GTK separado aprovado com display real.
- Testes do editor cobrem setas, limites, persistência, restauração só da ordem,
  atualização externa de visibilidade, nomes acessíveis e ordens inválidas. Testes
  de catálogo verificam traduções aninhadas e cobertura de todas as opções sem duplicar.
- Evidências em verification/alpha20/result.json, general.png, shortcuts.png
  e integrations.png. A prévia anterior à instalação usou preferências temporárias.

Não foram acionados controles reais de rede, Bluetooth ou energia. Verificação visual
restrita ao tema e escala atuais; outros temas, escalas e leitores de tela não testados.

---

# Posição padrão da VPN — alpha.19.1 (2026-10-15)

- VPN configurada aparece depois de Bluetooth e antes de Modo avião no padrão.
  Sem perfil VPN, a sequência dos oito atalhos permanece igual.
- npm run check aprovado: 165 casos JavaScript e 15 Python; 2 Python ignorados
  no sandbox. Teste do editor GTK executado separadamente com display e aprovado.
- Instalada e ativa na mesma posição do painel, com backup anterior em
  ~/.local/state/control-center/backups/20261015-134540-aaa1b639.
- Preferência instalada ainda igual ao padrão anterior foi atualizada para a
  nova ordem; uma ordem personalizada teria sido preservada. Conferidos o valor
  salvo e o default usado pelo botão Restaurar ordem padrão.
- Rede global, rádio Wi-Fi, dispositivos e demais applets preservados;
  nenhum serviço do applet reportou erro.
- Não há perfil VPN configurado nesta máquina. A posição com VPN disponível
  foi verificada por regressão simulada, sem criar ou conectar VPN real.

---

# Ordem dos atalhos — alpha.19 (2026-10-15)

- Instalada e ativa no Cinnamon 6.6.9, com a instância 83 na mesma posição do
  painel. Backup anterior: ~/.local/state/control-center/backups/20261015-133240-2ea866b3.
- Conferida a ordem real dos oito atalhos: Ethernet, Wi-Fi, Bluetooth, Modo avião,
  Modo de energia, Microfone, Não perturbe e Modo noturno. VPN continua opcional.
- Janela nativa xlet-settings carregou o editor customizado. O botão de subir
  trocou Wi-Fi/Ethernet, salvou a preferência e atualizou a grade imediatamente
  por sua notificação D-Bus habitual. Restaurar ordem padrão voltou à ordem pedida.
- Editor instalado conferido em português, inclusive os nomes dos atalhos e o
  botão de restauração. O idioma da sessão não foi modificado.
- Valores das demais preferências, rede global, rádio Wi-Fi, dispositivos,
  áudio e estado de modo avião comparados antes/depois, sem alterações.
- Nenhum serviço com erro ou aviso novo do applet no intervalo da verificação.
  Popup e janela de testes fechados; ordem padrão aplicada ao terminar.
- npm run check aprovado: 164 casos JavaScript e 15 Python; 2 Python ignorados
  no sandbox (display GTK e runner root). O teste GTK foi executado separadamente
  com display real e passou, usando somente preferências temporárias.
- Regressões cobrem ordem padrão, atualização imediata, foco, ausência de ações
  nos controladores, módulos ocultos, VPN que reaparece e dados incompletos/inválidos.
- Build exclui caches Python gerados ao testar o editor; regressão de empacotamento
  confirma o script presente e ausência de bytecode. Os 14 arquivos do payload
  instalado conferem com o manifesto final.
- Resultado e captura do popup em verification/alpha19/result.json e
  verification/alpha19/default-order.png.

Não foram acionados controles reais de rede, Bluetooth ou energia nesta alteração.

---

# Instalação e verificação real — alpha.18.1 (2026-10-15)

- Instalado no perfil de usuário, sem sudo. Instância 83 recolocada em
  panel1:right:0. Preferências e os demais applets preservados.
- Backup original antes de atualizar a alpha.17:
  ~/.local/state/control-center/backups/20261015-130726-b207bb00
- Backup imediatamente anterior à revisão de áudio:
  ~/.local/state/control-center/backups/20261015-130952-34d356d2
- Arquivos instalados conferidos contra build/file-hashes.json. Código novo
  recarregado pelo Cinnamon, sem reiniciar a sessão ou os serviços do sistema.
- A instalação real da alpha.18 revelou alerta falso de inicialização de áudio:
  libcvc retorna o código zero de sucesso do PulseAudio como false. A revisão
  alpha.18.1 acompanha READY/state-changed, como o applet nativo, sem esse alerta.
  Fonte primária: [libcvc, gvc_mixer_control_open](https://github.com/linuxmint/cinnamon-desktop/blob/master/libcvc/gvc-mixer-control.c).
- Áudio real: READY, saída disponível e erro vazio, sem alterar volume/mudo.
- Páginas Ethernet, Wi-Fi e Energia abriram no popup real sem fechar na navegação;
  largura medida idêntica: 419 px em todas.
- Texto e ícone dos três perfis alinhados: diferença máxima entre centros
  verticais de 0,000031 px. Subtítulos vazios ocultos. Captura do próprio popup
  em verification/alpha18.1/power-mode.png.
- Teste real do controlador de energia: alternou Desempenho/Balanceado,
  selecionou Economia e restaurou o perfil original Desempenho em finally.
- Estados de NetworkManager, rádio Wi-Fi e dispositivos comparados antes/depois,
  sem alterações. Wi-Fi já estava desligado e assim permaneceu; não foi usado
  para comprovar coexistência de duas conexões reais.
- Nenhum serviço do applet com erro e nenhum aviso/erro novo no intervalo final;
  popup fechado ao terminar e zero timers na Scope do applet.
- Resultado estruturado: verification/alpha18.1/result.json.
- npm run check aprovado: 159 testes JavaScript, 14 Python e 1 Python ignorado
  por ser específico de runner root.

Não foram acionados os botões reais de desconexão Ethernet/Wi-Fi, desligamento
Bluetooth, suspensão, logout, energia da sessão ou ejeção. Independência das redes
continua coberta por simulações, além de confirmar ausência de alterações reais
durante a instalação. Não houve ensaio de hardware DDC/CI ou de pareamento.

---

# Ethernet independente e alinhamento — alpha.18 (2026-10-15)

- Corrigido o comportamento do cartão Ethernet: botão principal chama
  NetworkService.toggleWired; seta chama apenas show('network'). A seta continua
  disponível quando o botão principal está indisponível por falta de cabo,
  NetworkManager desligado ou operação em andamento.
- toggleWired usa disconnect_async somente em dispositivos Ethernet ativos.
  Para religar, usa a ativação existente, vinculada a um dispositivo cabeado.
  Não usa Enable(false) global nem escreve WirelessEnabled. O botão Wi-Fi
  continua usando exclusivamente WirelessEnabled, sem desconectar Ethernet.
- O desligamento de múltiplas Ethernet espera todas as respostas, preserva
  os erros e impede pedidos repetidos. Após a remoção, chamadas tardias não agem.
- A causa do texto elevado em Power mode era um St.Label vazio ainda ocupando
  a segunda linha. SelectableRow agora oculta esse subtítulo e centraliza sua
  coluna de texto com o ícone. Subtítulos reais voltam a aparecer normalmente.

Validação: npm run check, 159 testes JavaScript e 14 Python aprovados; 1 Python
ignorado por exigir root. Sete regressões novas testam o botão e a seta Ethernet,
a independência nos dois sentidos (inclusive Wi-Fi ativo ao desligar Ethernet),
ausência de cabo, falhas, vários dispositivos cabeados e alinhamento dos textos.
Não houve acionamento de rede real, instalação ou recarregamento no painel.

Limites: a aparência ainda requer conferência no Cinnamon real. Ao religar por
esse cartão, uma interface cabeada elegível é conectada; a página permite gerir
as demais individualmente. Modo avião continua sendo uma ação explícita global,
separada dos botões Ethernet e Wi-Fi.

---

# Correções pontuais — alpha.17 (2026-10-15)

- Reproduzido no código: Wi-Fi e Networking chamavam show('network'), exibindo
  a mesma página. Agora há rotas network (Ethernet) e wifi com conteúdo separado.
- Ethernet abre ações por interface; o cartão deixou de executar Enable(false)
  global, evitando desligamento inesperado de Wi-Fi. A recuperação global fica
  visível somente quando NetworkManager estiver desligado.
- Wi-Fi deixou de reutilizar o ícone da conexão principal. A varredura fica
  restrita à página sem fio e retorna após religar o rádio, inclusive se a
  notificação de estado chegar depois da resposta da chamada de alteração.
- Energia tinha apenas ciclo oculto e destacava exclusivamente performance.
  Agora há seleção explícita com marca do ativo; o botão principal alterna entre
  Balanceado e último perfil não balanceado usado nesta instância. Economia e
  Desempenho têm estado ativo correto. Não existe desligamento do daemon.
- API moderna org.freedesktop.UPower.PowerProfiles preferida com fallback
  net.hadess.PowerProfiles. Mudanças aguardam propriedade ActiveProfile e
  tratam concorrência, permissão, timeout, saída/reinício do daemon e respostas
  atrasadas. Não inventam perfis nem confirmam sucesso antes do estado real.
- Referência de interação: [controle de energia do GNOME Shell](https://github.com/GNOME/gnome-shell/blob/main/js/ui/status/powerProfiles.js).
  Contrato: [PowerProfiles](https://power-profiles-daemon-3v1n0-b70231ec1c573ac1bbe38f86440a681ab59.pages.freedesktop.org/gdbus-org.freedesktop.UPower.PowerProfiles.html).

Validação: TypeScript/build, 152 testes JavaScript (13 novos nesta rodada),
14 testes Python aprovados e 1 ignorado por exigir runner root. Catálogos
en/pt_BR/es validados. A leitura GJS do novo PowerModeService, isolado da UI,
contra o daemon real 0.30 retornou available=true, active=performance e
modes=[performance, balanced, power-saver], pela API moderna. Não chamou
setProfile, não carregou o applet novo nem alterou configurações reais.

Limites: renderização e ações de hardware não foram testadas nesta rodada.
A consulta adicional real ao nome antigo não concluiu a revisão automática de
permissão (timeout); a compatibilidade legada foi verificada por simulação.
A memória do último perfil não balanceado existe somente nesta instância;
ao recarregar, o perfil real atual é lido novamente do daemon. Distribuição
atualizada em dist/control-center@cinnamon-dev, sem instalação no perfil.

---

# Revisão de lógica, APIs e UI/UX — alpha.16 (2026-10-14)

A revisão encontrou e corrigiu falhas demonstráveis no código. O projeto mantém
serviços separados da interface, APIs nativas, operações assíncronas e Gettext;
não recebeu novas dependências ou módulos. O limite `Native = any` continua
existindo: o TypeScript não comprova contratos GI, D-Bus ou renderização St.

## Problemas corrigidos

| Área | Falha e efeito anterior | Correção |
| --- | --- | --- |
| Rede | A aceitação da chamada libNM encerrava a operação antes de autenticação/IP, escondendo falhas posteriores. | Acompanha `NM.ActiveConnection.state-changed`, distingue falha de autenticação, cancelamento e timeout, e libera sinais/timer ao terminar. |
| Rede | Ações de linhas antigas podiam desconectar uma conexão que mudou; operações distintas se sobrepunham. | Revalida chave/estado atual e bloqueia operações concorrentes no serviço. |
| Wi-Fi/VPN | VPN permitia ativação com rede global desligada; edição de perfis não atualizava a UI; Suite-B WPA3 Enterprise faltava no fluxo avançado. | Respeita estado global, observa alterações de perfis e encaminha ambas as variantes enterprise ao diálogo nativo. |
| Bluetooth | O booleano global Blueman pode ser falso com outro adaptador ainda ligado; faltando PowerManager, o fallback era bloqueado. | Usa `Powered` real de BlueZ e permite fallback quando o plugin não responde. |
| Bluetooth/modo avião | Respostas antigas afetavam novas operações, e restauração ligava adaptadores que estavam desligados antes. | Valida geração/estado atual, espera confirmação real e guarda paths dos adaptadores previamente ligados. |
| Áudio | Hotplug por stream não atualizava fallbacks; nomes iguais ocultavam dispositivos diferentes; IDs sobreviviam à perda do servidor. | Observa streams, compara identidade e descarta IDs obsoletos. |
| Áudio | Retornos booleanos negativos de Cvc eram ignorados; volume rejeitado substituía o cache exibido. | Trata `false` em open/push/mute/seleção e restaura volume em push rejeitado. |
| Sliders | Um cache de último valor ignorava a volta ao valor anterior após falha/limite. | Compara o valor real do widget e sincroniza o percentual fora do arraste. |
| Brilho | Uma leitura antiga podia sobrescrever ajuste recente ou reativar o controle após perda do daemon. | Invalida respostas antigas e rejeita percentuais fora de 0–100. |
| DDC/CI | Redetecção podia substituir os objetos durante uma escrita pendente. | Adia redetecção enquanto houver escrita/fila; controles novos recebem cor e nome atualizados. |
| Energia | O ciclo tentava performance mesmo sem suporte; daemon ausente inicialmente nunca era reconhecido. | Usa `Profiles` anunciados, desempacota variantes e observa o dono do serviço. |
| Sessão | Namespace `org.cinnamon.SessionManager` inexistente causava fallback; qualquer erro repetia a ação por outro caminho. | Usa `org.gnome.SessionManager` conforme Cinnamon local, com fallback de energia só quando falta API. Mantém confirmação. |
| Removíveis | Celulares MTP com GVolume podiam desaparecer; chaves truncadas colidiam; apenas uma partição era desmontada quando o drive permitia ejeção. | Usa identificadores completos, inclui montagens portáteis e prioriza a operação de ejeção disponível. |
| MPRIS | Proxies tardios de donos anteriores e controles sem capacidades válidas. | Descarta respostas obsoletas e respeita CanControl/CanPlay/CanPause/Next/Previous no serviço e na UI. |
| Interface | Seletor de áudio ficava aberto ao ocultar Volume; reconstruções perdiam foco; VPN/energia duplicavam a mesma ação. | Recolhe seletor, mantém foco no popup e remove alvos redundantes. |
| Tema/acessibilidade | Cor personalizada contaminava leitura posterior do tema; glifos em algumas cores saturadas tinham contraste insuficiente. | Remove override antes de consultar tema e calcula luminância linear para contraste dos glifos. |
| Ciclo de vida | Falha em um constructor posterior perdia referências aos serviços já criados. | Registra serviços um a um para liberar recursos após falhas de inicialização. |
| Comandos/erros | util.spawn engolia exceções; esperar saída não garantia sucesso; GError usa domínio/código numérico, diferente dos mocks. | Usa trySpawn; reutiliza subprocesso com status, timeout e cancelamento; classifica GError/erro remoto sem usar mensagens privadas. |
| Distribuição | Runtime anunciava alpha.16 enquanto npm/metadata anunciavam alpha.15. | Sincroniza versão em runtime, npm, lockfile, pacote e README. |

## Evidência e validação

- `npm run check`: TypeScript estrito, build e suítes JavaScript/Python.
- 139 testes JavaScript: 94 existentes e 45 novas regressões. Também executados
  diretamente por arquivo para conferir contagens individuais; o runner desta
  instalação agrega a saída de `node --test` por arquivo.
- 15 testes Python: 14 passaram e 1 foi ignorado porque só se aplica ao runner
  root. Instalação/rollback foram exercitados em diretórios temporários.
- Quatro asserts com GError/GIO reais, via GJS: cancelamento, permissão,
  timeout e nome remoto D-Bus. Nenhuma chamada de controle nesses checks.
- Contratos consultados no Cinnamon 6.6.9 instalado: util.js, gnomeSession.js,
  widgets/applets nativos e placesManager.js; introspecção GI de NM/Cvc.
- Documentação primária complementar: [GLib.Error.matches](https://docs.gtk.org/glib/method.Error.matches.html),
  [Gio.Subprocess.wait](https://docs.gtk.org/gio/method.Subprocess.wait.html),
  [MPRIS Player](https://specifications.freedesktop.org/mpris/latest/Player_Interface.html)
  e [ddcutil detect](https://www.ddcutil.com/command_detect/).
- Consulta somente de leitura à sessão existente: Cinnamon 6.6.9, applet
  carregado, menu fechado, zero timers de sua Scope e nenhum erro nos logs
  filtrados do applet naquele momento. Esse resultado pertence ao código
  previamente instalado, não certifica a nova distribuição.

## Limites e riscos que permanecem

- O pacote atualizado está em `dist/control-center@cinnamon-dev`; não foi
  instalado no perfil nem recarregado no painel durante esta revisão.
- Renderização real, leitor de tela, foco nativo e hardware precisam de teste
  após instalar a alpha.16. Os doubles não substituem Cvc/NM/BlueZ/DDC reais.
- Modo avião é local à instância, sem persistência após reload/crash/reinício.
  Na restauração com múltiplos adaptadores, Blueman liga todos antes de o
  applet desligar novamente os anteriormente desligados: há possível
  transição breve nesses rádios. Adaptadores fora do snapshot e rfkill global
  não são cobertos como um modo avião persistente do sistema.
- Desligar o cartão Rede usa Enable(false) global do NetworkManager e pode
  interromper Ethernet e Wi-Fi. A confirmação de timeout de ativação não
  desfaz automaticamente uma tentativa que o NetworkManager ainda processe.
- Desbloqueio de mídia criptografada com diálogo interativo continua dependente
  do gerenciador de arquivos; pareamento Bluetooth inicial permanece no Blueman.
- DDC/CI exige suporte/permissão I2C e pode competir com outros applets. Não
  foram feitos benchmarks, alterações de permissões, instalação de dependências
  nem ações reais de rede, sessão, ejeção ou brilho.

---

# Relatorio de validacao — Control Center 0.1.0-alpha.15

**Referencia:** LMDE 7 / Cinnamon 6.6.9 / CJS 128.

**Backup integral da base:** alpha.14, SHA-256
`6a2536b10ec8f3d85e02580f6472472ef94180e720248c8bebbddf64a2db4b56`.
Backup copiado em `control-center-alpha15/backup-alpha14.tar.xz` antes de
editar os fontes. Nao houve alteracao no arquivo de origem.

## Testes

- `npm run check`: compilacao TypeScript 5.8.3, build Gettext e **91 testes
  Node + 15 testes Python = 106 testes** aprovados.
- `node --check build/applet.js`: aprovado.
- Build reproduzivel: dois builds geraram checksums identicos de
  `build/applet.js` e `build/file-hashes.json`.
- Regressao: checkmark unico na saida Cvc escolhida, fallback para stream
  default quando ID de UI esta defasado; cadeado no Wi-Fi protegido e ausencia
  de + em redes abertas; estabilidade da largura entre paginas; faixas de
  Volume e Brilho com flex horizontal e percentuais no limite direito.
- Instalacao alpha.14 -> alpha.15 e rollback usando usuario sem privilegios
  em HOME temporario: JavaScript original restaurado com mesmo SHA-256;
  preferencias e um segundo applet artificiais permaneceram inalterados.

## Limites

- **Nao foi executado visualmente em Cinnamon real** nesta rodada. Os testes
  de St/Slider sao simulados, logo nao comprovam pixels exatos no Mint-Y.
- A largura e fixa durante navegacao; a altura do popup continua variando
  naturalmente conforme pagina e quantidade de dispositivos. A borda superior
  deve permanecer ancorada ao painel; avaliar capturas em tema claro/escuro.
- Nada muda automaticamente em rede, dispositivos de som, brilho ou impressoras
  durante instalacao. Testar operacoes reais conscientemente no desktop.
- Os backups restauram arquivos e preferencias do applet, nao estados globais
  de NetworkManager/Blueman ou controles fisicos DDC/CI.

---

# Relatorio de validacao — Control Center 0.1.0-alpha.14

**Base:** alpha.13 original, copiada integralmente e preservada como
`alpha13-restorable.tar.xz` antes da primeira mudanca; SHA-256 de origem
`f150dc8656a169f516724a9886067dfe9db74e3f90bbda92732e3450132086b4`.
**Referencia:** LMDE 7 / Cinnamon 6.6.9 / CJS 128; testes de UI simulados.

## Verificacoes automatizadas

- `npm run check`: TypeScript 5.8.3 com checagem estrita, build, Gettext:
  **86 testes Node + 15 testes Python = 101 testes aprovados**.
- `node --check build/applet.js`: aprovado.
- Build e catalogos reproduziveis em duas execucoes; hashes SHA-256
  de `build/applet.js` e `build/file-hashes.json` identicos.
- Novas regressoes: exibicao do nome inicial da saida Cvc, selecao de linha
  inteira sem botoes aninhados, estado ativo nao confundido com desabilitado,
  troca de papel de linha, barra sobreposta sem mudanca de dimensoes, slider
  e percentual compacto, posicionamento de DDC antes de impressoras,
  diferenciacao de dois monitores com nomes iguais.
- Atualizacao alpha.13 para alpha.14 e rollback real dos arquivos testados
  em HOME temporario **executando como usuario comum**, sem sudo. SHA-256
  do JavaScript restaurado identico ao original.
- Preferencias do usuario e um segundo applet artificiais permaneceram
  intocados durante instalacao/rollback. Instalador rejeita root.

## Limites e verificacoes pendentes

- **Nenhuma validacao visual/funcional desta alpha.14 no Cinnamon real**.
  Screenshot da alpha.13 motivou os ajustes, nao comprova a correcao em tela.
- Confirmar que `overlay_scrollbars` e CSS local funcionam com os temas
  Cinnamon/Mint-Y usados pelo usuario, sem cortar o ultimo controle.
- Confirmar nome da saida e selecao HDMI/USB/fones pelo Cvc em tempo real,
  e abertura do agente de senhas em Wi-Fi corporativo/protegido.
- Verificar brilhos DDC/CI por monitor com cautela quando outro applet
  de brilho tambem estiver aberto. Somente mover sliders quando desejado.
- Recarregar o applet durante um modo aviao ativo perde os estados antigos
  de rede e Bluetooth que ele tentaria restaurar; nao fazer testes por
  acesso remoto. O backup nao reverte mudancas fisicas feitas pelos sliders.

---

# Relatorio de validacao — Control Center 0.1.0-alpha.13

**Base:** pacote alpha.12 original arquivado em snapshot com checksum.
**Referencia:** LMDE 7, Cinnamon 6.6.9 e CJS 128 — testes simulados nesta entrega.

## Escopo de validacao

- `npm run check`: TypeScript, compilacao JS e catálogos Gettext + **81 testes
  Node e 15 testes Python** = **96 testes automatizados**.
- `node --check build/applet.js` e compilacao duplicada com hashes identicos.
- Regressao: ordem Network/Bluetooth/Airplane; Blueman PowerManager com
  `/org/blueman/Applet`; audio com multiplos sinks e sem output-added,
  opcao de saida unica e recolhimento do seletor; sliders DDC/CI inline por
  monitor; percentual visivel mesmo com nomes longos; ausencia de polling.
- Upgrade alpha.12 → alpha.13 e rollback testados em HOME isolado, sem sudo.
  Preferencias, catálogos e applets terceiros permanecem intactos.

## Limites

- **Nao executado visualmente nem funcionalmente no Cinnamon/BlueZ/CUPS/Cvc
  reais** nesta sessao. Uma simulacao St/GJS nao prova aparencia ou audio real.
- O caminho D-Bus do Blueman foi confrontado com codigo do proprio Blueman;
  o toggle ainda depende do applet Blueman com PowerManager ativo no usuario.
- `ddcutil` e opcional e acessa /dev/i2c: pode exigir permissoes e competir
  com outro applet DDC/CI que utilize o mesmo monitor. Ajustes sao voluntarios.
- Modulo Airplane afeta NetworkManager e Blueman e guarda estados anteriores
  apenas em memoria. Reinicio do applet pode perder os estados para restaurar.
- Backup/restauracao abrangem este applet e suas preferencias, nao o estado
  global de rede, Bluetooth, som ou brilho de hardware.

---

# Relatório de validação — Control Center 0.1.0-alpha.12

**Base:** versão original `0.1.0-alpha.11` arquivada e verificada antes
qualquer alteração. Código TypeScript, três catálogos Gettext e build
compatível com o carregador tradicional de applets Cinnamon.

## Verificações automatizadas aprovadas

- `npm run check`: TypeScript 5.8.3, build e **75 testes de código simulados** +
  **15 testes Python de ferramentas, tradução, instalação**, total **90**.
- `node --check build/applet.js`: sintaxe JavaScript sem erros.
- Duas execuções do build: applet JS com mesmo SHA-256
  `335173480eae6582a7e3079b534d4e4b394299160b4cdcbeaeae2f647cd66b68`.
  Manifesto `build/file-hashes.json` também idêntico nas duas compilações.
- Testes de regressão: faixas de sinal Wi-Fi; indicador de microfone desmutado;
  VPN condicional; modo avião/restauração sem ligar rádio anteriormente desligado;
  leitura de DDC/CI por barramento e debounce; fila CUPS e gerenciador
  `system-config-printer` mesmo sem `lpstat`; pendrive conectado não montado;
  MPRIS apenas com player ativo; ausência de dependências opcionais.
- Instalação alpha.11 → alpha.12 e rollback para alpha.11: **aprovados** em
  home de teste de usuário comum. Snapshot verificado, restauração do arquivo
  JS original SHA-256
  `fedd665bd178a169ac75f81d30124e7b40d9599328b341852f7361ce7c9506a0`.
  Nenhuma preferência existente nem arquivo de applet não relacionado alterado.

## Limites e riscos de testes reais

- **Não testado em sessão gráfica Cinnamon nem com hardware/daemon reais.**
  Mock de St/GJS não comprova aparência, permissão D-Bus/I2C ou fila CUPS.
- **Modo avião:** corta Rede gerenciada por NetworkManager e Bluetooth
  controlado por Blueman; pode interromper qualquer acesso remoto. Os estados
  a restaurar ficam apenas na memória da instância atual. Reiniciar o applet
  ou sessão durante o modo avião perde essa memória; não é rfkill global.
- **DDC/CI:** requer `ddcutil` e permissão para `/dev/i2c-*` e VCP 0x10;
  monitores sem suporte/sem permissão não exibem controles operacionais.
  Se outro applet DDC/CI estiver ativo, seus acessos podem competir pelo bus.
- **Impressoras:** exige `lpstat` para fila ou `system-config-printer` para
  gerenciador; ausência de CUPS não representa zero trabalhos.
- **MPRIS:** suporta players visíveis no D-Bus e não inicia aplicativos.
- **Removíveis:** não é inventário de todo periférico USB nem sistema para
  desbloquear volumes criptografados.
- **Wi-Fi:** autenticação de novas redes protegidas e reinício de serviços
  ainda dependem de testes com o agente real do Cinnamon.

## Segurança

Instalador sem `sudo`, não remove applets antigos, não modifica painel ou
serviços no momento da instalação. Snapshot verificável antes de sobrepor a
versão instalada; scripts de rollback disponíveis. Ações voluntárias do menu
podem alterar rede, Bluetooth, áudio e brilho. Utilize o roteiro
`docs/TESTING.md` antes de substituir os applets nativos.

---

# Relatório de validação — Control Center 0.1.0-alpha.11

Base: pacote original verificado de `0.1.0-alpha.10.2`. Esta versão modifica
serviços existentes (Rede/Bluetooth/Color/Áudio) e interface, sem alterar o
UUID, o esquema de preferências ou os demais applets.

## Testes automatizados

- `npm run check`: PASSOU — TypeScript 5.8.3, build, **63 testes Node
  simulados e 15 testes Python**, 78 no total.
- Rede: alternância global via método D-Bus NetworkManager `Enable(b)`,
  nunca tentativa de alterar propriedade `NetworkingEnabled` de leitura;
  clicar em seta abre detalhes sem escrever configurações de rede.
- Bluetooth: chamada ao método de energia do Blueman, mudança de estado por
  sinal, fallback com gerenciador e prevenção de operações simultâneas.
- Luz noturna: agendado/ativo/pausado e fallback caso daemon ausente.
- Áudio: seletor interno de saída, comportamento de microfone mudo preservado.
- Mensagens: contexto, autenticação, timeout, cancelamento sem banner de erro,
  não vazamento de SSID ou mensagem de daemon na interface.
- Responsividade, navegação, foco e textos traduzíveis.

- `node --check build/applet.js`: PASSOU.
- Duas compilações do JavaScript distribuído deram SHA-256 idêntico:
  `fedd665bd178a169ac75f81d30124e7b40d9599328b341852f7361ce7c9506a0`.
- Upgrade alpha.10.2 → alpha.11, validação de snapshot e rollback para
  alpha.10.2: PASSOU em diretórios isolados; SHA-256 do applet anterior
  preservado: `560653adace97015a6ca135a4fd1d7d96bf017602eb92d4cfdade2bcd07c2099`.
- Preferências e outro applet preservados: PASSOU.

## Ainda não validado em Cinnamon real

- Blueman instalado, plugin PowerManager ativo e PolicyKit no LMDE 7.
- Reconexão automática ao ligar rede globalmente, e testes seguros do
  liga/desliga com ambas as interfaces Ethernet e Wi-Fi.
- Autenticação de Wi-Fi novo protegido e destino do prompt de senha: libnm
  só confirma que começou ativação, não o estado final da conexão.
- Alternância de saída de áudio com múltiplos dispositivos reais.
- Exibição e foco da lista de saída dentro do popup, temas claros/escuros,
  painel vertical e configurações de monitor estreito.

## Segurança e recuperação

- O instalador é apenas de usuário, com snapshot anterior e hash, sem sudo;
  não toca outros applets nem altera serviços automaticamente.
- O clique **voluntário** no cartão de Rede pode derrubar a conectividade
  cabeada e Wi-Fi simultaneamente; confirme seus testes antes de usá-lo em
  uma sessão remota.
- Remova só o Control Center do painel antes de instalar; use `./rollback.sh`
  para restaurar a versão anterior se necessário.

---

# Relatório de validação — Control Center 0.1.0-alpha.10.2

Base: alpha.10.1. Mudanças limitadas ao ícone de personalização e à altura padrão dos cartões.

## Verificações aprovadas

- `npm run check`: TypeScript 5.8.3, build, **54 testes Node e 15 Python**.
- `node --check` do applet de distribuição.
- Duas compilações reproduziram o mesmo SHA-256 do JavaScript.
- Teste isolado sem privilégios: upgrade alpha.10.1 -> alpha.10.2 e rollback para alpha.10.1, com SHA-256 idêntico para o JavaScript anterior.
- Preferências, traduções e outro applet de controle preservados durante upgrade/rollback.
- Serviços, lógica de applet, esquema de preferências e cores da alpha.10.1 preservados.

## Validação pendente no desktop

- Conferir se `configure_toolbars` é encontrado pelo tema de ícones escolhido no Cinnamon 6.6.9.
- Conferir cartões de aproximadamente 56px no modo *Automático* nas telas de 1080px de altura, em tema claro e escuro.
- Confirmar que o botão do cabeçalho abre preferências do Control Center e que o rodapé abre `cinnamon-settings`.

Os testes automatizados simulam St/Clutter; não executam um Cinnamon gráfico real.

---

# Relatorio de validacao - Control Center 0.1.0-alpha.10.1

Base: 0.1.0-alpha.10. Correcao: icon e titulo/subtitulo lado a lado, em
layout alto ou compacto, como na alpha.9.

## Passou

- `npm run check`: TypeScript 5.8.3, compilacao e 53 testes Node + 15 testes Python.
- `node --check` no `applet.js` de distribuicao.
- Dois builds consecutivos com hashes identicos.
- Upgrade alpha.10 -> alpha.10.1 e restauracao da alpha.10 com mesmo SHA-256.
- Preferencias de layout e cor preservadas; nenhum applet de terceiros alterado.
- `src/services/*`, `src/applet.ts`, `src/core/model.ts` e regras CSS
  identicos aos da alpha.10 (CSS recebeu apenas alteracao em comentario).

## Pendente

- Validacao do alinhamento visual real no Cinnamon 6.6.9.
- Em telas com duas colunas estreitas, rotulos longos podem ser abreviados,
  pois a largura responsiva da alpha.10 foi mantida sem mudancas.

O teste simulado de UI nao reproduz integralmente os temas do Cinnamon.

---

# Relatorio de validacao - Control Center 0.1.0-alpha.10

Data: 2026-10-09

Proporcao, responsividade e cores, a partir de captura da alpha.9 em monitor de mesa.

## Executado

- `npm run check`: typecheck (TypeScript 5.8.3), build, 53 testes Node com ambiente
  simulado e 15 testes Python (traducoes completas em en, pt_BR e es).
- Sintaxe do `applet.js` empacotado e hashes reproduziveis em duas compilacoes.

## NAO validado (precisa de sessao Cinnamon real)

- Proporcao final do popup no layout alto (estimativa de ~390x480 px em 1080p).
- Intensidade da tinta de destaque (16%) em temas claros e escuros.
- Efeito do override inline `-slider-active-background-color` no slider do tema.
- Que o texto de acao das linhas de rede aparece em todas as linhas (pendente da alpha.9).

---

# (historico) Relatorio de validacao - Control Center 0.1.0-alpha.9

Data: 2026-10-09

Segunda rodada de correcoes a partir de capturas reais da alpha.8 (texto dos botoes de
acao da lista de redes, icone e alinhamento da bateria, hover dos tiles de alternancia).

## Executado

- `npm run check`: typecheck (TypeScript 5.8.3), build, 51 testes Node com ambiente
  simulado e 15 testes Python (traducoes completas em en, pt_BR e es).
- Sintaxe do `applet.js` empacotado e hashes reproduziveis em duas compilacoes.

## NAO validado (precisa de sessao Cinnamon real)

- Se o texto "Conectar" aparece agora em todas as linhas. A causa exata da falha de
  pintura nao foi identificada: o estado dos widgets era identico entre a linha que
  mostrava o texto e as que nao mostravam. A correcao troca o caminho de renderizacao
  (St.Button.label) e fixa a cor do texto; se persistir, e preciso inspecionar o ator
  no Looking Glass (Alt+F2, lg).
- Alinhamento da porcentagem da bateria (ajuste de 5px de padding medido em captura) e
  nomes de icones `battery-level-*` no tema de icones instalado.
- Hover das duas metades dos tiles de alternancia.

---

# (historico) Relatorio de validacao - Control Center 0.1.0-alpha.8

Data: 2026-10-08

Correcoes a partir de capturas reais da alpha.7 (setas dos tiles, titulos cortados,
bateria sem icone, texto secundario com franjas coloridas, botoes de acao sem texto,
sliders desalinhados, destaque do estado ativo invisivel). Detalhes no CHANGELOG.

## Executado

- `npm run check`: typecheck (TypeScript 5.8.3), build, 49 testes Node com ambiente
  simulado e 15 testes Python, incluindo traducoes completas em en, pt_BR e es.
- Sintaxe do `applet.js` empacotado e hashes reproduziveis em duas compilacoes.

## NAO validado (precisa de sessao Cinnamon real)

- Se os rotulos dos botoes de acao da lista de redes voltaram a aparecer. A causa foi
  inferida (x_expand=false + max-width era o unico padrao comum dos rotulos que nao
  desenhavam); o ambiente simulado nao reproduz o layout real do St.
- Leitura de `-slider-active-background-color` via `get_theme_node().get_color()` e da
  cor de texto via `get_foreground_color()` nos temas instalados.
- Aparencia final do divisor/chevron dos tiles e das larguras com titulos em portugues.
- Atualizacao a partir da alpha.7 e rollback (ferramentas inalteradas).

---

# (historico) Relatorio de validacao - Control Center 0.1.0-alpha.7

Data: 2026-10-08

## Objetivo da alpha.7

Redesenho visual e de hierarquia (cartoes horizontais com emblema, estado ativo
com a cor de selecao do tema, um unico nivel de negrito, sliders em uma linha,
cabecalho enxuto, escala curta de superficies/raios/espacamentos). Sem novos
servicos, operacoes privilegiadas ou strings traduziveis.

## Executado nesta revisao

- `npm run check`: typecheck (TypeScript 5.8.3), build, 47 testes Node com
  ambiente simulado e 15 testes Python (62 no total, 0 falhas).
- Sintaxe do `applet.js` empacotado (`node --check`) e hashes do `dist`
  reproduziveis em duas compilacoes seguidas.
- Testes novos: cabecalho da home, emblema/atenuacao dos cartoes, sondagem da
  cor do tema com fallback neutro, controle de nivel em uma linha e regras da
  escala do stylesheet.

## NAO validado (precisa de sessao Cinnamon real)

- Renderizacao dos cartoes, do emblema redondo e do divisor do chevron.
- Leitura da cor de selecao (`get_theme_node()` sobre um item `popup-menu-item`
  no estado `active`) nos temas Cinnamon, Mint-Y Aqua e Mint-Y Dark Blue. Se o
  tema nao fornecer uma cor distinta, vale apenas o reforco neutro do CSS.
- Efeito de `-slider-height` / `-slider-handle-radius` sobre o slider do tema.
- Atualizacao a partir da alpha.6 e rollback (ferramentas inalteradas).

---

# (historico) Relatorio de validacao - Control Center 0.1.0-alpha.6

Data: 2026-10-08
Ambiente-alvo de desenvolvimento informado pelo usuario: LMDE 7 Gigi / Cinnamon 6.6.9,
com os temas Cinnamon, Mint-Y Aqua e Mint-Y Dark Blue e icones Papirus-Dark.

## Objetivo da alpha.6

Polimento de UI/UX a partir das capturas reais da alpha.5. Nao foi acrescentada
nova operacao privilegiada, novo servico residente ou dependencia em tempo de
execucao. O layout inicial permanece hibrido, e as preferencias anteriores
sao preservadas pela instalacao.

## Correcoes

- Distincao explicita entre superficie informativa e acao interativa.
  Itens de conexao usam `St.BoxLayout` nao reativo para icone/textos e um
  `St.Button` separado, com nome acessivel, para Conectar/Desconectar etc.
- Estado `Selected` de dispositivo de audio usa label informativa nao focavel,
  nao o mesmo estilo de um botao.
- Wi-Fi, Luz noturna e Nao Perturbe usam `PopupMenu.Switch` do Cinnamon,
  classe `toggle-switch-intl`, com estado lido do servico real.
- Cartoes de navegacao de Rede/Bluetooth/VPN usam uma unica area clicavel;
  os de acao rapida mantem controle primario e botao de detalhes distintos.
- Removida repeticao do aviso de conexao VPN, evitando sobrepor estado,
  listas de perfis e estados vazios.
- Responsividade revisada: icones decorativos somem antes que o texto
  principal seja comprimido; acoes estreitas usam icones especificos,
  preservando nome acessivel; o seletor de audio vira outra linha se necessario.
- CSS mantem apenas superficies neutras com opacidade e espacos; tema Cinnamon
  controla cores, icones, toggles e sliders. Nao ha paleta clara/escura propria.

## Verificacoes executadas no container

- TypeScript 5.8.3 / verificacao `--noEmit`: PASSOU.
- JS compilado / `node --check`: PASSOU.
- Compilacao repetida e hashes identicos: PASSOU.
- 43 testes automatizados Node.js de estados, integracao simulada,
  interacoes, largura reduzida e semantica de controles: PASSARAM.
- 15 testes Python de gettext, instalacao, restauração e seguranca: PASSARAM.
- Total: 58 testes; 0 falhas.
- Teste de upgrade como usuario sem privilegios em ambiente isolado:
  alpha.5 -> alpha.6: PASSOU.
- Rollback para alpha.5: PASSOU; JS restaurado com SHA-256 identico,
  preferencias originais e applet de controle mantidos inalterados.

## Limites

Nao existe sessao Cinnamon grafica real no container de construcao. Os testes
Node.js usam atores e servicos simulados, logo nao validam renderizacao
Clutter/St, offsets em varios monitores, desenhar switches pelo tema real,
clique por mouse no pop-up real, nem operacoes em NetworkManager/Blueman.
**A alpha.6 precisa de validacao visual e de interacao no LMDE do usuario.**
Mantenha os applets originais nesta fase. Para atualizar, remova temporariamente
apenas o Control Center do painel; o instalador sem sudo cria backup verificavel.
