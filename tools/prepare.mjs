import { cp } from 'node:fs/promises'
await cp('node_modules/@0x62/jsbsim-wasm/dist/wasm', 'public/runtime', { recursive: true })
