export function loadConfig(env = process.env) {
  const origins = (env.FRONTEND_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isProduction = env.NODE_ENV === 'production' || Boolean(env.VERCEL);

  return {
    port: Number(env.PORT || 4000),
    isProduction,
    allowDevNoAuth: !isProduction && env.ALLOW_DEV_NO_AUTH === 'true',
    frontendOrigins: origins,
    databaseUrl: env.DATABASE_URL || '',
    directUrl: env.DIRECT_URL || '',
    supabaseUrl: env.SUPABASE_URL || '',
    supabaseServiceKey: env.SUPABASE_SERVICE_ROLE_KEY || '',
    voicebotApiKey: env.VOICEBOT_API_KEY || '',
    botnoiBaseUrl: env.BOTNOI_API_BASE_URL || 'https://backend-voicebot-stg.botnoigroup.com',
    botnoiApiKey: env.BOTNOI_API_KEY || '',
    botnoiTenantId: env.BOTNOI_TENANT_ID || '',
    botnoiAgentId: env.BOTNOI_AGENT_ID || '',
    botnoiOutboundPath: env.BOTNOI_OUTBOUND_PATH === 'pbx' ? 'pbx' : 'pstn',
    botnoiWebhookSecret: env.BOTNOI_WEBHOOK_SECRET || '',
    publicBackendUrl: (env.PUBLIC_BACKEND_URL || '').replace(/\/$/, ''),
    companyWebhookUrl: env.COMPANY_WEBHOOK_URL || '',
    companyWebhookSecret: env.COMPANY_WEBHOOK_SECRET || '',
    pdpaRetentionDays: Number(env.PDPA_RETENTION_DAYS || 90),
    dataResidencyRegion: env.DATA_RESIDENCY_REGION || 'Thailand (Bangkok)',
  };
}
