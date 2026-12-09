const configuredSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://jot.komra.in";

export const siteUrl = new URL(configuredSiteUrl).origin;
