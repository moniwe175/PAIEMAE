export const prefix = 'evelyn:consentimento-local:';

export function historico(patientId) {
  return Object.keys(localStorage)
    .filter(key => key.startsWith(prefix))
    .map(key => JSON.parse(localStorage.getItem(key)))
    .filter(item => item && String(item.patientId ?? '') === String(patientId ?? ''))
    .sort((a, b) => b.data.localeCompare(a.data));
}
