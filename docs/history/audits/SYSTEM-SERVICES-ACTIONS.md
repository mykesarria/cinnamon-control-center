# Auditoria preventiva — bloco 4: serviços e ações do sistema

Data: 2026-10-24. Versão resultante: 0.1.0-alpha.103.

Escopo: impressoras/CUPS, mídias removíveis/Gio, notificações, luz noturna,
políticas Cinnamon, atalhos personalizados, bloqueio, saída e diálogo de energia.
Inclui capacidades, concorrência, erros, foco, encaminhamento e ciclo de vida.
O bloco 5 da auditoria geral permanece para a próxima rodada.

## Problemas confirmados e corrigidos

| Frente | Problema e correção |
|---|---|
| Impressoras | Alertas depois das primeiras 50 tarefas/64 impressoras desapareciam do resumo. O helper agora calcula atenção antes de limitar as linhas e o tamanho do JSON; o consumidor valida o novo booleano. |
| Impressoras | PyCUPS pode anunciar accepting-jobs como inteiro 0/1. Normalizar esses valores evita ignorar a recusa de novos trabalhos. |
| Impressoras | Falhas de lpstat -p/-a podiam parecer um inventário vazio válido. Somente a mensagem exata de ausência de destinos é tratada como vazio; outras falhas preservam o último estado como antigo. HTTPError de autorização também é classificado. |
| Impressoras | Razões vazias inventavam avisos; sucesso no caminho sem Python mantinha metadados antigos. Ignorar razões vazias e limpar dados não confirmados pelo fallback. Ações após destroy deixam de abrir o gerenciador. |
| Removíveis | MTP/gphoto2/AFC ainda não montados ficavam ocultos. Consultar o activation_root anunciado, sem montar para descobrir suporte. |
| Removíveis | Volumes sem identificador usavam o nome e um homônimo ocultava o outro. A identidade alternativa agora pertence ao objeto, sem nova configuração ou gravação em disco. |
| Removíveis | Retirar volume/mount/drive durante uma ação mantinha busy e uma resposta antiga podia concluir outra operação. Escopo por operação, cancelamento pelo objeto retirado e consumo do finish nativo antes de descartar resposta antiga. |
| Sessão | Lock/Logout/Power podiam ser iniciados juntos antes do redraw. Guardar busy também no serviço e desabilitar os três botões enquanto o pedido está pendente. |
| Sessão | O fallback cinnamon-session-quit --power-off apenas reenviava o mesmo Shutdown e podia mascarar sua falha. Removê-lo; manter confirmação/execução no gerenciador nativo, sem retry após negação ou timeout. |
| Sessão | Botões não acompanhavam a disponibilidade dos serviços. Observar owners sem iniciá-los, usar destinos únicos e reconhecer a ativação anunciada do ScreenSaver. |
| Bloqueio | A chamada direta ignorava mensagem de ausência e screensaver personalizado. Delegar essas opções aos helpers nativos existentes. Não executar o comando personalizado por conta própria nem prometer a rota Cinnamon conhecida como indisponível no Wayland. A partir do Cinnamon 6.8 o pedido vai para `Main.screensaverController.lockScreen(true)`, que aplica as mesmas opções e também funciona no Wayland. |
| Políticas | Comandos personalizados ignoravam disable-command-line; links ignoravam disable-application-handlers. Aplicar as guardas no serviço e na UI. Configurações gerais continuam acessíveis. |
| Erros/lifecycle | Sucesso em ajustes/launchers preservava avisos antigos e métodos lançavam apps após destroy. Limpar o erro ao tentar a nova ação e impedir chamadas de instâncias descartadas. Falha nova continua explícita. |
| Interface/atalhos | Remoção do resumo/lista de dispositivos perdia foco; registro parcial de atalho podia ficar pendurado após exceção. Retornar a foco visível e remover o registro parcial da instância. Cabeçalho de removíveis não os descreve como todos montados. |

Não foram criados controladores, serviços, permissões, dependências ou opções
de hardware novos. CUPS permanece somente leitura e encaminhamento ao gerenciador;
Gio usa MountOperation e flags NONE, sem remoção forçada. A central não substitui
diálogos de senha, confirmação ou decisões dos serviços do sistema.

## Cobertura e execução

- `npm run check`: TypeScript/build aprovados, 49 arquivos JavaScript aprovados;
  60 testes Python executados, 57 aprovados e três ignorados.
- Novos 30 cenários JS: oito em `drives-audit.test.cjs`, dez em
  `desktop-audit.test.cjs`, seis em `phase4-printers.test.cjs` e seis em
  `system-actions-ui.test.cjs`.
- Novos 15 testes Python: nove em `phase4_printer_status_test.py` e seis em
  `native_system_services_test.py`. Conferem truncamento/atenção, erros CLI/HTTP,
  tipos, anonimização, políticas, mudanças durante a leitura e o verificador.
- Casos reproduzidos na alpha.102: cinco de oito em removíveis, cinco de seis
  JS de impressoras e os nove casos iniciais de desktop. A décima regressão de
  URI foi reproduzida no bundle intermediário. Logs antes/depois preservados.
- Seis regressões de UI foram reproduzidas com atores reais no Cinnamon
  alpha.102; as mesmas seis passam na alpha.103. As ações ficaram bloqueadas
  no fixture atômico e os modelos/página/estado de abertura foram restaurados.
- Verificador independente final: 15 checks de GSettings/Color, VolumeMonitor
  e CUPS aprovados, dois skips porque políticas não negam Lock/Logout e exigem
  verificar os endpoints separadamente. Não consulta o helper de produção para
  definir o estado esperado do CUPS.
- Introspecção e capacidades de sessão: dez checks aprovados; contrato Lock
  ignorado porque o ScreenSaver não tinha owner. A ativação anunciada foi
  conferida por leitura, sem iniciar o serviço. Logout/Shutdown tiveram suas
  assinaturas conferidas, sem executar os métodos.
- Duas capturas reais inspecionadas: impressora parada, certificado vencido e
  trabalho bloqueado aparecem na fila/resumo; ausência de removíveis apresenta
  estado vazio. Limites horizontais dos atores e refresh no cabeçalho aprovados.
- Instalação/reload: alpha.103, 17 arquivos/catálogos conferidos, preferências
  byte a byte idênticas, painel, instâncias, monitores, áudio, rede, brilho,
  teclado, perfis e ajustes desktop preservados. Conferência final sem mudanças
  posteriores de estado, sem operações pendentes ou erros JS/críticos novos.
- Backup: `~/.local/state/control-center/backups/20261024-134918-5c640615`.

Evidências em `verification/alpha103/`: `check.log`, logs desktop/drives/
printer/ui, `native-ui-before.json`, `native-ui-after.json`, `native-after.json`,
`native-session.json`, `captures.json`, `printers-native.png`, `drives-native.png`,
`final-install.json`, `final-check-output.json` e `final-session.log`.

## Roteiro repetível

Executar `npm run check` sem hardware adicional. Com o applet carregado,
`python3 tests/native/system_services.py` compara estados somente por leitura:
não modifica GSettings, não monta/ejecta volumes, não imprime/cancela trabalhos,
não abre apps e não executa ações de sessão. Duas amostras cercam a leitura do
modelo; mudanças, consultas pendentes ou cache CUPS ainda não pronto produzem
skip. A saída omite nomes, IDs, comandos, caminhos de dispositivos e usuários.
Abrir a página de impressoras permite atualizar seu cache pelo fluxo normal.

## Limites

Não executei Lock, Logout, Shutdown, helpers de bloqueio, montagem/ejeção ou
impressão reais. Falhas, hotplug, autenticação, políticas restritivas e múltiplos
dispositivos foram simulados. Não havia mídia removível física anunciada na
checagem. Wayland e Orca reais não foram exercitados.

Sucesso ao iniciar um helper não confirma que ele terminou a ação. Permissões,
confirmação e resultado final continuam no componente nativo. A ativação de um
serviço anunciado não é garantia de sucesso caso sua instalação esteja quebrada.

## Fontes primárias

- [Gio: activation_root](https://docs.gtk.org/gio/method.Volume.get_activation_root.html),
  [UUID opcional](https://docs.gtk.org/gio/method.Volume.get_uuid.html),
  [remoção de volume](https://docs.gtk.org/gio/signal.VolumeMonitor.volume-removed.html)
  e [montagem assíncrona](https://docs.gtk.org/gio/method.Volume.mount.html).
- [PyCUPS: conexão e tipos](https://github.com/OpenPrinting/pycups/blob/master/cupsconnection.c).
- [CUPS: lpstat](https://github.com/OpenPrinting/cups/blob/v2.4.10/systemv/lpstat.c).
- Fontes instaladas conferidas: `/usr/share/cinnamon/js/ui/keybindings.js`,
  `/usr/share/cinnamon/applets/menu@cinnamon.org/applet.js`,
  `/usr/share/cinnamon-session/cinnamon-session-quit.py`,
  `/usr/share/cinnamon-screensaver/cinnamon-screensaver-command.py` e schemas
  `org.cinnamon.desktop.lockdown`/`org.cinnamon.desktop.screensaver`.
