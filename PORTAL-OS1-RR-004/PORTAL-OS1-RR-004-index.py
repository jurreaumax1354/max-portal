import csv,re,os,pathlib,http.client
P=pathlib.Path
out=P(os.environ['WORKSPACE_ROOT'])/'output'
src=P('apps/pages/src')
rows=list(csv.reader((out/'PORTAL-OS1-RR-002-WRITE-SOURCE-INDEX.tsv').open(),delimiter='\t'))[1:]
found={(str(p.relative_to(src)),str(i)) for p in src.rglob('*.ts*') if '__tests__' not in p.parts for i,line in enumerate(p.read_text().splitlines(),1) if re.search(r'method:\s*"(POST|PATCH|PUT|DELETE)"|\.send\(|\bmutate\(',line)}
assert found=={(x[1],x[2]) for x in rows}, found^{(x[1],x[2]) for x in rows}
rows.append(['reachable module','stream/PortalVideoPanel.tsx','17'])
rules={}
def add(ids,service,paths):
 for i in ids:rules[i]=(service,paths.split())
add([2],'routes/api → factory if linked','approvals/:id/approve approvals/:id/reject')
add([3],'routes/api → factory if linked','approvals/:id/override')
add([4,5],'routes/bemax-commands','bemax/commands/preview')
add([6],'routes/bemax-commands','bemax/commands/execute')
add([7],'routes/bemax-console','bemax/conversations')
add([8,9],'routes/bemax-console','bemax/chat')
add([10],'routes/bemax-console','bemax/tools/execute')
add([11],'routes/staff-auth','auth/refresh')
add([12,48],'routes/staff-auth','auth/revoke')
add([13,46],'operations','divisions')
add([14],'inactive client','qal/verify')
add([15,21,22],'routes/projects','projects')
for i,path in enumerate(['start','review steps/:id/review','cancel','steps/:id/retry','factory-handoff'],16):
 add([i],'routes/projects',' '.join('projects/:id/'+p for p in path.split()))
add([23],'routes/workflows','workflows/create')
add([24],'routes/workflows','workflows')
add([25],'routes/workflows',' '.join('workflows/'+op+'/:id' for op in ['queue','requeue','cancel','archive']))
add([26],'routes/research-runtime','runtime/workflows/:id/resolve assignments assignments/:id/accept runtime/assignments/:id/execute runtime/workflows/:id/start runtime/workflows/:id/complete')
add([27],'routes/icv-registry','registry/icvs')
add([28],'routes/icv-registry','registry/icvs/research-icv/activate')
add([29],'marketplace-seller','marketplace/owner-submissions')
add([30],'marketplace-seller',' '.join('marketplace/'+prefix+'submissions/:id/'+op for prefix in ['owner-',''] for op in ['approve','reject','withdraw']))
add([31,44],'substrate-api','uss/records')
add([32],'substrate-api','uss/records/:id/recover?version=1 '+' '.join('uss/recoveries/:id/'+op for op in ['review','approve','reject','override','execute']))
add([33],'routes/sports','sports/games')
add([34],'routes/ecosystem-routing','router')
for i,path in enumerate(['proof-worlds','proof-worlds/:id','proof-worlds/:id/agent'],35):add([i],'proof-worlds',path)
add([38],'sports-observations','sports/observations')
add([39,40,41,56,57],'index (socket auth or position)','space/ws')
add([42],'routes/staff-auth','auth/login')
add([43],'substrate-api',' '.join('uss/records/:id/'+op+'?version=1' for op in ['review','approve','reject','override','replay']))
add([45],'substrate-api','uss/providers/:id/health')
add([47],'routes/security',' '.join('security/alerts/:id/'+op for op in ['acknowledge','assign','investigate','resolve','archive']))
for i,path in enumerate(['predict','research/save','simulate','/session','investigations','investigations','room'],49):add([i],'index → sports family / inactive where marked','sports/'+path if i!=52 else path)
add([58],'index → streamTokenApi','stream/token')
tested=set(re.findall(r'\["(POST|PATCH)", "([^"]+)"\]',P("apps/worker/test/specialist-qualification.test.ts").read_text()))
seen=set()
n=0
with (out/'PORTAL-OS1-RR-004-WRITES.tsv').open('w') as o:
 w=csv.writer(o,delimiter='\t')
 w.writerow(['RR002 line','module scope','apps/pages/src','line','method','target template','Worker src dispatch family','rehearsal','local containment evidence','Worker denial test','local positive retry and audit disposition'])
 for i,(scope,file,line,*_) in enumerate(rows,2):
  service,paths=rules[i]
  for p in paths:
   method='WS' if p=='space/ws' else 'GET' if i==58 else 'PATCH' if i==36 else 'POST'
   path='/api/'+p if not p.startswith('/') else p
   evidence='upgrade closed (node:test)' if method=='WS' else '403'
   if method!='WS':
    c=http.client.HTTPConnection('127.0.0.1',5183,timeout=3)
    c.request(method,path.replace(':id','synthetic'))
    assert c.getresponse().status==403
    c.close()
   n+=1
   checked=(method,path.replace(':id','synthetic')) in tested
   disposition='No positive certificate: do not retry; reconcile action and receipt with owner'
   if i in (2,3): disposition='Legacy session + single-winner audit; factory separately gated; no absolute TTL'
   if i in (8,9): disposition='Chat receipt on matching input/key; HUD reload synthetic only; no provider guarantee'
   if i in (13,46): disposition='Issued Governor session; name collision 409; division_created or atomic rollback'
   if i==50: disposition='Live scoped grant; immutable save, attempt log + investigation_saved; opaque lacks session'
   if scope.startswith('outside'): disposition='Inactive indicator; no independent positive qualification'
   if checked: seen.add((method,path.replace(':id','synthetic')))
   w.writerow([i if i<58 else 'additional',scope,file,line,method,path,service,'excluded',evidence,'401/403/401/401' if checked else 'not in dispatch sweep',disposition])
print(len(found),n)

assert len(tested)==64 and seen==tested, tested-seen
