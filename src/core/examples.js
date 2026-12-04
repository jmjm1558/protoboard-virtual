// Ejemplos de la Práctica 6 (Taller IV). Están en el formato 1 (huecos sin placa, "a30"): al abrirlos pasan
// por la misma migración que los guardados viejos y quedan en la placa B1.
export const EX2={v1:12,v2:12,comps:[
 {type:'wire',legs:['CH1+','bp2'],color:'#d62828'},{type:'wire',legs:['CH1-','bn2'],color:'#222'},{type:'wire',legs:['5V+','tp2'],color:'#d62828'},{type:'wire',legs:['5V-','tn2'],color:'#222'},{type:'wire',legs:['tn60','bn60'],color:'#222'},
 {type:'chip',kind:'LM324',c:30,flip:false},
 {type:'wire',legs:['j33','bp33'],color:'#d62828'},{type:'cap',legs:['h33','bn34']},{type:'wire',legs:['d33','tn33'],color:'#222'},
 {type:'res',name:'R1',legs:['tp26','a26'],r:33000},{type:'wire',legs:['b26','j31'],color:'#1f5fd1'},{type:'res',name:'R2',legs:['i31','i35'],r:33000},{type:'res',name:'R3',legs:['h35','h41'],r:33000},{type:'wire',legs:['i41','c35'],color:'#1f5fd1'},{type:'res',name:'R4',legs:['b35','b31'],r:33000},{type:'res',name:'R5',legs:['a31','tn32'],r:33000},
 {type:'pot',legs:['j10','j11','j12'],r:10000,pos:0},{type:'wire',legs:['i10','bn10'],color:'#222'},{type:'wire',legs:['i12','tp12'],color:'#d62828'},
 {type:'wire',legs:['g11','h32'],color:'#e6b800'},{type:'wire',legs:['g32','g34'],color:'#e6b800'},{type:'wire',legs:['h34','d34'],color:'#e6b800'},{type:'wire',legs:['c34','c32'],color:'#e6b800'},
 {type:'res',name:'RL4',legs:['h30','h26'],r:2000},{type:'led',name:'D4',legs:['g26','bn26']},{type:'res',name:'RL3',legs:['i36','i44'],r:2000},{type:'led',name:'D3',legs:['j44','bn44']},
 {type:'res',name:'RL2',legs:['a36','a44'],r:2000},{type:'led',name:'D2',legs:['b44','tn45']},{type:'res',name:'RL1',legs:['a30','a28'],r:2000},{type:'led',name:'D1',legs:['b28','tn28']}]};
// Convención de los ejemplos con fuente doble: bus + de arriba = +12 V, bus − de arriba = GND,
// bus − de abajo = −12 V, bus + de abajo = GND (puente tn5–bp5). Colores: rojo +12, azul −12, negro GND,
// amarillo señal del generador, verde realimentación, naranja V2.
export const RAILS=[{type:'wire',legs:['CH1+','tp2'],color:'#d62828'},{type:'wire',legs:['CH1-','tn2'],color:'#222'},{type:'wire',legs:['CH2+','tn3'],color:'#222'},{type:'wire',legs:['CH2-','bn2'],color:'#1f5fd1'},{type:'wire',legs:['tn5','bp5'],color:'#222'}];
// punto 1: LM358 con la muesca a la izquierda, pin 1 en f30 (pines 1–4 en f30..f33, pines 8–5 en e30..e33)
export const EX1={v1:12,v2:12,gen:{shape:'seno',vpp:.1,f:100,off:0},comps:[...RAILS,
 {type:'chip',kind:'LM358',c:30,flip:false},
 {type:'wire',legs:['a30','tp30'],color:'#d62828'},{type:'cap',legs:['b30','tn29']},
 {type:'wire',legs:['j33','bn33'],color:'#1f5fd1'},
 {type:'wire',legs:['h31','h30'],color:'#13894f'},
 {type:'wire',legs:['GEN+','i32'],color:'#e6b800'},{type:'wire',legs:['GEN-','bp3'],color:'#222'}]};
// punto 2 con la triangular: el generador (5 Vpp con offset +2.5 V, de 0 a 5 V) reemplaza al potenciómetro y llega a la fila 32 (pin 3)
export const EX2T={v1:12,v2:12,gen:{shape:'tri',vpp:5,f:1,off:2.5},comps:[...EX2.comps.filter(k=>k.type!=='pot'&&!(k.type==='wire'&&['i10','i12','g11'].includes(k.legs[0]))),
 {type:'wire',legs:['GEN+','h32'],color:'#e6b800'},{type:'wire',legs:['GEN-','bn8'],color:'#222'}]};
// punto 4: integrador. LM358 como en el punto 1 (pin 1 en f30). Entrada: GEN+ a la fila 24 y R de 10 kΩ de i24 a i31 (pin 2).
// Realimentación: puente verde del pin 1 (j30) a la fila 36; C de 10 nF (103) y Rp de 100 kΩ entre la fila 31 (pin 2) y la 36.
export const EX4={v1:12,v2:12,gen:{shape:'cuad',vpp:2,f:1000,off:0},comps:[...RAILS,
 {type:'chip',kind:'LM358',c:30,flip:false},
 {type:'wire',legs:['a30','tp30'],color:'#d62828'},{type:'cap',legs:['b30','tn29']},
 {type:'wire',legs:['j33','bn33'],color:'#1f5fd1'},{type:'wire',legs:['j32','bp32'],color:'#222'},
 {type:'wire',legs:['GEN+','j24'],color:'#e6b800'},{type:'wire',legs:['GEN-','bp3'],color:'#222'},
 {type:'res',name:'R',legs:['i24','i31'],r:10000},
 {type:'cap',name:'C',legs:['g31','g36'],cv:1e-8},{type:'res',name:'RP',legs:['h31','h36'],r:100000},
 {type:'wire',legs:['j30','j36'],color:'#13894f'}]};
// punto 3: LM324 con la muesca a la DERECHA (pin 4 arriba en e33 hacia +12, pin 11 abajo en f33 hacia −12).
// Arriba: etapa B (pines 5, 6, 7 en columnas 32, 31, 30) y etapa A (pines 3, 2, 1 en columnas 34, 35, 36).
// Abajo: etapa C, el sumador (pines 8, 9, 10 en columnas 30, 31, 32). La unidad D (pines 12–14) no se usa.
// K1 = 3.5 y K2 = 2.3 (cédula de ejemplo 2335): RFA = 22k + 3.3k, RFB = 22k + 1k.
export const EX3={v1:12,v2:12,gen:{shape:'seno',vpp:.8,f:1000,off:0},comps:[...RAILS,
 {type:'chip',kind:'LM324',c:30,flip:true},
 {type:'wire',legs:['a33','tp33'],color:'#d62828'},{type:'cap',legs:['b33','tn34']},{type:'wire',legs:['j33','bn33'],color:'#1f5fd1'},
 {type:'wire',legs:['GEN+','d34'],color:'#e6b800'},{type:'wire',legs:['GEN-','bp3'],color:'#222'},
 {type:'res',name:'RG',legs:['a35','tn35'],r:10000},{type:'res',name:'RFA1',legs:['c35','c40'],r:22000},{type:'res',name:'RFA2',legs:['b40','b36'],r:3300},
 {type:'wire',legs:['a32','tn32'],color:'#222'},
 {type:'res',name:'RIN',legs:['d27','d31'],r:10000},{type:'res',name:'RFB1',legs:['c31','c26'],r:22000},{type:'res',name:'RFB2',legs:['a26','a30'],r:1000},
 {type:'pot',name:'RV1',legs:['j18','j19','j20'],r:10000,pos:.11},{type:'wire',legs:['f18','tn18'],color:'#222'},{type:'wire',legs:['5V+','f20'],color:'#d62828'},{type:'wire',legs:['5V-','bp4'],color:'#222'},
 {type:'wire',legs:['f19','e27'],color:'#f07c1b'},
 {type:'wire',legs:['d36','f38'],color:'#e6b800'},{type:'res',name:'RA',legs:['g38','g31'],r:10000},
 {type:'wire',legs:['d30','g24'],color:'#ddd'},{type:'res',name:'RB',legs:['h24','h31'],r:10000},
 {type:'res',name:'RFC',legs:['i31','i27'],r:10000},{type:'wire',legs:['j27','j30'],color:'#13894f'},
 {type:'wire',legs:['j32','bp32'],color:'#222'}]};

// sondas ya puestas en los ejemplos: entrada en CH1, salida en CH2
export const EXSC={EX1:{p1:'g32',p2:'g30'},EX2T:{p1:'i32',p2:'d30'},EX3:{p1:'c34',p2:'h30'},EX4:{p1:'g24',p2:'i36'}};
