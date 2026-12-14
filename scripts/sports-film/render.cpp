// Local synthetic film pass: linear RGB triangles and vertex normals from the Twin rig.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>
using namespace std;
struct V {
 float x,y,z;
 float at(int k)const{return k==0?x:k==1?y:z;}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(float a)const{return {x*a,y*a,z*a};}
 float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
 V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
 V unit()const{return *this*(1/sqrtf(max(1e-16f,dot(*this))));}
};
struct Tri { V a,b,c,na,nb,nc,rgb; };
static_assert(sizeof(Tri)==84);
struct Node { V lo{1e6,1e6,1e6},hi{-1e6,-1e6,-1e6};int first,last,left=-1,right=-1; };
vector<Tri> tris;
vector<Node> tree;
int build(int i,int j){
 int k=tree.size();Node n;n.first=i;n.last=j;
 for(int t=i;t<j;t++)for(V p:{tris[t].a,tris[t].b,tris[t].c}){
 n.lo={min(n.lo.x,p.x),min(n.lo.y,p.y),min(n.lo.z,p.z)};
 n.hi={max(n.hi.x,p.x),max(n.hi.y,p.y),max(n.hi.z,p.z)};}
 tree.push_back(n);
 if(j-i>6){V size=n.hi-n.lo;int axis=size.x>size.y?0:1;if(size.z>size.at(axis))axis=2;
 int mid=(i+j)/2;
 auto center=[axis](const Tri&t){return (t.a+t.b+t.c).at(axis);};
 nth_element(tris.begin()+i,tris.begin()+mid,tris.begin()+j,[&](const Tri&a,const Tri&b){return center(a)<center(b);});
 int l=build(i,mid),r=build(mid,j);tree[k].left=l;tree[k].right=r;}
 return k;
}
struct Hit{float dist=80;V norm{},color{};};
bool trace(V o,V d,Hit& h,bool shadow=false){
 V inv{1/d.x,1/d.y,1/d.z};int stack[48]={0},size=1;bool found=false;
 while(size){auto &n=tree[stack[--size]];float near=0,far=h.dist;
 for(int a=0;a<3;a++){float l=(n.lo.at(a)-o.at(a))*inv.at(a),r=(n.hi.at(a)-o.at(a))*inv.at(a);near=max(near,min(l,r));far=min(far,max(l,r));}
 if(near>far)continue;
 if(n.left>=0){stack[size++]=n.left;stack[size++]=n.right;continue;}
 for(int i=n.first;i<n.last;i++){
 const auto&t=tris[i];V e=t.b-t.a,f=t.c-t.a,p=d.cross(f),s=o-t.a;
 float det=e.dot(p);if(fabs(det)<1e-10)continue;
 float u=s.dot(p)/det;if(u<0||u>1)continue;
 V q=s.cross(e);float v=d.dot(q)/det;if(v<0||u+v>1)continue;
 float z=f.dot(q)/det;if(z<.0002||z>=h.dist)continue;
 if(shadow)return true;
 V normal=(t.na*(1-u-v)+t.nb*u+t.nc*v).unit();
 h={z,normal.dot(d)<0?normal:normal*(-1),t.rgb};found=true;}}
 return found;
}
const V white{1,1,1};
float fract(float x){return x-floorf(x);}
float noise(int x,int y){unsigned h=unsigned(x)*1597334677u+unsigned(y)*3812015801u;h=(h^(h>>16))*2246822519u;return (h^(h>>13))*.00000000023283064f;}
// Defocused terraces, LED ribbon and banks of lamps in angular coordinates.
V stands(V d,bool field){
 float x=atan2f(d.x,-d.z),y=d.y+.031f;
 float row=y*132,seat=x*111;float n=noise(floorf(seat),floorf(row));
 V c=V{.016,.026,.05}*(.55+fract(row));
 if(y>.19&&field)c={.29,.48,.83};
 else if(y>0&&y<.19&&fract(seat/19)>.06)c=c+(n>.69?V{.39,.19,.095}:V{.13,.21,.34})*(n*(.27+.73*sin(fract(row)*3.14)));
 if(y>0&&y<.19){
  float local=fract(seat)-.5, height=fract(row);
  if(local*local+(height-.29)*(height-.29)<.051)c=V{.64,.33,.21}*(.22+.78*n);
  if(height>.49&&abs(local)<.41)c=(n>.55?V{.63,.072,.032}:V{.041,.21,.42})*(.12+.8*noise(int(seat),int(row)+7));
  if(fract(seat/23)<.055)c=V{.22,.23,.26}*(.32+.58*fract(row));
 }
 if(fabs(y-.088)<.007)c=fract(x*3)>.45?V{.02,.32,.68}:V{.88,.18,.039};
 float l=fabs(y-.175),b=abs(fract(x*2.5f)-.5f);return c+V{.82,.92,1}*(.00038/(.00005+l*l+powf(max(0.f,b-.12f),2)));
}
float travel;
V shade(V o,V d,bool field,int sample){
 Hit h;float ground=d.y<0?-o.y/d.y:1000;h.dist=ground;
 bool actor=trace(o,d,h);V p=o+d*h.dist;
 if(!actor&&ground>21){
 V blurred{};
 for(int j=-2;j<=2;j++)blurred=blurred+stands(d+V{.0024f*j,.0023f*(sample-1.5f),0},field)*.2;
 return blurred;
 }
 float rand=noise(int(p.x*1100),int(p.z*1100));
 if(!actor){float world=p.z+travel;h.norm={0,1,0};
 if(field){h.color=V{.038,.21,.072}*(.7+.4*rand+.14*(fract(world/9.14)>.5));
 if(fract((world+1)/4.57)<.024||(fract(world/.914)<.075&&fabs(p.x-1.2)<.31))h.color=white*.8;}
 else {float plank=floorf(p.x*7);float seam=fract(world*.5+noise(plank,0));
 float grain=sinf(490*p.x+2*sinf(world*3+plank)+noise(plank,4)*6);
 h.color=V{.64,.33,.13}*(.83+.18*noise(plank,2)+.075*rand+.032*grain);
 if(fract(p.x*7)<.018||seam<.002)h.color=h.color*.4;
 if(abs(p.x-2.45)<.04||abs(hypotf(p.x,world+5)-6.75)<.04)h.color=white;}}
 V n=h.norm;V light=V{-.67f+sample*.021f,1,.56f}.unit();Hit blocker;
 float diffuse=max(0.f,n.dot(light));
 if(diffuse&&trace(p+n*.001,light,blocker,true))diffuse=0;
 float rim=powf(1+min(0.f,n.dot(d)),3);
 float shine=powf(max(0.f,n.dot((light-d).unit())),42)*diffuse;
 // Sample a finite hemisphere around the normal to darken creases and foot contact.
 V tangent=n.cross(fabs(n.x)<.8f?V{1,0,0}:V{0,1,0}).unit();
 V across=n.cross(tangent);
 V ambientRay=(n+tangent*(sample%2?.64f:-.64f)+across*(sample<2?.64f:-.64f)).unit();
 Hit nearby;nearby.dist=actor?.16f:.52f;
 float ambient=trace(p+n*.001,ambientRay,nearby,true)?.44f:1.f;
 V c=h.color*((.31+.11*n.y)*ambient+diffuse*1.08)+V{.63,.81,1}*(rim*.13+shine*.33);
 if(!actor&&!field){V r{d.x,-d.y,d.z};Hit refl;float reflectivity=.075f+.34f*rim;
 c=c*(1-reflectivity)+(trace(p,r,refl)?refl.color:stands(r,false))*reflectivity;}
 return c;
}
int main(int argc,char**argv){
 if(argc!=2||(strcmp(argv[1],"nfl")!=0&&strcmp(argv[1],"nba")!=0))return 1;
 bool field=strcmp(argv[1],"nfl")==0;constexpr int W=640,H=360;
 vector<unsigned char> frame(W*H*3);int count;float clock;
 for(;;){size_t bytes=fread(&count,1,sizeof(count),stdin);
 if(bytes==0){if(ferror(stdin))return 1;break;}
 if(bytes!=sizeof(count)||count<1||count>1000000||fread(&clock,1,sizeof(clock),stdin)!=sizeof(clock)||!isfinite(clock)||clock<0||clock>1)return 1;
 tris.resize(count);if(fread(tris.data(),sizeof(Tri),count,stdin)!=size_t(count))return 1;
 tree.clear();build(0,count);
 travel=clock*5.1f;
 V eye{1.6f-clock*2.3f,1.17f+.2f*clock,3.7f-clock*.62f};V view=(V{0,1,0}-eye).unit(),right=view.cross({0,1,0}).unit(),up=right.cross(view);
 #pragma omp parallel for schedule(dynamic,4)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
 V rgb{};
 for(int i=0;i<4;i++){float u=(x+.25f+.5f*(i%2)-W*.5f)/H,v=(H*.5f-y-.25f-.5f*(i/2))/H;
 V d=(view*1.38+right*u+up*v).unit();rgb=rgb+shade(eye,d,field,i)*.25;}
 for(int k=0;k<3;k++){float c=max(0.f,rgb.at(k));frame[3*(y*W+x)+k]=255*sqrtf(min(1.f,c*1.18f/(.82f+c*.58f)));}}
 if(fwrite(frame.data(),1,frame.size(),stdout)!=frame.size())return 1;}
}
