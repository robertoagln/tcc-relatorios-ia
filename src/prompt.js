// Montagem do prompt enviado ao LLM: instruções, schema curado, sinônimos,
// regras de negócio, exemplos (few-shot) e a pergunta do usuário.
import { schemaParaTexto } from './schema.js';

// versao 1: prompt usado na primeira avaliação. versao 2: acrescenta as regras 7 a 10 e o exemplo
// de ranking por grupo (ajustes feitos a partir dos erros da versão 1, seção 5.5 do TC).
export function montarPrompt(pergunta, schema, { usarCuradoria = true, versao = 2 } = {}) {
  const instrucoes = [
    'Você converte perguntas de um lojista de e-commerce em uma consulta SQL para PostgreSQL.',
    'Regras obrigatórias:',
    '1. Gere apenas UMA consulta SELECT (pode usar WITH). Nunca gere INSERT, UPDATE, DELETE, DROP, ALTER, CREATE ou qualquer outro comando.',
    '2. Use somente as tabelas e colunas listadas no schema abaixo.',
    '3. Referencie as colunas sempre com o nome completo da tabela (ex.: orders.order_id), sem apelidos de tabela.',
    '4. Dê nomes de coluna claros no resultado com AS, sem acento, cedilha ou espaço (ex.: Faturamento, Dias_Entrega).',
    '5. Se a pergunta não puder ser respondida com esses dados, responda apenas: SEM_RESPOSTA.',
    '6. Responda somente com o SQL dentro de um bloco ```sql, sem explicações.',
  ];
  if (versao >= 2) {
    instrucoes.push(
      '7. Só use LIMIT quando a pergunta pedir uma quantidade (por exemplo, "os 10 maiores"). Quando a pergunta compara grupos, mostre todos os grupos.',
      '8. Use somente sintaxe do PostgreSQL. Não use QUALIFY, TOP, IFNULL ou funções de outros bancos.',
      '9. Retorne só as colunas necessárias para responder à pergunta, sem colunas extras.',
      '10. Mostre os valores como estão no banco (por exemplo, o nome da categoria em products.product_category_name), sem traduzir.',
    );
  }

  const blocos = [instrucoes.join('\n'), '', `Banco: ${schema.banco}`, '', 'Schema:'];

  if (usarCuradoria) {
    blocos.push(schemaParaTexto(schema));
    blocos.push('', 'Termos usados pelo lojista e o que significam no banco:');
    for (const [termos, significado] of Object.entries(schema.sinonimos)) blocos.push(`  - ${termos}: ${significado}`);
    blocos.push('', 'Regras de negócio:');
    for (const r of schema.regras_de_negocio) blocos.push(`  - ${r}`);
    blocos.push('', 'Exemplos:');
    for (const ex of schema.exemplos.filter((e) => (e.versao ?? 1) <= versao)) blocos.push(`Pergunta: ${ex.pergunta}\n\`\`\`sql\n${ex.sql}\n\`\`\``);
  } else {
    // Versão sem curadoria (linha de base): só nomes de tabelas e colunas
    for (const [nome, info] of Object.entries(schema.tabelas)) blocos.push(`${nome}(${Object.keys(info.colunas).join(', ')})`);
  }

  blocos.push('', `Pergunta: ${pergunta}`);
  return blocos.join('\n');
}

// Extrai o SQL da resposta do modelo (bloco ```sql ou o texto a partir do SELECT/WITH)
export function extrairSQL(resposta) {
  if (!resposta) return null;
  const texto = String(resposta).trim();
  if (/^SEM_RESPOSTA\b/i.test(texto)) return null;
  const bloco = texto.match(/```(?:sql)?\s*([\s\S]*?)```/i);
  // Se veio um bloco de código, ele vai inteiro para a validação (mesmo que não seja SELECT),
  // para que a recusa fique registrada com o motivo certo
  if (bloco) return bloco[1].trim().replace(/;\s*$/, '').trim() || null;
  let sql = texto;
  const inicio = sql.search(/\b(SELECT|WITH)\b/i);
  if (inicio < 0) return null;
  sql = sql.slice(inicio).trim();
  return sql.replace(/;\s*$/, '').trim();
}

// Pedido de correção (versão 2): devolve ao modelo a consulta recusada e o motivo, uma única vez
export function montarPromptCorrecao(promptOriginal, sqlAnterior, motivo) {
  return `${promptOriginal}\n\nA consulta abaixo foi gerada para esta pergunta, mas foi recusada.\nMotivo: ${motivo}\n\`\`\`sql\n${sqlAnterior}\n\`\`\`\nCorrija a consulta seguindo as regras e responda só com o SQL corrigido.`;
}
