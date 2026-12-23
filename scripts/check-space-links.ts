import { checkSpaceLinks } from "../runtime/topology/space-links.js";

const report = checkSpaceLinks();
console.log(JSON.stringify(report, null, 2));
if (report.unresolved.length) process.exitCode = 2;
