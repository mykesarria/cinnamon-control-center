# Auditoria preventiva — bloco 1: rede e conectividade

Data: 2026-10-23. Versão resultante: 0.1.0-alpha.99.

Escopo: pontos 1 (rede/internet) e 7 (Bluetooth/periféricos), com as verificações
transversais de APIs, estados, persistência, segurança, interface e ciclo de vida.
Os outros quatro blocos da auditoria permanecem para rodadas próprias.

## Problemas corrigidos

| Problema confirmado | Correção e evidência |
|---|---|
| `NM.Device.get_path()` devolve ID_PATH do udev, não o endereço D-Bus herdado de NM.Object. Na sessão real, Ethernet/Wi-Fi retornavam identificadores físicos; loopback/P2P retornavam null. | `nmDevicePath()` chama explicitamente NM.Object. Corrigidos identificação das interfaces, tentativas, scans, registro/guarda de Autoconnect e encaminhamento 802.1X ao Cinnamon. Verificador nativo reprovou a chave Ethernet na alpha.98 e aprovou na alpha.99; regressão diferencia as duas APIs. |
| Ethernet herdava o aviso e o ícone de um portal cativo do Wi-Fi. Wi-Fi também herdava avisos do Ethernet. | Aviso global é aplicado ao cartão correspondente à conexão primária anunciada pelo NM. Sem atribuir conectividade a outra interface. Três cenários UI nativos e regressões isoladas. |
| Modo avião oferecia uma ação cujo único resultado seria erro quando Bluetooth ligado não podia ser desligado. | Serviço e UI compartilham `canToggle`; a saída/restauração continua disponível. |
| Comandos de energia pendentes e tentativas em autenticação sobreviviam à troca do NetworkManager. Respostas antigas podiam liberar/reaplicar a fila no serviço novo. | Destino único, escopo por operação, descarte de fila/tentativas na troca de owner e cancelamento dos callbacks. Cliques repetidos não reenviam um estado final já aceito. |
| Snapshot de perfis/VPN ou resposta da guarda Autoconnect podia ser reaplicado após substituir o daemon. Uma retomada com Scope externo sobrevivia à destruição do serviço. | Snapshot vinculado ao owner; guarda e restauração revalidam a instância. Retomada pertence também ao ciclo de vida do serviço e registro do daemon anterior é descartado. |
| Blueman com interface PowerManager específica não era reconhecido pelo contrato legado. Respostas malformadas eram convertidas em booleano e aceitas como capacidade. | Descoberta das duas interfaces, validação exata de `(b)` e sinais da API selecionada. Só UnknownMethod/UnknownInterface permitem procurar alternativa; negação e timeout não permitem contornar o serviço. |
| Periférico de adaptador removido ainda podia ser contado sob outro adaptador. Bloqueio durante conexão deixava a operação local pendente. | Dispositivos exigem adaptador pai existente; bloqueio, remoção e troca de serviço cancelam operações e descartam respostas antigas. |
| Restauração Bluetooth por caminho hciN podia ligar um adaptador substituído. | Snapshot vinculado ao owner e à identidade dos proxies originais. Mesmo caminho com outro proxy não herda a restauração. Comandos BlueZ usam o owner observado; sinais/respostas antigos do Blueman são rejeitados. |

## Cobertura revisada e repetível

| Frente | Cenários e verificação |
|---|---|
| Conectividade | Disponível, sem internet, limitado e portal; aviso vinculado à interface primária; modo de checagem desativado. |
| Interfaces | Ethernet/Wi-Fi independentes, múltiplos adaptadores, sem hardware, hotplug, loopback/P2P, conexões móveis e interfaces de software. |
| Perfis e autenticação | Perfis salvos/múltiplos/privados, VPN/WireGuard, WPA3/Enterprise, agente nativo, cancelamento e motivos de falha. |
| Concorrência | Cliques rápidos, troca de escolha durante ligação/desligamento, resposta tardia, serviço indisponível/substituído e remoção durante tentativa. |
| Atualização | Uma varredura pendente por adaptador, sinal de conclusão, timeout, lista fechada e abertura de várias instâncias. |
| Modo avião | Estado parcial, negação, restauração seletiva, VPN após link, interfaces adicionadas/removidas, Bluetooth com estado misto e serviços reiniciados. |
| Bluetooth | Adaptador de cada dispositivo, bateria anunciada, ícones/UUIDs, serviços específicos encaminhados ao Blueman, legado/moderno/ausente e fallback restrito. |
| Persistência | Registro runtime de Autoconnect, owner trocado, dado inválido, falha de gravação, rollback parcial e recarga; preferências de visibilidade independentes. |
| UI e segurança | Ação separada de navegação, linhas antigas revalidadas, foco/listas, refresh, liberação do grab ao agente, texto externo tratado como texto e comandos por argv. |
| Ciclo de vida | Destruição com comandos pendentes, liberação de sinais/timers, múltiplas instâncias e ausência de polling introduzido. |

Testes novos permanentes:

- `tests/network-audit.test.cjs`: 9 cenários.
- `tests/bluetooth-audit.test.cjs`: 9 cenários.
- `tests/connectivity-ui.test.cjs`: 4 cenários.
- `tests/airplane-audit.test.cjs`: 2 cenários.
- `tests/native_connectivity_test.py`: 5 testes offline do verificador nativo.

As regressões existentes de rede, interação, hardware, orquestração, recuperação,
listas, refresh e múltiplas instâncias continuam na suíte completa.

## Execução e evidências

- `npm run check`: typecheck/build e 38 arquivos JavaScript aprovados; 34 testes
  Python executados, 31 aprovados e três ignorados.
- `python3 tests/native/connectivity.py`: verificador permanente somente leitura,
  compara modelos e serviços reais por D-Bus; duas amostras distinguem mudança
  durante leitura de divergência. Saída anônima, sem SSIDs, MACs ou nomes pessoais.
- Nativo antes: 18 checks aprovados, uma divergência de chave Ethernet e uma
  checagem ignorada por Blueman ausente. Depois: 19 aprovados, zero divergências,
  uma ignorada pelo mesmo motivo.
- UI no Cinnamon: os mesmos três cenários atômicos falham na alpha.98 e passam
  na alpha.99. Getters/modelos temporários são restaurados na mesma chamada;
  nenhum comando de rede é enviado pelas simulações.
- Alpha.99 instalada, 17 arquivos/catálogos conferidos. Preferências idênticas
  byte a byte, instâncias/painel, disposição de monitores e estados dos serviços
  preservados; sem novos erros JavaScript/críticos na verificação de instalação.
- Backup: `~/.local/state/control-center/backups/20261023-182555-85a14282`.

Evidências locais: `verification/alpha99/`, especialmente `check.log`,
`network-baseline.tap`, `network-additional-baseline.tap`, `network-final.tap`,
`ui-before-detail.log`, `ui-after-detail.log`, `native-before.json`,
`native-after.json`, `native-ui-98.json`, `native-ui-99.json`, `final-install.json`.

## Limites da rodada

Na sessão observada há quatro interfaces NM, Ethernet ativo e Wi-Fi desligado;
BlueZ está presente, sem adaptadores, e Blueman não está ativo. Não foram forçados
desligamentos, conexões, autenticações, portais ou reinícios de serviços reais.
Essas transições foram verificadas por simulação. Não foram instaladas dependências.

Não houve validação física de VPN, modem móvel, adaptadores Bluetooth, bloqueio
físico ou redes corporativas, nem teste prolongado de suspensão/retomada ou Orca.
O verificador nativo observa apenas os recursos disponíveis; `skipped` não significa
aprovação do cenário ausente. A restauração integral do modo avião continua sendo
um snapshot da instância compartilhada em memória, sem reproduzir VPNs após recarga.

## Contratos primários

- [NM.Device.get_path: udev ID_PATH](https://networkmanager.dev/docs/libnm/latest/NMDevice.html#nm-device-get-path).
- [NM.Object.get_path: endereço D-Bus](https://networkmanager.dev/docs/libnm/latest/NMObject.html#nm-object-get-path).
- [NM.Client: owner, conexão primária e ativação](https://networkmanager.dev/docs/libnm/latest/NMClient.html).
- [Gio.DBusProxy.call: interface qualificada](https://docs.gtk.org/gio/method.DBusProxy.call.html).
- [Blueman PowerManager atual](https://github.com/blueman-project/blueman/blob/main/blueman/plugins/applet/PowerManager.py)
  e [serviço de plugins](https://github.com/blueman-project/blueman/blob/main/blueman/plugins/applet/DBusService.py).
- [BlueZ: Adapter API](https://bluez.readthedocs.io/en/latest/adapter-api/).

Contrato legado também conferido no PowerManager.py do Blueman instalado no LMDE.
