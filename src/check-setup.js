import {access} from 'node:fs/promises';
import {Providers} from './providers.js';
const required=['ADMIN_PASSWORD','ADMIN_EMAIL','ADMIN_WHATSAPP','GOOGLE_SERVICE_ACCOUNT_FILE','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GMAIL_REFRESH_TOKEN',...(process.env.ENABLE_AI==='true'?['GEMINI_API_KEY','GEMINI_MODEL']:[]),'WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_API_VERSION'];
const missing=required.filter(key=>!process.env[key]);
if(missing.length) {console.log('Missing configuration (values are never printed):\n'+missing.join('\n'));process.exitCode=1;}
else {
  try {
    await access(process.env.GOOGLE_SERVICE_ACCOUNT_FILE);
    if(process.env.ADMIN_PASSWORD.length<16) throw new Error('ADMIN_PASSWORD needs at least 16 characters');
    console.log('Required local configuration is present.');
    if(process.argv.includes('--live')) {
      const p=new Providers();
      const schemas={MEMBERS:['Name','Phone','Email','Goal','SartDate','NextPaymentDate','PaymentStatus','Preferred Time','Fee','RollNumber','Plan','Notes'],INCOME:['DATE','AMOUT','TYPE','DESCRIPTION'],EXPENSES:['DATE','AMOUT','TYPE','DESCRIPTION'],CLASSES:['ID','Name','Phone','Email','Date','Time','Goal'],PLANS:['ID','Name','Email','Date','Diet','Workout'],ATTENDANCE:[]};
      for(const [kind,expected] of Object.entries(schemas)) {
        const {headers}=await p.rows(kind),absent=expected.filter(h=>!headers.includes(h));
        if(!headers.length || absent.length) throw new Error(`${kind}: missing headers ${absent.join(', ') || '(empty sheet)'}`);
        console.log(`${kind}: accessible, expected headers present`);
      }
      await p.token('gmail');console.log('Gmail refresh token accepted. No email sent.');
      console.log('Gemini and WhatsApp sends are not exercised by this read-only check.');
    } else console.log('Use npm run check:setup -- --live for read-only Sheet and Gmail authorization checks.');
  }catch(error) {console.error(error.message);process.exitCode=1;}
}
