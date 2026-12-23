import { loadCatalogue } from './catalogue.mjs';

process.stdout.write(JSON.stringify(loadCatalogue(process.argv[2]), null, 2) + '\n');
