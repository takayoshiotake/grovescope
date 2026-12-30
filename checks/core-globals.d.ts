// Shared by Node and the browser. Keep the core independent of DOM and storage APIs.
declare const crypto: { randomUUID(): string }
