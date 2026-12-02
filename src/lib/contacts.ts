export function getContactEmails() {
  return {
    information: process.env.RACCOON_INFO_EMAIL || "info@raccoon.com",
    service: process.env.RACCOON_SERVICE_EMAIL || "service@raccoon.com",
    support: process.env.RACCOON_SUPPORT_EMAIL || "support@raccoon.com",
  };
}
