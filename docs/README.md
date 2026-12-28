# Documentação

| Documento | Conteúdo |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Contratos de orquestração, organização do código, múltiplas instâncias, build, estados e apresentação (em inglês). |
| [TESTING.md](TESTING.md) | Roteiro de testes por versão e o teste manual no Cinnamon. |
| [VALIDATION.md](VALIDATION.md) | Registro das validações reais (instalação, capturas, medições) por versão. |
| [API-SOURCES.md](API-SOURCES.md) | Fontes primárias das APIs consultadas (Cinnamon, Muffin, NetworkManager, BlueZ…). |
| [CHANGELOG.md](CHANGELOG.md) | Histórico de mudanças, da versão mais recente para a mais antiga. |
| [audits/](audits/) | Relatórios de auditoria por tema (rede, mídia, notificações, desempenho…). |
| [history/](history/) | Arquivo histórico, como as notas de versão do antigo README. |

As evidências citadas pelos relatórios (capturas, logs e roteiros de medição)
ficam em `verification/`, uma pasta por versão, só na máquina de desenvolvimento (fora do Git).

Convenções:

- Uma mudança de comportamento entra no CHANGELOG; uma validação real, no VALIDATION.
- Auditorias novas vão em `audits/` com um nome em MAIÚSCULAS-COM-HIFENS.
- Relatórios antigos citam caminhos de arquivo da época (por exemplo,
  `src/ui/widgets.ts`, ou `tests/` antes da divisão por área); eles não são atualizados
  depois das refatorações.
