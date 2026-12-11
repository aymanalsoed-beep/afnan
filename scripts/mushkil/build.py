# يبني content/mushkil من ملفات dNNN.py (نقول الشنقيطي ومواضعها). vfiles.txt: الملفات التي طوبقت نقولها بأداة verify_quotes.
import json,glob,os,re,sys,collections
R=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
Q=json.load(open(R+'/src/data/quran.json'))
V=set(open('vfiles.txt').read().split())
out=collections.defaultdict(list); ids=collections.Counter(); bad=0; n=0
def anc(x):
    s,a=x.split(':'); s=int(s)
    if '-' in a: a,t=a.split('-'); a,t=int(a),int(t)
    else: a=int(a); t=None
    for k in [a]+([t] if t else []):
        if f'{s}:{k}' not in Q['ayat']: raise Exception('bad ayah '+x)
    d={'s':s,'a':a}
    if t: d['to']=t
    return d
for f in sorted(glob.glob('d*.py')):
    ns={}; exec(open(f).read(),ns); fk=f[:-3]
    for e in ns['E']:
        s,a,title,anc_s,summ,loc,quote=e[:7]
        A=[anc(x) for x in anc_s.split(';')]
        if A[0]['s']!=s or A[0]['a']>a or A[0].get('to',A[0]['a'])<a: print('main mismatch',f,e[:2],file=sys.stderr); bad+=1
        base=f'mushkil-{s}-{a}'; ids[base]+=1
        eid=base if ids[base]==1 else f'{base}-{ids[base]}'
        if len(A)>1:
            A[0]['role']='mushkil'
            for x in A[1:]: x['role']='muarid'
        else: A[0]['role']='main'
        ent={'id':eid,'kind':'mushkil','mushkil_kind':'mawhum_taarud' if len(A)>1 else 'mushkil_lafz','title':title,'status':'draft','summary':summ,'anchors':A,
             'evidence':[{'book':'shinqiti-daf','loc':loc,'text':quote,**({'verified':True} if fk in V else {})}]}
        if len(e)>7:
            for b,l,t in e[7]: ent['evidence'].append({'book':b,'loc':l,'text':t,**({'verified':True} if fk in V else {})})
        out[s].append(ent); n+=1
os.makedirs(R+'/content/mushkil',exist_ok=True)
for f in glob.glob(R+'/content/mushkil/*.json'): os.remove(f)
for s,L in out.items():
    L.sort(key=lambda e:(e['anchors'][0]['a'],e['id']))
    with open(f'{R}/content/mushkil/{s:03d}.json','w') as fh:
        fh.write('[\n'+',\n'.join('  '+json.dumps(e,ensure_ascii=False) for e in L)+'\n]\n')
print('entries',n,'suras',len(out),'bad',bad, 'verified-files',len(V))
