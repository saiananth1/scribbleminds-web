import csv,glob,collections,unicodedata,json
data={}
for f in sorted(glob.glob('csv/*.csv')):
 try:
  rows=[row for row in csv.reader(open(f,encoding='utf-8-sig')) if any(c.strip() for c in row)]
  chars=set(''.join(''.join(r) for r in rows));data[f[4:]]=rows
  print(f[4:],len(rows),max(map(len,rows)),repr(''.join(sorted(c for c in chars if ord(c)>127 or ord(c)<32)))[:100])
 except Exception as e:print(f,e)
json.dump(data,open('rows.json','w'))
