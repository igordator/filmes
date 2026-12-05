// Configuração pública da app. Estes dois valores são públicos por natureza
// (a segurança está nas regras da base de dados, não em esconder isto).
// NUNCA ponhas aqui a "secret key", a "service_role", nem as chaves da TMDB/Brevo.
window.FILMES_CONFIG = Object.freeze({
  SUPABASE_URL: 'https://klihqyphwbhtbyzbzynj.supabase.co',
  SUPABASE_KEY: 'sb_publishable_A_rEVHeAp0SMqUdkZvkSKQ_Zr-LQZQZ',
});
