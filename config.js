// Public settings for the app. Everything here is safe to publish:
// the Supabase anon key is designed to be public; row-level security protects each player's data.
// Leave supabaseUrl empty to run without cloud backup (data stays on the phone only).
window.APP_CONFIG = {
  supabaseUrl: 'https://qmefcyupahjischclaji.supabase.co',
  supabaseAnonKey: 'sb_publishable_pytqLo9trbPTW1u0Uw6Iaw_ShDoJKBx', // publishable key (public by design)
  exerciseDbBase: 'https://oss.exercisedb.dev/api/v1',
};
