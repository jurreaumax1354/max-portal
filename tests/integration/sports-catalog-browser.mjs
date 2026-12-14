// Browser fixture for the actual catalog and simulation components. No real API calls.
import { build } from "esbuild";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

if (process.argv[2] === "serve") {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
        import {BrowserRouter,Routes,Route} from 'react-router-dom';
        import GameCenter from './apps/pages/src/pages/sports/GameCenter';
        import SimulationStudio from './apps/pages/src/pages/sports/SimulationStudio';
        window.fetch=async(input,options)=>{
          if(options?.method==='POST'){window.posts++;window.last=JSON.parse(options.body);return Response.json({});}
          const path=new URL(input,location.origin).pathname;
          const game={id:'nfl one+two',leagueId:'league_nfl',homeTeamId:'h',awayTeamId:'a',gameDate:'2099-01-01T00:00:00.000Z',status:'scheduled',homeScore:null,awayScore:null};
          if(path.endsWith('/players')){
            const q=new URL(input,location.origin).searchParams;
            return Response.json({players:[{id:'one',teamId:q.get('teamId'),leagueId:q.get('leagueId'),fullName:'Fixture '+q.get('teamId')},{id:'other',teamId:'other',leagueId:'league_nfl',fullName:'Wrong roster'}]});
          }
          const payload=path.endsWith('/games')?{games:[game]}:path.endsWith('/teams')?{teams:[{id:'h',city:'Home',name:'Team'},{id:'a',city:'Away',name:'Team'}]}:{simulations:[]};
          return Response.json(payload);
        }; window.posts=0;
        createRoot(document.getElementById('root')).render(<BrowserRouter><Routes>
          <Route path='/portal/domains/max-sports/suite/games' element={<GameCenter/>}/>
          <Route path='/portal/domains/max-sports/suite/simulations' element={<SimulationStudio/>}/>
        </Routes></BrowserRouter>);`,
    },
    outfile: "/tmp/wp022-catalog.js",
    bundle: true,
    write: false,
    platform: "browser",
    jsx: "automatic",
    define: {
      "import.meta.env.VITE_API_URL": '""',
      "process.env.NODE_ENV": '"production"',
    },
  });
  const js =
    result.outputFiles.find((f) => f.path.endsWith(".js")) ??
    result.outputFiles[0];
  createServer((req, res) => {
    if (req.url === "/app.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(js.contents);
    } else {
      res.setHeader("Content-Type", "text/html");
      res.end(
        '<!doctype html><title>Synthetic catalog fixture</title><div id="root"></div><script src="/app.js"></script>',
      );
    }
  }).listen(4182, "127.0.0.1");
} else {
  const run = (...args) =>
    execFileSync("coderabbit-agent-browser", args, { encoding: "utf8" }).trim();
  const ev = (source) => JSON.parse(run("eval", source));
  run("open", "http://localhost:4182/portal/domains/max-sports/suite/games");
  run(
    "wait",
    "--fn",
    "document.body.innerText.includes('Away Team at Home Team')",
  );
  run("find", "role", "button", "click", "--name", "Team rosters");
  run("wait", "--fn", "document.body.innerText.includes('Fixture a') && document.body.innerText.includes('Fixture h')");
  assert(!ev("document.body.innerText.includes('Wrong roster')"));
  run(
    "find",
    "role",
    "link",
    "click",
    "--name",
    "Simulate Away Team at Home Team",
    "--exact",
  );
  run(
    "wait",
    "--fn",
    "document.querySelector('#sports-simulation-game')?.value === 'nfl one+two'",
  );
  assert.equal(ev("window.posts"), 0, "navigation must not start a simulation");
  assert.equal(
    ev("new URL(location.href).searchParams.get('game')"),
    "nfl one+two",
  );
  run("fill", "#sports-simulation-seed", "0");
  run("click", "button.primary");
  assert.deepEqual(ev("window.last"), {gameId:"nfl one+two",runs:10000,seed:0});
  run(
    "open",
    "http://localhost:4182/portal/domains/max-sports/suite/simulations?game=unknown",
  );
  run(
    "wait",
    "--fn",
    "document.body.innerText.includes('unavailable in the current NFL/NBA catalog')",
  );
  assert.equal(
    ev("document.querySelector('#sports-simulation-game').value"),
    "",
  );
  assert.equal(ev("document.querySelector('button.primary').disabled"), true);
  console.log(
    "Catalog navigation and unavailable game: passed (synthetic fixture)",
  );
}
