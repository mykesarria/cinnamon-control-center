# Segurança de dispositivos removíveis e tooltips — alpha.107

Data: 2026-10-27. Cinnamon 6.6.9/X11. Alterações instaladas.

## Comportamento

- GIO/GTK montam, desmontam, ejetam ou param o dispositivo em um processo
  separado do compositor. Senhas permanecem no GTK/GVfs; o applet transmite
  somente identificadores fornecidos pelo backend.
- O menu libera seu grab e a operação começa no próximo ciclo. Identidade,
  presença, capacidade e estado de montagem são revalidados no helper;
  objetos antigos, identificações ambíguas e alvos internos/raiz são rejeitados.
- Cancelamento, remoção durante autenticação, encerramento e o prazo (cinco
  minutos para montar, uma hora para remover, porque um pendrive lento pode levar
  minutos gravando) encerram o processo auxiliar. Não se solicitam flags de remoção forçada.
- Sinais de remoção de montagem/drive durante uma ejeção não antecipam a
  conclusão. O retorno do finish nativo decide sucesso ou falha.
- Havendo capacidade SHUTDOWN anunciada pelo GIO, a remoção usa GDrive.stop;
  caso contrário usa a ejeção anunciada pelo drive/volume/mount.
- Uma notificação nativa por operação informa andamento e depois sucesso,
  falha, cancelamento ou interrupção. O aviso de dispositivo seguro exige
  conclusão positiva da operação de todo o drive. Desmontar uma partição
  ou ejetar mídia isolada não certifica a remoção do dispositivo inteiro.
- A atualização usa a assinatura Notification.update do Cinnamon 6.6.9.
  O parâmetro incompatível que mantinha “aguarde” foi removido; o teste
  nativo agora compara também o texto realmente exibido no rótulo.
- O aviso final reaparece se o banner inicial já expirou. Notificações de
  outras ferramentas não são duplicadas por observação passiva de volumes.
- Tooltips de dispositivos se alinham ao seletor, trocam de lado quando falta
  espaço, respeitam o monitor e encaixam o texto em pixels inteiros. O hover
  pertence ao botão quando selecionável e à legenda quando passiva.
  A aparência/fontes nativas são preservadas.
- A conexão Bluetooth libera o popup antes de uma possível autenticação
  externa. A revisão dos demais caminhos não encontrou outra criação de
  diálogo GTK nem espera síncrona D-Bus/subprocesso nos arquivos TypeScript.

A API de notificação foi conferida no
[Cinnamon 6.6.9](https://github.com/linuxmint/cinnamon/blob/6.6.9/js/ui/messageTray.js)
e a confirmação segue o contrato das
[operações GIO](https://docs.gtk.org/gio/class.MountOperation.html).
O Cinnamon também notifica a conclusão de suas próprias ações de remoção no
[PlacesManager](https://github.com/linuxmint/cinnamon/blob/6.6.9/js/ui/placesManager.js).

## Traduções

Doze mensagens novas conferidas nos catálogos compilados instalados de en,
pt_BR, pt e es (48 verificações). Os catálogos completos passaram pelo
validador do projeto. Diálogos de senha usam as traduções nativas do GTK/GIO.

## Evidências

- npm run check: 59 arquivos JS aprovados; 71 testes Python executados,
  68 aprovados e três ignorados. Doze cenários JS e onze Python novos.
- Sete cenários com o botão real, volumes fictícios e processos GTK reais:
  senha, confirmação de dispositivo ocupado, falha do helper, remoção durante
  autenticação, ejeção, ejeção demorada e encerramento durante autenticação.
  O contador do loop do Cinnamon continuou avançando em todos eles.
- Notificações de andamento/cancelamento e de conclusão foram verificadas no
  rótulo nativo; sinais de drive desconectado não geraram sucesso prematuro.
  Um teste separado deixou o banner expirar e confirmou sua reapresentação
  com o texto de sucesso, sem alterar dispositivos, menus ou preferências.
- Seis capturas de tooltip: alinhamento constante entre posições do mouse,
  texto/balão em pixels inteiros, hover estável e contenção no monitor.
  A captura anterior comprovou a posição de meio pixel que produzia o borrado.
- Dezoito arquivos instalados conferidos; preferências byte a byte idênticas,
  painel e monitores preservados. Modelos/métodos reais restaurados, nenhum
  grab ou operação de teste pendente, e inibição temporária removida.
- Rodada final sem novos erros JavaScript/críticos/modal ou de atualização de
  notificação. A lista real de removíveis mudou durante o uso informado pelo
  usuário; esse estado não foi revertido.

Arquivos em verification/alpha107/: check.log, native-removable.json,
native-notification.json, final/tooltips.json, translations.json,
final-install.json, final-state.json e final-native-session.log.

O histórico foi preservado. Roteiros iniciais tinham um GMount fictício
incompleto e destruíam notificações ainda em animação, gerando erros de teste.
Os roteiros foram corrigidos e repetidos, com janela final de log limpa.
Também permanece registrado o erro de parâmetro da atualização de notificação
corrigido após o relato do usuário; as asserções passaram a exigir o rótulo real.

Backup final: ~/.local/state/control-center/backups/20261027-131153-eb60422a.

## Limites

Os roteiros não montaram o dispositivo criptografado físico nem alteraram
outros hardwares. Não foram validados Orca, Wayland ou sistemas de arquivos
adicionais. A revisão não garante ausência de falhas de drivers/serviços.
Nenhum pacote, serviço ou driver do sistema foi instalado ou atualizado.
