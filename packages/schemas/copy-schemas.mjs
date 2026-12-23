// SPDX-License-Identifier: Apache-2.0
// Copies ../../schemas/<module>/<version>/schema.json into this package before packing.
import { cpSync, readdirSync } from "node:fs";
const src = new URL("../../schemas/", import.meta.url);
for (const module of readdirSync(src)) {
  cpSync(new URL(`${module}/`, src), new URL(`./${module}/`, import.meta.url), { recursive: true });
}
