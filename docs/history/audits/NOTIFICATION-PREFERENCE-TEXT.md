# Configuração e texto das notificações — alpha.111

Implementação e instalação: 2026-10-27. Revisão das evidências: 2026-10-28.

Atualização em 2026-10-30: a [validação da alpha.112](NOTIFICATION-PANEL.md)
inclui captura visível e inspeção desta página em 430 px. A abertura funcionou
nessa rodada; a causa da falha anterior não foi isolada. Os limites abaixo
registram a situação original da alpha.111, preservada para rastreabilidade.

A opção **Mais controles → Controles adicionais → Central de notificações**
vem ativada. Desativá-la oculta o sino e o histórico desta instância. Não altera
o Não perturbe, os avisos do sistema ou as configurações de outros applets.
A integração com o histórico nativo é compartilhada pelas instâncias habilitadas;
a última desativação libera seus sinais e cancela suas ações adiadas.
A reativação recupera os avisos ainda existentes no cache da sessão e no
applet nativo, quando presente. Sem outro consumidor ativo, não há garantia
de recuperar mensagens recebidas enquanto a integração estava desativada.
Conteúdo não é gravado no disco pela central.

O aviso passa a apresentar título em destaque, mensagem com maior legibilidade
e aplicativo no lado esquerdo do rodapé, oposto à data/hora. Isso aproveita a
linha antes ocupada apenas pelo relógio. Textos continuam passivos; Abrir e
ações específicas aparecem somente quando anunciados pelo Cinnamon. Título
limitado a duas linhas e mensagem a quatro; o rodapé pode empilhar em largura
insuficiente. A ordem notificações | bateria disponível | ajustes é preservada.

## Verificações concluídas

- `npm run check`: 60 arquivos JS aprovados; 71 testes Python executados,
  68 aprovados e três ignorados. Vinte e quatro cenários de notificações,
  incluindo quatro novos casos de configuração e encerramento da integração.
- Alteração real da preferência pelo mecanismo externo do Cinnamon: desativar
  ocultou o sino e liberou um consumidor nativo; reativar restaurou ambos.
  Avisos existentes e Não perturbe preservados. Preferência restaurada ao final.
- Instalação da alpha.111: 19 arquivos conferidos por hash e nenhuma alteração
  inesperada nos valores anteriores das preferências, painel ou dispositivos.
  O JSON de preferências mudou para receber a nova chave e seu padrão.
- Traduções da configuração em en/pt_BR/pt/es, usando o fallback português
  existente; 60 valores dos catálogos instalados conferidos. Nenhuma dependência
  ou pacote do sistema instalado.

Backup: `~/.local/state/control-center/backups/20261027-190240-84daac29`.
Evidências: `verification/alpha111/check.log`, `final-install.json`,
`native-layout.json` e `validation-status.json`.

## Validação visual pendente

As imagens `width-320.png`, `width-430.png`, `large-text.png` e `disabled.png`
mostram apenas o fundo da área de trabalho. O primeiro roteiro reportou sucesso
porque avaliava geometria sem exigir menu mapeado/grab ativo. O resultado visual
foi invalidado; os arquivos originais foram preservados para rastreabilidade.
O roteiro agora exige menu visível antes/depois da captura e usa uma pasta nova
em cada tentativa. Esta correção do roteiro teve apenas verificação local de
sintaxe; a nova execução na sessão permanece pendente.

O usuário informou que a sessão estava desbloqueada, confirmado pela API
`ScreenSaver.GetActive → false`. O log da rodada contém `begin_modal failed`;
a causa ainda não foi determinada. A inspeção seguinte de foco/mapeamento
não foi executada: a revisão automática de permissões ficou sem créditos.
Isso não constitui uma avaliação de que a consulta seja insegura.

Não afirmar aprovação visual, validação de fonte ampliada ou ausência de
falhas de abertura nesta rodada. Orca, Wayland e outros hardwares não testados.
