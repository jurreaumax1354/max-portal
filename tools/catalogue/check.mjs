import { loadCatalogue } from './catalogue.mjs';

const catalogue = loadCatalogue(process.argv[2]);
console.log(`Validated ${catalogue.records.length} records in ${Object.keys(catalogue.modules).length} modules and indexed ${catalogue.artifacts.length} tracked paths at ${catalogue.baseline}.`);
