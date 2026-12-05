// Every text the app may say, for the recording tool (kit/tools/speech.mjs). A text that is not here is read by the phone's voice.
// lines(vars) is every line of data/lines.json; a line with {name} is said once per name given.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export default function phrases({ root, json, lines }) {
  // The example feature (delete with lab.js): the mascot names what a mix made.
  const results = existsSync(join(root, 'data/mixes.json')) ? json('data/mixes.json').results : [];
  const name = Object.fromEntries(['es', 'ca', 'en'].map((l) => [l, results.map((r) => r.name[l])]));
  return lines({ name });
}
