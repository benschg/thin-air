// The lines. pts: where each goes, seen from above, and what the land does beside it:
//   [x, z, q, clear, floor, wL, hL, wR, hR]
//   q: how the suit is held there (0 flat, 1 dive), clear: metres of air under the line, floor: half width of the ground below it,
//   wL hL / wR hR: the land rises (or falls, when negative) by h metres over w metres to the left and to the right
// The heights are not given: build/terrain.mjs flies the line and takes them from the flight.
export const FINE=2048,CELL=3,SIZE=FINE*CELL,FAR=2048,FCELL=20,FSIZE=FAR*FCELL,FOFF=(SIZE-FSIZE)/2;   // the near map, 6 km wide, and the far one round it, 41 km
export const DS=4;
export const COURSES=[
 // real places, from the survey: build/real.py fetches them, build/line.mjs finds the way down, build/place.mjs puts it together
 {name:'churfirsten',title:'Churfirsten',say:'Under the walls of the seven peaks, out over the Walensee',real:true,trees:['fir','beech'],rival:'Juno',seed:61,sun:{az:236,el:20},floor:419,water:418.9,room:19,lake:[-11100,3700,5450,8200],arches:[]},
 {name:'eiger',title:'Eiger',say:'Down the north face and through the woods to Grindelwald',real:true,trees:['fir','beech'],rival:'Juno',seed:67,sun:{az:304,el:17},floor:950,water:-1e4,arches:[]},
 {name:'lauterbrunnen',title:'Lauterbrunnen',say:'Off the Schwarzmönch into the valley of waterfalls',real:true,trees:['fir','beech'],rival:'Juno',seed:71,sun:{az:226,el:30},floor:800,water:-1e4,arches:[]},
 {name:'matterhorn',title:'Matterhorn',say:'From the top at sunrise, over the glaciers at its foot',real:true,trees:['fir','beech'],rival:'Juno',seed:73,sun:{az:82,el:16},floor:1950,water:-1e4,arches:[]},
 {name:'everest',title:'Everest',say:'Off the west shoulder, down the Khumbu Icefall towards Base Camp',real:true,trees:['fir','beech'],rival:'Juno',seed:79,sun:{az:232,el:33},floor:5290,water:-1e4,arches:[]},
 {name:'maunakea',title:'Mauna Kea',say:'Out of a helicopter, between the telescopes, over a sea of clouds',real:true,trees:['fir','beech'],air:true,rival:'Juno',seed:83,sun:{az:286,el:15},floor:3950,water:-1e4,arches:[]},
 {name:'ridge',title:'Ridge',say:'Off the summit, down the snow, into the larches',rival:'Juno',bend:2.3,squeeze:.86,top:3180,seed:11,sun:{az:183,el:19},floor:820,water:-1e4,
  pts:[[4520,1280,.25,2,30,60,-60,60,-60],[4385,1430,.25,170,40,120,-60,120,-20],[4120,1720,.30,34,34,110,-90,130,70],[3800,1960,.34,21,22,80,80,75,90],[3470,2290,.22,23,20,66,110,60,95],[3230,2690,.32,29,22,110,-120,110,-90],[2890,2960,.36,25,20,100,-130,95,-140],[2500,3130,.30,24,24,120,-90,110,130],[2210,3430,.24,21,24,80,80,85,70],[2110,3810,.32,20,20,46,150,46,140],[1890,4130,.22,19,20,56,130,60,120],[1640,4390,.10,110,60,160,140,160,100],[1330,4700,0,270,200,300,90,300,80],[960,5060,0,330,260,300,60,300,60]],
  finish:11.35,rock:[1,1,1],arches:[]},
 {name:'rift',title:'Rift',say:'A slot canyon, two arches, no room to spare',rival:'Juno',bend:2.3,squeeze:.86,top:2700,seed:29,sun:{az:118,el:16},floor:400,water:-1e4,
  pts:[[1350,1500,.25,2,30,60,-40,60,-40],[1500,1620,.25,175,40,90,-30,90,-30],[1800,1840,.30,40,26,60,90,60,100],[2150,1990,.32,19,20,40,170,42,150],[2480,2230,.24,18,17,36,190,36,200],[2640,2590,.30,17,17,36,200,38,180],[2920,2860,.34,16,16,34,190,34,210],[3300,2960,.26,17,18,40,160,44,150],[3620,3180,.34,16,17,70,-110,70,-120],[3800,3530,.28,17,17,36,180,36,190],[4090,3790,.26,17,18,38,190,40,170],[4400,4010,.12,90,50,120,150,120,140],[4720,4270,0,250,220,300,110,300,110],[5120,4600,0,310,280,300,60,300,60]],
  finish:11.4,rock:[1.05,.96,.9],arches:[4.55,8.45]},
 {name:'fjord',title:'Fjord',say:'Sea cliffs, cold air, one long dive to the water',rival:'Juno',bend:2.3,squeeze:.86,top:2390,seed:47,sun:{az:317,el:15},floor:-70,water:0,
  pts:[[4650,4700,.30,2,26,60,-30,60,-50],[4540,4560,.30,190,40,120,80,120,-60],[4320,4240,.36,36,28,90,110,100,60],[4170,3870,.40,17,18,60,140,60,130],[3930,3530,.30,16,17,54,150,60,120],[3560,3340,.38,17,15,90,170,90,-150],[3180,3160,.42,15,14,80,190,80,-170],[2860,2870,.30,16,14,90,-130,90,-120],[2640,2500,.40,15,16,50,170,50,150],[2360,2210,.36,16,17,46,190,50,170],[2010,2040,.30,18,18,60,180,70,-120],[1700,1850,.12,110,80,140,170,200,-60],[1390,1590,0,330,300,500,20,500,-20],[1000,1290,0,330,300,500,0,500,0]],
  finish:11.3,rock:[.72,.76,.82],arches:[8.5]},
];
