import json,re
W=json.load(open(__import__('sys').argv[1]))
# merge ".25" style tokens, and "zero zero" -> "00"
toks=[]
for w,s,e in W:
    if toks and re.match(r'^\.\d',w): toks[-1][0]+=w; toks[-1][2]=e; continue
    if toks and w.lower().startswith('zero') and toks[-1][0].lower()=='zero':
        toks[-1]=['00'+w[4:],toks[-1][1],e]; continue
    if toks and w.lower().startswith('year') and toks[-1][0]=='400':
        toks[-1]=['400-'+w,toks[-1][1],e]; continue
    toks.append([w,s,e])
# phrases: max 3 words, break after punctuation or a pause > .35s
ph=[];cur=[]
for i,t in enumerate(toks):
    cur.append(t)
    nxt=toks[i+1] if i+1<len(toks) else None
    if len(cur)>=3 or re.search(r'[.,?!:]$',t[0]) or (nxt and nxt[1]-t[2]>.35) or not nxt:
        ph.append(cur);cur=[]
def ts(x):
    h=int(x//3600);m=int(x%3600//60);s=x%60;return f"{h}:{m:02d}:{s:05.2f}"
out=["[Script Info]","ScriptType: v4.00+","PlayResX: 1080","PlayResY: 1920","WrapStyle: 2","",
"[V4+ Styles]","Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
"Style: Cap,Inter Tight,96,&H00C6E6F3,&H00C6E6F3,&H0010263B,&H8010263B,1,0,0,0,100,100,2,0,1,4.5,4,2,70,70,215,1","",
"[Events]","Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
for pi,p in enumerate(ph):
    end=p[-1][2]+0.3
    if pi+1<len(ph): end=min(end,ph[pi+1][0][1]-0.08)
    for i,(w,s,e) in enumerate(p):
        st=p[0][1]-0.05 if i==0 else s
        en=p[i+1][1] if i+1<len(p) else end
        txt=' '.join((r'{\c&H0040A8F0&\fscx108\fscy108}'+x[0].upper()+r'{\c&H00C6E6F3&\fscx100\fscy100}') if j==i else x[0].upper() for j,x in enumerate(p))
        out.append(f"Dialogue: 0,{ts(st)},{ts(en)},Cap,,0,0,0,,{txt}")
open(__import__('sys').argv[2],'w').write('\n'.join(out)+'\n')
print(len(ph),'phrases');print([' '.join(x[0] for x in p) for p in ph])
