import re,subprocess,html,json
from urllib.parse import urljoin
P=["https://www.debate.com.mx/sinaloa/guamuchil/Presa-Eustaquio-Buelna-historia-que-se-consume-entre-la-sequia-y-el-lodo-20240711-0017.html",
"https://www.debate.com.mx/sinaloa/guamuchil/Antes-y-despues-Asi-luce-la-presa-Eustaquio-Buelna-en-Guamuchil-al-superarse-de-la-extrema-sequia-20240926-0081.html",
"https://www.luznoticias.mx/2025-10-01/agro/asi-luce-la-presa-eustaquio-buelna-una-de-las-mas-grandes-de-sinaloa/261647",
"https://www.debate.com.mx/sinaloa/guamuchil/seguridad-presa-eustaquio-buelna-guamuchil-20181210-0081.html",
"https://www.puntualizando.com/este-viernes-abren-acceso-al-mirador-de-la-presa-eustaquio-buelna/",
"https://lineadirectaportal.com/economia/productores-exigen-cerrar-cortinas-a-la-buelna-2018-09-22__24192",
"https://realidadenred.com/premian-a-ganadores-del-concurso-fotografico-alas-sobre-la-presa-en-guamuchil/",
"https://www.luznoticias.mx/2024-06-18/sinaloa/asi-luce-la-presa-eustaquio-buelna-de-las-pocas-con-agua-en-sinaloa-en-plena-sequia--video/208677",
"https://www.debate.com.mx/sinaloa/guamuchil/alertan-riesgo-estructural-en-la-presa-eustaquio-buelna-por-falta-de-mantenimiento-20260226-0010.html",
"https://visitmexico.com/es/actividad/37/presa-eustaquio-buelna-sinaloa",
"https://www.debate.com.mx/La-presa-Eustaquio-Buelna-regala-un-paseo-relajante-en-Salvador-Alvarado-Sinaloa--f202305070001.html",
"https://www.noroeste.com.mx/buen-vivir/inauguran-parque-mirador-de-la-presa-eustaquio-buelna-GSNO1080723",
"https://www.turimexico.com/estados-de-la-republica-mexicana/sinaloa-mexico/bellezas-naturales-en-sinaloa/presa-eustaquio-buelna-sinaloa/",
"https://www.debate.com.mx/sinaloa/6-atractivos-turisticos-de-la-presa-de-guamuchil-t202601270001.html",
"https://www.debate.com.mx/sinaloa/presa-eustaquio-buelna-3-datos-curiosos-que-pocos-conocen-sobre-su-historia-t202607120003.html",
"https://lineadirectaportal.com/sinaloa/pesca-en-la-presa-eustaquio-buelna-en-guamuchil-con-resultados-limitados-pero-suficientes-para-empezar-2024-12-17__1281081",
"https://www.debate.com.mx/sinaloa/guamuchil/Arman-proyecto-para-potencializar-el-turismo-en-la-presa-Eustaquio-Buelna-20230126-0015.html"]
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36'
get=lambda u:subprocess.run(['curl','-sL','-m','20','-A',UA,u],capture_output=True).stdout
out=[];seen=set();n=0
for p in P:
    t=get(p).decode('utf8','ignore'); c=re.findall(r'(?:og:image"[^>]*content|content)="([^"]+)"[^>]*(?:og:image")?',t)
    og=[x for x in c if re.search(r'\.(jpe?g|png|webp)',x,re.I)][:1]
    body=[html.unescape(x) for x in re.findall(r'<img[^>]+?(?:data-src|src)="([^"]+\.(?:jpe?g|png|webp)[^"]*)"',t)]
    k=0
    for u in og+body:
        u=urljoin(p,html.unescape(u))
        if u.split('?')[0] in seen or re.search('logo|icon|avatar|banner|publicidad',u,re.I): continue
        seen.add(u.split('?')[0]); d=get(u)
        if len(d)<25000: continue
        n+=1;k+=1;open(f'p{n:02d}','wb').write(d);out.append((n,p,u))
        if k==4: break
    print(k,len(t),p[:90])
json.dump(out,open('lista.json','w'))
