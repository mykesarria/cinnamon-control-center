# Correções de legendas e interação — alpha.106

Data: 2026-10-26. Versão instalada no Cinnamon 6.6.9/X11.

## Mudanças

- Legendas de som, microfone e brilho usam reticências no final. O tooltip
  mantém o nome completo e o limite da tela.
- Seletores de áudio só permitem abrir a escolha quando há mais de um
  dispositivo anunciado pelo Cvc. Com um dispositivo, mostram legenda sem
  fundo de botão, chevron ou parada de Tab. O mesmo vale para brilho nativo
  sem controles externos, usando nome do monitor integrado ou “Tela”.
- Legendas passivas e seletores compartilham uma faixa de altura de 32 px.
  A alternância horizontal/vertical mantém o conteúdo no lugar e, quando um
  seletor perde suas escolhas, o foco por teclado passa ao slider correspondente.
- Após clique, o foco fica no contêiner da central. O próximo Tab começa no
  topo; a navegação por teclado mantém o foco visível, inclusive na paginação
  e no retorno das subpáginas. Eventos do contêiner externo do Cinnamon também
  são reconhecidos; a primeira tentativa real encontrou e corrigiu esse caso.
- Sem uma ação cabeada possível, o cartão Ethernet inteiro abre os detalhes,
  com resposta visual e sem tentar conectar. Quando a conexão é possível,
  volta a apresentar semântica de alternância. A seta continua abrindo detalhes.

O [código atual do GNOME Shell](https://github.com/GNOME/gnome-shell/blob/main/js/ui/status/network.js)
omite interfaces cabeadas no estado UNAVAILABLE do menu rápido.
O [NetworkManager](https://networkmanager.pages.freedesktop.org/NetworkManager/NetworkManager/NetworkManager.conf.html)
normalmente exige carrier para ativar Ethernet. A central conserva o acesso
às informações, sem oferecer uma tentativa de conexão impossível.

## Validação

- npm run check: 59 arquivos JS aprovados; 57 testes Python aprovados e três
  ignorados. Sete novos cenários em tests/device-interaction.test.cjs.
- 56 layouts aprovados: dez cenários × duas larguras (320/420) × dois temas,
  mais quatro cenários nas mesmas larguras/temas com fonte a 135%.
  Incluem dispositivos únicos, múltiplos, ausentes e DDC. Capturas originais
  inspecionadas; em conteúdo alto a rolagem vertical continua disponível.
- Mouse/Tab/Escape reais: 13 ciclos, primeiro Tab no cabeçalho, paginação nos
  dois sentidos sem foco preso e retorno por teclado. Dez critérios aprovados;
  nenhuma ação de serviço registrada durante esses testes.
- 17 arquivos/catálogos instalados conferidos, preferências byte a byte
  idênticas, painel/monitores preservados, tema/modelos/métodos/grabs restaurados
  e inibição temporária removida. Sem novos erros JS/críticos/modal.
- Instalação preservou os estados daquele momento. A conferência posterior
  detectou mudanças de Wi-Fi/conexões e mute de entrada durante a rodada;
  registradas em final-state-output.json, sem reversão forçada. Não se afirma
  igualdade de todos os estados ao fim do uso da sessão.

Evidências: verification/alpha106/check.log, final-output.json,
final-large-output.json, native-modal.json, final-install.json e
final-state-output.json. A falha inicial do primeiro Tab e a recusa de iniciar
uma captura com interface/serviço ocupado foram preservadas no mesmo diretório.
Backup final: ~/.local/state/control-center/backups/20261026-175300-2d798ed4.

## Limites

Orca, Wayland, HiDPI físico e outros equipamentos não testados. Ethernet sem
cabo foi exercitada por modelo; não desconectamos cabos nem alteramos rádio,
volume, mute ou brilho para validar os controles. Sem pacotes/dependências novos.
