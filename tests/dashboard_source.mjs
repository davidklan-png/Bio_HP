import { readFileSync } from 'node:fs';

// Source contracts span the controller and the modules it imports.
export const dashboardSource = ['fungi/data', 'fungi/display',
  'fungi/map', 'fungi/search', 'fungi/routing', 'fungi-dashboard']
  .map(name => readFileSync(new URL('../assets/js/' + name + '.js', import.meta.url), 'utf8'))
  .join('\n');
