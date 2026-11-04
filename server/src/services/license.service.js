import { config as appConfig } from "../config.js";

const LICENSE_KEY_REGEX = /^APS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function isValidLicenseFormat(key) {
  if (!key || typeof key !== "string") {
    return false;
  }
  return LICENSE_KEY_REGEX.test(key.trim());
}

export function isPremiumActive(cfg = appConfig) {
  if (!cfg.PREMIUM_ENABLED) {
    return false;
  }
  return isValidLicenseFormat(cfg.LICENSE_KEY);
}
