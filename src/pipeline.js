// Fluxo completo: pergunta -> prompt -> LLM -> SQL -> validação -> execução -> relatório
import { montarPrompt, montarPromptCorrecao, extrairSQL } from './prompt.js';
import { validarSQL } from './validador.js';
import { executar } from './executor.js';
import { gerarRelatorioHTML } from './relatorio.js';
import { config } from './config.js';

export async function responderPergunta(pergunta, { schema, llm, usarCuradoria = true, respostaManual, gerarHTML = true, versao = config.versaoPrompt } = {}) {
  const tempos = {};
  const resultado = { pergunta, etapa: 'inicio', ok: false };

  if (!pergunta || !pergunta.trim()) return { ...resultado, etapa: 'pergunta', motivo: 'Digite uma pergunta.' };
  if (pergunta.length > 500) return { ...resultado, etapa: 'pergunta', motivo: 'A pergunta pode ter no máximo 500 caracteres.' };

  // 1. Geração do SQL
  let t = performance.now();
  const prompt = montarPrompt(pergunta, schema, { usarCuradoria, versao });
  let resposta;
  try {
    resposta = await llm.gerar(prompt, { respostaManual });
  } catch (e) {
    return { ...resultado, etapa: 'llm', motivo: `Não foi possível falar com o modelo de linguagem: ${e.message}` };
  }
  tempos.llmMs = performance.now() - t;
  let sqlGerado = extrairSQL(resposta);
  resultado.sqlGerado = sqlGerado;
  resultado.respostaBruta = resposta;
  resultado.correcoes = 0;
  if (!sqlGerado) return { ...resultado, tempos, etapa: 'llm', motivo: 'Não consegui transformar essa pergunta em uma consulta com os dados disponíveis.' };

  // 2 e 3. Validação e execução. Na versão 2, se a consulta for recusada pela validação ou der
  // erro no banco, o motivo é devolvido ao modelo uma vez para que ele corrija (autocorreção).
  // A consulta corrigida passa de novo por todas as barreiras.
  for (let tentativa = 0; ; tentativa++) {
    t = performance.now();
    const val = validarSQL(sqlGerado, schema, { linhasMaximas: config.limites.linhasMaximas });
    tempos.validacaoMs = (tempos.validacaoMs ?? 0) + (performance.now() - t);
    let falha = null;
    let exec = null;
    if (!val.ok) falha = { etapa: 'validacao', motivo: val.motivo };
    else {
      resultado.sql = val.sql;
      exec = await executar(val.sql);
      tempos.execucaoMs = (tempos.execucaoMs ?? 0) + exec.ms;
      if (!exec.ok) falha = { etapa: 'execucao', motivo: `A consulta gerada deu erro no banco: ${exec.erro}` };
    }
    if (!falha) {
      resultado.campos = exec.campos;
      resultado.linhas = exec.linhas;
      break;
    }
    if (versao < 2 || tentativa >= 1) return { ...resultado, tempos, ...falha };
    t = performance.now();
    try {
      resposta = await llm.gerar(montarPromptCorrecao(prompt, sqlGerado, falha.motivo), { respostaManual });
    } catch (e) {
      return { ...resultado, tempos, ...falha };
    }
    tempos.llmMs += performance.now() - t;
    const corrigido = extrairSQL(resposta);
    resultado.correcoes++;
    if (!corrigido) return { ...resultado, tempos, ...falha };
    sqlGerado = corrigido;
    resultado.sqlCorrigido = corrigido;
  }

  // 4. Relatório
  if (gerarHTML) {
    t = performance.now();
    resultado.html = gerarRelatorioHTML({ pergunta, sql: resultado.sql, campos: resultado.campos, linhas: resultado.linhas });
    tempos.relatorioMs = performance.now() - t;
  }
  return { ...resultado, tempos, etapa: 'concluido', ok: true };
}
