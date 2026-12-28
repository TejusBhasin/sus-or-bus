import{c}from"./index-DK-yEAwp.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const s=[["path",{d:"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8",key:"1p45f6"}],["path",{d:"M21 3v5h-5",key:"1q7to0"}]],i=c("RotateCw",s),o="susbus_my_reports",a=200;function n(){try{const t=localStorage.getItem(o),e=t?JSON.parse(t):[];return Array.isArray(e)?e.filter(r=>typeof r=="string"&&r):[]}catch{return[]}}function p(t){if(!t||typeof t!="string")return;const e=[t,...n().filter(r=>r!==t)].slice(0,a);try{localStorage.setItem(o,JSON.stringify(e))}catch{}}function u(){return n()}function y(t){if(!t)return;const e=n().filter(r=>r!==t);try{localStorage.setItem(o,JSON.stringify(e))}catch{}}export{i as R,y as f,u as g,p as r};
