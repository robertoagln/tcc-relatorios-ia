# Relatórios em linguagem natural com IA (text-to-SQL)

Protótipo do Trabalho de Conclusão **"Sistema de Geração Automática de Relatórios em HTML e JavaScript com Uso de Inteligência Artificial"**, do curso de Ciência da Computação da UNISC.

Autor: Roberto Araujo Giuliani. Orientador: Prof. Me. Rafael Peiter.

O sistema recebe uma pergunta em português (por exemplo, "Qual foi o faturamento de cada mês de 2018?"), usa um modelo de linguagem para gerar a consulta SQL, valida a consulta, executa no banco (PostgreSQL com a base pública da Olist) e devolve um relatório em HTML, CSS e JavaScript com indicador, gráfico e tabela.

![Interface do sistema](docs/capturas/interface_ajuda.png)

## Como funciona

1. **Montagem do prompt** (`src/prompt.js`): a pergunta vai junto com a curadoria do schema (`curadoria/schema_curado.json`): descrição das tabelas e colunas em português, sinônimos do lojista, regras de negócio e exemplos.
2. **LLM** (`src/llm.js`): gera o SQL. Provedores: Google Gemini (usado na avaliação), OpenAI e compatíveis, e Anthropic.
3. **Validação** (`src/validador.js`): analisa a árvore sintática da consulta (node-sql-parser) e só aceita um SELECT sobre as tabelas, colunas e funções permitidas.
4. **Execução** (`src/executor.js`): usuário somente leitura, transação `BEGIN READ ONLY` e tempo máximo de 5 s.
5. **Relatório** (`src/relatorio.js`): escolhe indicador, gráfico de linha, de barras ou só tabela conforme o formato do resultado e gera uma página única que funciona sem internet.

## Estrutura

| Pasta / arquivo | O que tem |
|---|---|
| `db/` | Criação do banco, importação dos CSVs, índices e usuário somente leitura |
| `curadoria/` | `schema_curado.json` (usado no prompt) e `nomes_exibicao.json` (nomes legíveis no relatório) |
| `src/` | Código do sistema |
| `public/index.html` | Interface web |
| `test/` | 78 testes automatizados |
| `avaliacao/` | Perguntas de negócio com as consultas de referência, scripts de avaliação e resultados |
| `docs/Triagem_PRISMA.xlsx` | Planilha da seleção dos estudos pelo método PRISMA (seção 3.3 do TC) |
| `docs/capturas/` | Capturas de tela |

## Como rodar

1. Instalar Node.js (versão 22 ou mais nova) e PostgreSQL 16.
2. Baixar a base em https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce e descompactar os CSVs numa pasta.
3. Criar o banco (como administrador do PostgreSQL). Antes, troque a senha do usuário `relatorios_leitura` no arquivo `db/03_indices_e_usuario.sql`:
   ```
   psql -f db/01_schema.sql
   ./db/02_import.sh /pasta/dos/csv
   psql -f db/03_indices_e_usuario.sql
   ```
4. Instalar as dependências: `npm install`
5. Copiar `env_exemplo.txt` para `.env` e preencher a senha do banco e a chave do LLM. O `.env` nunca deve ser enviado ao repositório (já está no `.gitignore`).
6. Subir com `npm start` e abrir http://localhost:3000. No Windows, `ABRIR_SISTEMA.bat` faz isso e abre o navegador.

## Testes e avaliação

```
npm test                                                   # 78 testes
node avaliacao/avaliar.js --gabarito                       # confere o script de avaliação (tem que dar 100%)
node avaliacao/avaliar.js --repeticoes 3                   # acurácia com o LLM configurado no .env
node avaliacao/avaliar.js --sem-curadoria --repeticoes 3   # linha de base sem a curadoria
node avaliacao/avaliar.js --versao 2 --novas --repeticoes 3   # versão 2 nas 10 perguntas novas
node avaliacao/reavaliar.js avaliacao/resultados/<arquivo>.json  # recalcula sem chamar o LLM
node avaliacao/medir_tempos.js                             # tempos do banco e da validação
```

No Windows, os arquivos `.bat` da raiz rodam as mesmas etapas.

## Resultados (gemini-3.5-flash-lite, temperatura zero, 3 repetições)

| Configuração | Acurácia de execução |
|---|---|
| Sem curadoria do schema | 55,0% |
| Com curadoria do schema | 81,7% |
| Versão final, após revisão manual (30 perguntas) | 97,8% |

A diferença entre com e sem curadoria é estatisticamente significativa (teste de McNemar exato, p < 0,001). Os 37 casos de teste de consultas perigosas ou inválidas foram bloqueados. Os arquivos finais da avaliação são os terminados em `_recalculado.json` (com a correção do arredondamento descrita na seção 5.3 do TC), `_v2.json` e `_novas.json`, em `avaliacao/resultados/`.

## Licença

MIT. A base Olist é distribuída pela própria Olist no Kaggle, com a licença indicada lá, e não está incluída neste repositório.
