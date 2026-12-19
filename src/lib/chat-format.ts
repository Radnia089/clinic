export function chatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const zone = "Asia/Tehran";
  const day = date.toLocaleDateString("en-CA", { timeZone: zone });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: zone });
  if (day === today) {
    return new Intl.DateTimeFormat("fa-IR", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: zone,
    month: "short",
    day: "numeric",
  }).format(date);
}
