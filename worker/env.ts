// Bindings and secrets for the Worker. Secrets are set with `npx wrangler secret put <NAME>`, never in code.
export interface Env {
  ASSETS: Fetcher;
  BROWSER?: Fetcher;
  CONCEPTS?: KVNamespace;
  NEXUS_SUPABASE_URL?: string;
  NEXUS_PUBLISHABLE_KEY?: string;
  NEXUS_INTAKE_SECRET?: string;
  APPS_SCRIPT_LEAD_URL?: string;
  LEAD_FORWARD_SECRET?: string;
  ZAPIER_LEAD_WEBHOOK_URL?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
}
