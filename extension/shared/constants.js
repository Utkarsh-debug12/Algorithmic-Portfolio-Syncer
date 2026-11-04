export const MESSAGE_TYPES = {
  SUBMISSION_ACCEPTED: "APS_SUBMISSION_ACCEPTED",
  PING: "APS_PING",
  GET_STATUS: "APS_GET_STATUS",
  RETRY: "APS_RETRY",
  TOGGLE_PAUSE: "APS_TOGGLE_PAUSE",
};

export const DEFAULT_CONFIG = {
  SERVER_URL: "http://127.0.0.1:4310",
  SHARED_SECRET: "dev-secret-change-me",
  SYNC_MODE: "auto", // "auto" | "direct" | "local"
  GITHUB_BRANCH: "main",
};

export const STORAGE_KEYS = {
  SERVER_URL: "aps_server_url",
  SHARED_SECRET: "aps_shared_secret",
  PAUSED: "aps_paused",
  LAST_SYNCS: "aps_last_syncs",
  SYNC_MODE: "aps_sync_mode",
  GITHUB_TOKEN: "aps_github_token",
  GITHUB_OWNER: "aps_github_owner",
  GITHUB_REPO: "aps_github_repo",
  GITHUB_BRANCH: "aps_github_branch",
  UPDATE_EXISTING: "aps_update_existing",
};

export const BADGE_COLORS = {
  OK: "#10b981", // green
  DUP: "#3b82f6", // blue
  MUTED: "#6b7280", // gray
  ERROR: "#ef4444", // red
};
