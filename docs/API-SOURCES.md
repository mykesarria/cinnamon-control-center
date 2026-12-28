# Primary API references consulted

Notes taken while each alpha version was written, newest first and partly in Portuguese. They
explain what the APIs do; [ARCHITECTURE.md](ARCHITECTURE.md) says what the applet does today.
In particular, alpha.60 to alpha.62 describe writing `Device.Autoconnect`, which was removed:
the applet no longer writes that property, and its airplane mode no longer turns networking off.

## Alpha.104 — integração/UI (2026-10-25)

- Cinnamon 6.6.9: St.Widget.set_theme não aceita theme null; usar o
  St.ThemeContext do stage com o objeto original não nulo no roteiro visual:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/src/st/st-widget.c
- St.ScrollView pinta/usa a barra em picking conforme vscrollbar-visible;
  mapped do ator sozinho não confirma que a barra esteja pintada:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/src/st/st-scroll-view.c
- main.js/popupMenu.js e Cinnamon-0.1.gir instalados: pushModal usa timestamp
  do evento; global.get_current_time fora dele pode retornar zero ou valor
  antigo. Matrizes programáticas sem grab; teste de grab com eventos X11 reais.
- Atk GIR e objetos nativos instalados: Atk.Object/Atk.Action têm métodos
  homônimos de descrição. Invocar explicitamente a base Object para descrição
  do ator; roles e CHECKED conferidos pelo StateSet nativo.
- Pango/Clutter/St locais: medição de altura, quebra WORD_CHAR, margens do tema,
  scrollbar sem overlay e posição/foco de viewports aninhados.

## Alpha.103 — serviços e ações (2026-10-24)

- Gio: activation_root permite identificar volumes portáteis antes de montar;
  UUID pode ser null e remoções trazem o objeto antes do handler padrão:
  https://docs.gtk.org/gio/method.Volume.get_activation_root.html
  https://docs.gtk.org/gio/method.Volume.get_uuid.html
  https://docs.gtk.org/gio/signal.VolumeMonitor.volume-removed.html
  https://docs.gtk.org/gio/method.Volume.mount.html
- PyCUPS normaliza tipos IPP; accepting-jobs pode ser 0/1 e HTTPError é distinto
  de IPPError. lpstat só trata ausência de destinos como vazio:
  https://github.com/OpenPrinting/pycups/blob/master/cupsconnection.c
  https://github.com/OpenPrinting/cups/blob/v2.4.10/systemv/lpstat.c
- Cinnamon instalado: menu@cinnamon.org delega bloqueio com mensagem ao lock-dialog;
  screensaver-command delega ao locker personalizado. cinnamon-session-quit
  --power-off apenas reenvia SessionManager.Shutdown sem --sm-owned, portanto
  não é fallback para ausência do mesmo método. Conferidas fontes instaladas
  e assinaturas Logout(u)/Shutdown() por introspecção, sem executar ações.
- Schemas lockdown instalados proíbem comandos livres e execução de handlers
  URL/MIME quando as flags respectivas estão ativas. Configurações gerais não
  foram bloqueadas por inferência dessa política.
- keybindings.js instalado: addXletHotKey pode registrar a instância antes do
  commit; remover também esse registro se uma exceção interromper a operação.

## Alpha.102 — vídeo, brilho e energia (2026-10-24)

- UPower: EnumerateKbdBacklights, DeviceAdded/Removed e caminhos de dispositivos;
  teclado anuncia níveis int32, não uint16:
  https://upower.freedesktop.org/docs/UPower.html
  https://upower.freedesktop.org/docs/KbdBacklight.html
- BatteryLevel/Percentage, estado composto e capacidades/limiares de carga:
  https://upower.freedesktop.org/docs/Device.html
- Perfis devem vir de Profiles; acompanhar ActiveProfile e capacidades existentes:
  https://upower.pages.freedesktop.org/power-profiles-daemon/gdbus-org.freedesktop.UPower.PowerProfiles.html
- setvcp aceita zero e verifica a alteração por padrão; não duplicar getvcp:
  https://www.ddcutil.com/command_setvcp/
- switch_config aplica a configuração sincronamente no Muffin; manter a guarda
  de confirmação existente, sem supor assincronia ou escrever layout persistente:
  https://github.com/linuxmint/muffin/blob/master/src/backends/meta-monitor-manager.c

## Alpha.100 — mídia, portas e interação (2026-10-23)

- MPRIS Player: GetAll/PropertiesChanged, capacidades, Position/Seeked/SetPosition,
  Rate e owner; sem polling nem assumir duração quando omitida:
  https://specifications.freedesktop.org/mpris/latest/Player_Interface.html
- Cvc: múltiplas portas por stream, get_port/port, lookup e seleção nativos;
  conferidos com a GI instalada. change_input/output são void:
  https://github.com/linuxmint/cinnamon-desktop/blob/master/libcvc/gvc-mixer-control.c
  https://github.com/linuxmint/cinnamon-desktop/blob/master/libcvc/gvc-mixer-stream.c
- Slider nativo: _dragging, grab, motion/release e encerramento; fechar o popup
  não encerra sozinho esse estado JS. Fonte instalada também lida:
  https://github.com/linuxmint/cinnamon/blob/master/js/ui/slider.js
- Pango retorna dimensões em unidades do dispositivo; CSS do St aplica escala:
  https://docs.gtk.org/Pango/method.Layout.get_pixel_size.html

## Alpha.99 — rede, caminhos e owners (2026-10-23)

- NM.Device.get_path é udev ID_PATH; NM.Object.get_path é o endereço D-Bus.
  Conferidos na documentação e na sessão real, usando o método da classe base:
  https://networkmanager.dev/docs/libnm/latest/NMDevice.html#nm-device-get-path
  https://networkmanager.dev/docs/libnm/latest/NMObject.html#nm-object-get-path
- Owner e conexão primária pertencem ao NM.Client:
  https://networkmanager.dev/docs/libnm/latest/NMClient.html
- Gio.DBusProxy.call aceita interface qualificada no nome do método:
  https://docs.gtk.org/gio/method.DBusProxy.call.html
- Blueman instalado exporta Get/SetBluetoothStatus em org.blueman.Applet;
  a implementação atual usa org.blueman.Applet.PowerManager. PluginsChanged
  continua no serviço principal. Descoberta usa erro tipado de API ausente:
  https://github.com/blueman-project/blueman/blob/main/blueman/plugins/applet/PowerManager.py
  https://github.com/blueman-project/blueman/blob/main/blueman/plugins/applet/DBusService.py
- BlueZ documenta adaptadores e seus caminhos; snapshots não podem tratar um
  caminho reutilizado como identidade de outro dispositivo:
  https://bluez.readthedocs.io/en/latest/adapter-api/

## Alpha.87 — continuidade MPRIS (2026-10-21)

- O ID anunciado em mpris:trackid identifica a faixa; título/artista podem ser
  corrigidos sem significar outra mídia. SetPosition recebe o ID para rejeitar
  saltos antigos. Position é consultada por Get e Seeked anuncia saltos externos;
  não realizar consultas periódicas ao serviço para movimentar a barra.
  https://specifications.freedesktop.org/mpris/latest/Player_Interface.html#Property:Metadata
  https://specifications.freedesktop.org/mpris/latest/Player_Interface.html#Method:SetPosition
  https://specifications.freedesktop.org/mpris/latest/Player_Interface.html#Property:Position
- O agrupamento de estados transitórios e os indicadores de espera são políticas
  locais da interface, não capacidades adicionais atribuídas ao serviço.


## Alpha.70 — disponibilidade antes da ação (2026-10-20)

- ChargeThresholdSettingsSupported descreve as capacidades como uint32/bitmask:
  1=início, 2=fim, 4=comportamento otimizado do firmware. Exigir indicação positiva
  e operações conhecidas, junto ao flag geral, antes de oferecer gravação.
  Ausência dessa propriedade não é prova de que o hardware não possui o recurso;
  significa que a integração exigida pela central não está disponível.
  https://upower.freedesktop.org/docs/Device.html
- No UPower 1.90.9 instalado, o XML e o cache D-Bus não têm essa propriedade.
  O usuário determinou manter os serviços existentes: nenhuma atualização do
  UPower ou instalação de outro controlador será feita pela central.

## Alpha.69 — limites de carga (2026-10-20)

- UPower 1.90.10 acrescenta seleção de charge_types=Custom ao ativar limites.
  O 1.90.9 instalado no equipamento não faz essa preparação. Capacidade anunciada
  não comprova que uma gravação será aceita; a central não testa gravações na abertura.
  https://cgit.freedesktop.org/upower/commit/meson.build?id=c56ff5f2076b6f82172f0a799591e70d98c17c1d
  https://upower.freedesktop.org/docs/Device.html
- Debian trixie ainda fornece 1.90.9; a consulta aos índices assinados de backports
  não encontrou atualização do UPower em 2026-10-20. Não adicionar sid ao sistema
  nem atualizar libc para resolver uma integração do applet.
  https://packages.debian.org/trixie/upower

## Alpha.63 — contratos Cinnamon e recuperação (2026-10-19)

- NMClient.get_dbus_name_owner (libnm >= 1.22) identifica o processo que recebeu
  a proteção de Autoconnect. Properties.Get confirma NetworkingEnabled=false
  antes da recuperação. O registro usa GLib.get_user_runtime_dir/file_set_contents,
  sem guardar segredos ou perfis completos.
  https://www.networkmanager.dev/docs/libnm/latest/NMClient.html#nm-client-get-dbus-name-owner
  https://docs.gtk.org/glib/func.get_user_runtime_dir.html
- NMActiveConnection fornece ID, UUID, tipo, estado e conexão ativa mesmo quando
  as configurações do perfil não são legíveis pelo usuário; não inferir estado
  de VPN somente da lista de perfis salvos.
  https://www.networkmanager.dev/docs/libnm/latest/NMActiveConnection.html
  https://www.networkmanager.dev/docs/libnm/latest/NMRemoteConnection.html#nm-remote-connection-get-visible
- Gio.Settings.is_writable e writable-changed representam bloqueios administrativos.
  https://docs.gtk.org/gio/method.Settings.is_writable.html
  https://docs.gtk.org/gio/signal.Settings.writable-changed.html
- Conferido keybindings.js do Cinnamon 6.6.9 instalado: addXletHotKey,
  removeXletHotKey, distribuição por monitor e retorno booleano de addHotKey.
  A compatibilidade continua declarada somente para Cinnamon 6.6.
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/ui/keybindings.js
- Power Profiles: GetAll por interface/dono, Profiles/ActiveProfile e sinais de
  propriedades; negação e timeout não são evidência de API ausente.
  https://upower.pages.freedesktop.org/power-profiles-daemon/gdbus-org.freedesktop.UPower.PowerProfiles.html

Alpha.55: estados de VPN usam `NM.VpnConnectionState.NEED_AUTH` e o sinal
`vpn-state-changed`. O título de mídia observa `St.Settings.animations_enabled`
(`notify::animations-enabled`), conforme `js/ui/environment.js` do Cinnamon 6.6.9.
Cartões atualizam a propriedade `St.Button.checked` e o estado acessível CHECKED;
o código de `src/st/st-button.c` do mesmo tag mantém ambos como conceitos separados.

Reference target: Cinnamon tag `6.6.9`. These sources informed API usage, not runtime
certification. No wholesale copy of upstream applets is included in this implementation.

- Applet lifecycle, icon sizing, popup orientation and preferences launcher:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/ui/applet.js
- Popup and slider contracts:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/ui/popupMenu.js
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/ui/slider.js
- Cvc integration and device selection:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/files/usr/share/cinnamon/applets/sound@cinnamon.org/applet.js
- NetworkManager client, permission setup, enterprise Wi-Fi and GObject disconnection:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/files/usr/share/cinnamon/applets/network@cinnamon.org/applet.js
  https://networkmanager.dev/docs/libnm/latest/NMClient.html
- Session-global NetworkManager secret agent:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/ui/main.js
- Brightness interfaces and battery conventions:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/files/usr/share/cinnamon/applets/power@cinnamon.org/applet.js
- Native notification setting and night-light setting:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/files/usr/share/cinnamon/cinnamon-settings/modules/cs_notifications.py
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/files/usr/share/cinnamon/applets/nightlight@cinnamon.org/applet.js
- Screen lock and normal session actions:
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/misc/screenSaver.js
  Cinnamon 6.8 locks through `Main.screensaverController` instead:
  https://cdn.jsdelivr.net/gh/linuxmint/cinnamon@6.8.7/js/ui/screensaver/controller.js
  https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/misc/gnomeSession.js
- Bluetooth and asynchronous object-manager construction:
  https://bluez.readthedocs.io/en/latest/adapter-api/
  https://bluez.readthedocs.io/en/latest/device-api/
  https://docs.gtk.org/gio/type_func.DBusObjectManagerClient.new_for_bus.html
- Exact compiler tarball checksum used in the lockfile:
  https://registry.npmjs.org/typescript/5.8.3

Access date: 2026-10-09 (alpha.11 additions). APIs marked "latest" above are supplemental documentation;
the selected Cinnamon tag and eventual tests on the reference machine take precedence.

Alpha.6: native switch visual states use `PopupMenu.Switch` from Cinnamon
6.6.9's `popupMenu.js`, which constructs an `St.Bin` with theme class
`toggle-switch`, using `:checked` for state. The applet selects the
language-independent `toggle-switch-intl` artwork.

## Alpha.11 — APIs adicionais e limitações verificadas

- NetworkManager D-Bus: `NetworkingEnabled` é read-only; `Enable(b)` alterna
  networking global. Não confundir com a propriedade `WirelessEnabled`:
  https://networkmanager.pages.freedesktop.org/NetworkManager/NetworkManager/gdbus-org.freedesktop.NetworkManager.html
- libnm `add_and_activate_connection_async`: recebe um `partial` e retorna
  quando começa a ativação, não necessariamente quando conclui autenticação:
  https://networkmanager.dev/docs/libnm/latest/NMClient.html
- Para redes protegidas, `802-11-wireless-security.key-mgmt` é obrigatório
  nos perfis finais. Na alpha.62, o template de AddAndActivateConnection deixa
  esse preenchimento ao daemon, como permite o contrato da chamada:
  https://networkmanager.pages.freedesktop.org/NetworkManager/NetworkManager/nm-settings-nmcli.html
- Blueman PowerManager plugin: método `GetBluetoothStatus`, método
  `SetBluetoothStatus` e sinal `BluetoothStatusChanged` na sessão:
  https://github.com/blueman-project/blueman/blob/main/blueman/plugins/applet/PowerManager.py
- Cinnamon Color daemon: propriedades `NightLightActive` e
  `DisabledUntilTomorrow` do daemon da sessão:
  https://github.com/linuxmint/cinnamon-settings-daemon/blob/master/plugins/color/csd-color-manager.c

## Alpha.12 — serviços opcionais

- `ddcutil detect --brief` e barramentos I2C: https://www.ddcutil.com/command_detect/
- `ddcutil getvcp 10 --terse`, `setvcp 10`:
  https://www.ddcutil.com/command_getvcp/ e https://www.ddcutil.com/command_setvcp/
- `lpstat` e fila CUPS: https://www.cups.org/doc/man-lpstat.html
- API GIO para GVolume/GMount e operações de montagem/ejeção:
  https://docs.gtk.org/gio/iface.Volume.html e https://docs.gtk.org/gio/iface.Mount.html
- Interface MPRIS2: https://specifications.freedesktop.org/mpris-spec/latest/Player_Interface.html

A presença da ferramenta ou API não comprova autorização do usuário, suporte
DDC/CI do monitor ou funcionamento do daemon. Verificar posteriormente no
Cinnamon de referência.

## Alpha.49 — ancoragem do popup ao painel flutuante

Conferidos os arquivos locais instalados do Cinnamon 6.6.9:
`/usr/share/cinnamon/js/ui/popupMenu.js` e `applet.js`. A subclasse local chama
`super._calculatePosition()`, mantém a coordenada ao longo do painel e ajusta
apenas o eixo de abertura com a geometria transformada e a área de trabalho.
O contrato interno `_calculatePosition` deve ser reconferido ao adicionar suporte
a outras versões principais do Cinnamon. Nenhum protótipo global é substituído.

## Alpha.52 — autenticação e ciclo de conexão

Conferidos libnm 1.52.1 e os arquivos locais do Cinnamon 6.6.9:
`/usr/share/cinnamon/applets/network@cinnamon.org/applet.js`,
`/usr/share/cinnamon/js/ui/networkAgent.js` e `modalDialog.js`.
Na alpha.52, perfis novos definiam key-mgmt e AGENT_OWNED para segredos PSK/WEP.
Desde a alpha.62, key-mgmt é completado pelo daemon, preservando AGENT_OWNED. Pedidos são
atendidos pelo agente existente; a central libera seu grab e só tenta reabrir um
diálogo ainda CLOSED. Não registra senhas nem substitui o agente.

- https://www.networkmanager.dev/docs/libnm/latest/NMClient.html
- https://www.networkmanager.dev/docs/libnm/latest/NMSecretAgentOld.html
- https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/js/ui/networkAgent.js

A conclusão de activate_connection_async não comprova autenticação: o serviço
acompanha ActiveConnection até ACTIVATED/DEACTIVATED. Cancelar a espera local não
cancela a conexão no daemon; o botão cancelar usa disconnect/deactivate explícito.

## Alpha.57 — energia, baterias e brilho

- Conferida a introspecção da sessão do Cinnamon em 2026-10-19: Screen oferece
  GetPercentage, SetPercentage e StepUp/StepDown. Estes dois últimos retornam
  percentual e coordenadas; a central usa o primeiro valor. Não depende de
  GetStep para a tela, pois o método não está disponível nesta instalação.
- Keyboard usa a mesma família de métodos do daemon Cinnamon. Ausência de
  iluminação é normal. SetPercentage(0) permite desligar o teclado; o slider
  da tela mantém seu piso de 1%. Roda e setas chamam os passos do daemon.
- UPower: EnumerateDevices, DeviceAdded/DeviceRemoved, níveis aproximados,
  TimeToEmpty/TimeToFull e EnableChargeThreshold por dispositivo compatível:
  https://upower.freedesktop.org/docs/Device.html
  https://upower.freedesktop.org/docs/UPower.html
- Power Profiles: descrições da interface, PerformanceDegraded e
  ActiveProfileHolds, com fallback para motivos desconhecidos:
  https://upower.pages.freedesktop.org/power-profiles-daemon/gdbus-org.freedesktop.UPower.PowerProfiles.html
- Referências de apresentação do GNOME, sem dependência de seus daemons:
  https://raw.githubusercontent.com/GNOME/gnome-shell/51.0/js/ui/status/system.js
  https://github.com/GNOME/gnome-control-center/blob/main/panels/power/cc-power-panel.c
- Os temas Mint instalados não fornecem os ícones battery-level-*-plugged-in.
  O estado de limite atingido usa ac-adapter-symbolic e descrição explícita.

As capacidades foram lidas no equipamento real; o método de limite de carga e
os ajustes de brilho não foram acionados na sessão durante a validação.

## Alpha.58 — conclusão de buscas e atualização por eventos

- NMDeviceWifi: callback de request_scan_async confirma o pedido; last-scan indica
  conclusão em CLOCK_BOOTTIME, comparável com utils_get_timestamp_msec:
  https://www.networkmanager.dev/docs/libnm/latest/NMDeviceWifi.html
- O network@cinnamon.org instalado chama _rescanAccessPoints ao abrir o menu;
  mudanças de AP e intensidade são recebidas por sinais. O temporizador de ícone
  não é uma repetição de buscas. A central preserva esse modelo.
- Ethernet: GetDevices do NetworkManager; Bluetooth: GetManagedObjects do BlueZ.
  Consultas manuais somente de leitura, sem ativar conexões, rádio ou descoberta.
  A lista de pareados continua observando o ObjectManager por eventos.
  https://bluez.readthedocs.io/en/latest/adapter-api/

## Alpha.59 — níveis de iluminação e tooltip nativo

- UPower KbdBacklight: GetMaxBrightness/GetBrightness/SetBrightness usam inteiros;
  BrightnessChanged e BrightnessChangedWithSource mantêm a leitura sincronizada.
  Botão e seleção de nível compartilham SetBrightness, seguido de leitura real.
  https://upower.freedesktop.org/docs/KbdBacklight.html
- Integração limitada à capacidade exposta pelo serviço já instalado. Bateria
  de teclado/periférico não implica suporte a iluminação, cores ou efeitos RGB.
  Não há acesso direto a sysfs, USB/HID nem novo serviço de controle.
- Tooltip usa Tooltips.Tooltip do Cinnamon instalado; preserva tema, temporização
  e deslocamento do cursor. A subclasse só limita tamanho/posição ao monitor e
  suprime a exibição quando o botão está fora da página. Referência local:
  /usr/share/cinnamon/js/ui/tooltips.js (Cinnamon 6.6.9).


## Alpha.60 — offline global e restauração seletiva

- NetworkManager Enable(false) desconecta e desativa todas as interfaces controladas;
  Enable(true) volta a disponibilizá-las para ativação. A chamada assíncrona D-Bus
  já existente é mantida, sem setters síncronos de libnm.
  https://www.networkmanager.dev/docs/libnm/latest/NMClient.html#nm-client-networking-set-enabled
- Device.Autoconnect é uma propriedade de execução, distinta de connection.autoconnect
  no perfil salvo. Properties.Set assíncrono limita quais interfaces podem voltar
  automaticamente antes de Enable(true). A saída completa devolve os valores
  anteriores; a seletiva devolve somente os das interfaces escolhidas.
  https://www.networkmanager.dev/docs/libnm/latest/NMDevice.html#nm-device-set-autoconnect
- NMActiveConnection.get_connection/get_devices preserva o perfil anterior.
  ActivateConnection e os sinais de estado confirmam sua restauração; VPN espera
  a ativação da base. Loopback não é capturado; dispositivos virtuais podem ser
  recriados pelo perfil. Dispositivos fora do NetworkManager não são controlados.

## Alpha.61 — descoberta e orquestração

- UPower EnumerateKbdBacklights e caminhos por dispositivo. GetMaxBrightness
  valida cada candidato; a interface antiga só é usada quando a enumeração não
  é suportada. Níveis e gravações continuam inteiros, com leitura posterior.
  https://upower.freedesktop.org/docs/UPower/
  https://upower.freedesktop.org/docs/KbdBacklight.html
- NMClient connectivity, connectivity-check-enabled e connectivity-check-uri.
  A central observa o estado existente e não habilita sondagens de internet.
  https://www.networkmanager.dev/docs/libnm/latest/NMClient.html
- Blueman 2.4.4: classificação de conexão genérica e estado por adaptador em
  ManagerDeviceMenu.py. Operações avançadas são encaminhadas ao gerenciador,
  que usa ConnectService/DisconnectService e seus plugins existentes.
  https://raw.githubusercontent.com/blueman-project/blueman/2.4.4/blueman/gui/manager/ManagerDeviceMenu.py
  https://raw.githubusercontent.com/blueman-project/blueman/2.4.4/blueman/plugins/applet/DBusService.py
- BlueZ Device1.Icon/Adapter/UUIDs e Battery1.Percentage. Consulta sem descoberta
  ativa, pareamento, alteração de confiança ou seleção automática de perfil.
  https://bluez.readthedocs.io/en/latest/device-api/
  https://bluez.readthedocs.io/en/latest/battery-api/
- CUPS Get-Printers/Get-Jobs/Get-Default via python3-cups instalado. Métodos e
  assinaturas conferidos na biblioteca local; alternativa lpstat sem shell,
  LC_ALL=C apenas no subprocesso. Notificador local compartilhado com o applet
  printers@cinnamon.org do Cinnamon 6.6.9, com agrupamento e remoção da inscrição.
  https://www.cups.org/doc/spec-ipp.html
  https://www.cups.org/doc/man-lpstat.html

## Alpha.62 — contratos de escrita e compatibilidade (2026-10-19)

- AddAndActivateConnection aceita um template incompleto e preenche os campos
  conforme o dispositivo e AP; isso permite não decidir PSK/SAE/OWE na central.
  Perfis existentes continuam sendo ativados sem edição.
  https://networkmanager.dev/docs/api/latest/gdbus-org.freedesktop.NetworkManager.html#gdbus-method-org-freedesktop-NetworkManager.AddAndActivateConnection
- CARRIER_DETECT condiciona a leitura de carrier, conforme o applet nativo
  instalado e NMDevice. Autoconnect permanece uma propriedade de execução.
  https://networkmanager.dev/docs/libnm/latest/NMDevice.html
  https://networkmanager.dev/docs/api/latest/gdbus-org.freedesktop.NetworkManager.Device.html
- BlueZ PowerState é opcional/experimental; ausência não equivale a off-blocked.
  https://github.com/bluez/bluez/blob/master/doc/org.bluez.Adapter.rst
- Gtk.MountOperation implementa interação, autenticação e exibição dos processos
  que impedem desmontagem. Usa a implementação GTK 3 do ambiente Cinnamon.
  https://docs.gtk.org/gtk3/class.MountOperation.html
  https://docs.gtk.org/gio/class.MountOperation.html
