(function(root){
  'use strict';
  const fonts={sans:'Arial, Helvetica, sans-serif',verdana:'Verdana, Geneva, sans-serif',serif:'Georgia, "Times New Roman", serif',mono:'Consolas, "Liberation Mono", monospace'};
  const defaults=Object.freeze({font:'sans',color:'#ffffff',wordSpacing:2,lineHeight:1.55});
  const number=(value,fallback,min,max)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
  function normalize(value){const v=value&&typeof value==='object'?value:{};return {font:Object.hasOwn(fonts,v.font)?v.font:defaults.font,color:typeof v.color==='string'&&/^#[0-9a-f]{6}$/i.test(v.color)?v.color.toLowerCase():defaults.color,wordSpacing:number(v.wordSpacing,defaults.wordSpacing,0,8),lineHeight:number(v.lineHeight,defaults.lineHeight,1.2,2)};}
  root.MSTAppearance=Object.freeze({fonts,defaults,normalize});
})(globalThis);
