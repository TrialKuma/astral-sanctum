"use strict";
// All dimensions in metres. +Z is the approach, +X the exterior return stair.
// The same survey generates the Blender kit, invisible solids and guided routes.
const Reaches = (()=>{
const catalogue=[
 ["port","南埃比斯度","拾潮大船坞","南港外湾 · 触礁与打捞",19,12,11.2,5.6,
 "收货大堂 船材回廊 理缆上厅 露天修造甲板","验货房 打捞仓 船工食堂 绞盘房 制图室 航海档案室","ledger cargo feast wheel station shelves","#e6ab69"],
 ["north-ebisdo","北埃比斯度","悬潮互市","水货栈市 · 海里的街道",18,12,13,6.4,
 "水货栈市 听雨栈廊 珠母行 迎潮台","盐封货栈 验珠间 潮汐房 渔户食堂 取货台 契簿房","cargo shell ledger feast shell shelves","#6dd5d0"],
 ["plorant","博洛伦","博洛伦特纳大学院","三陆集市上空 · 魔晶与封禁",20,12,12,6,
 "矿晶展厅 铭文长廊 术式大厅 封晶院前庭","原矿室 鉴定室 典籍室 译文室 校准室 推演室","crystal ledger shelves station crystal nocturne","#c9a8fc"],
 ["wood","鹿角林","鹿冠巡林庭","西林 · 苔角与伐木",11,8.2,10,5,
 "巡林大厅 林冠走廊 守林厅","储木间 野餐室 护林站 林志库 角雕室 观察室","cargo feast ledger shelves antler station","#b6d693"],
 ["bell","沉钟采场","百钧悬钟楼","矿脊 · 铜钟与井架",12,7.8,10.4,5.2,
 "铸钟大堂 悬索廊 校音厅","铸件库 采场簿室 绞车室 工匠食堂 试钟间 图样室","cargo ledger wheel feast bell station","#e4a766"],
 ["reed","苇舟汊","三穗渔灯栈","苇荡 · 芦花与长灯",10.4,7,9.6,4.8,
 "渡船厅 晾网廊 掌灯台","渔获仓 渡船饭铺 芦花账房 结网间 渔灯室 水道间","cargo feast ledger wheel beacon station","#ecd288"],
 ["salt","绯盐田","绯晶晒盐台","盐渠 · 结晶与红畦",11.5,7.3,10,5,
 "过秤厅 霜盐廊 采光厅","装盐栈 秤房 盐花室 工棚食堂 渠道室 结晶房","cargo ledger salt feast station salt","#ffab94"],
 ["sail","白帆台地","逐风翼磨坊","领航营地 · 帆布风轮",10.8,7.4,10.4,5.2,
 "领航厅 风向回廊 驱磨厅","粮栈领用处 烘焙坊 翼轴室 领航室 制帆间 风向图室","cargo feast wheel station wheel nocturne","#dae3bb"],
 ["tide","听潮滩","回音螺殿","潮仪下埠 · 珠母与回声",11.4,7.6,9.6,4.8,
 "听潮厅 宽潮廊 螺音厅","贝货库 潮历室 采珠室 读谱间 回响室 观测室","cargo ledger shell shelves shell nocturne","#82dbe5"],
 ["kiln","雾炉隘","三炉铸堡","双印潮闸 · 火与雾",11.2,8.1,10,5,
 "锻造厅 引火廊 双印厅","矿砂房 燃炉室 计件室 搅炉间 炉温室 铸样室","cargo kiln ledger wheel kiln station","#ff9968"],
 ["star","逆星台","缺月守夜宫","观星山脊 · 守夜星火",12.6,7.6,11,5.4,
 "守夜厅 缀星廊 初月厅","星屑间 星历房 典籍楼 守夜室 月相馆 观星室","crystal nocturne shelves feast star station","#b9b7ff"]
].map(([id,map,name,theme,W,B,D,H,halls,rooms,stock,color],i)=>({id,map,name,theme,W,B,D,H,color,large:i<3,halls:halls.split(" "),rooms:rooms.split(" "),stock:stock.split(" ")}));
const routes={
  "port":[[0,12.77],[0,9.63],[-15.6,6.4],[-16.43,5.6],[-19.57,5.6],[-24.5,5.6,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-24.5,1.57],[-24.5,-1.57],[-24.5,-5.6,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[-29.43,-5.6],[-32.57,-5.6],[-27.6,-3.6],[-25.2,-0.8],[-24.5,9.63],[-24.5,12.77],[-1.6,12.4],[9.6,0.8],[12,-8.4],[13,-9.63],[13,-12.77],[16,-6.8],[17.43,-5],[20.57,-5],[25,0,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[25,9.63],[25,12.77],[22.4,-2.4],[16.4,-6.4],[-13,-7.25],[-13,7.25],[-13,-7.25],[9.6,-5.2],[11.2,6.4],[14,7.45],[14,-7.05],[16.8,-6],[16.8,6.8],[14,9.63],[14,12.77],[-13,12.77],[-13,9.63],[-26.5,6.57],[-26.5,3.43],[-26.5,-3.1,{"yaw":0,"tilt":0.23,"hold":0.91}],[-23.57,-5],[-20.43,-5],[-19.6,-6.4],[-17.2,-7.25],[-17.2,7.25],[0,6],[0,-8.1],[10,-9.63],[10,-12.77],[12.4,-7.2],[14.43,-5.1],[17.57,-5.1],[23.5,-5.1,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[23.5,-9.63],[23.5,-12.77],[23.5,-0.57],[23.5,2.57],[23.5,6.1,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[17.57,6.1],[14.43,6.1],[1.2,2],[-1.2,-6],[-15,-9.63],[-15,-12.77],[-10.8,6.4],[-8,7.25],[-8,-7.25],[0,-6.54],[0,9.7,{"yaw":3.141592653589793,"tilt":0.25,"hold":1.62}],[0,-6.54],[-8,-7.25],[-8,7.25],[10.8,2],[15.2,-4.4],[22.8,-10.4],[24.8,-12.8],[33.82,-13.2],[33.82,12.98],[33.82,16.57],[0,16.57],[0,26.2]],
  "north-ebisdo":[[0,14.57],[0,11.43],[15,7.57],[15,4.43],[15,0.5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[15,-3.43],[15,-6.57],[17,-9,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[14.2,-10.2],[13,-11.43],[13,-14.57],[14.6,-9.8],[24,-6.57],[24,-3.43],[23,-6.2],[14.6,-9.8],[11.8,-14.6],[-6,-14.57],[-6,-11.43],[-5.8,-6.6],[-12.43,0],[-15.57,0],[-19.5,0,{"yaw":0,"tilt":0.23,"hold":0.91}],[-23.43,0],[-26.57,0],[-5.8,0.6],[7.4,0.6],[8.15,-2],[-8.15,-2],[-10.43,-6],[-13.57,-6],[-17,-0.57],[-17,2.57],[-19.4,-4.2],[-21,-6,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[-18.2,-1.4],[-17.8,1],[-17.8,2.2],[-26.2,3.8],[-26.2,9],[-22,11.43],[-22,14.57],[-21,11.8],[5.4,9],[14.5,-0.43],[14.5,-3.57],[14.5,-7.5,{"yaw":0,"tilt":0.23,"hold":0.91}],[9.57,-7.5],[6.43,-7.5],[11.8,-5.4],[13.8,-2.6],[17,11.43],[17,14.57],[15.8,11.8],[-8.6,8.6],[-10.85,6.3],[-26.95,6.3],[-10.85,6.3],[-7,9],[25,8.2],[25,8.05],[25,-8.05],[16,-11.43],[16,-14.57],[16.57,7],[13.43,7],[8.5,7,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[3.57,7],[0.43,7],[-3.8,-1.8],[-5.4,-7.4],[-17,-11.43],[-17,-14.57],[-10.6,7],[-8,8.05],[-8,-8.05],[0,-7.84],[0,11.5,{"yaw":3.141592653589793,"tilt":0.25,"hold":1.62}],[0,-7.84],[-8,-8.05],[-8,8.05],[-5.4,7],[1.8,-0.6],[7,-1.4],[17.4,-14.6],[32.82,-15],[32.82,14.38],[32.82,18.04],[0,18.04],[0,28]],
  "wood":[[0,11.57],[0,8.43],[7.43,4],[10.57,4],[14.1,4,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[14.1,8.43],[14.1,11.57],[12.2,6.8],[7.4,2.4],[3.8,-4],[-3.4,-8],[-5,-8.43],[-5,-11.57],[-6.6,-8.4],[-7.8,-7.2],[-8.43,-5],[-11.57,-5],[-14.6,-4,{"yaw":0,"tilt":0.23,"hold":0.91}],[-14.6,0.43],[-14.6,3.57],[-5,4.75],[-5,-8.55],[8.2,-5.2],[8.43,-5],[11.57,-5],[14.6,0,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[14.6,8.43],[14.6,11.57],[5,11.57],[5,8.43],[3.8,11.2],[-15,11.57],[-15,8.43],[-12.65,7],[0.65,7],[5.43,4.5],[8.57,4.5],[13.1,4.5,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[13.1,0.57],[13.1,-2.57],[13.1,-5.5,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[13.1,-8.43],[13.1,-11.57],[12.2,-8.8],[8.57,-5.5],[5.43,-5.5],[-1,-8.43],[-1,-11.57],[-3.43,-5],[-6.57,-5],[-12.1,-5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-12.1,-1.57],[-12.1,1.57],[-12,-8.43],[-12,-11.57],[-21.35,-12],[-21.35,11.78],[-21.35,15.04],[0,15.04],[0,20]],
  "bell":[[0,11.97],[0,8.83],[8.43,-4],[11.57,-4],[14.9,0,{"yaw":0,"tilt":0.23,"hold":0.91}],[14.9,8.83],[14.9,11.97],[1.6,11.6],[-9,-8.83],[-9,-11.97],[-6.95,-6.5],[6.95,-6.5],[7.43,-4.7],[10.57,-4.7],[14.4,-4.7,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[14.4,-0.57],[14.4,2.57],[11,8.83],[11,11.97],[-6,11.97],[-6,8.83],[-8.43,5.2],[-11.57,5.2],[-14.9,5.2,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-14.9,1.57],[-14.9,-1.57],[-14.9,-5.2,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-11.57,-5.2],[-8.43,-5.2],[-8.8,4.4],[-14.9,8.83],[-14.9,11.97],[-6.8,11.6],[-4.4,8.8],[6,8.8],[6.95,6.2],[-6.95,6.2],[-7.43,5.2],[-10.57,5.2],[-13,8.83],[-13,11.97],[-14.4,5.2,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-14.4,1.57],[-14.4,-1.57],[12,-8.83],[12,-11.97],[14.4,-1.57],[14.4,1.57],[14.4,5.2,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[10.57,5.2],[7.43,5.2],[6,8.8],[-6,8.8],[-8,6],[-10.4,6],[-14,11.6],[-21.95,12.4],[-21.95,-12.18],[-21.95,-12.51],[22.7,-12.51],[22.7,15.44],[0,15.44],[0,20.4]],
  "reed":[[0,11.17],[0,8.03],[5.43,4.3],[8.57,4.3],[12.2,4.3,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[12.2,8.03],[12.2,11.17],[10.8,7.6],[5.6,3.2],[5.6,-2],[8,-4.8],[8,-8],[6,-8.03],[6,-11.17],[4.4,-8],[-5.2,-8],[-7.03,-4.8],[-10.17,-4.8],[-13,-4.8,{"yaw":0,"tilt":0.23,"hold":0.91}],[-15.83,-4.8],[-18.97,-4.8],[-14.8,-3.2],[-13,-1.57],[-13,1.57],[-13,4.8,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-13,8.03],[-13,11.17],[-12,-2],[-5.6,-7.2],[-3.3,-8.2],[-3.3,3.97],[-6.8,4],[-11,8.03],[-11,11.17],[-12.9,2.57],[-12.9,-0.57],[-9.97,-3],[-6.83,-3],[-12.9,-4.3,{"yaw":0,"tilt":0.23,"hold":0.91}],[-7.2,-2],[-6,3.2],[2,3.2],[8.4,-3.6],[8.43,-4.3],[11.57,-4.3],[13.7,-4.3,{"yaw":0,"tilt":0.23,"hold":0.91}],[13.7,-0.57],[13.7,2.57],[11,8.03],[11,11.17],[9.6,8],[5.2,4],[-5.6,4],[-6.55,6.6],[6.55,6.6],[7.43,-4.3],[10.57,-4.3],[13.2,-4.3,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[13.2,-8.03],[13.2,-11.17],[0,-11.17],[0,-8.03],[-1.6,-6.4],[-11,8.03],[-11,11.17],[20.22,11.6],[20.22,-11.38],[20.22,-11.71],[-19.5,-11.71],[-19.5,14.64],[0,14.64],[0,19.6]],
  "salt":[[0,11.57],[0,8.43],[0,-7.88],[1,-8.43],[1,-11.57],[13.9,-11.57],[13.9,-8.43],[13.9,-5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[13.9,-1.57],[13.9,1.57],[13.9,5,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[13.9,8.43],[13.9,11.57],[12.2,6.8],[10.57,5],[7.43,5],[-8.2,3.2],[-11.4,-5.6],[-14,-6.65],[-14,6.65],[-14,8.43],[-14,11.57],[12,11.57],[12,8.43],[14.9,2.57],[14.9,-0.57],[14.9,-4.5,{"yaw":-0.28,"tilt":0.23,"hold":0.91}],[12.57,-5],[9.43,-5],[8.6,4],[-5.8,4],[-6.65,6.6],[6.65,6.6],[7.43,5.5],[10.57,5.5],[13.9,5.5,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[13.9,2.57],[13.9,-0.57],[6.57,-6],[3.43,-6],[0,-6,{"yaw":0,"tilt":0.23,"hold":0.91}],[-3.43,-6],[-6.57,-6],[-14,-8.43],[-14,-11.57],[-13.9,-0.57],[-13.9,2.57],[-13.9,5.5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-10.57,5.5],[-7.43,5.5],[-5.4,4],[6.2,-1.2],[13,-8.43],[13,-11.57],[-20.95,-12],[-20.95,11.78],[-20.95,15.04],[0,15.04],[0,20]],
  "sail":[[0,11.97],[0,8.83],[-8.43,-5.2],[-11.57,-5.2],[-14.1,-5.2,{"yaw":0,"tilt":0.23,"hold":0.91}],[-16.63,-5.2],[-19.77,-5.2],[-3.2,-4],[6.4,-4],[8,-8.83],[8,-11.97],[13.1,-1.57],[13.1,1.57],[13.1,5.2,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[13.1,8.83],[13.1,11.97],[12.4,-1.6],[7.35,-6.7],[-6.35,-6.7],[-6.43,-4.7],[-9.57,-4.7],[-13.1,-4.7,{"yaw":0,"tilt":0.23,"hold":0.91}],[-13.1,-0.57],[-13.1,2.57],[-11,8.83],[-11,11.97],[5,11.97],[5,8.83],[6,11.6],[13.6,11.97],[13.6,8.83],[13.6,0,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[10.57,-4],[7.43,-4],[-5.6,-4],[-5.3,-4.35],[-5.3,9],[-4,8.83],[-4,11.97],[-5.2,9.2],[-8,8],[-8.93,3],[-12.07,3],[-14.35,0,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[-14.35,-8.83],[-14.35,-11.97],[3,-11.97],[3,-8.83],[4.43,-5.7],[7.57,-5.7],[12.1,-5.7,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[12.1,-2.57],[12.1,0.57],[-3.2,9.6],[-3.2,11.6],[21.02,12.4],[21.02,-12.18],[21.02,-12.51],[-20.3,-12.51],[-20.3,15.44],[0,15.44],[0,20.4]],
  "tide":[[0,11.17],[0,8.03],[8.5,6.57],[8.5,3.43],[8.5,0,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[8.5,-3.43],[8.5,-6.57],[-1,-8.03],[-1,-11.17],[-2.4,-8],[-10.8,-3.6],[-14,-0.57],[-14,2.57],[-14,5.3,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[-17.43,5.3],[-20.57,5.3],[-16,3.6],[-12.8,-0.4],[-8.4,-0.4],[-7.6,1.2],[-7.6,5.6],[-5,6.45],[-5,-6.45],[-9.43,-4.8],[-12.57,-4.8],[-15,-4.8,{"yaw":0,"tilt":0.23,"hold":0.91}],[-15,-1.57],[-15,1.57],[-15,4.8,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-12.57,4.8],[-9.43,4.8],[-6,8.03],[-6,11.17],[-15,11.17],[-15,8.03],[-12,5.6],[-2.4,5.6],[-2,1.2],[6,0.57],[6,-2.57],[6,-5.3,{"yaw":0,"tilt":0.23,"hold":0.91}],[8.43,-5.3],[11.57,-5.3],[12.4,7.2],[13,8.03],[13,11.17],[12.4,4.8],[12.4,-5.6],[15,-6.45],[15,6.45],[12.4,5.6],[12,-8.03],[12,-11.17],[-5,-11.17],[-5,-8.03],[-6.43,-3],[-9.57,-3],[-13.5,0,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-13.5,-8.03],[-13.5,-11.17],[21.82,-11.6],[21.82,11.38],[21.82,14.64],[0,14.64],[0,19.6]],
  "kiln":[[0,11.57],[0,8.43],[2.43,5.5],[5.57,5.5],[7,5.5,{"yaw":-2.8,"tilt":0.23,"hold":0.91}],[7,2.57],[7,-0.57],[6.9,-6.8],[5,-8.43],[5,-11.57],[3.7,-8.8],[-6.7,-6.8],[-8.43,-5],[-11.57,-5],[-14.65,-5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-14.65,-1.57],[-14.65,1.57],[-14.65,5,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[-14.65,8.43],[-14.65,11.57],[-16.7,6.4],[-17.73,5],[-20.87,5],[-17.9,4],[-10.7,-4.4],[-6.3,-6.8],[14.5,-6.8],[15.7,-5.2],[15.7,5.6],[13,6.65],[13,-6.65],[10.1,-5.6],[10,8.43],[10,11.57],[-4,11.57],[-4,8.43],[-8.13,5.5],[-11.27,5.5],[-14.5,5.5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-14.5,8.43],[-14.5,11.57],[-14.5,2.57],[-14.5,-0.57],[-14.5,-4.5,{"yaw":0,"tilt":0.23,"hold":0.91}],[-11.27,-4.5],[-8.13,-4.5],[-7.1,0],[7.3,1.2],[8.15,3.8],[-5.15,3.8],[-7.5,-2.4],[-7.43,-3.5],[-10.57,-3.5],[-14.15,-3.5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-14,-8.43],[-14,-11.57],[-14.15,1.43],[-14.15,4.57],[-7.5,4.4],[-3.9,1.2],[7.3,-1.2],[10,-8.43],[10,-11.57],[22.12,-12],[22.12,11.78],[22.12,15.04],[0,15.04],[0,20]],
  "star":[[0,12.57],[0,9.43],[-8.43,-4],[-11.57,-4],[-15.1,0,{"yaw":0,"tilt":0.23,"hold":0.91}],[-15.1,9.43],[-15.1,12.57],[-12.4,-2.2],[-10.4,-3.4],[2,-9.43],[2,-12.57],[3.6,-9.4],[8.2,-8.85],[8.2,5.25],[7.8,9.43],[7.8,12.57],[16.6,12.57],[16.6,9.43],[16.6,0,{"yaw":0,"tilt":0.23,"hold":0.91}],[14.57,-2],[11.43,-2],[10.8,-8.2],[-5.6,-7.8],[-7.43,-5],[-10.57,-5],[-14.6,-5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-14.6,-0.57],[-14.6,2.57],[-15,9.43],[-15,12.57],[-13.6,9.4],[-7.2,5],[4.4,5],[5.45,7.75],[-8.65,7.75],[-14.6,2.57],[-14.6,-0.57],[-14.6,-5,{"yaw":1.57,"tilt":0.23,"hold":0.91}],[-10.57,-5],[-7.43,-5],[-4,-5,{"yaw":-1.57,"tilt":0.23,"hold":0.91}],[-4,-9.43],[-4,-12.57],[5,-12.57],[5,-9.43],[6.4,-12.6],[14.6,-12.57],[14.6,-9.43],[14.6,0,{"yaw":3.14,"tilt":0.23,"hold":0.91}],[10.57,3],[7.43,3],[-4,2.57],[-4,-0.57],[-8,-4.2],[-15,-9.43],[-15,-12.57],[-22.35,-13],[-22.35,12.38],[-22.35,16.04],[0,16.04],[0,21]]
};
function plan(meta,connected=false){
 const {W,B,D,H,id,large}=meta, F=W+B,L=H,S=large?8:5.1,R=.38,A=1.88,westExit=["wood","bell","salt","star"].includes(id),frontExit=["bell","sail","reed"].includes(id),sideX=westExit?-F-2.15:F+2.82,
   J=(D+L)/2,C=(S+A+W)/2,E=W+B/2,outZ=large?D+15:D+10,front=4.4;
 const deck={minX:-F-4,maxX:F+6,minZ:-D-7,maxZ:outZ+3};
 const clamp=(t,a=0,b=1)=>Math.max(a,Math.min(b,t));
 const campus=id==="plorant",extra=[],pads=[],slabs=[],rails=[],doors=[],stairs=[],blocks=[],walls=[],rooms=[],props=[],columns=[];
 const solid=(x,y,z,w,h,d,kind="wall")=>blocks.push({x,y,z,w,h,d,kind});
 const slab=(k,x1,x2,z1,z2,type="hall")=>slabs.push({x1,x2,z1,z2,y:k*H,type});
 function rail(k,x,z,X,Z){
   rails.push({x,z,X,Z,y:k*H});solid((x+X)/2,k*H,(z+Z)/2,Math.abs(x-X)+.14,1.13,Math.abs(z-Z)+.14,"rail");
 }
 function door(level,x,z,q,w,name,style){
   doors.push({level,x,z,q,w,name,style,id:doors.length,y:level*H,side:!!(q%2)});
 }
 function wall(k,q,b,start,end,role,height=H){
   const side=q%2,holes=doors.filter(d=>d.q===q&&d.level===k&&(side?d.x:d.z)===b&&(side?d.z:d.x)>start&&(side?d.z:d.x)<end).sort((a,b)=>side?a.z-b.z:a.x-b.x);
   let from=start;
   function add(l,r,h,y=k*H){
     if(r-l<.01)return;
     const x=side?b:(r+l)/2,z=side?(r+l)/2:b,w=r-l;
     walls.push({x,y,z,q,w,h,k,role});
     solid(x,y,z,side?1.16:w,h,side?w:1.16);
   }
   for(const d of holes){
      const t=side?d.z:d.x;
      add(from,t-d.w/2,height);add(t-d.w/2,t+d.w/2,height-3.6,k*H+3.6);from=t+d.w/2;
   }
   add(from,end,height);
 }
 function stair(k,x,z0,z1,h,name){
   stairs.push({name,x,y:k*H,h,z0,z1,n:Math.round(h/.2),w:A*2});
   for(const sign of [-1,1])solid(x+sign*A,k*H,(z0+z1)/2,.16,h+1.2,Math.abs(z0-z1),"stringer");
   solid(x,k*H,z1,A*2,h-.44,.16,"end");
 }
 function prop(type,x,y,z,q,w,h,d){
   props.push({type,x,y,z,q,w,h,d});
   solid(x,y,z,q%2?d:w,h,q%2?w:d,"furniture");
 }
 slab(0,deck.minX,deck.maxX,deck.minZ,deck.maxZ,"quay");
 rail(0,deck.minX,deck.minZ,deck.maxX,deck.minZ);
 for(const x of [deck.minX,deck.maxX]){
   rail(0,x,deck.minZ,x,campus?18:deck.maxZ);if(!campus)rail(0,x,deck.maxZ,Math.sign(x)*3.5,deck.maxZ);else rail(0,Math.sign(x)*3.5,deck.maxZ,Math.sign(x)*31,deck.maxZ);
 }
 // Each brief is in metres. Doors are specified once, including the
 // connecting door where two rooms share an edge. N is the back facade.
 const courts=[],landmarks=[],flights=[],voids=[];
 function buildDistrict(){
   const edges=new Map(),key=(k,q,b)=>[k,q,b].join("/");
   function seam(k,q,b,l,r){
     if(Math.abs(b)===(q?F:D))return;
     const h=key(k,q,b);if(!edges.has(h))edges.set(h,[]);
     edges.get(h).push([l,r]);
   }
   function bay(i,k,l,r,a,b,...gates){
     const x=(l+r)/2,z=(a+b)/2,name=meta.rooms[i];
     rooms.push({i,k,x,y:k*H,z,l,r,a,b,name,s:Math.sign(x)});
     for(const u of [l,r])seam(k,1,u,a,b);
     for(const v of [a,b])seam(k,0,v,l,r);
     for(const gate of gates){
       const c=gate[0],side=c==="W"||c==="E",u=gate.length>1?Number(gate.slice(1)):side?z:x;
       const p=side?(c==="W"?l:r):u,t=side?u:(c==="N"?a:b);
       const q=side?(p===-F?3:1):(t===-D?2:0);
       const outer=side?Math.abs(p)===F:Math.abs(t)===D;
       door(k,p,t,q,3.08,name+(outer?"外门":"门"),(i+k+(outer?1:0))%3);
     }
   }
   function flight(k,line,start,end,label,cross=false){
     const y=k*H,h=H,w=A*2;
     const f={name:label,x:line,y,h,z0:start,z1:end,n:Math.round(h/.2),w,cross};
     stairs.push(f);flights.push(f);
     function blocker(x,z,w,h,d,kind){if(cross)solid(z,y,x,d,h,w,kind);else solid(x,y,z,w,h,d,kind)}
     for(const s of [-1,1])blocker(line+s*A,(start+end)/2,.16,h+1.2,Math.abs(end-start),"stringer");
     blocker(line,end,w,h-.44,.16,"end");
     const l=line-A,r=line+A,a=Math.min(start,end),b=Math.max(start,end);
     voids.push([k+1,...cross?[a,b,l,r]:[l,r,a,b]]);
     const guard=(x,z,X,Z)=>cross?rail(k+1,z,x,Z,X):rail(k+1,x,z,X,Z);
     guard(l,start,l,end);guard(r,start,r,end);guard(l,start,r,start);
   }
   function open(k,l,r,a,b){
     voids.push([k,l,r,a,b]);courts.push({k,l,r,a,b});
     rail(k,l,a,r,a);rail(k,r,a,r,b);rail(k,r,b,l,b);rail(k,l,b,l,a);
   }
   function mark(name,x,z,w,d,h=H*2.7,y=0){
     landmarks.push({name,x,z,w,d,h,y});solid(x,y,z,w,h,d,"feature");
   }
   // The two additional exits feed the front and back outdoor walks.
   function gates(exit,p,q,u,v){
     door(0,exit,-D,2,3.6,"后门",2);
     for(const x of [p,q])door(1,x,D,0,3.38,"迎风廊门",1);
     door(2,u,frontExit?D:-D,frontExit?0:2,3.38,frontExit?"前栈门":"临海廊门",1);
     door(2,v,-D,2,3.38,"临海廊门",1);
   }
   door(0,0,D,0,4.4,"正门",0);
   switch(id){
   case "port": // Keel exposed along the full length, a transverse timber bridge overhead.
     gates(13,-13,14,-15,10);
     bay(0,0,-F,-18,0,D,"E","S");
     bay(1,0,-F,-18,-D,0,"S","W");
     bay(2,0,19,F,-D,D,"W-5","S");
     bay(3,1,-F,-22,-D,5,"E-5","S");
     bay(4,2,16,F,-D,1,"W","N");
     bay(5,2,16,F,1,D,"N","W");
     flight(0,14,5.8,-5.4,"船首梯");flight(1,-17.2,-5.6,5.6,"索具梯");flight(0,-13,-5.6,5.6,"下货梯");
     open(1,-11,10,-5.4,1.2);open(2,-5.6,-2,-5.4,1.2);open(2,2,10,-5.4,1.2);
     mark("修造船台",-.5,-2.1,18.8,4.7,H*1.58);
     prop("wheel",-.46,H,6.45,2,3.4,3.83,2.32);
     prop("cargo",-21,2*H,5,1,3.62,2.75,2.6);prop("station",-21,2*H,-4,1,3.6,2.1,1.78);
     break;
   case "north-ebisdo": // Two detached shops form parallel lanes in front of the dining house.
     gates(-6,-22,17,-17,16);
     bay(0,0,-25,-14,-6,6,"W","E");
     bay(1,0,10,20,-5,6,"N","S");
     bay(3,0,4,F,-D,-5,"S24","N13");
     bay(2,1,-F,-12,-D,1,"E","S-17");
     bay(4,1,8,21,-D,-2,"W","S");
     bay(5,2,2,15,1,D,"W","E");
     flight(0,-2,6.5,-6.5,"摊街石阶",true);flight(1,25,6.4,-6.4,"东行栈梯");flight(1,6.3,-12.5,-25.3,"西行栈梯",true);
     open(1,-7,5,2,8);open(2,-3,6,-7,-2);
     mark("珠母摊",-3.4,5.2,5.4,2.5,5.3);
     mark("鱼灯摊",-9,-9,4.6,2.2,4.4);
     mark("织贝摊",6.15,5.15,4.7,2.4,4.4);mark("盐鱼摊",-10,3.05,3.7,2.15,4.4);
     mark("契书摊",-19,1.3,5.5,2.2,4.4,2*H);
     break;
   case "wood": // A short flight leads west to a traverse through the canopy.
     gates(-5,-15,5,-12,-1);
     bay(0,0,-F,-10,-D,2,"E-5","S");
     bay(1,0,9,F,-2,D,"W","S");
     bay(2,1,10,F,-D,D,"W-5","S");
     bay(3,2,-F,-5,-D,0,"E","S");
     bay(4,2,7,F,-D,-1,"W","N");
     bay(5,2,7,F,-1,D,"N","W");
     flight(0,-5,3.1,-6.9,"树根梯");flight(1,7.0,-11,-1,"林冠横梯",true);
     open(1,-1,6,-5,4);open(2,-1,3.6,-4,2);
     mark("古鹿角木",1.4,-1,3.7,4.5);
     break;
   case "bell": // Successive cross flights face each other across the bell shaft.
     gates(-9,-6,11,-13,12);
     bay(0,0,10,F,-D,D,"W-4","S");
     bay(1,1,-F,-10,-D,0,"E","S");
     bay(2,1,-F,-10,0,D,"S","E");
     bay(3,1,9,F,-D,1,"W","S");
     bay(4,2,9,F,0,D,"W","N");
     bay(5,2,-F,-9,0,D,"N","E");
     flight(0,-6.5,-5.3,5.3,"井架北梯",true);flight(1,6.2,5.3,-5.3,"校音南梯",true);
     open(1,-4.3,4.3,-3,3.3);open(2,-5.8,5.8,-3.1,3.6);
     mark("悬钟井",0,0,5.5,5.3,H*2.25,3.45);
     prop("wheel",-15.4,0,-3,1,3.5,4.02,2.3);prop("cargo",-16.4,0,5,1,3.94,2.14,2.83);
     break;
   case "reed": // T-shaped wharf, a pair of net lofts and a single upstairs lamp house.
     gates(6,-11,11,-11,0);
     bay(0,0,-F,-8.6,-D,0,"E","W");
     bay(1,0,-F,-8.6,0,D,"N","S");
     bay(2,0,7,F,-1,D,"W","S");
     bay(3,1,-F,-8.4,-D,1,"E-3","S");
     bay(4,1,10,F,-D,1,"S","W");
     bay(5,2,9,F,-D,1,"N","W");
     flight(0,-3.3,-6.55,2.32,"船尾梯");flight(1,6.6,-4.9,4.9,"晾网横梯",true);
     open(1,3,7.5,-8,-4);open(2,-.8,5.6,-6,.6);
     mark("苇叶舟",5.24,-6.3,4.12,2.1,4.12);
     mark("晾网架",2.4,-3,5.2,1.6,6,H);
     break;
   case "salt": // Long salt pans separated by a narrow north-south causeway.
     gates(1,-14,12,-14,13);
     bay(0,0,9,F,-D,0,"N","S");
     bay(1,0,9,F,0,D,"W","S");
     bay(2,1,11,F,-D,1,"W-5","S");
     bay(3,2,-F,-9,1,D,"E","N");
     bay(4,2,9,F,1,D,"W","N");
     bay(5,2,-5,5,-D,-2,"W","E");
     flight(0,-14,-5,5,"装盐梯");flight(1,6.6,-5,5,"晒台横阶",true);
     open(1,-8,-1.6,-6,3);open(1,1.6,7.9,-6,3);
     mark("初卤池",-4.8,-1.5,5.7,8,3.4);mark("绯盐畦",4.7,-1.5,5.7,8,3.6);
     break;
   case "sail": // The elbow stair turns through ninety degrees at the main spindle.
     gates(8,-11,5,-4,3);
     bay(0,0,-F,-10,-D,0,"E","W");
     bay(1,0,8,F,0,D,"N","S");
     bay(2,1,9,F,-D,D,"W-4","S");
     bay(3,1,-F,-8,-D,1,"S","E");
     bay(4,2,-F,-10.5,-D,D,"N","E3");
     bay(5,2,6,F,-D,-1,"S","W");
     flight(0,-6.7,5.7,-4.7,"送粮梯",true);flight(1,-5.3,-2.7,7.35,"风轴侧梯");
     open(1,-1,5.5,-2.5,4.1);open(2,-.3,4.7,-1.6,3.3);
     mark("翼磨轴",2.1,.8,4.22,4.22);
     break;
   case "tide": // A winding passage around a central bank of listening rooms.
     gates(-1,-6,13,-5,12);
     bay(0,0,-F,-9,1,D,"N","W");
     bay(1,0,4,13,-5,5,"N","S");
     bay(2,1,-F,-11,-D,0,"E","S");
     bay(3,1,-F,-11,0,D,"E","S");
     bay(4,1,2,10,-D,-1,"S","E");
     bay(5,2,-F,-8,-D,D,"E-3","N");
     flight(0,-5,4.8,-4.8,"潜听梯");flight(1,15,-4.8,4.8,"回声梯");
     open(1,-2,1,-6,-1);open(2,-4,6,1,7);
     mark("螺音池",.9,4.1,4.46,4.24,H*1.83,H);
     mark("贝泉",-.55,-3.4,2.12,3.84,3.91);
     break;
   case "kiln": // The three fireboxes line the back wall. Single upper foundry.
     gates(5,-4,10,-14,10);
     bay(0,0,-F,-10,0,D,"S","W");
     bay(1,0,-F,-10,-D,0,"S","E");
     bay(2,0,4,10,1,D,"W","N");
     bay(3,1,-F,-9.7,-D,1,"E","S");
     bay(4,1,-F,-9.7,1,D,"E","S");
     bay(5,2,-F,-9,-D,3,"S","E");
     flight(0,13,5,-5,"运矿坡梯");flight(1,3.8,6.5,-3.5,"上炉梯",true);
     open(1,-6.6,6.6,-8,-1);open(2,-6.5,6.5,-6.6,-2);
     for(const x of [-4.2,0,4.2])mark("熔炉",x,-4.3,3.67,3.65);
     break;
   case "star": // Rear archive and a tall moon court. A broken ring of galleries.
     gates(2,-15,7.8,5,-15);
     bay(0,0,-F,-10,-D,D,"E-4","S");
     bay(1,1,-F,-9,-D,1,"S","E");
     bay(2,1,13,F,-D,D,"W-2","S");
     bay(3,2,-F,-9,-D,1,"S","E");
     bay(4,2,-9,1,-D,1,"S","N");
     bay(5,2,9,F,-D,D,"W3","N");
     flight(0,8.2,-7.2,3.6,"入夜阶");flight(1,7.75,3.8,-7,"横月阶",true);
     open(1,-5,5,-7,2);open(2,2,8,-8,1);
     mark("缺月仪",0,-3,7.2,2.15,7.13,3.11);
     break;
   }
   for(const [key,segs] of edges){
     const [k,q,b]=key.split("/").map(Number);
     segs.sort((p,q)=>p[0]-q[0]);let [l,r]=segs[0];
     for(const [a,t] of segs.slice(1)){
       if(a>r){wall(k,q,b,l,r,"partition");l=a}r=Math.max(r,t);
     }
     wall(k,q,b,l,r,"partition");
   }
   for(let k=0;k<3;k++){
     wall(k,0,D,-F,F,"outer");wall(k,2,-D,-F,F,"outer");
     wall(k,3,-F,-D,D,"flank");wall(k,1,F,-D,D,"flank");
     if(!k)continue;
     // Subtract only true openings. Slabs are disjoint on each storey.
     let pieces=[[-F,F,-D,D]];
     for(const [floor,l,r,a,b] of voids)if(k===floor){
       pieces=pieces.flatMap(([x,X,z,Z])=>{
         const u=Math.max(x,l),v=Math.min(X,r),s=Math.max(z,a),t=Math.min(Z,b);
         if(u>=v||s>=t)return [[x,X,z,Z]];
         return [[x,u,z,Z],[v,X,z,Z],[u,v,z,s],[u,v,t,Z]].filter(([i,j,m,n])=>j-i>.0001&&n-m>.0001);
       });
     }
     for(const [l,r,a,b] of pieces)slab(k,l,r,a,b);
     if(k===1){
       slab(k,-F,F,D,D+front,"deck");rail(k,-F,D+front,F,D+front);
       for(const x of [-F,F])rail(k,x,D,x,D+front);
     }else{
       const sg=frontExit?1:-1,side=westExit?-1:1;
       const near=sg*D,far=sg*(D+front),top=sideX+side*A,inner=sideX-side*A;
       // Three sites have a covered front balcony with a side walk
       // connecting the two third-floor entrances above the lower deck.
       const other=-side*(F+(frontExit?3.56:0));
       slab(k,Math.min(top,other),Math.max(top,other),Math.min(far,near),Math.max(far,near),"deck");
       rail(k,top,near,top,far);rail(k,top,far,other,far);rail(k,F*side,near,inner,near);
       if(!frontExit)rail(k,other,near,other,far);
       else{
         slab(k,Math.min(other,-side*F),Math.max(other,-side*F),-D,D,"deck");
         slab(k,Math.min(other,side*F),Math.max(other,side*F),-D-front,-D,"deck");
         rail(k,other,far,other,-D-front);rail(k,other,-D-front,side*F,-D-front);
         rail(k,side*F,-D-front,side*F,-D);
       }
     }
   }
   if(large)stair(2,-S,L,-L,H,id==="port"?"船坞甲板梯":"迎潮台阶");
   const sign=frontExit?-1:1;
   stair(0,sideX,sign*(4*H-D),-sign*D,2*H,(westExit?"西":"东")+(frontExit?"侧背街梯":"侧归港阶"));
   rooms.sort((a,b)=>a.i-b.i);
   for(const r of rooms){
     const {i,k,x,y,z,l,r:t,a,b}=r;
     const near=doors.filter(d=>d.level===k&&d.x>=l&&d.x<=t&&d.z>=a&&d.z<=b);
     const fits=(u,v,w,d)=>u-w/2>l+.59&&u+w/2<t-.59&&v-d/2>a+.59&&v+d/2<b-.59&&
       (Math.abs(u-x)>w/2+1.04||Math.abs(v-z)>d/2+1.04)&&
       near.every(g=>Math.abs(u-g.x)>w/2+(g.side?2.4:2.06)||Math.abs(v-g.z)>d/2+(g.side?2.06:2.4))&&
       blocks.every(g=>y!==g.y||g.kind!=="furniture"||Math.abs(u-g.x)>(g.w+w)/2+.46||Math.abs(v-g.z)>(g.d+d)/2+.46);
     const set=(type,w,h,d,start)=>{
       for(const move of [0,...[1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8,-8]])for(let j=0;j<4;j++){
         const q=(start+j)%4;
         const u=q%2?(q===1?l+.84+d/2:t-.84-d/2):x+move;
         const v=q%2?z+move:(q===0?a+.84+d/2:b-.84-d/2);
         if(!fits(u,v,q%2?d:w,q%2?w:d))continue;
         prop(type,u,y,v,q,w,h,d);return true;
       }
       return false;
     };
     const type=meta.stock[i],fine=/ledger|station|nocturne|feast/.test(type);
     if(!set(type,fine?3.64:3.04,fine?2.15:3.58,fine?1.78:2.27,i%4))set(type,2.72,2.63,1.65,0);
     set(i%2?"shelves":"bench",3.02,i%2?3.7:1.1,1,(i+2)%4);
     if((t-l)*(b-a)>134)set(["cargo","feast","ledger"][k],3.33,2.11,1.71,(i+1)%4);
   }
 }


 if(campus){
 stair(0,-S,L,-L,H,"西阶");stair(1,S,-L,L,H,"东阶");
 if(large)stair(2,-S,L,-L,H,"登顶阶");
 stair(0,sideX,4*H-D,-D,2*H,campus?"东院长阶":"外侧归港阶");
 door(0,0,D,0,4.4,"正门",0);door(0,0,-D,2,3.6,"后门",2);
 for(let k=0;k<3;k++){
   const y=H*k,sg=k===2?-1:1;
   if(k>0){
     slab(k,-W,W,-D,-L);slab(k,-W,W,L,D);
     slab(k,-W,-S-A,-L,L);slab(k,S+A,W,-L,L);
     rail(k,-S-A,-L,-S-A,L);rail(k,S+A,-L,S+A,L);
     for(const t of [-L,L])rail(k,-S+A,t,S-A,t);
     if(k===1)rail(k,-S-A,L,-S+A,L);else rail(k,S-A,-L,S+A,-L);
     if(k===2&&!large){slab(k,-S-A,-S+A,-L,L);rail(k,-S+A,-L,-S+A,L)}
     slab(k,-F,k===1?F:sideX+A,k===1?D:-D-front,k===1?D+front:-D,"deck");
     const b=(D+front)*sg;
     rail(k,-F,b,k===1?F:sideX+A,b);if(!campus||k!==1)rail(k,-F,D*sg,-F,b);
     if(k===1){if(!campus)rail(k,F,D,F,b)}
     else {rail(k,sideX+A,-D,sideX+A,b);rail(k,F,-D,sideX-A,-D)}
   }
   for(const s of [-1,1]){
     const x=s*E,q=s<0?3:1;
     if(k)door(k,s*S,sg*D,k===1?0:2,3.38,s<0?"西廊门":"东廊门",1);
     const i=rooms.length,name=meta.rooms[i],style=(k+(s>0?1:2))%3;
     rooms.push({i,name,s,k,x,y,z:0,inner:doors.length,outer:doors.length+1});
     door(k,W*s,0,q,3.02,name+"内门",style);door(k,x,D*sg,k===2?2:0,3.1,name+"外门",(style+1)%3);
     if(k)slab(k,x-B/2,x+B/2,-D,D,"room");
     wall(k,q,W*s,-D,D,"partition");wall(k,q,F*s,-D,D,"flank");
     const type=campus&&i===4?'vernier':meta.stock[i],fine=/ledger|station|nocturne|feast/.test(type);
     prop(type,x,y,-sg*(D-2.35),sg===1?0:2,fine?3.9:3.45,fine?2.15:3.67,fine?1.84:2.55);
     prop(["shelves","cargo","ledger","station","feast","shelves"][(i+catalogue.indexOf(meta))%6],s*(F-1.87),y,sg*3.79,-s,3.41,2.35,1.76);
     prop("bench",s*(F-1.24),y,-sg*3.09,-s,3.13,1.18,.86);
     if(large)prop(["ledger","cargo","bench"][k],s*(W+1.75),y,-sg*3.93,s,3.27,1.93,1.6);
   }
   wall(k,0,D,-F,F,"outer");wall(k,2,-D,-F,F,"outer");
 }
 }else buildDistrict();
 if(large){
   const z=2.3;
   slab(3,-W,W,-D,-L);slab(3,-W,W,L,D,"deck");slab(3,-W,-S-A,-L,L);slab(3,-S+A,W,-L,L);
   rail(3,-S-A,-L,-S-A,L);rail(3,-S+A,-L,-S+A,L);rail(3,-S-A,L,-S+A,L);
   door(3,0,z,0,4,"天台门",1);wall(3,0,z,-S+A,W,"crown");wall(3,2,-D,-W,W,"crown");
   for(const s of [-1,1]){
     wall(3,s===1?1:3,s*W,-D,s<0?L:z,"crown");
     rail(3,s*W,s<0?L:z,s*W,campus?7:D);
   }
   wall(3,0,L,-W,-S-A,"crown");
   rail(3,-W,D,W,D);
   prop("nocturne",.04,3*H,-D+2.1,0,3.32,2,1.67);
 }
 for(const s of [-1,1]){
   for(const t of [1,-1])for(const u of [3.54,W,F-.46]){
     const x=u*s,z=t*(D+3.65),h=t>0?H:2*H;
     columns.push({x,z,h});solid(x,0,z,1.04,h,1.04,"pillar");
   }
   if(campus)for(const z of [-L,L]){const x=s*(S-A-.37);columns.push({x,z,h:3*H});solid(x,0,z,.83,3*H,.83,"pillar")}
   for(const z of [D+7,-D-5.6])prop("post",s*5.4,0,z,0,.75,4.3,.75);
   prop("cargo",s*(F-3),0,D+7,0,3.51,2.4,1.96);
 }
 if(!campus){
   // The clear centre approach is 12 m wide. Side workshops face the quay.
   for(const s of [-1,1]){
     const x=s*(F-6.3), z=D+(large?11.7:9.17);
     if(id==="port"||id==="north-ebisdo"||id==="wood"||id==="reed"||id==="sail"){
       for(const t of [-1,1])for(const k of [-1,1])solid(x+t*3.73,0,z+k*1.72,.38,4.21,.38,"pillar");
       prop(id==="north-ebisdo"?(s>0?"shell":"ledger"):id==="port"?(s>0?"wheel":"cargo"):s<0?"ledger":"bench",x,0,z,0,3.66,id==="north-ebisdo"||id==="port"?3.12:1.6,1.69);
     }else solid(x,0,z,7.6,id==="salt"?1.14:5,3.47,"furniture");
   }
   if(id==="port"||id==="north-ebisdo"){
     for(const s of [-1,1])for(const x of [8,13,17])prop(id==="port"?"cargo":"bench",s*x,0,D+15.5,0,3.26,1.96,1.93);
   }
   if(id==="port"){
     // The seaward gantries stand on the gallery edge. Their opposite
     // feet rake in from the quay, outside the upper return walk.
     for(const x of [-27,25]){
       solid(x,0,15.28,5.5,8.6,1.36,"pillar");
       solid(x,0,-17.27,5.5,3.6,1.72,"pillar");
     }
     for(const s of [-1,1])for(const t of [-1,1])
       solid(s*(F-6.3)+t*2.76,0,D+11.7,1.52,.85,1.52,"furniture");
   }
   if(id==="north-ebisdo"){
     // The lowest two trading houses overhang the roof terrace. The
     // projecting balcony and balustrade only close the bottom 1.43 m.
     for(const [x,z,w,d] of [[-22,1,16,17],[21,0,17,16]]){
       solid(x,3*H,z,w+.32,7.25,d+1);
       solid(x,3*H,z+d*.5,w,1.43,3.68,"rail");
     }
   }
 }
 const visit=[],go=(x,z,look)=>visit.push([x,z,look]),look=(d)=>({yaw:d<0?0:Math.PI,tilt:.08,hold:1.63});
 if(campus){
 go(0,J);go(0,2,{yaw:0,tilt:-.64,hold:1.6});go(0,-D-2);go(0,-J);
 go(C,-J);go(C,0);go(E,0,look(-1));go(E,D+1.9);go(-E,D+1.9);go(-E,0,look(-1));go(-C,0);go(-C,J);go(-S,J);go(-S,-J);
 go(-C,-J);go(-C,0);go(-E,0,look(-1));go(-E,D+2);go(-S,D+2);go(-S,J);go(S,J);go(S,D+2);go(E,D+2);go(E,0,look(-1));go(C,0);go(C,-J);go(S,-J);go(S,J);
 if(large){go(-S,J);go(-S,-J);go(0,-J+1.86);go(0,D-1.5,{yaw:Math.PI,tilt:.25,hold:2.32});go(0,-J+1.86);go(-S,-J);go(-S,J)}
 go(C,J);go(C,0);go(E,0,look(1));go(E,-D-2);go(S,-D-2);go(S,-J);go(-S,-J);go(-S,-D-2);go(-E,-D-2);go(-E,0,look(1));go(-C,0);go(-C,-J);go(-S,-J);go(-S,-D-2);go(sideX,-D-2);go(sideX,D+2);go(sideX,D+5.32);go(0,D+5.32);go(0,outZ);
 }else visit.push(...(routes[id]||[]));
 function roomAt(x,y,z){
   if(!campus)return rooms.find(r=>Math.abs(y-r.y)<.15&&x>r.l&&x<r.r&&z>r.a&&z<r.b)||null;
   if(y<-.12||y>2*H+.15||Math.abs(x)<W||Math.abs(x)>F||Math.abs(z)>D)return null;return rooms[2*Math.round(y/H)+(x>0?1:0)]||null}

  function buildCampus(){
    // The north school fronts the market void. Lower arcades meet the dining range
    // at the bottom of the U. Upper bridges terminate in real landing slabs.
    function pad(group,x,z,floors,labels){
      floors.forEach((k,i)=>pads.push({group,x,z,y:k*H,k,name:labels[i]}));
    }
    function area(name,k,l,r,a,b){extra.push({name,l,r,a,b,y:k*H})}
    // Freestanding stonework on the playable decks is part of the baked
    // facade, separate from the structural walls and the furniture kit.
    function pier(x,y,z,w,h,d=w){solid(x,y,z,w,h,d,"pillar")}
    for(const x of [-4,4])for(const z of [104,112])pier(x,0,z,1.5,5.5);
    for(const x of [-112.72,-108.34])pier(x,-32.6,-15,1.5,5.5);
    pad("封晶院",12.8,-4,[0,1,2,3,5,7],["矿晶展厅","铭文长廊","术式大厅","封晶院前庭","阶梯讲堂","封晶实验室"]);
    for(const s of [-1,1]){
      const library=s<0,l=library?-62:42,r=library?-42:62,sign=(a,b)=>[Math.min(s*a,s*b),Math.max(s*a,s*b)];
      for(const x of [44.58,59.42])for(const z of [23.28,78.72])pier(s*x,0,z,1.26,23,1.42);
      for(const z of [32,58,73])pier(s*32.58,H,z,1.55,.62,1.92);
      if(library)for(const z of [27.4,36.1,44.5,53.2,61.9,70.6,76.2]){
        pier(-62.3,0,z,1.45,30,1.36);
        if(Math.min(Math.abs(z-37),Math.abs(z-64))>3){
          pier(-41.7,0,z,1.45,30,1.36);
          pier(-39.15,3*H,z,1.12,3.35,1.36);
        }
      }
      pad(library?"藏书院":"炼金院",s*37,44,[0,1,3],library?["誊写坊","大书库","封印书阁"]:["切晶工坊","炼金实验室","药草台地"]);
      const face=library?1:3,back=library?3:1;
      for(const k of [0,1,3]){
        let h=k===1||library&&k===3?2*H:H, y=k*H;
        if(h>H)for(const x of [44.62,57.42])for(const z of [26.8,53.6])pier(s*x,y,z,1.36,11.73);
        const range=(a,b,z,Z,t="deck")=>slab(k,...sign(a,b),z,Z,t);
        if(k===0){
          range(library?36:38,42,18,30); range(31,42,30,78);
          rail(k,s*(library?36:38),18,s*42,18);
          rail(k,s*31,30,s*31,78);
        }else if(k===1){
          range(32,42,12,16.4);range(31,42,16.4,78);
          rail(k,s*32,12,s*42,12);rail(k,s*31,16.4,s*31,78);
        }else{
          range(20,42,7,12);range(32,42,12,78);
          rail(k,s*20,7,s*42,7);rail(k,s*20,12,s*32,12);rail(k,s*32,12,s*32,78);
          rail(k,s*32,78,s*42,78);
        }
        rail(k,s*42,k===0?18:k===1?12:7,s*42,24);
        range(42,62,24,78,"school");
        const names=library?[["装订工坊","誊写坊"],["大书库","阅览厅"],["封印书阁","手稿库"]]:[["矿样库","切晶工坊"],["炼金实验室","魔晶菌温室"],["培晶室","药草台地"]];
        const pair=names[k===3?2:k];
        for(const j of [0,1]){
          const z=37+27*j;
          area(pair[j],k,l,r,z-13,z+14);
          door(k,s*42,z,face,3.48,pair[j],(k+j)%3);
          const type=library?(j?"ledger":"shelves"):(j?"crystal":"station");
          for(let a=-1;a<=1;a++){if(library&&j===1&&a===-1&&k===0)continue;
            prop(library?"shelves":a?"crystal":"kiln",s*60,y,z+a*5,-s,3.73,library?4.32:3.75,1.8);
            if(k===1||k===3&&library)prop(library?"shelves":"crystal",s*60,y+4.32,z+a*5,-s,3.73,4.32,1.8);
          }
          for(const a of [-1,1]){
            prop(type,s*51,y,z+a*6,0,3.61,2.55,1.9);
            prop(library?"bench":"crystal",s*55.5,y,z+a*6,0,3.09,library?1.14:3.66,1.57);
            if(k===3&&!library)prop("tree",s*45,y,z+a*7,0,1.2,6,1.2);
          }
        }
        door(k,52*s,50.5,0,3.56,"院内连门",1);
        if(k===0&&library)door(0,-62,55.2,3,3.63,"老校桥",1);wall(k,face,s*42,24,78,"gallery",h);wall(k,back,s*62,24,78,"gallery",h);
        wall(k,2,24,l,r,"gallery",h);wall(k,0,78,l,r,"gallery",h);
        wall(k,0,50.5,l,r,"partition",h);
      }
      stair(0,s*28,95,83,H,library?"西庭阶":"东庭阶");
      rail(1,s*26.12,83,s*23,83);rail(1,s*29.88,83,s*62,83);
      for(const z of [25,51,77]){columns.push({x:32.1*s,z,h:H});solid(32.1*s,0,z,.88,H,.88,"pillar")}
      for(const z of [32,58,73])prop("tree",s*32.58,H,z,0,1,5.5,1);
      prop("tree",s*21.8,0,92,0,1.1,6.3,1.1);
      prop("post",s*5.9,0,99,0,.77,4,.77);
      for(const k of [0,1])rail(k,62*s,78,62*s,k?83:103);
      rail(0,62*s,103,s*5,103);
      const u=library?-57:33,v=library?-33:57,name=library?"学生会堂":"长桌食堂";
      area(name,0,u,v,86,100);
      door(0,s*45,86,2,4,name+"北门",1);door(0,33*s,93,face,3.6,name+"庭门",0);
      wall(0,2,86,u,v,"lodge",8.6);wall(0,0,100,u,v,"lodge",8.6);
      wall(0,face,33*s,86,100,"lodge",8.6);wall(0,back,57*s,86,100,"lodge",8.6);
      for(const xx of [39,45,51])for(const z of [89.4,96.5])if(xx!==45||z>92)prop(library?(z>93?"shelves":"ledger"):"feast",s*xx,0,z,0,3.8,2,1.81);
    }
    slab(0,-62,62,78,103,"court");slab(0,-5,5,103,114,"pier");
    rail(0,-5,103,-5,114);rail(0,5,103,5,114);rail(0,-5,114,5,114);
    slab(1,-62,62,78,83,"deck");for(const k of [0,1])rail(k,-31,78,31,78);
    for(let i=-2;i<=2;i++){
      const x=i*8;
      if(x)for(const z of [79,82]){solid(x,0,z,1,6,1,"pillar");columns.push({x,z,h:H})}
    }
    rail(1,-23,83,23,83);
    for(const s of [-1,1])for(const x of [5,15,24])solid(s*x,0,100,1.4,8,1.4,"pillar");
    for(const k of [5,7]){
      const y=k*H;slab(k,-17,17,-13,9,"school");slab(k,-17,17,9,14,"deck");
      for(const s of [-1,1]){
        for(const z of [-10.42,6.73])pier(s*14,y,z,1.54,10);
        for(const x of [7,14])pier(s*x,y,9.53,.95,10,1);
        pier(s*13.76*Math.cos(Math.PI/11),y,8.84+13.76*Math.sin(Math.PI/11),1.34,9);
      }
      rail(k,-17,14,17,14);
      for(const s of [-1,1]){
        rail(k,17*s,9,17*s,14);wall(k,s<0?3:1,17*s,-13,9,"lecture",10);
      }
      door(k,0,9,0,4.4,"外廊",0);wall(k,0,9,-17,17,"lecture",10);wall(k,2,-13,-17,17,"lecture",10);
      area(k===5?"阶梯讲堂":"封晶实验室",k,-17,17,-13,9);
      if(k===5){
        for(let row=0;row<4;row++)for(const s of [-1,1]){
          const z=.4+row*1.91,x=s*5.54,dh=row*.36+.09;
          prop("tier",x,y,z,0,7.65,dh,1.95);
          prop("bench",x,y+dh,z,2,7.03,1.34,1.04);
        }
        prop("ledger",0,y,-7.3,0,3.7,2,1.91);
        prop("crystal",-6.5,y,-8.4,0,3.7,4.2,2.7);
      }else{
        prop("crystal",0,y,-3,0,8.5,8.6,6.2);
        for(const s of [-1,1]){prop("ledger",s*8,y,3,0,3.61,2,1.71);prop("shelves",s*8,y,-11,0,4,4.3,1.82)}
      }
    }
  }


  if(campus){
    buildCampus();
    pads.push({group:"校门",x:0,y:-44.36,z:76,k:-1,name:"三陆大集市"},{group:"校门",x:0,y:0,z:110,k:0,name:"南庭学舍"});
    const fore=(x,y,z,w,d,t)=>slabs.push({x1:x-w/2,x2:x+w/2,z1:z-d/2,z2:z+d/2,y,type:t});
    fore(0,-44.36,77.5,13,13,"market");
    fore(-87.5,0,55.2,51,6.4,"deck");

    rail(0,-108.62,52,-62,52);rail(0,-113,52,-112.38,52);rail(0,-113,58.4,-62,58.4);rail(0,-113,52,-113,58.4);
    fore(-106,-32.6,-18.2,16,10,"old");
    stair(-32.6/H,-110.5,-13.2,52,32.6,"旧院升阶");
    if(connected){
      rail(-32.6/H,-114,-23.2,-108,-23.2);
      rail(-32.6/H,-104,-23.2,-98,-23.2);
    }else rail(-32.6/H,-114,-23.2,-98,-23.2);
    for(const [x,z,X,Z] of [[-114,-23.2,-114,-13.2],[-98,-23.2,-98,-13.2],[-108.62,-13.2,-98,-13.2],[-114,-13.2,-112.38,-13.2]])rail(-32.6/H,x,z,X,Z);
    const gateTargets=[[-4,-44.36,82],[-4,-44.36,72],[4,-44.36,82],[4,-44.36,72]];
    for(const [x,y,z] of gateTargets)prop("post",x,y,z,0,.8,4,.8);
    rail(0,-3.5,deck.maxZ,3.5,deck.maxZ);visit.unshift([0,85],[-23,85],[-23,81],[-37,81],[-37,64],[-46,64],[-46,53],[-52,53],[-52,48],[-46,48],[-46,37],[-37,37],[-37,21],[0,21]);visit.push([0,21],[37,21],[37,37],[46,37],[46,48],[52,48],[52,53],[46,53],[46,64],[37,64],[37,81],[23,81],[23,85],[0,85],[0,110])}
  if(campus){
    const turn=(k,hold=.93)=>({warp:k,hold});
    const index=visit.findIndex(([x,z])=>x===0&&z===2);
    visit.splice(index+1,0,[0,-4],[12.8,-4,turn(5)],[12.8,7.72],[0,7.72],[0,11.8,{yaw:0,tilt:.04,hold:1.55}],[0,7.72],[12.8,7.72],[12.8,-4,turn(7)],[12.8,7.72],[0,7.72,{yaw:0,tilt:-.21,hold:1.7}],[0,11.8,{yaw:Math.PI,tilt:.47,hold:1.75}],[0,7.72],[12.8,7.72],[12.8,-4,turn(0)],[0,-4]);
    visit.unshift([0,76,turn(0)],[0,91],[0,97.3],[-31,97.3],[-31,93],[-45,93],[-45,83.74],[-36,83.74],[-36,81]);
    visit.splice(visit.findIndex(([x,z])=>x===-37&&z===37)+1,0,[-37,44,turn(1)],[-37,64],[-46,64,{yaw:1.67,tilt:-.16,hold:1.7}],[-46,53],[-52,53],[-52,48],[-46,48],[-46,37],[-37,37],[-37,44,turn(3)],[-37,64],[-46,64],[-46,53],[-52,53],[-52,48],[-46,48],[-46,37],[-37,37],[-37,44,turn(0)]);
    visit.splice(visit.findLastIndex(([x,z])=>x===37&&z===37),0,[37,44,turn(1)],[37,37],[46,37],[46,48],[52,48],[52,53],[46,53],[46,64],[37,64],[37,44,turn(3)],[37,37],[46,37],[46,48],[52,48],[52,53],[46,53],[46,64],[37,64],[37,44,turn(0)]);
    visit.splice(-4,4,[37,81],[37,83.74],[45,83.74],[45,93],[31,93],[31,97.3],[0,97.3],[0,110,turn(-1)],[0,82.6]);
    const h=visit.findIndex(([x,z])=>x===-46&&z===53);visit.splice(h+1,0,[-46,55.2],[-68,55.2,{yaw:1.56,tilt:.08,hold:1.89}],[-46,55.2],[-46,53]);
  }
  if(!campus){
    const sites=typeof ReachSites!=="undefined"?ReachSites:globalThis.ReachPlacement;
    const d=sites?.[id]?.dist||5;
    const z=deck.maxZ+d+1;
    slab(0,-3.5,3.5,deck.maxZ,z,"pier");
    rail(0,-3.5,deck.maxZ,-3.5,z);rail(0,3.5,deck.maxZ,3.5,z);
    if(!connected)rail(0,-3.5,z,3.5,z);
  }
  function across(a,z){return (z-a.z0)/(a.z1-a.z0)}
  function rise(a,z){return a.y+a.h*clamp(across(a,z))}
  function floor(x,z,y){
    for(const a of stairs){
      if(Math.abs((a.cross?z:x)-a.x)>a.w/2)continue;
      const along=a.cross?x:z,t=across(a,along);
      // A step one ULP short of a landing can round to t === 1 while
      // still outside its slab. Share both boundary points with the stair.
      if(t>=0&&t<=1&&y>=a.y-.22&&y<=a.y+a.h+.22)return rise(a,along);
    }
    for(const f of slabs)if(Math.abs(f.y-y)<.23&&x>=f.x1&&x<=f.x2&&z>=f.z1&&z<=f.z2)return f.y;
    return NaN;
  }
  function onStair(a,x,y,z){
    const t=across(a,a.cross?x:z);
    return Math.abs((a.cross?z:x)-a.x)<a.w/2&&t>0&&t<1&&Math.abs(y-a.y-a.h*t)<.04;
  }
  function hit(x,z,b,r=R){
    const u=Math.max(Math.abs(x-b.x)-b.w/2,0),v=Math.max(Math.abs(z-b.z)-b.d/2,0);
    return u*u+v*v<r*r;
  }
  function offsets(d,x,z){return d.side?[z-d.z,x-d.x]:[x-d.x,z-d.z]}
  function passage(d,x,z,r,open){
    const [a,b]=offsets(d,x,z);
    return Math.abs(b)<.14+r&&Math.abs(a)<d.w/2+r&&Math.abs(a)+r>open*d.w*.5;
  }
  function create(){
    const p={x:0,z:campus?82.6:outZ,y:campus?-44.36:0,dirX:0,dirZ:-1,travel:0,roll:0,moving:false},opens=doors.map(()=>0);
    function stepDoors(dt){
      for(const d of doors){
        const [a,b]=offsets(d,p.x,p.z);
        const near=Math.abs(p.y-d.y)<.55&&Math.abs(a)<d.w*.5+1&&Math.abs(b)<(opens[d.id]>0?4.7:4.2);
        opens[d.id]=clamp(opens[d.id]+dt*(near?2.45:-1.65));
      }
    }
    function valid(x,z){
      const y=floor(x,z,p.y);
      if(!Number.isFinite(y)||Math.abs(y-p.y)>.17)return false;
      for(const b of blocks){
        if(y>=b.y+b.h-.025||y+2.3<=b.y||!hit(x,z,b))continue;
        return false;
      }
      for(const d of doors)if(Math.abs(y-d.y)<.6&&passage(d,x,z,R,opens[d.id]))return false;
      p.x=x;p.z=z;p.y=y;return true;
    }
    function move(dx,dz,dt){
      const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.065)),x=p.x,z=p.z;
      dx/=n;dz/=n;
      for(let i=0;i<n;i++){
        stepDoors(dt/n);
        if(!valid(p.x+dx,p.z+dz)&&!valid(p.x+dx,p.z))valid(p.x,p.z+dz);
      }
      const travel=Math.hypot(p.x-x,p.z-z);
      p.moving=travel>1e-6;
      if(p.moving){p.dirX=(p.x-x)/travel;p.dirZ=(p.z-z)/travel;p.travel+=travel}
      return travel;
    }

    function location(){
      if(campus&&p.y< -42)return "三陆大集市";if(campus&&p.z< -13&&p.x< -90)return "旧庭";if(campus&&p.x< -62&&p.z>=52)return "西院高桥";
      const a=stairs.find(a=>onStair(a,p.x,p.y,p.z));
      if(a)return a.name;
      const area=extra.find(r=>p.x>r.l&&p.x<r.r&&p.z>r.a&&p.z<r.b&&Math.abs(p.y-r.y)<.4);if(area)return area.name;
      const room=roomAt(p.x,p.y,p.z);if(room)return room.name;
      const k=Math.round(p.y/H);
      if(campus&&k>3)return "封晶研究院";if(campus&&(p.z>30||Math.abs(p.x)>F+5))return p.z>80?"南庭学舍":"双层回廊";return Math.abs(p.x)<F&&Math.abs(p.z)<D?meta.halls[k]:(campus?["北院前坪","迎风外廊","北院后廊","天台"]:["门前广场","迎风外廊","临海外廊","天台"])[k];
    }
    function transfer(k){
      const src=pads.find(a=>Math.abs(p.y-a.y)<.2&&Math.hypot(p.x-a.x,p.z-a.z)<2.04);
      const dst=src&&pads.find(a=>a.group===src.group&&a.k===k);
      if(!dst||src===dst||!slabs.some(f=>Math.abs(f.y-dst.y)<.05&&dst.x>=f.x1&&dst.x<=f.x2&&dst.z>=f.z1&&dst.z<=f.z2))return false;
      if(blocks.some(b=>dst.y<b.y+b.h-.025&&dst.y+2.3>b.y&&hit(dst.x,dst.z,b)))return false;
      Object.assign(p,{x:dst.x,y:dst.y,z:dst.z,moving:false});return true;
    }
    return {p,opens,move,location,transfer,stepDoors};
  }
  return {campus,courts,landmarks,onStair,westExit,frontExit,extra,pads,meta,H,D,W,F,B,S,A,R,L,E,J,C,deck,sideX,slabs,blocks,doors,walls,stairs,columns,rooms,rails,props,visit,create,clamp,rise,roomAt,hit,floor};
}
return {plan,catalogue}
})();
if(typeof module==="object")module.exports=Reaches;
