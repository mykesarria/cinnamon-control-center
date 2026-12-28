# Data, hora e cabeçalho — alpha.110

Data: 2026-10-27. Cinnamon 6.6.9/X11. Instalada.

- Cabeçalho ordenado como notificações | bateria, quando disponível | ajustes.
- Data e hora completas no rodapé de cada aviso, alinhadas à direita e separadas
  do X. A ação Abrir, quando anunciada pelo backend, permanece à esquerda.
- Formatação acompanha a localidade da sessão; não altera fuso ou relógio do sistema.
- Tema, leitura passiva, capacidades e histórico preservados. Sem novas mensagens
  de tradução: data e hora usam a formatação nativa da sessão.

Validação: npm run check, com 60 arquivos JS aprovados e 71 testes Python
executados (três skips). Conferência visual nativa em 320 e 430 px, com e sem
abertura disponível, datas diferentes e bateria ausente. Datas completas sem
reticências, ordem do cabeçalho correta e histórico real preservado. Dezenove
arquivos instalados conferidos por hash; preferências byte a byte idênticas,
painel e dispositivos preservados. Sem novos erros JS/críticos no log da rodada.

[Com bateria](../../verification/alpha110/home.png) ·
[Sem bateria](../../verification/alpha110/no-battery.png) ·
[Data/hora em largura reduzida](../../verification/alpha110/width-320.png).

Evidências em verification/alpha110/: check.log, native-layout.json,
final-state.json e final-session.log. Backup: ~/.local/state/control-center/backups/20261027-183930-0b235cda.

Orca e Wayland não foram validados nesta alteração.
