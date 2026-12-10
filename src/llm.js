// Provedores de LLM acessados por API. O sistema não depende de um modelo específico:
// basta configurar LLM_PROVIDER, LLM_MODEL e LLM_API_KEY.
//   gemini    -> Google Gemini (tem camada gratuita)
//   openai    -> qualquer API compatível com OpenAI (OpenAI, Groq, OpenRouter, Ollama local em /v1)
//   anthropic -> Claude
//   manual    -> usado em testes: devolve um SQL fornecido pelo próprio teste

const PADROES = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5',
};

// Tenta de novo quando o provedor recusa por limite de requisições (429) ou instabilidade (500/503),
// comum na camada gratuita. Espera o tempo pedido pelo provedor ou 10 s, 20 s, 40 s...
async function postJSON(url, corpo, cabecalhos = {}, tentativas = Number(process.env.LLM_TENTATIVAS || 6)) {
  for (let i = 1; ; i++) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...cabecalhos },
      body: JSON.stringify(corpo),
    });
    const texto = await resp.text();
    if (resp.ok) return JSON.parse(texto);
    const temporario = [429, 500, 503].includes(resp.status);
    if (!temporario || i >= tentativas) throw new Error(`Erro ${resp.status} do provedor de LLM: ${texto.slice(0, 300)}`);
    const pedido = Number(resp.headers.get('retry-after'));
    const esperaMs = Number.isFinite(pedido) && pedido > 0 ? pedido * 1000 : Math.min(60000, 10000 * 2 ** (i - 1));
    console.log(`  provedor respondeu ${resp.status}, tentando de novo em ${Math.round(esperaMs / 1000)} s...`);
    await new Promise((ok) => setTimeout(ok, esperaMs));
  }
}

export function criarLLM({ provedor, modelo, chave, urlBase, temperatura = 0 }) {
  const nomeModelo = modelo || PADROES[provedor];

  if (provedor === 'manual') {
    return { nome: 'manual', gerar: async (_prompt, extra = {}) => extra.respostaManual ?? '' };
  }
  if (!chave && provedor !== 'openai') {
    throw new Error('Defina LLM_API_KEY com a chave do provedor de LLM.');
  }

  if (provedor === 'gemini') {
    return {
      nome: `gemini/${nomeModelo}`,
      gerar: async (prompt) => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${nomeModelo}:generateContent?key=${encodeURIComponent(chave)}`;
        const r = await postJSON(url, {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: temperatura },
        });
        return r.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
      },
    };
  }

  if (provedor === 'openai') {
    const base = (urlBase || 'https://api.openai.com/v1').replace(/\/$/, '');
    return {
      nome: `openai/${nomeModelo}`,
      gerar: async (prompt) => {
        const r = await postJSON(`${base}/chat/completions`, {
          model: nomeModelo,
          temperature: temperatura,
          messages: [{ role: 'user', content: prompt }],
        }, chave ? { authorization: `Bearer ${chave}` } : {});
        return r.choices?.[0]?.message?.content ?? '';
      },
    };
  }

  if (provedor === 'anthropic') {
    return {
      nome: `anthropic/${nomeModelo}`,
      gerar: async (prompt) => {
        const r = await postJSON('https://api.anthropic.com/v1/messages', {
          model: nomeModelo,
          max_tokens: 1024,
          temperature: temperatura,
          messages: [{ role: 'user', content: prompt }],
        }, { 'x-api-key': chave, 'anthropic-version': '2023-06-01' });
        return r.content?.map((c) => c.text ?? '').join('') ?? '';
      },
    };
  }

  throw new Error(`Provedor de LLM desconhecido: ${provedor}`);
}
