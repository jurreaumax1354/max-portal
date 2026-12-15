// Synthetic Twin film: orthographic rays against articulated ellipsoids; metres of height.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>
using namespace std;
constexpr int W=640,H=360;
unsigned char rgb[H][W][3];float depth[H][W];
void pixel(int x,int y,int color,double light){for(int c=0;c<3;c++)rgb[y][x][c]=clamp(int(((color>>(16-8*c))&255)*light),0,255);}
void part(double X,double Y,double Z,double w,double h,int color){
 for(int y=max(0,int(Y-h));y<=min(H-1,int(Y+h));y++)for(int x=max(0,int(X-w));x<=min(W-1,int(X+w));x++){
 double u=(x-X)/w,v=(y-Y)/h,r=1-u*u-v*v;if(r<0)continue;
 double n=sqrt(r),d=Z+n*w;if(d<depth[y][x])continue;depth[y][x]=d;
 pixel(x,y,color,.45+.66*max(0.,-.4*u-.6*v+.69*n)+.12*pow(n,16));}}
void arena(bool court){
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
 depth[y][x]=-1000;int b=y/6;unsigned hash=(x/4+171*b)*2654435761u;
 int c=(y%37<4)?0x5190ac:y%6<2?0x142331:hash%4==1?0xba7450:hash%3?0x596478:0x204887;
 if(y>=69&&y<345){int a=abs(x-320),v=abs(y-207);c=0x122935;
 if(a<305&&v<127){if(court){c=0xd7a265;if(a>196&&v<45)c=0x225471;
 if(abs(hypot(a-268,v)-106)<1.2||abs(hypot(a,v)-34)<1.1||a<1||((a==196||a==197)&&v<46)||(a>196&&v==45))c=0xfff6d7;}
 else{c=(a/26)%2?0x317357:0x387e57;if(a>260)c=a==261?0xffffff:0x1d4665;
 if(a<=260&&(a%52==0||(a%10==0&&abs(v-34)<4)))c=0xd3e5c8;}
 if(a>=302||v>=124)c=0xffffff;}}
 double light=1.03-.18*pow((x-320.)/320,2);if(court&&y>80)light+=.07*cos(y*1.3)+.05*cos(x*.08);
 pixel(x,y,c,light);}}
int main(int argc,char**argv){if(argc!=2)return 1;bool court=string(argv[1])=="NBA";int count=court?5:11;
 for(int f=0;f<288;f++){double bx,bz,h;if(scanf("%lf%lf%lf",&bx,&bz,&h)!=3)return 2;arena(court);
 for(int i=0;i<2*count;i++){
 double x,z,p,j;if(scanf("%lf%lf%lf%lf",&x,&z,&p,&j)!=4)return 2;
 double X=320+300*x,Z=207+121*z,S=court?1.55:1.13,Y=Z-j*10*S;
 int kit=i<count?0x23cde2:0xfd6d41,skin=i%3?0x924f33:0xe7aa79;
 part(X-4,Z,0,12*S,3*S,0x243937);
 auto draw=[&](double dx,double dy,double w,double r,int color,double layer=0){part(X+dx*S,Y-dy*S,Z*3+layer,w*S,r*S,color);};
 for(int a:{-1,1}){double stride=a*sin(p)*5,foot=2+max(0.,a*cos(p)*4);
 draw(a*2+stride*.4,10,2.4,5,0x182336);draw(a*2+stride,foot+3,1.7,4,skin);draw(a*2+stride+1,foot,3,1.6,0xfefcef);
 draw(a*5-stride*.25,18,2.2,4.3,court?skin:kit);draw(a*5-stride*.65,14-a*cos(p)*2,1.6,3.5,skin,2);}
 draw(0,18,5.3,7,kit,2);draw(0,18,1.2,2.6,0xffffff,8);draw(0,26,3.1,3.7,skin);draw(0,28,3.5,court?1.8:3.5,court?0x251a17:0xeaf1ef,3);
 if(!court)draw(0,25,3.6,.9,0x26394c,5);}
 if(court)for(int s:{-1,1}){part(320+s*284,157,790,2,15,0xefffff);part(320+s*267,159,800,11,2,0xff450e);}
 part(320+300*bx,207+121*bz-h*(court?16:14),1000,5,court?5:3,court?0xff7625:0x85401f);
 if(fwrite(rgb,1,sizeof rgb,stdout)!=sizeof rgb)return 3;}}
