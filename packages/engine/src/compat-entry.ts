/* Entry of the video/ IIFE bundle. Mirrors v0's choice of global so tests can pass a namespace as `window`. */
import { install } from "./compat.js";

install(typeof window !== "undefined" ? window : globalThis);
