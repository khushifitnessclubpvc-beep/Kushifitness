import test from 'node:test';
import assert from 'node:assert/strict';
import {Providers} from '../src/providers.js';

test('Sheets append honors existing header order and writes untrusted strings as RAW',async()=>{
  const p=new Providers({INCOME_SHEET_ID:'test',INCOME_TAB:'Income'});p.token=async()=>'test-token';
  const calls=[],original=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>options.method==='POST'?{}:{values:[['DESCRIPTION','TYPE','AMOUT','DATE']]}};};
  try {
    await p.append('INCOME',{DATE:'2026-11-18',AMOUT:100,TYPE:'Other',DESCRIPTION:'=IMPORTXML("untrusted")'});
    assert.ok(calls[1].url.includes('valueInputOption=RAW'));
    assert.deepEqual(JSON.parse(calls[1].options.body).values,[['=IMPORTXML("untrusted")','Other',100,'2026-11-18']]);
  }finally{globalThis.fetch=original;}
});
test('Gmail encodes recipient message with base64url MIME body',async()=>{
  const p=new Providers();p.token=async()=>'test-token';const original=globalThis.fetch;let captured;
  globalThis.fetch=async(url,options)=>{captured=JSON.parse(options.body);return {ok:true,json:async()=>({id:'one'})};};
  try {await p.mail({to:'member@example.com',subject:'Welcome 💪',body:'Hello member'});const mime=Buffer.from(captured.raw,'base64url').toString();assert.ok(mime.includes('To: member@example.com'));assert.ok(mime.includes(Buffer.from('Hello member').toString('base64')));}finally{globalThis.fetch=original;}
});
test('WhatsApp approved-template payload uses configured account and recipient',async()=>{
  const p=new Providers({WHATSAPP_API_VERSION:'v-test',WHATSAPP_PHONE_NUMBER_ID:'123',WHATSAPP_ACCESS_TOKEN:'secret',WHATSAPP_ADMIN_TEMPLATE:'booking_alert'}),original=globalThis.fetch;let payload;
  globalThis.fetch=async(url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({messages:[{id:'accepted'}]})};};
  try {await p.whatsapp({to:'+92 300 1234567',body:'Class booked'});assert.equal(payload.to,'923001234567');assert.equal(payload.type,'template');assert.equal(payload.template.components[0].parameters[0].text,'Class booked');}finally{globalThis.fetch=original;}
});
