globalThis.window = globalThis; globalThis.document = { addEventListener() {}, visibilityState: 'visible' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true }); globalThis.addEventListener = () => {};
