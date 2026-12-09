// Browser stand-in for node:crypto (only randomUUID is used by src/templates.ts).
export const randomUUID = (): string => globalThis.crypto.randomUUID();
