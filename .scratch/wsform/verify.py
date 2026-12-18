import json,fitz,os,sys,csv,re,unicodedata
data=json.load(open('rows.json'))
def compact(t):return ''.join(t.split())
def audit(folder,file,rows):
 path=folder+'/'+file[:-4]+'.pdf'
 if not os.path.isfile(path):return [0,'Missing']
 doc=fitz.open(path);cols=max(map(len,rows)); width=540/cols
 output=[[] for _ in range(cols)];problems=[]
 for page in doc:
  pix=page.get_pixmap(colorspace=fitz.csGRAY,matrix=fitz.Matrix(1.5,1.5))
  pixels=pix.samples
  for s in sorted(page.get_texttrace()+page.get_drawings(),key=lambda s:s["seqno"]):
   if "chars" in s:
    x,y=s['chars'][0][2]
    col=int((x-36)/width)
    value=''.join(chr(c[0]) for c in s['chars'])
    output[col].append(value)
    if s['bbox'][2]>36+(col+1)*width+0.2:problems.append(('overflow',page.number+1,value))
    continue
   d=s
   a,b,c,e=d['rect'];i=int((a-35)/width)
   if i>=cols:problems.append(('bounds',i));continue
   x1,x2=round(a*1.5)+2,round(c*1.5)-2
   ink=any(min(pixels[y*pix.width+x1:y*pix.width+x2])<200 for y in range(round(b*1.5)+2,round(e*1.5)-2))
   if ink!=bool(compact(''.join(output[i][-1:]))) and ink and not output[i]:problems.append(('unexpected',a,b))
   output[i].append('\n')
   if not ink:output[i].insert(-1,'\x00')
 for i,col in enumerate(output):
  values=''.join(col).split('\n'); values.pop()
  if len(values)!=len(rows):problems.append(('rows',i,len(values),len(rows)))
  for n,(actual,row) in enumerate(zip(values,rows)):
   expect=compact(row[i] if i<len(row) else '')
   actual=compact(actual.replace('\x00',''))
   if actual!=expect and not (re.search('[\u0600-\u07ff]',expect) and actual==expect[::-1]):problems.append(('text',n+1,i+1,expect,actual))
   if expect and '\x00' in values[n]:problems.append(('blank',n+1,i+1,expect))
 if problems:print(file,len(problems),problems[:3],flush=True)
 return [len(doc),'PASS' if not problems else str(len(problems))+' discrepancies']
for folder in sys.argv[1:]:
 report={name:audit(folder,name,rows) for name,rows in data.items()}
 json.dump(report,open(folder+'.json','w'))
 print(folder,sum(v[0] for v in report.values()),sum(v[1]=='PASS' for v in report.values()))
