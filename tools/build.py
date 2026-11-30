import os,re,shutil,sys
SRC='/home/user/shopping-list/notepad-list.html'
OUT='/home/user/shopping-app/public'
s=open(SRC).read()
sync=open(os.path.join(os.path.dirname(__file__),'sync.js')).read()
sync=sync.replace('__SUPA_URL__',os.environ.get('SUPA_URL','')).replace('__SUPA_KEY__',os.environ.get('SUPA_KEY',''))
# drop the Claude-artifact startup and use the standalone one
i=s.index('const cl=window.claude;')
s=s[:i]+sync
# title/meta into a real head
s=s.replace('<title>Notepad Grocery List</title>\n','').replace('<meta name="claude:viewport-fit-sides" content="cover">\n','')
head='''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Shopping List</title>
<meta name="theme-color" content="#ebe7e1">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Shopping List">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<style>[hidden]{display:none!important}html,body{margin:0}body{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}</style>
</head>
<body>
'''
s=head+s+'\n</body>\n</html>\n'
# share button with the other footer notes
ic='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>'
a='<button class="btn" id="copyBtn" type="button">'
assert s.count(a)==1
s=s.replace(a,'<button class="btn" id="shareBtn" type="button">'+ic+'Share with partner</button>\n      '+a)
s=s.replace('#copyBtn{--img:url("img/note-yellow.webp")','#shareBtn{--img:url("img/note-blue.webp");--r:1deg}\n#copyBtn{--img:url("img/note-yellow.webp")')
s=re.sub(r"· version \d+","· app 3",s)
os.makedirs(OUT,exist_ok=True)
open(os.path.join(OUT,'index.html'),'w').write(s)
for f in ['pad.webp','quartz.jpg','clip.webp']+[f'note-{c}.webp' for c in ['yellow','pink','blue','green','orange']]:
  shutil.copy('/home/user/shopping-list/img/'+f,os.path.join(OUT,'img',f))
print('built',len(s))
