# Control Center

**0.1.0-alpha.120 | Cinnamon | TypeScript | GPL-3.0-or-later**

Central de controles integrada para o painel do Cinnamon, no estilo das
configurações rápidas do GNOME, do KDE Plasma e do Windows 11. Reúne rede,
Bluetooth, áudio, brilho, energia, mídia, notificações e ações de sessão em um
único popup nativo (St/Clutter), que segue o tema do Cinnamon.

> **Alpha local, em desenvolvimento.** Ainda não foi publicado no Cinnamon Spices.
> O UUID `control-center@cinnamon-dev` é provisório.

## Compatibilidade

| Ambiente | Cinnamon | Situação |
| --- | --- | --- |
| LMDE 7 | 6.6.9 | Ambiente de referência, validado no uso real |
| Linux Mint 27 (beta) | 6.8.7 (Wayland) | Validado em máquina de testes sem bateria, Bluetooth nem monitor DDC; esses três seguem sem teste no 6.8 |
| Linux Mint 22.x | 6.2 a 6.6, conforme a versão | Não validado abaixo da 6.6; o Cinnamon recusa versões anteriores a 6.6 |
| Versões futuras / beta | — | Não validado |

`cinnamon-version` (`package/metadata.json`) lista as versões testadas: `6.6` e `6.8`.
O Cinnamon trata cada valor como versão mínima, então recusa versões mais antigas que
6.6 e carrega as mais novas mesmo sem estarem na lista. Acrescente uma versão só depois
de testá-la.

## Recursos

| Área | O que faz |
| --- | --- |
| Painel | Indicadores relevantes numa única área clicável, ou um ícone só (modo compacto); bateria, microfone e contador de notificações. Várias instâncias e vários painéis. |
| Atalhos | Grade paginada com ordem, visibilidade e quantidade por página configuráveis; botões personalizados que abrem um aplicativo instalado ou rodam um comando (sem shell, com validação de segurança). |
| Rede | Interfaces Ethernet/Wi-Fi, redes disponíveis, conexão pelo NetworkManager, redes virtuais (bridge, VLAN, túneis) e VPN/WireGuard. Senhas ficam com o agente da sessão Cinnamon. |
| Bluetooth | Liga/desliga pelo Blueman; conecta dispositivos pareados pelo BlueZ. |
| Modo avião | Desliga os rádios (Wi-Fi e Bluetooth), como no GNOME e no Windows; a rede cabeada continua. Ao sair, religa só o que estava ligado; ligar o Wi-Fi durante o modo mantém o Bluetooth desligado. |
| Áudio | Volume e mudo de saída e microfone, escolha de dispositivo (Cvc). |
| Brilho e vídeo | Brilho da tela, luz do teclado, monitores conectados, modo de projeção e brilho de monitores externos por DDC/CI (`ddcutil`). |
| Energia | Bateria pelo UPower, limite de carga quando o driver oferece, perfis de energia. |
| Luz noturna e notificações | Alternância e páginas próprias; central de notificações com histórico e Não perturbe. |
| Mídia | Controles MPRIS2 com capa, título e linha do tempo. |
| Removíveis e impressoras | Montar/ejetar mídias com segurança (GIO); fila do CUPS e gerenciador `system-config-printer`. |
| Sessão | Bloquear, configurações do sistema, sair e diálogo de energia nativo. |
| Idiomas | Inglês, português brasileiro e espanhol (Gettext, com fallback `pt`). |

Cada cartão aparece apenas quando o serviço ou o hardware correspondente está
disponível. Integrações opcionais: Blueman, CUPS/`lpstat`, `system-config-printer`,
`ddcutil` e power-profiles-daemon.

## Instalação

Execute como o usuário da sessão gráfica, **sem `sudo`**. Requer Python 3.10+.

A partir do código-fonte (precisa de Node.js 18+, veja [Desenvolvimento](#desenvolvimento)):

```sh
npm ci
npm run build
./install.sh
```

A partir de um pacote já compilado, basta `./install.sh` dentro da pasta extraída.

Depois, abra **Configurações do sistema → Applets**, localize **Control Center** e
adicione-o ao painel. O instalador não adiciona o applet sozinho, não instala
pacotes e não mexe em outros applets.

Destino: `~/.local/share/cinnamon/applets/control-center@cinnamon-dev/`, além das
traduções em `~/.local/share/locale/`. As variáveis `XDG_DATA_HOME`,
`XDG_CONFIG_HOME` e `XDG_STATE_HOME` são respeitadas.

### Atualizar, remover ou restaurar

```sh
./install.sh              # instala/atualiza, preservando preferências
./uninstall.sh            # remove os arquivos; preserva preferências
python3 tools/manage.py backups
./rollback.sh --backup ID # restaura um backup (sem ID: o mais recente)
```

Antes de cada operação, o script salva uma cópia verificável (SHA-256) dos
arquivos, preferências e traduções **deste applet** em
`~/.local/state/control-center/backups/`. Com o applet ativo na sessão, o
instalador recusa substituir arquivos: encerre a sessão e use um console de texto.
Não remova as instâncias do painel antes de atualizar, porque isso apaga suas
preferências.

## Diagnóstico

```sh
./diagnose.sh
```

Relatório local e somente leitura: versões, temas, tipo de sessão e serviços
disponíveis. Não coleta SSIDs, IPs, MACs, senhas nem nomes de dispositivos.
Erros de carregamento aparecem no Looking Glass (`Alt+F2`, `lg`), aba de logs;
filtre por `Control Center`.

## Limites conhecidos

- O modo avião controla o Wi-Fi pelo NetworkManager e o Bluetooth (Blueman ou BlueZ); não usa rfkill nem desliga banda larga móvel (WWAN).
- Ligar/desligar o Bluetooth e parear novos dispositivos depende do Blueman.
- Novas VPNs e redes corporativas 802.1X abrem as configurações do sistema.
- WPA3, redes ocultas, portais cativos e VPNs com plugins próprios ainda precisam
  de validação.
- O botão Energia usa o diálogo da sessão; as opções disponíveis vêm do sistema.

## Desenvolvimento

Requer Node.js 18+, npm e Python 3.10+. O TypeScript está fixado em 5.8.3.

```sh
npm ci
npm run check   # typecheck + build + testes
```

Comandos individuais: `npm run typecheck`, `npm run build`, `npm test`.

```
src/
  applet.ts            entrada do Cinnamon: painel, preferências, ciclo de vida
  core/                runtime (Scope, D-Bus, erros, traduções) e modelos
  services/            um serviço por área; network/ separa estado e linhas
  ui/
    widgets/           primitivas, botões, níveis e listas
    view/              camadas da ControlCenterView (estado → layout → home →
                       detalhes → montagem)
    control-center.ts  ControlCenterView: construtor, navegação, refresh
    notifications.ts   central de notificações
types/                 declarações mínimas das APIs GI/Cinnamon
package/               metadata, schema de preferências, CSS e auxiliares Python
po/                    catálogos Gettext (en, pt_BR, es) e modelo .pot (gerado por tools/i18n.py)
tests/
  harness.cjs          ambiente GI simulado, usado por todos os testes Node
  network/, audio/     rede, Bluetooth e modo avião; som, microfone e mídia
  power/               bateria, perfis de energia, brilho e monitores
  interface/           painel, popup, páginas, listas, tema e navegação
  system/              ciclo de vida, preferências, notificações, impressoras,
                       removíveis e casos que cruzam áreas
  python/              editores de preferências, auxiliares, pacote e instalador
  native/              conferência somente leitura numa sessão real do Cinnamon
  simulation/          serviços simulados (run.sh), com as bibliotecas verdadeiras
tools/                 build, traduções, instalação/restauração e pacote do Spices
spices/                arquivos da página no Cinnamon Spices (ainda não existe; veja abaixo)
docs/                  arquitetura, testes, validação, changelog e auditorias
verification/          evidências locais das validações, fora do Git
build/, dist/          gerados pelo build (não editar)
```

A ordem de compilação está em `tsconfig.json` (namespace `CC` + `outFile`, sem
bundler): uma camada base sempre vem antes da que a estende.

### Pacote para o Cinnamon Spices

```sh
npm run spices
npm run spices -- --validator CAMINHO/validate-spice
```

Monta `dist/spices/control-center@cinnamon-dev/` no formato que o repositório pede; nada é
enviado. A pasta `spices/` precisa ter `info.json` e `screenshot.png` (e, se houver,
`README.md`); enquanto faltarem, o comando diz quais e termina com erro. O segundo comando
também roda o validador oficial, que vem do repositório `linuxmint/cinnamon-spices-applets`.

Documentação: [docs/README.md](docs/README.md).
Histórico de versões: [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Licença

GPL-3.0-or-later. Veja [LICENSE](LICENSE).
