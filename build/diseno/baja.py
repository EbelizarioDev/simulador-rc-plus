import re,subprocess,html,sys
from urllib.parse import urljoin
d,pat,*P=sys.argv[1:];UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36'
get=lambda u:subprocess.run(['curl','-sL','-m','25','-A',UA,u],capture_output=True).stdout
seen=set();n=int(__import__("os").environ.get("N","0"))
for p in P:
    t=html.unescape(get(p).decode('utf8','ignore')).replace('\\/','/');k=0
    for u in re.findall(r'(?:https?:)?//[^\s"\'<>()]+?\.(?:jpe?g|png|webp)|(?<=src=")[^"]+?\.(?:jpe?g|png|webp)',t):
        u=urljoin(p,u);b=re.sub(r'_\d+x\d*|\?.*','',u)
        if b in seen or not re.search(pat,u,re.I): continue
        seen.add(b);x=get(u)
        if len(x)<30000 or x[:20].lstrip().startswith(b'<'): continue
        open(f'{d}/f{n:02d}','wb').write(x);open(f'{d}/fuentes.txt','a').write(f'f{n:02d} {u} | {p}\n');n+=1;k+=1
        if k>=12 or n>=40: break
    print(len(t),k,p)
