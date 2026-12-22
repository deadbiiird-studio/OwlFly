// Original stylized vector scenery, designed for OwlFly's 480×800 world.
// Landmark silhouettes are visual references, not surveyed maps or hazards.
function journeyPolygon(ctx, points, color){
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...points[0]);
  for(const p of points.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.fill();
}
export function drawJourneyCity(ctx, city, distance=0, postcard=false){
  if(!city)return;
  ctx.save();
  const drift=postcard?0:Math.sin(distance/160)*14;
  ctx.translate(drift,0);
  const base=744;
  ctx.globalAlpha=postcard?1:.67;
  if(city.id==="sea"){
    journeyPolygon(ctx,[[-30,680],[40,600],[100,635],[199,511],[218,526],[245,557],[265,545],[360,646],[510,620],[510,744],[-30,744]],"#58748d");
    journeyPolygon(ctx,[[164,554],[199,511],[218,526],[245,557],[218,550],[202,539],[191,549]],"#acbac9");
  }else{
    journeyPolygon(ctx,[[-30,690],[90,648],[160,670],[265,632],[390,674],[520,652],[520,744],[-30,744]],"#59435c");
  }
  const houses=city.id==="sea"?[[0,44,74],[54,34,105],[96,52,84],[160,40,125],[300,48,98],[357,25,150],[390,60,109],[457,45,82]]:
    [[0,38,69],[47,42,89],[98,31,115],[138,58,74],[195,29,98],[312,40,125],[365,62,82],[436,54,69]];
  ctx.fillStyle=city.id==="sea"?"#2c455d":"#46364a";
  for(const [x,w,h] of houses){ctx.fillRect(x,base-h,w,h);ctx.fillRect(x+w*.24,base-h-8,w*.52,8);}
  ctx.fillStyle="#d3a871";ctx.globalAlpha=postcard?.72:.46;
  for(const [x,w,h] of houses)for(let yy=base-h+16;yy<base-12;yy+=19)for(let xx=x+8;xx<x+w-4;xx+=13)if((xx+yy)%5<3)ctx.fillRect(xx,yy,4,6);
  ctx.globalAlpha=postcard?1:.78;
  if(city.id==="sea"){
    // Narrow legs, broad saucer and antenna: Space Needle-inspired.
    journeyPolygon(ctx,[[233,744],[249,594],[258,594],[251,744]],"#374056");
    journeyPolygon(ctx,[[284,744],[266,594],[258,594],[271,744]],"#374056");
    ctx.fillStyle="#566075";ctx.fillRect(255,584,11,160);
    ctx.fillStyle="#c8b597";ctx.beginPath();ctx.ellipse(260,583,43,9,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#39485e";ctx.beginPath();ctx.ellipse(260,594,36,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#f1d9a9";ctx.fillRect(258,555,4,23);
    ctx.fillStyle="#4b7288";ctx.fillRect(-25,base,550,56);
    ctx.fillStyle="#93b4c2";for(let i=0;i<6;i++)ctx.fillRect(32+i*79,759+i%2*14,48,2);
  }else{
    // Tower of the Americas-inspired shaft, observation deck and aerial.
    ctx.fillStyle="#765b61";ctx.fillRect(257,565,13,179);
    ctx.fillStyle="#ddac7e";ctx.beginPath();ctx.ellipse(263,563,31,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#503f53";ctx.fillRect(239,565,48,11);
    ctx.fillStyle="#c7a6a1";ctx.fillRect(260,533,5,24);
    ctx.fillStyle="#273f54";ctx.fillRect(-25,base,550,56);
    journeyPolygon(ctx,[[-25,772],[90,753],[168,758],[250,783],[338,759],[510,767],[510,795],[338,783],[250,799],[162,777],[90,770],[-25,786]],"#577f8a");
    ctx.strokeStyle="#b59175";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(92,754);ctx.quadraticCurveTo(150,727,210,765);ctx.stroke();
  }
  ctx.restore();
}

export function drawCityPostcard(canvas,city){
  const ctx=canvas?.getContext?.("2d");if(!ctx)return;
  ctx.save();ctx.scale(canvas.width/480,canvas.height/300);ctx.translate(0,-500);
  const sky=ctx.createLinearGradient(0,500,0,800);
  sky.addColorStop(0,city.palette[0]);sky.addColorStop(1,city.palette[1]);
  ctx.fillStyle=sky;ctx.fillRect(0,500,480,300);drawJourneyCity(ctx,city,0,true);ctx.restore();
}

export function journeyWeatherTheme(theme, snapshot){
  if(!snapshot)return theme;
  const palettes={
    night:["#08172e","#182a46","#40374c"], dawn:["#304f75","#7d8da8","#c78e79"],
    day:["#467ba0","#80a8bf","#bbc4c8"], dusk:["#323763","#75598a","#d09a8c"],
  };
  const bad=["overcast","rain","snow","thunderstorm","fog"].includes(snapshot.condition);
  const values=bad?(snapshot.daypart==="night"?["#111a30","#25364d","#455869"]:["#52667c","#778b99","#b2b8c1"]):palettes[snapshot.daypart]??palettes.night;
  return {...theme,sky:{...theme.sky,top:values[0],mid:values[1],bottom:values[2]},stars:{...theme.stars,enabled:snapshot.daypart==="night"&&!bad},clouds:{...theme.clouds,alpha:snapshot.condition==="partly cloudy"?.22:bad?.2:.10}};
}
export function drawJourneyWeather(ctx,snapshot,t,reducedMotion){
  if(!snapshot)return;
  const kind=snapshot.condition;
  if(kind==="fog"){
    ctx.save();const mist=ctx.createLinearGradient(0,450,0,740);mist.addColorStop(0,"rgba(180,205,220,0)");mist.addColorStop(1,"rgba(180,205,220,.22)");ctx.fillStyle=mist;ctx.fillRect(0,450,480,290);ctx.restore();
  }
  if(reducedMotion||!["rain","snow","thunderstorm"].includes(kind))return;
  ctx.save();ctx.globalAlpha=kind==="snow"?.42:.28;ctx.strokeStyle="#d6e6f4";ctx.fillStyle="#e4ecf5";ctx.lineWidth=1.25;
  const snow=kind==="snow";
  for(let i=0;i<(snow?24:38);i++){
    const x=((i*97+Math.sin(i)*19+(snow?t*6:t*20))%480+480)%480;
    const y=(i*137+t*(snow?30:260))%800;
    if(snow){ctx.beginPath();ctx.arc(x,y,1.5+i%3*.4,0,Math.PI*2);ctx.fill();}
    else{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-5,y+18);ctx.stroke();}
  }
  ctx.restore();
}
