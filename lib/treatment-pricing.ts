/** Keep package notation consistent between the public treatment page and chatbot. */
export function parseTreatmentPackage(value: string) {
  const divider = value.match(/^(.+?)\s+[—–]\s+([\s\S]+)$/);
  const colon = divider ? null : value.match(/^([^:]+):\s*([\s\S]+)$/);
  const match = divider ?? colon;
  const name = match?.[1]?.trim().replace(/\s+package$/i, "") ?? "";
  const amount = match?.[2]?.trim() ?? value;
  return {
    label: name ? /^\d+\+\d+$/.test(name) ? `${name} Package` : /session/i.test(name) ? name : `${name} Package` : "Package offer",
    chatLabel: name ? `Package ${name}` : "Package",
    amount,
  };
}
