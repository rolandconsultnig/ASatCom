/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_SHOW_DEMO_ACCOUNTS?: string;
  readonly VITE_ALLOW_SELF_REGISTER?: string;
  readonly VITE_SESSION_TTL_HOURS?: string;
  readonly VITE_MIN_PASSWORD_LENGTH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
