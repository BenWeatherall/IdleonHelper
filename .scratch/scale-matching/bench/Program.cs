using OpenCvSharp; using OpenCvSharp.Features2D; using System.Diagnostics; using System.Collections.Concurrent;
Cv2.SetNumThreads(1);
var root=args[0]; var assets=args[1]; var only=args.Length>2?args[2].Split(','):null;
int BAR=32;
var tpl=Directory.GetFiles(assets,"*.png",SearchOption.AllDirectories).Select(f=>(name:Path.GetRelativePath(assets,f).Replace('\\','/'),m:Cv2.ImRead(f,ImreadModes.Grayscale))).Where(t=>t.m.Width>=10&&t.m.Height>=10&&t.m.Width<500&&t.m.Height<300&&Std(t.m)>8&&!Binary(t.m)).ToList();
Console.WriteLine($"{tpl.Count} gray templates");
double Std(Mat m){Cv2.MeanStdDev(m,out _,out var s);return s.Val0;}
bool Binary(Mat m){ m.GetArray(out byte[] b); return b.All(v=>v<8||v>247);}
(double s,Point p) Ncc(Mat f,Mat t){ if(f.Width<t.Width||f.Height<t.Height)return(0,default); if(f.Type()==MatType.CV_32F){ using var c=new Mat(); Cv2.MatchTemplate(f,t,c,TemplateMatchModes.CCoeff); Cv2.MeanStdDev(t,out _,out var ts); int n=t.Width*t.Height; using var su=new Mat(); using var sq=new Mat(); using var f64=new Mat(); f.ConvertTo(f64,MatType.CV_64F); Cv2.Integral(f64,su,sq,MatType.CV_64F); double best=-1; Point bp=default; unsafe{ for(int y=0;y<c.Height;y++){ var cr=(float*)c.Ptr(y); double* A=(double*)su.Ptr(y),B=(double*)su.Ptr(y+t.Height),qa=(double*)sq.Ptr(y),qb=(double*)sq.Ptr(y+t.Height); for(int x=0;x<c.Width;x++){ int X=x+t.Width; double m=(B[X]-B[x]-A[X]+A[x])/n, v=(qb[X]-qb[x]-qa[X]+qa[x])/n-m*m; double sd=Math.Sqrt(Math.Max(v,0)); double z=cr[x]/(n*ts.Val0*Math.Max(sd,ts.Val0*.35)); if(z>best){best=z;bp=new(x,y);} } } } return (best,bp);}  using var r=new Mat(); Cv2.MatchTemplate(f,t,r,TemplateMatchModes.CCoeffNormed); Cv2.MinMaxLoc(r,out _,out var b,out _,out var at); return (double.IsFinite(b)?b:0,at);}
Rect2d View(int W,int H){ double s=Math.Min(W/960.0,(H-BAR)/540.0); return new(Math.Round((W-960*s)/2,3),BAR+(H-BAR-540*s)/2,960*s,540*s);}
Mat Canon(Mat c,InterpolationFlags f){ var v=View(c.Width,c.Height); double s=v.Width/960; var o=new Mat();
  if(f==InterpolationFlags.Area && s>1){ // exact area average via integer supersampling: resize of the sub-pixel crop
    using var up=new Mat(); int k=(int)Math.Ceiling(s); using var a=new Mat(2,3,MatType.CV_64FC1); a.Set(0,0,s/k);a.Set(0,1,0.0);a.Set(0,2,v.X-.5+s/k/2);a.Set(1,0,0.0);a.Set(1,1,s/k);a.Set(1,2,v.Y-.5+s/k/2);
    Cv2.WarpAffine(c,up,a,new Size(960*k,540*k),InterpolationFlags.Linear|InterpolationFlags.WarpInverseMap,BorderTypes.Replicate); Cv2.Resize(up,o,new Size(960,540),0,0,InterpolationFlags.Area); return o;}
  using var m=new Mat(2,3,MatType.CV_64FC1); m.Set(0,0,s);m.Set(0,1,0.0);m.Set(0,2,v.X-.5+s/2);m.Set(1,0,0.0);m.Set(1,1,s);m.Set(1,2,v.Y-.5+s/2);
  Cv2.WarpAffine(c,o,m,new Size(960,540),f|InterpolationFlags.WarpInverseMap,BorderTypes.Replicate); return o;}
Mat Dct(Mat t,int k){ int w=t.Width&~1,h=t.Height&~1; using var c=new Mat(t,new Rect(0,0,w,h)); var f=new Mat(); c.ConvertTo(f,MatType.CV_32F); Cv2.Dct(f,f); for(int y=0;y<h;y++)for(int x=0;x<w;x++) if(x>=k||y>=k) f.Set(y,x,0f); Cv2.Dct(f,f,DctFlags.Inverse); return f;}
Mat G(Mat m,double q){var f=new Mat();m.ConvertTo(f,MatType.CV_32F);m.Dispose();Cv2.GaussianBlur(f,f,new Size(0,0),q,q,BorderTypes.Reflect101);return f;}
Mat Crop(Mat t,int b){ b=Math.Min(b,(Math.Min(t.Width,t.Height)-8)/2); if(b<=0)return t; var o=new Mat(t,new Rect(b,b,t.Width-2*b,t.Height-2*b)).Clone(); t.Dispose(); return o;}
Mat Render(Mat t,double s,double q){ using var pad=new Mat(); int b=4; Cv2.CopyMakeBorder(t,pad,b,b,b,b,BorderTypes.Replicate); using var o=new Mat(); if(s<1){ using var d=new Mat(); int w=(int)Math.Round(pad.Width*s),h=(int)Math.Round(pad.Height*s); Cv2.Resize(pad,d,new Size(w,h),0,0,InterpolationFlags.Linear); Cv2.Resize(d,o,pad.Size(),0,0,InterpolationFlags.Linear);} else pad.CopyTo(o); using var c=new Mat(o,new Rect(b,b,t.Width,t.Height)); t.Dispose(); return q>0?G(c.Clone(),q):To32(c.Clone());}
Mat DF(Mat t,double c){ int w=t.Width&~1,h=t.Height&~1; var f=new Mat(t,new Rect(0,0,w,h)).Clone(); Cv2.Dct(f,f); for(int y=0;y<h;y++)for(int x=0;x<w;x++) if(x>=Math.Ceiling(w*c)||y>=Math.Ceiling(h*c)) f.Set(y,x,0f); Cv2.Dct(f,f,DctFlags.Inverse); t.Dispose(); return f;}
Mat Grad(Mat g){ using var f=new Mat(); g.ConvertTo(f,MatType.CV_32F); using var x=new Mat(); using var y=new Mat(); Cv2.Sobel(f,x,MatType.CV_32F,1,0); Cv2.Sobel(f,y,MatType.CV_32F,0,1); var m=new Mat(); Cv2.Magnitude(x,y,m); return m;}
ulong PHash(Mat g){ using var f=new Mat(); using var s=new Mat(); Cv2.Resize(g,s,new Size(32,32),0,0,InterpolationFlags.Area); s.ConvertTo(f,MatType.CV_32F); Cv2.Dct(f,f); var v=new List<float>(); for(int y=0;y<8;y++)for(int x=0;x<8;x++)v.Add(f.At<float>(y,x)); var med=v.Skip(1).OrderBy(a=>a).ElementAt(31); ulong h=0; for(int i=0;i<64;i++) if(v[i]>med)h|=1UL<<i; return h;}
if(only!=null&&only[0]=="friend"){ foreach(var file in new[]{"1.webp","2.png"}){ using var img=Cv2.ImRead("screenshots/"+file,ImreadModes.Grayscale); Console.WriteLine($"{file} {img.Width}x{img.Height}");
  var at=new Dictionary<string,Point>{["ui/items.png"]=default,["ui/codex.png"]=default,["ui/map.png"]=default,["ui/players.png"]=default,["ui/attacks/attacks.png"]=default}; using var home=Cv2.ImRead(root+"/town/960x572.png",ImreadModes.Grayscale);
  var pts=new List<(double cx,double cy,double fx,double fy)>(); foreach(var n in at.Keys){ var f=assets+"/"+n; if(!File.Exists(f)){Console.WriteLine("no "+n);continue;} using var t=Cv2.ImRead(f,ImreadModes.Grayscale); var h=Ncc(home,t); double best=0,bq=0;Point bp=default; var plain=Ncc(img,t);
    foreach(var q in Enumerable.Range(0,61).Select(i=>.94+i*.00125)) foreach(var px in new[]{0,.25,.5,.75}) foreach(var py in new[]{0,.25,.5,.75}){ using var A=new Mat(2,3,MatType.CV_64FC1); A.Set(0,0,1/q);A.Set(0,1,0.0);A.Set(0,2,(1.5-px)/q-.5);A.Set(1,0,0.0);A.Set(1,1,1/q);A.Set(1,2,(1.5-py)/q-.5); using var o=new Mat(); Cv2.WarpAffine(t,o,A,new Size((int)((t.Width-2)*q-1),(int)((t.Height-2)*q-1)),InterpolationFlags.Linear|InterpolationFlags.WarpInverseMap,BorderTypes.Replicate); using var low=new Mat(img,new Rect(0,img.Height-110,img.Width,110)); var r=Ncc(low,o); if(r.s>best){best=r.s;bq=q;bp=new(r.p.X,r.p.Y+img.Height-110); pts.RemoveAll(e=>e.cx==h.p.X); pts.Add((h.p.X,h.p.Y-BAR,bp.X-1+px,bp.Y-1+py));} }
    Console.WriteLine($"  {n,-26} today {plain.s:F3}   re-rendered {best:F3} at scale {bq:F4}"); }
  double mx=pts.Average(e=>e.cx),fx=pts.Average(e=>e.fx); double sl=pts.Sum(e=>(e.cx-mx)*(e.fx-fx))/pts.Sum(e=>(e.cx-mx)*(e.cx-mx)); Console.WriteLine($"  scale fitted from positions {sl:F4}, picture's left edge x={fx-sl*mx:F1}, top y={pts.Average(e=>e.fy-sl*e.cy):F1}"); } return; }
var screens=Directory.GetDirectories(root).Select(d=>Path.GetFileName(d)!).ToList();
var cache=Path.Combine(root,"..","truth.json"); var data=new Dictionary<string,(List<(int i,Point p)> pos,List<int> neg)>();
var sw=Stopwatch.StartNew();
if(File.Exists(cache)) foreach(var l in File.ReadAllLines(cache)){var q=l.Split('|'); data[q[0]]=(q[1].Split(' ',StringSplitOptions.RemoveEmptyEntries).Select(x=>x.Split(',').Select(int.Parse).ToArray()).Select(x=>(x[0],new Point(x[1],x[2]))).ToList(),q[2].Split(' ').Select(int.Parse).ToList());}
else foreach(var s in screens){ using var a0=Cv2.ImRead($"{root}/{s}/960x572.png",ImreadModes.Grayscale); using var b0=Cv2.ImRead($"{root}/{s}/960x572b.png",ImreadModes.Grayscale);
 using var a=new Mat(a0,new Rect(0,BAR,960,540)).Clone(); using var b=new Mat(b0,new Rect(0,BAR,960,540)).Clone(); var bag=new ConcurrentBag<(int,double,Point,double,Point)>();
 Parallel.For(0,tpl.Count,i=>{var x=Ncc(a,tpl[i].m);var y=Ncc(b,tpl[i].m);bag.Add((i,x.s,x.p,y.s,y.p));});
 data[s]=(bag.Where(r=>r.Item2>=.97&&r.Item4>=.97&&r.Item3==r.Item5).Select(r=>(r.Item1,r.Item3)).OrderBy(r=>r.Item1).ToList(),bag.Where(r=>r.Item2<.85&&r.Item4<.85).Select(r=>r.Item1).OrderBy(i=>(i*7919)%tpl.Count).Take(30).ToList());
 Console.WriteLine($"{s}: {data[s].pos.Count} positives, {data[s].neg.Count} negatives"); }
if(!File.Exists(cache))File.WriteAllLines(cache,data.Select(d=>$"{d.Key}|{string.Join(' ',d.Value.pos.Select(p=>$"{p.i},{p.p.X},{p.p.Y}"))}|{string.Join(' ',d.Value.neg)}")); Console.WriteLine($"truth {sw.Elapsed.TotalSeconds:F0}s");
var sizes=args.Length>3?args[3].Split(','):new[]{"480x302","640x392","720x437","960x556","960x572b","1200x707","1440x842","1920x1112","3440x1400"};
var methods=new (string n,Func<Mat,Mat> frame,Func<Mat,Mat> t,bool native)[]{
 ("raw NCC (today)",f=>f.Clone(),t=>t.Clone(),true),
 ("stretch to 960x572",f=>f.Resize(new Size(960,572),0,0,InterpolationFlags.Area),t=>t.Clone(),true),
 ("viewport linear",f=>Canon(f,InterpolationFlags.Linear),t=>t.Clone(),false),
 ("viewport cubic",f=>Canon(f,InterpolationFlags.Cubic),t=>t.Clone(),false),
 ("viewport nearest",f=>Canon(f,InterpolationFlags.Nearest),t=>t.Clone(),false),
 ("viewport area",f=>Canon(f,InterpolationFlags.Area),t=>t.Clone(),false),
 ("DCT k=4",f=>To32(Canon(f,InterpolationFlags.Area)),t=>Dct(t,4),false),
 ("DCT k=8",f=>To32(Canon(f,InterpolationFlags.Area)),t=>Dct(t,8),false),
 ("DCT k=12",f=>To32(Canon(f,InterpolationFlags.Area)),t=>Dct(t,12),false),
 ("DCT k=16",f=>To32(Canon(f,InterpolationFlags.Area)),t=>Dct(t,16),false),
 ("gauss.7 both",f=>G(Canon(f,InterpolationFlags.Area),.7),t=>G(t.Clone(),.7),false),
 ("gauss1.0 both",f=>G(Canon(f,InterpolationFlags.Area),1),t=>G(t.Clone(),1),false),
 ("gauss1.5 both",f=>G(Canon(f,InterpolationFlags.Area),1.5),t=>G(t.Clone(),1.5),false),
 ("DCTfrac.5+g1",f=>G(Canon(f,InterpolationFlags.Area),1),t=>DF(G(t.Clone(),1),.5),false),
 ("DCTfrac.35+g1",f=>G(Canon(f,InterpolationFlags.Area),1),t=>DF(G(t.Clone(),1),.35),false),
 ("DCTfrac.25+g1",f=>G(Canon(f,InterpolationFlags.Area),1),t=>DF(G(t.Clone(),1),.25),false),
 ("matched nearest",f=>To32(Canon(f,InterpolationFlags.Nearest)),t=>Render(t.Clone(),SC.V,0),false),
 ("matched linear",f=>To32(Canon(f,InterpolationFlags.Linear)),t=>Render(t.Clone(),SC.V,0),false),
 ("matched+g.5",f=>G(Canon(f,InterpolationFlags.Linear),.5),t=>Render(t.Clone(),SC.V,.5),false),
 ("matched+g.7",f=>G(Canon(f,InterpolationFlags.Linear),.7),t=>Render(t.Clone(),SC.V,.7),false),
 ("matched+g1.",f=>G(Canon(f,InterpolationFlags.Linear),1),t=>Render(t.Clone(),SC.V,1),false),
 ("gradient NCC",f=>Grad(Canon(f,InterpolationFlags.Area)),t=>Grad(t),false)};
Mat To32(Mat m){var o=new Mat();m.ConvertTo(o,MatType.CV_32F);m.Dispose();return o;}

double At(Mat f,Mat t,Point p,int by,int rad){ var win=new Rect(p.X-rad,p.Y+by-rad,t.Width+2*rad,t.Height+2*rad)&new Rect(0,0,f.Width,f.Height); if(win.Width<t.Width||win.Height<t.Height)return 0; using var w=new Mat(f,win); return Ncc(w,t).s; }
foreach(var m in methods){ if(only!=null&&!only.Any(o=>m.n.Contains(o)))continue; foreach(var norm in new[]{false,true}){ if(norm&&(m.native||m.n.Contains("gradient")))continue; Console.WriteLine($"\n## {m.n}{(norm?" / self-score":"")}\nsize        n  recall@.925 false@.925  pos min/p5/med      neg p99/max    recall@neg-max  right-template-wins  ms");
 foreach(var z in sizes){ {var wh=z.TrimEnd('b').Split('x').Select(int.Parse).ToArray(); SC.V=View(wh[0],wh[1]).Width/960;}
  double Self(int i){ if(!norm)return 1; using var t=m.t(tpl[i].m); using var pad=new Mat(); int B=6; Cv2.CopyMakeBorder(tpl[i].m,pad,B,B,B,B,BorderTypes.Replicate); double sum=0; int c=0; foreach(var ph in new[]{0.0,.33,.66}){ using var big=new Mat(); double q=SC.V; int W=(int)Math.Ceiling(pad.Width*q)+1,H=(int)Math.Ceiling(pad.Height*q)+1; using var d=new Mat(); using var A=new Mat(2,3,MatType.CV_64FC1); A.Set(0,0,1/q);A.Set(0,1,0.0);A.Set(0,2,.5/q-.5+ph/q);A.Set(1,0,0.0);A.Set(1,1,1/q);A.Set(1,2,.5/q-.5+ph/q); Cv2.WarpAffine(pad,d,A,new Size(W,H),InterpolationFlags.Linear|InterpolationFlags.WarpInverseMap,BorderTypes.Replicate); using var C=new Mat(2,3,MatType.CV_64FC1); C.Set(0,0,q);C.Set(0,1,0.0);C.Set(0,2,(.5-ph/q)*q-.5);C.Set(1,0,0.0);C.Set(1,1,q);C.Set(1,2,(.5-ph/q)*q-.5); using var o=new Mat(); Cv2.WarpAffine(d,o,C,pad.Size(),InterpolationFlags.Linear|InterpolationFlags.WarpInverseMap,BorderTypes.Replicate); using var o2=m.n.Contains("+g.5")?G(o.Clone(),.5):m.n.Contains("g1")?G(o.Clone(),1):m.n.Contains("linear")||m.n.Contains("area")?o.Clone():To32(o.Clone()); using var ct=new Mat(o2,new Rect(B-1,B-1,t.Width+2,t.Height+2)); sum+=Ncc(ct,t).s; c++; } return Math.Clamp(sum/c,.5,1); }
  var pos=new ConcurrentBag<double>(); var neg=new ConcurrentBag<(double,string)>(); int id=0,idn=0; long ticks=0; int n=0;
  foreach(var s in screens){ var p=$"{root}/{s}/{z}.png"; if(!File.Exists(p))continue; using var raw=Cv2.ImRead(p,ImreadModes.Grayscale); using var f=m.frame(raw); int by=m.native?BAR:0;
   Parallel.ForEach(data[s].neg,i=>{ using var t=m.t(tpl[i].m); var t0=Stopwatch.GetTimestamp(); var r=Ncc(f,t); Interlocked.Add(ref ticks,Stopwatch.GetTimestamp()-t0); Interlocked.Increment(ref n); neg.Add((r.s/Self(i),$"{s}:{tpl[i].name}")); });
   using var refr=Cv2.ImRead($"{root}/{s}/960x572.png",ImreadModes.Grayscale);
   Parallel.ForEach(data[s].pos,q=>{ using var t=m.t(tpl[q.i].m); double mine=At(f,t,q.p,by,3)/Self(q.i); pos.Add(mine); if(q.i%3==0){ bool win=true; for(int j=0;j<tpl.Count;j++){ if(j==q.i||Math.Abs(tpl[j].m.Width-tpl[q.i].m.Width)>6||Math.Abs(tpl[j].m.Height-tpl[q.i].m.Height)>6)continue; if(At(refr,tpl[j].m,q.p,BAR,3)>.9)continue; using var u=m.t(tpl[j].m); if(At(f,u,q.p,by,3)/Self(j)>=mine){win=false;break;} } Interlocked.Increment(ref idn); if(win)Interlocked.Increment(ref id);} }); }
  if(pos.Count==0)continue; var P=pos.OrderBy(x=>x).ToArray(); var NN=neg.OrderBy(x=>x.Item1).ToArray(); var N=NN.Select(x=>x.Item1).ToArray(); double Q(double[] a,double q)=>a[(int)((a.Length-1)*q)];
  Console.WriteLine($"{z,-10} {P.Length,3}  {P.Count(x=>x>=.925)*100.0/P.Length,6:F1}%   {N.Count(x=>x>=.925),3}/{N.Length}   {P[0]:F3}/{Q(P,.05):F3}/{Q(P,.5):F3}   {Q(N,.99):F3}/{N[^1]:F3}   {P.Count(x=>x>N[^1])*100.0/P.Length,6:F1}%   {id*100.0/idn,6:F1}% of {idn}  {ticks*1000.0/Stopwatch.Frequency/n,5:F1}"); } } }

if(only==null||only.Contains("verify")){ Console.WriteLine("\n## stage 2: template re-rendered at the exact place and scale, compared with the untouched frame");
 Mat Ren(Mat t,Rect2d v,Point p,double q,InterpolationFlags k,out Rect at){ // frame pixel u covers canonical x=(u+.5-v.X)/q-.5
  int u0=(int)Math.Ceiling((p.X+1)*q+v.X-.5),v0=(int)Math.Ceiling((p.Y+1)*q+v.Y-.5),u1=(int)Math.Floor((p.X+t.Width-1)*q+v.X-.5),v1=(int)Math.Floor((p.Y+t.Height-1)*q+v.Y-.5); at=new Rect(u0,v0,u1-u0+1,v1-v0+1);
  int ss=k==InterpolationFlags.Area?4:1; using var A=new Mat(2,3,MatType.CV_64FC1); double st=1/(q*ss); A.Set(0,0,st);A.Set(0,1,0.0);A.Set(0,2,(u0+.5/ss-v.X)/q-.5-p.X);A.Set(1,0,0.0);A.Set(1,1,st);A.Set(1,2,(v0+.5/ss-v.Y)/q-.5-p.Y);
  var o=new Mat(); Cv2.WarpAffine(t,o,A,new Size(at.Width*ss,at.Height*ss),(ss>1?InterpolationFlags.Linear:k)|InterpolationFlags.WarpInverseMap,BorderTypes.Replicate); if(ss>1){var o2=new Mat();Cv2.Resize(o,o2,at.Size,0,0,InterpolationFlags.Area);o.Dispose();return o2;} return o; }
 var orig=tpl; foreach(var keep in only!=null&&only.Contains("sig")?new[]{1.0,.5,.25,.12,.06}:new[]{1.0}){ long bytes=0; tpl=orig.Select(o=>{ if(keep>=1){bytes+=o.m.Width*o.m.Height;return o;} int w=o.m.Width+(o.m.Width&1),h=o.m.Height+(o.m.Height&1); using var p=new Mat(); Cv2.CopyMakeBorder(o.m,p,0,h-o.m.Height,0,w-o.m.Width,BorderTypes.Replicate); using var f=new Mat(); p.ConvertTo(f,MatType.CV_32F); Cv2.Dct(f,f); f.GetArray(out float[] c); int n=(int)(c.Length*keep); var order=Enumerable.Range(0,c.Length).OrderBy(i=>Math.Pow((i%w)/(double)w,2)+Math.Pow((i/w)/(double)h,2)).ToArray(); var mxc=order.Skip(1).Take(n).Max(i=>Math.Abs(c[i])); var o2=new float[c.Length]; o2[0]=c[0]; foreach(var i in order.Skip(1).Take(n)) o2[i]=(float)(Math.Round(Math.Sign(c[i])*Math.Sqrt(Math.Abs(c[i])/mxc)*127)/127 is var u?Math.Sign(u)*u*u*mxc:0); bytes+=n+8; f.SetArray(o2); Cv2.Dct(f,f,DctFlags.Inverse); var m=new Mat(); f.ConvertTo(m,MatType.CV_8U); return (o.name,m:new Mat(m,new Rect(0,0,o.m.Width,o.m.Height)).Clone()); }).ToList(); if(only!=null&&only.Contains("sig"))Console.WriteLine($"== signature keeps {keep:P0} of the values: {bytes/1024} KB for {tpl.Count}");
 foreach(var k in new[]{InterpolationFlags.Linear}){ Console.WriteLine($"-- game drawn as {k}");
  foreach(var z in sizes){ var pos=new ConcurrentBag<double>(); var hard=new ConcurrentBag<double>(); int id=0,idn=0; foreach(var s in screens){ var pth=$"{root}/{s}/{z}.png"; if(!File.Exists(pth))continue; using var raw=Cv2.ImRead(pth,ImreadModes.Grayscale); using var refr=Cv2.ImRead($"{root}/{s}/960x572.png",ImreadModes.Grayscale); var v=View(raw.Width,raw.Height); double q=v.Width/960;
    double Sc(Mat t,Point p){ double b=-1; for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){ if(p.X+dx<0||p.Y+dy<0||p.X+dx+t.Width>960||p.Y+dy+t.Height>540)continue; using var r=Ren(t,v,new Point(p.X+dx,p.Y+dy),q,k,out var at); at&=new Rect(0,0,raw.Width,raw.Height); if(at.Size!=r.Size()||at.Width<4||at.Height<4)continue; using var c=new Mat(raw,at); b=Math.Max(b,Ncc(c,r).s);} return b; }
    Parallel.ForEach(data[s].pos,x=>{ var t=tpl[x.i].m; double me=Sc(t,x.p); pos.Add(me); if(x.i%3==0){ bool win=true; double mx=-1; for(int j=0;j<tpl.Count;j++){ if(j==x.i||Math.Abs(tpl[j].m.Width-t.Width)>6||Math.Abs(tpl[j].m.Height-t.Height)>6)continue; if(At(refr,orig[j].m,x.p,BAR,3)>.9)continue; mx=Math.Max(mx,Sc(tpl[j].m,x.p)); } if(mx>-1)hard.Add(mx); if(mx>=me)win=false; Interlocked.Increment(ref idn); if(win)Interlocked.Increment(ref id);} }); }
   if(pos.Count==0)continue; var P=pos.OrderBy(a=>a).ToArray(); Console.WriteLine($"{z,-10} pos min/p5/med {P[0]:F3}/{P[(int)(P.Length*.05)]:F3}/{P[P.Length/2]:F3}  >=.925 {P.Count(a=>a>=.925)*100.0/P.Length:F1}%  >=.98 {P.Count(a=>a>=.98)*100.0/P.Length:F1}%  wrong-at-same-place max {(hard.Count>0?hard.Max():0):F3}  right wins {id*100.0/Math.Max(idn,1):F1}%"); } } } tpl=orig; }
if(only==null||only.Contains("feat")){ Console.WriteLine("\n## keypoints (needs 4 agreeing matches, on the untouched frame)");
 foreach(var (nm,mk) in new (string,Func<Feature2D>)[]{("SIFT",()=>SIFT.Create()),("ORB",()=>ORB.Create(5000,edgeThreshold:5,patchSize:15)),("AKAZE",()=>AKAZE.Create())}){
  foreach(var z in new[]{"720x437","960x556","1440x842","3440x1400"}){ int ok=0,all=0,few=0; double ms=0; int fr=0;
   Parallel.ForEach(screens.Where(s=>File.Exists($"{root}/{s}/{z}.png")),new ParallelOptions{MaxDegreeOfParallelism=4},s=>{ using var f=Cv2.ImRead($"{root}/{s}/{z}.png",ImreadModes.Grayscale); using var det=mk(); using var fd=new Mat(); var t0=Stopwatch.StartNew(); det.DetectAndCompute(f,null,out var fk,fd); lock(tpl){ms+=t0.ElapsedMilliseconds;fr++;} var v=View(f.Width,f.Height); double sc=v.Width/960;
    using var bf=new BFMatcher(nm=="SIFT"?NormTypes.L2:NormTypes.Hamming);
    foreach(var (i,p) in data[s].pos){ using var td=new Mat(); det.DetectAndCompute(tpl[i].m,null,out var tk,td); int good=0; if(tk.Length>=4&&td.Rows>=2){ foreach(var k in bf.KnnMatch(td,fd,2)) if(k.Length==2&&k[0].Distance<.8*k[1].Distance){ var a=tk[k[0].QueryIdx].Pt; var b=fk[k[0].TrainIdx].Pt; if(Math.Abs((a.X+p.X)*sc+v.X-b.X)<4*sc&&Math.Abs((a.Y+p.Y)*sc+v.Y-b.Y)<4*sc)good++; } } lock(tpl){all++; if(tk.Length<4)few++; if(good>=4)ok++;} } });
   Console.WriteLine($"{nm,-6} {z,-10} found {ok*100.0/all:F1}% of {all}; under 4 keypoints: {few*100.0/all:F1}%; {ms/fr:F0} ms a frame"); } } }
if(only==null||only.Contains("hash")){ Console.WriteLine("\n## fixed-length signatures at the RIGHT place: is the right template nearer than every other of similar size?");
 foreach(var z in sizes){ int all=0,h1=0,c1=0; var dp=new List<int>(); var dn=new List<int>(); foreach(var s in screens){ var pth=$"{root}/{s}/{z}.png"; if(!File.Exists(pth))continue; using var raw=Cv2.ImRead(pth,ImreadModes.Grayscale); using var f=Canon(raw,InterpolationFlags.Area);
   foreach(var (i,p) in data[s].pos){ var t=tpl[i].m; using var c=new Mat(f,new Rect(p.X,p.Y,t.Width,t.Height)); var h=PHash(c); int d=System.Numerics.BitOperations.PopCount(h^PHash(t)); int best=64; for(int j=0;j<tpl.Count;j++){ if(j==i||Math.Abs(tpl[j].m.Width-t.Width)>t.Width/4||Math.Abs(tpl[j].m.Height-t.Height)>t.Height/4)continue; best=Math.Min(best,System.Numerics.BitOperations.PopCount(h^H(j))); } all++; if(d<best)h1++; dp.Add(d); dn.Add(best);} }
  Console.WriteLine($"{z,-10} pHash right-nearest {h1*100.0/all:F1}%  own distance med/max {dp.OrderBy(x=>x).ElementAt(dp.Count/2)}/{dp.Max()}  nearest other min/med {dn.Min()}/{dn.OrderBy(x=>x).ElementAt(dn.Count/2)}"); } }
Console.WriteLine($"total {sw.Elapsed.TotalSeconds:F0}s");
ulong H(int j)=>HC.D.GetOrAdd(j,k=>PHash(tpl[k].m));
static class HC{public static ConcurrentDictionary<int,ulong> D=new();}

static class SC{public static double V;}
