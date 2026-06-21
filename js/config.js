/* ============================================================================
 * BRAZA · Configuração
 * ----------------------------------------------------------------------------
 * Você pode preencher SUPABASE_URL e SUPABASE_ANON_KEY abaixo (recomendado para
 * deploy fixo no GitHub Pages). Se deixar em branco, o app pede as chaves na
 * primeira abertura e guarda no aparelho (localStorage).
 *
 * Onde achar: painel do Supabase > Project Settings > API
 *   - URL = "Project URL"
 *   - ANON KEY = "anon public" (ou "publishable key")
 * A anon key é segura para ficar no frontend porque o RLS protege os dados.
 * ========================================================================= */
window.BRAZA_CONFIG = {
  SUPABASE_URL: '',       // ex.: 'https://abcde.supabase.co'
  SUPABASE_ANON_KEY: '',  // ex.: 'eyJhbGciOi...'

  // Modelo da IA usado para ideias de promoção/marketing.
  AI_MODEL: 'claude-sonnet-4-6',
  AI_ENDPOINT: 'https://api.anthropic.com/v1/messages',

  // Limite de CMV considerado saudável (%). Pode ser alterado nas Configurações.
  CMV_LIMITE_PADRAO: 35
};
