// Requests every dataset of every location once, so the next run starts with a warm cache.
import { warmUp } from "./lib.js";

export const options = { vus: 1, iterations: 1 };

export default function () {
  warmUp();
}
