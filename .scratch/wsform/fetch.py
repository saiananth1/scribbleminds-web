import re,concurrent.futures,subprocess,pathlib
urls=list(dict.fromkeys(re.findall(r'href="(https://[^"]+?\.csv)"',open('index.html').read())))
open('sources.txt','w').write('\n'.join(urls)+'\n')
def fetch(u):
 f=pathlib.Path('csv')/u.split('/')[-1]
 for url in [u,u.replace('cdn.wsform.com','wsform.com')]:
  if subprocess.run(['curl','-sLf','--max-time','25','--retry','1',url,'-o',str(f)]).returncode==0 and b'<html' not in f.read_bytes()[:500]:break
 else:print('failed',u)
with concurrent.futures.ThreadPoolExecutor(6) as pool:list(pool.map(fetch,urls))
