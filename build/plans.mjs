// Where to look for the further lines of a place: <place>_<id>, same words as in build/line.mjs (and build/aim.mjs, for those with a way).
//   from: where to look for exits [x0,z0,x1,z1], ledge: exits that are cut into the slope, low: height of the valley, to: which way it should go,
//   time: seconds wanted, min: at least so long, end: how far above the valley it may end, off: where it may fly,
//   sure: only exits from which a suit gets away straight on, with so many metres to spare
export const PLANS={
 eiger_west:{sure:14,from:[1300,4700,2900,5900],low:1000,to:[.1,-.6],end:760,time:74,min:46,pull:.006,off:[380,420,3300,5950]},
 eiger_east:{from:[4900,3000,5700,4300],low:960,to:[.1,-.7],end:260,time:60,min:38,off:[4880,420,5800,5800]},
 lauterbrunnen_wall:{sure:14,from:[1900,900,2900,5000],low:800,to:[.1,-.9],end:170,air:72,time:38,min:22,pull:.012,off:[1500,400,3500,5760]},
 lauterbrunnen_gorge:{from:[4200,4100,5760,5760],low:800,to:[-.7,-.4],end:300,time:88,min:50,pull:.006,off:[400,400,5800,5800]},
 matterhorn_north:{sure:14,from:[500,4600,1400,5300],low:2200,to:[.15,-.8],end:330,time:72,min:45,off:[330,400,5750,5800]},
 matterhorn_east:{sure:14,from:[600,4900,1900,5800],low:2450,to:[.8,-.1],end:600,time:75,min:50,pull:.006,off:[330,400,5750,5950]},
 everest_lhola:{ledge:[[4330,2900,300],[4350,2800,300],[4400,2600,290],[4300,3000,310],[4420,2450,280],[4250,2950,300]],soft:.62,low:5290,to:[-.9,-.2],end:360,time:66,min:42,air:80,guide:[[4330,2900,5],[4000,2650,70],[3500,2420,45],[3050,2380,40],[2600,2450,45],[2200,2500,60],[1600,2560,120]],wide:[60,460,6],leg:4,go:.02,off:[390,390,5750,5750]},
 everest_nuptse:{ledge:[[2780,5320,275],[2760,5250,285],[2740,5170,280],[2850,5480,280],[2700,5080,290],[2640,5000,300]],soft:.62,low:5190,to:[-.9,-.1],end:330,time:60,min:38,air:80,guide:[[2780,5320,5],[2450,5250,60],[1950,5150,40],[1500,5000,40],[1050,4800,60],[500,4600,110]],wide:[60,460,6],leg:3,go:.02,off:[330,390,5750,5800]},
 maunakea_south:{way:[[4450,2700],[4150,3150],[3700,3560],[3150,3870],[2620,3900],[2050,3700],[1500,3560],[900,3500]],hit:[[3700,3560,60,.6],[3150,3870,34,4],[2050,3700,40,1]],up:[4600,5350],out:[1650,3590]},
 // the made-up places: build/more.mjs unpacks them into the work folder first
 ridge_south:{sure:12,from:[3700,2300,5600,3900],low:825,to:[-.2,.7],end:420,time:75,min:46,off:[330,330,5810,5810]},
 rift_north:{sure:12,from:[2600,300,5400,2300],low:420,to:[.4,.2],end:420,time:60,min:34,off:[330,330,5810,5810]},
 fjord_east:{sure:12,from:[3600,500,5700,3000],low:0,to:[-.6,-.4],end:300,time:60,min:36,off:[330,330,5810,5810]},
};
