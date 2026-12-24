// Global env vars required by all API routes
process.env.NEXT_PUBLIC_SUPABASE_URL     = "https://test.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY    = "test-service-role-key";
// The Resend client throws at construction without a key, so anything importing a
// module that transitively pulls in src/lib/email/client.ts needs this set.
process.env.RESEND_API_KEY               = "re_test_mock";
