import{c as n}from"./index-Bu73jsGy.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const s=[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["polyline",{points:"12 6 12 12 16 14",key:"68esgv"}]],l=n("Clock",s);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const a=[["path",{d:"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8",key:"1p45f6"}],["path",{d:"M21 3v5h-5",key:"1q7to0"}]],y=n("RotateCw",a),o="susbus_my_reports",i=200;function c(){try{const t=localStorage.getItem(o),e=t?JSON.parse(t):[];return Array.isArray(e)?e.filter(r=>typeof r=="string"&&r):[]}catch{return[]}}function p(t){if(!t||typeof t!="string")return;const e=[t,...c().filter(r=>r!==t)].slice(0,i);try{localStorage.setItem(o,JSON.stringify(e))}catch{}}function g(){return c()}function u(t){if(!t)return;const e=c().filter(r=>r!==t);try{localStorage.setItem(o,JSON.stringify(e))}catch{}}export{l as C,y as R,u as f,g,p as r};
